-- เปิดทางเข้าแอดมินแบบชื่อผู้ใช้ + รหัสผ่านกลับมา (รหัสผ่านเดิมยังอยู่)
grant execute on function public.admin_login(text, text), public.admin_logout(text) to anon, authenticated;
