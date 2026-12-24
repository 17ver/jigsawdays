// ไอคอนนิสัย (หมอนัทขอ 2026-12-24 ให้แอปดูสนุกขึ้น เลือกไอคอนได้ตอนตั้งนิสัย)
// รูปมาจาก Microsoft Fluent Emoji แบบ Flat (สัญญาอนุญาต MIT ใช้ในแอปเชิงพาณิชย์ได้)
// ไฟล์อยู่ที่ src/assets/habit-icons/ — ห้ามใส่รูปสัตว์ (ตามสไตล์แอป)
// เก็บแค่ id ไว้ใน habit.icon (ไม่บังคับ); ไม่มี id = เดาจากชื่อนิสัยตอนแสดงผล ไม่เขียนลงฐานข้อมูล

export interface HabitIconDef {
  id: string;
  /** ชื่อไทยสำหรับโปรแกรมอ่านหน้าจอ */
  label: string;
}

export interface HabitIconGroup {
  title: string;
  icons: HabitIconDef[];
}

export const HABIT_ICON_GROUPS: HabitIconGroup[] = [
  {
    title: 'ดื่ม',
    icons: [
      { id: 'droplet', label: 'หยดน้ำ' },
      { id: 'teacup_without_handle', label: 'ถ้วยชา' },
      { id: 'cup_with_straw', label: 'แก้วเครื่องดื่ม' },
    ],
  },
  {
    title: 'ขยับร่างกาย',
    icons: [
      { id: 'person_walking', label: 'คนเดิน' },
      { id: 'person_running', label: 'คนวิ่ง' },
      { id: 'footprints', label: 'รอยเท้า' },
      { id: 'person_cartwheeling', label: 'ยืดเส้น' },
      { id: 'person_lifting_weights', label: 'ยกน้ำหนัก' },
      { id: 'flexed_biceps', label: 'กล้ามแขน' },
      { id: 'bicycle', label: 'จักรยาน' },
      { id: 'person_swimming', label: 'ว่ายน้ำ' },
      { id: 'person_in_lotus_position', label: 'นั่งสมาธิ' },
    ],
  },
  {
    title: 'พักผ่อน',
    icons: [
      { id: 'bed', label: 'เตียงนอน' },
      { id: 'crescent_moon', label: 'พระจันทร์' },
      { id: 'sunrise', label: 'พระอาทิตย์ขึ้น' },
      { id: 'sun', label: 'พระอาทิตย์' },
      { id: 'alarm_clock', label: 'นาฬิกาปลุก' },
    ],
  },
  {
    title: 'ใจและสมอง',
    icons: [
      { id: 'wind_face', label: 'หายใจ' },
      { id: 'brain', label: 'สมอง' },
      { id: 'light_bulb', label: 'หลอดไฟ' },
      { id: 'smiling_face_with_smiling_eyes', label: 'ยิ้ม' },
      { id: 'red_heart', label: 'หัวใจ' },
      { id: 'hugging_face', label: 'กอด' },
      { id: 'sparkles', label: 'ประกายวิบวับ' },
    ],
  },
  {
    title: 'อ่านและเขียน',
    icons: [
      { id: 'books', label: 'หนังสือ' },
      { id: 'open_book', label: 'หนังสือเปิด' },
      { id: 'notebook', label: 'สมุดบันทึก' },
      { id: 'memo', label: 'กระดาษจด' },
      { id: 'pencil', label: 'ดินสอ' },
    ],
  },
  {
    title: 'กินดี',
    icons: [
      { id: 'green_salad', label: 'สลัด' },
      { id: 'leafy_green', label: 'ผักใบเขียว' },
      { id: 'red_apple', label: 'แอปเปิล' },
      { id: 'steaming_bowl', label: 'ชามอาหาร' },
      { id: 'cooking', label: 'ทำอาหาร' },
      { id: 'herb', label: 'สมุนไพร' },
      { id: 'seedling', label: 'ต้นกล้า' },
      { id: 'potted_plant', label: 'ต้นไม้ในกระถาง' },
    ],
  },
  {
    title: 'ดูแลตัวเองและอื่น ๆ',
    icons: [
      { id: 'toothbrush', label: 'แปรงสีฟัน' },
      { id: 'shower', label: 'ฝักบัว' },
      { id: 'pill', label: 'ยา' },
      { id: 'no_mobile_phones', label: 'วางมือถือ' },
      { id: 'broom', label: 'ไม้กวาด' },
      { id: 'money_bag', label: 'ถุงเงิน' },
      { id: 'telephone_receiver', label: 'โทรศัพท์' },
      { id: 'musical_note', label: 'ตัวโน้ต' },
      { id: 'artist_palette', label: 'จานสี' },
      { id: 'laptop', label: 'แล็ปท็อป' },
      { id: 'star', label: 'ดาว' },
      { id: 'puzzle_piece', label: 'จิ๊กซอว์' },
    ],
  },
];

