-- เรียกจาก one-user.sh เท่านั้น: รับแถวของผู้ใช้คนเดียวทาง stdin แล้วเติมส่วนที่หายกลับเข้า public.records
-- กติกา: ไม่ทับแถวที่ยังใช้อยู่เด็ดขาด, แสดงแค่จำนวน, ตัวอย่างกับของจริงใช้คำสั่งชุดเดียวกัน (ตัวอย่างจบด้วย rollback)
\set ON_ERROR_STOP on
\set VERBOSITY terse
\pset footer off
begin;
set local lock_timeout = '10s';
-- รับเป็น text ทั้งหมดก่อน แล้วค่อยแปลงชนิด
create temp table b_raw (user_id text, tbl text, key text, data text, deleted text, client_ts text) on commit drop;
\copy b_raw from pstdin
create temp table opt on commit drop as
  select :'uid'::uuid as uid, :'mode' as mode, nullif(:'from_day', '') as d1, nullif(:'to_day', '') as d2;
create temp table b on commit drop as
  select tbl, key, data::jsonb as data, client_ts::bigint as client_ts, false as orphan
  from b_raw where not deleted::boolean and data is not null;

do $$
declare
  o record; v_mark timestamptz;
begin
  select * into o from opt;
  if exists (select 1 from b_raw where user_id <> o.uid::text) then raise exception 'มีแถวของผู้ใช้อื่นปน ไม่ทำต่อ'; end if;
  perform 1 from public.profiles where user_id = o.uid for update;
  if not found then raise exception 'ไม่พบบัญชีนี้ในฐานข้อมูล'; end if;
  if not exists (select 1 from public.profiles where user_id = o.uid
                 and member_until >= (now() at time zone 'Asia/Bangkok')::date) then
    raise exception 'Pro ของบัญชีนี้หมดอายุ แอปจะไม่ดึงข้อมูลลงเครื่อง ให้ต่ออายุก่อนแล้วค่อยกู้';
  end if;
  -- เจ้าของกดลบข้อมูลทั้งหมดหลังวันสำรอง = กู้ได้เฉพาะเมื่อเจ้าของขอ และเลือก deleted เอง
  select (raw_user_meta_data ->> 'cloud_deleted_at')::timestamptz into v_mark from auth.users where id = o.uid;
  if v_mark is not null and extract(epoch from v_mark) * 1000 > (select max(client_ts::bigint) from b_raw) then
    if o.mode <> 'deleted' then
      raise exception 'เจ้าของกดลบข้อมูลทั้งหมดไว้หลังวันสำรอง ถ้าเจ้าของขอกู้จริง ให้เลือกแบบ deleted';
    end if;
    -- เอาเครื่องหมายลบออก ไม่งั้นแอปในเครื่องอื่นของเขาจะล้างตัวเอง
    update auth.users set raw_user_meta_data = raw_user_meta_data - 'cloud_deleted_at' where id = o.uid;
  end if;
end;
$$;

-- เลือกช่วงวัน: ติ๊ก/ไดอารี่ตามวันที่, ทบทวนตามสัปดาห์ที่คาบเกี่ยว, นิสัยเฉพาะข้อที่การติ๊กในช่วงนั้นต้องใช้, ไม่แตะตัวตน
delete from b using opt o where (o.d1 is not null or o.d2 is not null) and (
  b.tbl = 'meta'
  or (b.tbl = 'logs' and split_part(b.key, '|', 2) not between coalesce(o.d1, '0000') and coalesce(o.d2, '9999'))
  or (b.tbl = 'diaries' and b.key not between coalesce(o.d1, '0000') and coalesce(o.d2, '9999'))
  or (b.tbl = 'weeklyReflections' and b.key not between coalesce((o.d1::date - 6)::text, '0000') and coalesce(o.d2, '9999')));
delete from b using opt o where (o.d1 is not null or o.d2 is not null) and b.tbl = 'habits'
  and not exists (select 1 from b l where l.tbl = 'logs' and split_part(l.key, '|', 1) = b.key);

