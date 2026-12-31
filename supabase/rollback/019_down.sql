-- เปิดทางเข้าแอดมินแบบชื่อผู้ใช้ + รหัสผ่านกลับมา (รหัสผ่านเดิมยังอยู่)
-- หน้าเว็บรุ่นปัจจุบันไม่มีช่องกรอกรหัสผ่านแล้ว ต้องย้อนโค้ดหน้าแอดมินด้วย และรัน 020_down.sql ถ้ารัน 020 ไปแล้ว
grant execute on function public.admin_login(text, text), public.admin_logout(text) to anon, authenticated;