export const HABIT_ICONS: HabitIconDef[] = HABIT_ICON_GROUPS.flatMap((g) => g.icons);
const BY_ID = new Map(HABIT_ICONS.map((i) => [i.id, i]));

/** ไอคอนเมื่อเดาจากชื่อไม่ได้ (เข้ากับแอปจิ๊กซอว์) */
export const DEFAULT_HABIT_ICON = 'puzzle_piece';

export const isHabitIcon = (id: unknown): id is string => typeof id === 'string' && BY_ID.has(id);
export const habitIconLabel = (id: string) => BY_ID.get(id)?.label ?? '';

/** คำในชื่อนิสัย → ไอคอน (เช็กตามลำดับ คำที่เจาะจงกว่าอยู่ก่อน) */
const GUESS: [RegExp, string][] = [
  [/ยกน้ำหนัก|ยกเวท|ดัมเบล|ออกกำลัง|วิดพื้น|สควอท|แพลงก์|เวทเทรนนิ่ง|workout|exercise|gym/i, 'person_lifting_weights'],
  [/น้ำหนัก/, 'flexed_biceps'],
  [/ไดอารี่|ไดอารี|บันทึก|จด|เขียน|journal|diary|write/i, 'notebook'],
  [/อ่าน|หนังสือ|read|book/i, 'books'],
  [/ขอบคุณ|กตัญญู|grateful|gratitude/i, 'red_heart'],
  [/ว่ายน้ำ|swim/i, 'person_swimming'],
  [/อาบน้ำ|ล้างหน้า|shower/i, 'shower'],
  [/รดน้ำ|ต้นไม้|ปลูก|plant/i, 'potted_plant'],
  [/แปรงฟัน|ไหมขัดฟัน|floss|brush teeth/i, 'toothbrush'],
  [/กินยา|ทานยา|ยาตามเวลา|วิตามิน|vitamin|medicine/i, 'pill'],
  [/หวาน|น้ำอัดลม|ชานม|sugar|soda/i, 'cup_with_straw'],
  [/ดื่มน้ำ|จิบน้ำ|น้ำเปล่า|water/i, 'droplet'],
  [/เดิน|ก้าว|walk|steps/i, 'person_walking'],
  [/วิ่ง|run|jog/i, 'person_running'],
  [/ยืด|stretch/i, 'person_cartwheeling'],
  [/โยคะ|สมาธิ|ภาวนา|สวดมนต์|ไหว้พระ|ธรรม|yoga|meditat/i, 'person_in_lotus_position'],
  [/หายใจ|breath/i, 'wind_face'],
  [/ปั่น|จักรยาน|bike|cycl/i, 'bicycle'],
  [/มือถือ|โทรศัพท์|หน้าจอ|โซเชียล|phone|screen/i, 'no_mobile_phones'],
  [/ตื่น|รับแดด|wake/i, 'sunrise'],
  [/นอน|หลับ|sleep|bed/i, 'bed'],
  [/กาแฟ|ชา(?!ว|ย|ร์|ม|ติ|นา)|coffee|tea/i, 'teacup_without_handle'],
  [/สมุนไพร|herb/i, 'herb'],
  [/ทำอาหาร|ทำกับข้าว|cook/i, 'cooking'],
  [/ผัก|สลัด|veg|salad/i, 'leafy_green'],
  [/ผลไม้|fruit/i, 'red_apple'],
  [/กิน|ทาน|มื้อ|อาหาร|ข้าว|eat|meal/i, 'steaming_bowl'],
  [/น้ำ/, 'droplet'],
  [/ผิว|ครีม|สกินแคร์|skin/i, 'sparkles'],
  [/ยิ้ม|smile/i, 'smiling_face_with_smiling_eyes'],
  [/กอด|hug/i, 'hugging_face'],
  [/สมอง|brain/i, 'brain'],
  [/ออม|เงิน|money|sav(e|ing)/i, 'money_bag'],
  [/ทำความสะอาด|กวาด|เก็บห้อง|ล้างจาน|ซักผ้า|clean/i, 'broom'],
  [/เพลง|ดนตรี|กีตาร์|เปียโน|music/i, 'musical_note'],
  [/วาด|ระบาย|ศิลปะ|draw|paint/i, 'artist_palette'],
  [/โทรหา|คุยกับ|call/i, 'telephone_receiver'],
  [/เรียน|ภาษา|ไอเดีย|learn|study/i, 'light_bulb'],
];

export function guessHabitIcon(name: string): string {
  const n = (name ?? '').trim();
  if (!n) return DEFAULT_HABIT_ICON;
  for (const [re, id] of GUESS) if (re.test(n)) return id;
  return DEFAULT_HABIT_ICON;
}

/** ไอคอนที่จะแสดง: ที่เลือกไว้ หรือเดาจากชื่อ */
export function habitIconOf(habit: { name: string; icon?: string }): string {
  return isHabitIcon(habit.icon) ? habit.icon : guessHabitIcon(habit.name);
}