-- การติ๊กที่นิสัยของมันถูกลบไปแล้วและรอบนี้ไม่ได้กู้นิสัยนั้น: ไม่กู้ เพราะแอปแสดงไม่ได้
update b set orphan = true from opt o where b.tbl = 'logs'
  and not exists (select 1 from public.records r where r.user_id = o.uid and r.tbl = 'habits'
                  and r.key = split_part(b.key, '|', 1) and not r.deleted)
  and not exists (select 1 from b h left join public.records r on r.user_id = o.uid and r.tbl = h.tbl and r.key = h.key
                  where h.tbl = 'habits' and h.key = split_part(b.key, '|', 1) and (r.key is null or o.mode = 'deleted'));

create temp table plan on commit drop as
  select b.tbl, b.key,
    case when r.key is not null and not r.deleted then case when r.data = b.data then 'same' else 'newer' end
         when b.orphan then 'orphan'
         when r.key is null then 'missing'
         when o.mode = 'deleted' then 'revive'
         else 'left_deleted' end as what
  from b cross join opt o left join public.records r on r.user_id = o.uid and r.tbl = b.tbl and r.key = b.key;

-- client_ts เดิมจากวันสำรอง: ของใหม่กว่าที่ยังอยู่ในเครื่องผู้ใช้จึงชนะเสมอเมื่อแอปส่งขึ้นมา
insert into public.records as r (user_id, tbl, key, data, deleted, client_ts)
  select o.uid, b.tbl, b.key, b.data, false, b.client_ts
  from b join plan p using (tbl, key) cross join opt o where p.what in ('missing', 'revive')
  on conflict (user_id, tbl, key) do update
    set data = excluded.data, deleted = false, client_ts = greatest(r.client_ts, excluded.client_ts)
    where r.deleted and (select mode from opt) = 'deleted';

-- ให้แอปทุกเครื่องของคนนี้ส่งของที่มีในเครื่องขึ้นมาก่อน แล้วดึงของที่กู้ลงไป (ตอนเปิดแอปครั้งถัดไป)
update public.profiles set cloud_purged_at = now()
  where user_id = (select uid from opt) and exists (select 1 from plan where what in ('missing', 'revive'));

do $$
begin
  if exists (select 1 from plan p cross join opt o left join public.records r on r.user_id = o.uid and r.tbl = p.tbl and r.key = p.key
             where p.what in ('missing', 'revive') and (r.key is null or r.deleted)) then
    raise exception 'กู้ไม่ครบ ยกเลิกทั้งหมด ไม่มีอะไรถูกเขียน';
  end if;
end;
$$;

select case t.tbl when 'habits' then 'นิสัย' when 'logs' then 'การติ๊ก' when 'diaries' then 'ไดอารี่'
    when 'weeklyReflections' then 'ทบทวน' else 'ตัวตน' end as "ข้อมูล",
  count(p.key) as "ในไฟล์",
  count(*) filter (where what = 'missing') as "กู้: หายไป",
  count(*) filter (where what = 'revive') as "กู้: ถูกลบ",
  count(*) filter (where what = 'same') as "มีอยู่แล้ว",
  count(*) filter (where what = 'newer') as "แก้หลังสำรอง (ไม่ทับ)",
  count(*) filter (where what = 'left_deleted') as "ถูกลบ (ไม่กู้)",
  count(*) filter (where what = 'orphan') as "นิสัยถูกลบ (ไม่กู้)"
from unnest(array['habits', 'logs', 'diaries', 'weeklyReflections', 'meta']) with ordinality t(tbl, n) left join plan p on p.tbl = t.tbl
group by t.tbl, t.n order by t.n;

\if :apply
commit;
\echo 'กู้แล้ว ให้ผู้ใช้ปิดแอปแล้วเปิดใหม่'
\else
rollback;
\echo 'นี่คือตัวอย่าง ยังไม่ได้เขียนอะไร'
\endif
