/** สรุปว่าปุ่มลบแต่ละแบบลบที่ไหนบ้าง ใช้ในการ์ดลบทั้ง 2 แบบ ให้เทียบกันได้ทันที (หมอนัทขอ 2026-12-31) */
export function DeleteScope({ cloudToo }: { cloudToo: boolean }) {
  const rows: [string, boolean][] = [
    ['เครื่องนี้', true],
    ['คลาวด์', cloudToo],
    ['เครื่องอื่นที่ล็อกอินไว้', cloudToo],
  ];
  return (
    <ul className="delete-scope">
      {rows.map(([place, gone]) => (
        <li key={place}>
          <span>{place}</span>
          <strong className={gone ? 'is-gone' : 'is-kept'}>{gone ? '✕ ลบ' : '✓ ยังอยู่'}</strong>
        </li>
      ))}
    </ul>
  );
}
