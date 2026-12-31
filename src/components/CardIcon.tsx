// ไอคอนหน้าหัวข้อการ์ดในหน้า Sync & Share (หมอนัทขอ 2026-12-31) สีตามหัวข้อ เป็นของตกแต่ง ไม่อ่านออกเสียง
const PATHS = {
  /** กล่องเก็บของ + ลูกศรลง */
  backup: 'M4 4h16v4H4zM5.5 8v12h13V8M12 11v6M9.5 14.5 12 17l2.5-2.5',
  /** ชิ้นจิ๊กซอว์ */
  pro: 'M4 8h4.6a2.4 2.4 0 1 1 4.8 0H18v4.6a2.4 2.4 0 1 1 0 4.8V21H4z',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9.2a4 4 0 0 1 0 5.6M18 6.5a7.8 7.8 0 0 1 0 11',
  /** มือถือ + ลูกศรลง */
  install: 'M7 2.5h10a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 20V4A1.5 1.5 0 0 1 7 2.5zM12 7v7M9.2 11.4 12 14.2l2.8-2.8M10.5 18h3',
  /** มือถือ + กากบาท (คู่กับ เมฆ + กากบาท) */
  deviceDelete: 'M7 2.5h10a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 20V4A1.5 1.5 0 0 1 7 2.5zM9.8 8.8l4.4 4.4M14.2 8.8l-4.4 4.4M10.5 18h3',
  /** เมฆ + กากบาท */
  cloudDelete: 'M7 19a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.1A4 4 0 0 1 17.5 19zM10 12.3l4 4M14 12.3l-4 4',
  faq: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.8v.2',
  update: 'M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9M18.5 3v4.3h-4.3M5.5 21v-4.3h4.3',
};

export function CardIcon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="card-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
