-- รันกับโปรเจกต์ Supabase ใหม่ "ก่อน" กู้ข้อมูล (ดู docs/db-backup.md)
-- โปรเจกต์ใหม่ให้สิทธิ์ anon/authenticated กับทุกตาราง/ฟังก์ชันที่สร้างใหม่โดยอัตโนมัติ และไฟล์สำรองไม่ได้ถอนสิทธิ์นั้นคืน
-- ถ้าข้ามไฟล์นี้ คนนอกจะเรียกฟังก์ชันหลังบ้านได้ เช่น สร้างรหัส Pro หรือตั้งรหัสผ่านแอดมิน
\set ON_ERROR_STOP on
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
