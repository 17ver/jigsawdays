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
  [/ไดอารี่|ไดอารี|บันทึก|จด|เขียน/, 'notebook'],
  [/อ่าน|หนังสือ/, 'books'],
  [/ขอบคุณ|กตัญญู/, 'red_heart'],
  [/ว่ายน้ำ/, 'person_swimming'],
  [/อาบน้ำ/, 'shower'],
  [/รดน้ำ|ต้นไม้|ปลูก/, 'potted_plant'],
  [/แปรงฟัน|ไหมขัดฟัน/, 'toothbrush'],
  [/น้ำหวาน|น้ำอัดลม|ชานม|ของหวาน/, 'cup_with_straw'],
  [/ดื่มน้ำ|จิบน้ำ|น้ำเปล่า/, 'droplet'],
  [/เดิน|ก้าว/, 'person_walking'],
  [/วิ่ง/, 'person_running'],
  [/ยืด/, 'person_cartwheeling'],
  [/โยคะ|สมาธิ|ภาวนา|สวดมนต์/, 'person_in_lotus_position'],
  [/หายใจ/, 'wind_face'],
  [/ยกเวท|ดัมเบล|ยกน้ำหนัก|ออกกำลัง|วิดพื้น|สควอท|แพลงก์/, 'person_lifting_weights'],
  [/ปั่น|จักรยาน/, 'bicycle'],
  [/มือถือ|โทรศัพท์|หน้าจอ|โซเชียล/, 'no_mobile_phones'],
  [/ตื่น|รับแดด/, 'sunrise'],
  [/นอน|หลับ/, 'bed'],
  [/กาแฟ|ชา/, 'teacup_without_handle'],
  [/สมุนไพร/, 'herb'],
  [/ทำอาหาร|ทำกับข้าว/, 'cooking'],
  [/ผัก|สลัด/, 'leafy_green'],
  [/ผลไม้/, 'red_apple'],
  [/กิน|มื้อ|อาหาร|ข้าว/, 'steaming_bowl'],
  [/น้ำ/, 'droplet'],
  [/ออม|เงิน/, 'money_bag'],
  [/ทำความสะอาด|กวาด|เก็บห้อง|ล้างจาน/, 'broom'],
  [/เพลง|ดนตรี|กีตาร์|เปียโน/, 'musical_note'],
  [/วาด|ระบาย|ศิลปะ/, 'artist_palette'],
  [/โทรหา/, 'telephone_receiver'],
  [/เรียน|ภาษา/, 'light_bulb'],
];

export function guessHabitIcon(name: string): string {
  for (const [re, id] of GUESS) if (re.test(name)) return id;
  return DEFAULT_HABIT_ICON;
}

/** ไอคอนที่จะแสดง: ที่เลือกไว้ หรือเดาจากชื่อ */
export function habitIconOf(habit: { name: string; icon?: string }): string {
  return isHabitIcon(habit.icon) ? habit.icon : guessHabitIcon(habit.name);
}
