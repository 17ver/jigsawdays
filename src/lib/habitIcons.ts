// ไอคอนนิสัย (หมอนัทขอ 2026-12-24 ให้แอปดูสนุกขึ้น เลือกไอคอนได้ตอนตั้งนิสัย)
// รูปมาจาก Microsoft Fluent Emoji แบบ Flat (สัญญาอนุญาต MIT ใช้ในแอปเชิงพาณิชย์ได้)
// ยกเว้นสัตว์เลี้ยงบางตัว (แฮมสเตอร์ เต่า เป็ด ไก่ ควาย วัว ม้า งู) จาก Google Noto Emoji (Apache 2.0) หมอนัทเลือก 2026-12-25
// เพราะรูปเล็กแล้วดูออกชัดกว่า; เป็ดปรับสีเป็นเป็ดขาวแบบเป็ดไทย — ดู public/licenses/noto-emoji.txt
// ไฟล์อยู่ที่ src/assets/habit-icons/ — รูปสัตว์มีได้เฉพาะหมวดสัตว์เลี้ยง (หมอนัทขอ 2026-12-24)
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
      { id: 'beverage_box', label: 'น้ำผลไม้' },
      { id: 'cup_with_straw', label: 'แก้วเครื่องดื่ม' },
      { id: 'lemon', label: 'มะนาว' },
      { id: 'teapot', label: 'กาน้ำชา' },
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
      { id: 'woman_dancing', label: 'เต้น' },
      { id: 'person_climbing', label: 'ปีนเขา' },
      { id: 'soccer_ball', label: 'ฟุตบอล' },
      { id: 'badminton', label: 'แบดมินตัน' },
      { id: 'ping_pong', label: 'ปิงปอง' },
      { id: 'boxing_glove', label: 'ชกมวย' },
      { id: 'basketball', label: 'บาสเกตบอล' },
    ],
  },
  {
    title: 'นอน พักผ่อน ท่องเที่ยว',
    icons: [
      { id: 'bed', label: 'เตียงนอน' },
      { id: 'crescent_moon', label: 'พระจันทร์' },
      { id: 'sunrise', label: 'พระอาทิตย์ขึ้น' },
      { id: 'alarm_clock', label: 'นาฬิกาปลุก' },
      { id: 'person_getting_massage', label: 'นวด' },
      { id: 'bathtub', label: 'อ่างอาบน้ำ' },
      { id: 'couch_and_lamp', label: 'โซฟาพักผ่อน' },
      { id: 'globe_showing_asia_australia', label: 'ท่องเที่ยว' },
      { id: 'airplane', label: 'เครื่องบิน' },
      { id: 'luggage', label: 'กระเป๋าเดินทาง' },
      { id: 'beach_with_umbrella', label: 'ชายหาด' },
      { id: 'mountain', label: 'ภูเขา' },
      { id: 'camping', label: 'ตั้งแคมป์' },
    ],
  },
  {
    title: 'ใจและสมอง',
    icons: [
      { id: 'wind_face', label: 'หายใจ' },
      { id: 'brain', label: 'สมอง' },
      { id: 'light_bulb', label: 'หลอดไฟ' },
      { id: 'smiling_face_with_smiling_eyes', label: 'ยิ้ม' },
      { id: 'leaf_fluttering_in_wind', label: 'ปล่อยวาง ผ่อนคลาย' },
      { id: 'red_heart', label: 'หัวใจ' },
      { id: 'hugging_face', label: 'กอด' },
      { id: 'folded_hands', label: 'พนมมือ' },
      { id: 'hindu_temple', label: 'วัด' },
      { id: 'sparkles', label: 'ประกายวิบวับ' },
      { id: 'candle', label: 'เทียน' },
      { id: 'rainbow', label: 'สายรุ้ง' },
    ],
  },
  {
    title: 'อ่านและเรียนรู้',
    icons: [
      { id: 'books', label: 'หนังสือ' },
      { id: 'glasses', label: 'แว่นอ่านหนังสือ' },
      { id: 'notebook', label: 'สมุดบันทึก' },
      { id: 'input_latin_letters', label: 'ฝึกภาษา ABC' },
      { id: 'abacus', label: 'คิดเลข' },
      { id: 'writing_hand', label: 'มือเขียน' },
      { id: 'microscope', label: 'วิทยาศาสตร์' },
      { id: 'newspaper', label: 'หนังสือพิมพ์' },
      { id: 'graduation_cap', label: 'หมวกรับปริญญา' },
      { id: 'headphone', label: 'หูฟัง' },
      { id: 'laptop', label: 'แล็ปท็อป' },
    ],
  },
  {
    title: 'กินดี',
    icons: [
      { id: 'green_salad', label: 'สลัด' },
      { id: 'eggplant', label: 'มะเขือม่วง' },
      { id: 'carrot', label: 'แครอท' },
      { id: 'red_apple', label: 'แอปเปิล' },
      { id: 'cooked_rice', label: 'ข้าวสวย' },
      { id: 'steaming_bowl', label: 'ชามอาหาร' },
      { id: 'sheaf_of_rice', label: 'ธัญพืช' },
      { id: 'bento_box', label: 'กล่องข้าว' },
      { id: 'fork_and_knife_with_plate', label: 'จานอาหาร' },
      { id: 'broccoli', label: 'บรอกโคลี' },
      { id: 'egg', label: 'ไข่' },
      { id: 'avocado', label: 'อะโวคาโด' },
      { id: 'bread', label: 'ขนมปัง' },
      // เนื้อสัตว์ 4 แบบ (หมอนัทขอ 2026-12-25)
      { id: 'poultry_leg', label: 'เนื้อไก่' },
      { id: 'cut_of_meat', label: 'เนื้อหมู เนื้อวัว' },
      { id: 'grilled_fish', label: 'ปลาย่าง' },
      { id: 'fried_shrimp', label: 'กุ้ง อาหารทะเล' },
      { id: 'thai_curry_rice', label: 'ข้าวราดแกง' }, // วาดเอง ข้าวราดแกงแดงแบบไทย (หมอนัทเลือก 2026-12-25)
    ],
  },
  {
    title: 'ธรรมชาติและต้นไม้',
    icons: [
      { id: 'herb', label: 'สมุนไพร' },
      { id: 'cactus', label: 'กระบองเพชร' },
      { id: 'potted_plant', label: 'ต้นไม้ในกระถาง' },
      { id: 'hiking_boot', label: 'เดินป่า' },
      { id: 'sunflower', label: 'ดอกทานตะวัน' },
      { id: 'deciduous_tree', label: 'ต้นไม้' },
      { id: 'water_wave', label: 'คลื่นทะเล' },
      { id: 'four_leaf_clover', label: 'ใบโคลเวอร์' },
    ],
  },
  {
    title: 'ดูแลตัวเอง',
    icons: [
      { id: 'toothbrush', label: 'แปรงสีฟัน' },
      { id: 'shower', label: 'ฝักบัว' },
      { id: 'soap', label: 'สบู่' },
      { id: 'lotion_bottle', label: 'ขวดโลชั่น' },
      { id: 'pill', label: 'ยา' },
      { id: 'stethoscope', label: 'หูฟังแพทย์' },
      { id: 'no_smoking', label: 'ห้ามสูบบุหรี่' },
      { id: 'mobile_phone_off', label: 'ปิดมือถือ' },
      { id: 'toilet', label: 'ชักโครก' },
      { id: 'eyes', label: 'ดวงตา' },
    ],
  },
  {
    title: 'บ้านและครอบครัว',
    icons: [
      { id: 'house_with_garden', label: 'บ้าน' },
      { id: 'broom', label: 'ไม้กวาด' },
      { id: 'basket', label: 'ตะกร้าผ้า' },
      { id: 'sponge', label: 'ฟองน้ำล้างจาน' },
      { id: 'bucket', label: 'ถังน้ำถูบ้าน' },
      { id: 'bubbles', label: 'ฟองสบู่ ทำความสะอาด' },
      { id: 'recycling_symbol', label: 'รีไซเคิล' },
      { id: 'telephone_receiver', label: 'โทรศัพท์' },
      { id: 'heart_hands', label: 'มือรูปหัวใจ' },
      { id: 'teddy_bear', label: 'เล่นกับลูก' },
      { id: 'wrapped_gift', label: 'ของขวัญ' },
      { id: 'shopping_cart', label: 'ตะกร้าจ่ายตลาด' },
      { id: 'automobile', label: 'รถยนต์' },
      { id: 'love_letter', label: 'จดหมายรัก' },
    ],
  },
  {
    title: 'สัตว์เลี้ยง',
    icons: [
      { id: 'dog', label: 'หมา' },
      { id: 'cat', label: 'แมว' },
      { id: 'paw_prints', label: 'รอยเท้าสัตว์เลี้ยง' },
      { id: 'tropical_fish', label: 'ปลา' },
      { id: 'bird', label: 'นก' },
      { id: 'rabbit', label: 'กระต่าย' },
      // เพิ่มแทนรูปเย็บปักที่ซ้ำ และรูปติ๊กถูก (หมอนัท 2026-12-25)
      { id: 'hamster', label: 'แฮมสเตอร์' },
      { id: 'turtle', label: 'เต่า' },
      // สัตว์ในฟาร์ม (หมอนัทขอ 2026-12-25)
      { id: 'duck', label: 'เป็ด' },
      { id: 'chicken', label: 'ไก่' },
      { id: 'water_buffalo', label: 'ควาย' },
      { id: 'cow', label: 'วัว' },
      { id: 'horse', label: 'ม้า' },
      { id: 'snake', label: 'งู' },
    ],
  },
  {
    title: 'งานอดิเรก',
    icons: [
      { id: 'musical_note', label: 'ตัวโน้ต' },
      { id: 'guitar', label: 'กีตาร์' },
      { id: 'artist_palette', label: 'จานสี' },
      { id: 'camera', label: 'กล้องถ่ายรูป' },
      { id: 'yarn', label: 'ถักไหมพรม เย็บปัก' },
      { id: 'amphora', label: 'งานปั้น' },
      { id: 'microphone', label: 'ไมโครโฟน' },
      // เพิ่ม 5 อย่าง (หมอนัท 2026-12-25)
      { id: 'video_game', label: 'เล่นเกม' },
      { id: 'chess_pawn', label: 'หมากรุก บอร์ดเกม' },
      { id: 'clapper_board', label: 'ดูหนัง' },
      { id: 'hammer_and_wrench', label: 'งานช่าง DIY' },
    ],
  },
  {
    title: 'เงิน เวลา และเป้าหมาย',
    icons: [
      { id: 'money_bag', label: 'ถุงเงิน' },
      { id: 'receipt', label: 'จดรายรับรายจ่าย' },
      { id: 'chart_increasing', label: 'กราฟขึ้น' },
      { id: 'stopwatch', label: 'นาฬิกาจับเวลา' },
      { id: 'spiral_calendar', label: 'ปฏิทิน' },
      { id: 'hourglass_not_done', label: 'นาฬิกาทราย' },
      { id: 'direct_hit', label: 'เป้าหมาย' },
      { id: 'trophy', label: 'ถ้วยรางวัล' },
      { id: 'rocket', label: 'เป้าหมายใหญ่' },
      { id: 'puzzle_piece', label: 'จิ๊กซอว์' },
      { id: 'handshake', label: 'จับมือ' },
      { id: 'busts_in_silhouette', label: 'เครือข่ายคน' },
    ],
  },
];

export const HABIT_ICONS: HabitIconDef[] = HABIT_ICON_GROUPS.flatMap((g) => g.icons);
const BY_ID = new Map(HABIT_ICONS.map((i) => [i.id, i]));

/** ไอคอนเมื่อเดาจากชื่อไม่ได้ (เข้ากับแอปจิ๊กซอว์) */
export const DEFAULT_HABIT_ICON = 'puzzle_piece';

/** ไอคอนที่เอาออกไปแล้ว → ไอคอนใกล้เคียง (นิสัยที่เคยเลือกไว้ไม่กลายเป็นรูปอื่นแบบงง ๆ) */
const RETIRED: Record<string, string> = {
  hot_beverage: 'teacup_without_handle', // กาแฟ (หมอนัทให้เอาออก 2026-12-24)
  glass_of_milk: 'cup_with_straw', // นม (หมอนัทให้เอาออก 2026-12-24)
  banana: 'red_apple', // ผลไม้ 3 แบบ (หมอนัทให้เอาออก 2026-12-24)
  mango: 'red_apple',
  watermelon: 'red_apple',
  prayer_beads: 'folded_hands', // ลูกประคำ (หมอนัทให้เปลี่ยน 2026-12-24)
  people_hugging: 'hugging_face', // กอดกัน ดูไม่ชัด (หมอนัท 2026-12-24)
  open_book: 'books', // หมวดอ่านและเรียนรู้ดูซ้ำกัน (หมอนัท 2026-12-24)
  memo: 'notebook',
  spiral_notepad: 'notebook',
  pencil: 'writing_hand',
  sleeping_face: 'bed', // หมวดนอนมีรูปซ้ำ ๆ (หมอนัท 2026-12-24)
  night_with_stars: 'crescent_moon',
  sun: 'sunrise',
  // รูปที่หน้าตาคล้ายรูปอื่นเกินไป (หมอนัท 2026-12-24)
  tennis: 'badminton',
  relieved_face: 'smiling_face_with_smiling_eyes',
  leafy_green: 'green_salad',
  pot_of_food: 'steaming_bowl',
  seedling: 'potted_plant',
  sewing_needle: 'yarn', // เย็บปักซ้ำกับไหมพรม (หมอนัท 2026-12-25)
  check_mark_button: 'direct_hit', // ติ๊กถูก → เปลี่ยนเป็นสัตว์เลี้ยง (หมอนัท 2026-12-25)
  sushi: 'grilled_fish', // ซูชิ → ปลาย่าง (หมอนัท 2026-12-25)
  cooking: 'fork_and_knife_with_plate', // ทอดไข่ดาว → เปลี่ยนเป็นรูปจับมือ/เครือข่ายคน ในหมวดเงิน เวลา เป้าหมาย (หมอนัท 2026-12-25)
  no_mobile_phones: 'mobile_phone_off',
  star: 'sparkles',
  // หมอนัทบอกว่าน่าจะไม่ค่อยได้ใช้ (2026-12-24)
  coconut: 'beverage_box',
  coin: 'money_bag',
  lotus: 'sunflower',
};

/** id ที่ยังใช้ได้: id เดิม หรือตัวแทนของไอคอนที่เอาออกไปแล้ว */
export function resolveHabitIcon(id: unknown): string | null {
  if (typeof id !== 'string') return null;
  if (BY_ID.has(id)) return id;
  return RETIRED[id] ?? null;
}

export const isHabitIcon = (id: unknown): id is string => typeof id === 'string' && BY_ID.has(id);
export const habitIconLabel = (id: string) => BY_ID.get(id)?.label ?? '';

/** คำในชื่อนิสัย → ไอคอน (เช็กตามลำดับ คำที่เจาะจงกว่าอยู่ก่อน) */
const GUESS: [RegExp, string][] = [
  // สัตว์เลี้ยงก่อน (พาหมาเดิน = หมา ไม่ใช่เดิน); หมา(?!ย|ก) กันคำว่า เป้าหมาย/หมาก
  [/หมา(?!ย|ก)|สุนัข|\bdogs?\b|puppy/i, 'dog'],
  [/แมว|\bcats?\b|kitten/i, 'cat'],
  [/แฮมสเตอร์|hamster/i, 'hamster'],
  [/เต่า|turtle|tortoise/i, 'turtle'],
  // เป็ด ไก่ ควาย วัว ม้า งู: เดาเฉพาะตอนเลี้ยง/ดูแล (ไม่ใช่อาหาร เช่น อกไก่ เนื้อวัว)
  [/(เลี้ยง|ให้อาหาร|อาบน้ำ|เล่นกับ|ดูแล)(เจ้า)?\s*เป็ด/, 'duck'],
  [/(เลี้ยง|ให้อาหาร|อาบน้ำ|เล่นกับ|ดูแล)(เจ้า)?\s*ไก่|เก็บไข่ไก่/, 'chicken'],
  [/(เลี้ยง|ให้อาหาร|อาบน้ำ|เล่นกับ|ดูแล)(เจ้า)?\s*ควาย/, 'water_buffalo'],
  [/(เลี้ยง|ให้อาหาร|อาบน้ำ|เล่นกับ|ดูแล)(เจ้า)?\s*วัว|รีดนม/, 'cow'],
  [/ขี่ม้า|(เลี้ยง|ให้อาหาร|อาบน้ำ|แปรงขน|ดูแล)(เจ้า)?\s*ม้า|horse ?rid/i, 'horse'],
  [/(เลี้ยง|ให้อาหาร|ดูแล)(เจ้า)?\s*งู/, 'snake'],
  [/เลี้ยงปลา|ตู้ปลา|ให้อาหารปลา|aquarium|fish ?tank/i, 'tropical_fish'],
  [/เลี้ยงนก|ให้อาหารนก|ดูนก|นกแก้ว|\bbirds?\b/i, 'bird'],
  [/กระต่าย|rabbit|bunny/i, 'rabbit'],
  [/สัตว์เลี้ยง|ให้อาหารสัตว์|\bpets?\b/i, 'paw_prints'],
  // เนื้อสัตว์ (กินดี) มาหลังสัตว์เลี้ยง: เลี้ยงปลา = ปลาตู้, กินปลา = ปลา
  [/อกไก่|เนื้อไก่|น่องไก่|ไก่ต้ม|ไก่ย่าง|ไก่อบ|โปรตีน|chicken|protein/i, 'poultry_leg'],
  [/เนื้อแดง|เนื้อวัว|เนื้อหมู|เนื้อสัตว์|หมู|สเต็ก|steak|beef|pork|meat/i, 'cut_of_meat'],
  [/กุ้ง|อาหารทะเล|ซีฟู้ด|seafood|shrimp/i, 'fried_shrimp'],
  [/ปลา|ซูชิ|sushi|\bfish\b|salmon/i, 'grilled_fish'],
  [/ข้าวแกง|ราดแกง|แกงเขียว|แกงแดง|แกงเผ็ด|แกงกะทิ|พะแนง|มัสมั่น|curry/i, 'thai_curry_rice'],
  // เดินทาง เดินป่า ต้องมาก่อนคำว่า เดิน
  [/เดินป่า|hik(e|ing)/i, 'hiking_boot'],
  [/จัดกระเป๋า|เดินทาง|trip/i, 'luggage'],
  [/ยกน้ำหนัก|ยกเวท|ดัมเบล|ออกกำลัง|วิดพื้น|สควอท|แพลงก์|เวทเทรนนิ่ง|workout|exercise|gym/i, 'person_lifting_weights'],
  [/น้ำหนัก/, 'flexed_biceps'],
  [/รายรับ|รายจ่าย|ค่าใช้จ่าย|บัญชีครัวเรือน|expense/i, 'receipt'],
  [/ไดอารี่|ไดอารี|บันทึก|จด|เขียน|journal|diary|write/i, 'notebook'],
  [/ดูหนัง(?!สือ)|ภาพยนตร์|ซีรีส์|movie|film/i, 'clapper_board'],
  [/หมากรุก|หมากล้อม|บอร์ดเกม|chess|board ?game/i, 'chess_pawn'],
  [/เกม|game/i, 'video_game'],
  [/งานช่าง|งานไม้|ซ่อมของ|diy/i, 'hammer_and_wrench'],
  [/อ่านข่าว|หนังสือพิมพ์|news/i, 'newspaper'],
  [/อ่าน|หนังสือ|read|book/i, 'books'],
  [/ขอบคุณ|กตัญญู|grateful|gratitude/i, 'red_heart'],
  [/ว่ายน้ำ|swim/i, 'person_swimming'],
  [/แช่น้ำ|อ่างอาบน้ำ|bath/i, 'bathtub'],
  [/อาบน้ำ|ล้างหน้า|shower/i, 'shower'],
  [/ล้างมือ|สบู่|soap/i, 'soap'],
  [/บุหรี่|smok/i, 'no_smoking'],
  [/ตรวจสุขภาพ|วัดความดัน|หาหมอ|check-?up/i, 'stethoscope'],
  [/รดน้ำ|ต้นไม้|ปลูก|plant/i, 'potted_plant'],
  [/แปรงฟัน|ไหมขัดฟัน|floss|brush teeth/i, 'toothbrush'],
  [/กินยา|ทานยา|ยาตามเวลา|วิตามิน|vitamin|medicine/i, 'pill'],
  [/หวาน|น้ำอัดลม|ชานม|sugar|soda/i, 'cup_with_straw'],
  [/มะนาว|lemon/i, 'lemon'],
  [/มะพร้าว|น้ำผลไม้|น้ำส้ม|coconut|juice/i, 'beverage_box'],
  [/ดื่มน้ำ|จิบน้ำ|น้ำเปล่า|water/i, 'droplet'],
  [/เดิน|ก้าว|walk|steps/i, 'person_walking'],
  [/วิ่ง|run|jog/i, 'person_running'],
  [/ยืด|stretch/i, 'person_cartwheeling'],
  [/เต้น|แอโรบิก|dance/i, 'woman_dancing'],
  [/ปีนเขา|climb/i, 'person_climbing'],
  [/ฟุตบอล|football|soccer/i, 'soccer_ball'],
  [/แบด|badminton/i, 'badminton'],
  [/ปิงปอง|เทเบิลเทนนิส|ping ?pong/i, 'ping_pong'],
  [/นวด|massage/i, 'person_getting_massage'],
  [/โยคะ|สมาธิ|ภาวนา|ธรรม|yoga|meditat/i, 'person_in_lotus_position'],
  [/ไปวัด|เข้าวัด|ใส่บาตร|ทำบุญ|temple/i, 'hindu_temple'],
  [/สวดมนต์|ไหว้พระ|pray/i, 'folded_hands'],
  [/หายใจ|breath/i, 'wind_face'],
  [/ปล่อยวาง|ผ่อนคลาย|relax/i, 'leaf_fluttering_in_wind'],
  [/สายตา|พักตา|หยอดตา|ล้างตา|eye/i, 'eyes'],
  [/ขับถ่าย|เข้าห้องน้ำ|ท้องผูก|ชักโครก|toilet/i, 'toilet'],
  [/เทนนิส|tennis/i, 'badminton'],
  [/มวย|boxing/i, 'boxing_glove'],
  [/บาส|basketball/i, 'basketball'],
  [/ร้องเพลง|คาราโอเกะ|sing/i, 'microphone'],
  [/จุดเทียน|candle/i, 'candle'],
  [/ปั่น|จักรยาน|bike|cycl/i, 'bicycle'],
  [/ขับรถ|รถยนต์|ล้างรถ|เข้าอู่|เติมน้ำมัน|^รถ|\sรถ|\bcar\b|\bdriv/i, 'automobile'],
  [/ซักผ้า|ตากผ้า|พับผ้า|รีดผ้า|laundry/i, 'basket'],
  [/ล้างจาน|dish/i, 'sponge'],
  [/ถูบ้าน|ถูพื้น|mop/i, 'bucket'],
  [/กวาด|เก็บห้อง|จัดห้อง|sweep/i, 'broom'],
  [/ทำความสะอาด|clean/i, 'bubbles'],
  [/มือถือ|โทรศัพท์|หน้าจอ|โซเชียล|phone|screen/i, 'mobile_phone_off'],
  [/ตื่น|รับแดด|wake/i, 'sunrise'],
  [/นอน|หลับ|sleep|bed/i, 'bed'],
  [/ชงชา|teapot/i, 'teapot'],
  [/กาแฟ|coffee|ชา(?!ว|ย|ร์|ม|ติ|นา)|tea/i, 'teacup_without_handle'],
  [/สมุนไพร|herb/i, 'herb'],
  [/ทำอาหาร|ทำกับข้าว|cook/i, 'fork_and_knife_with_plate'],
  [/มะเขือ|eggplant/i, 'eggplant'],
  [/ผัก|สลัด|veg|salad/i, 'green_salad'],
  [/ธัญพืช|ข้าวกล้อง|โฮลเกรน|ซีเรียล|ข้าวโอ๊ต|ข้าวไรซ์เบอร์รี่|grain|cereal|oat/i, 'sheaf_of_rice'],
  [/แครอท|carrot/i, 'carrot'],
  [/บรอกโคลี|broccoli/i, 'broccoli'],
  [/ไข่|egg/i, 'egg'],
  [/อะโวคาโด|avocado/i, 'avocado'],
  [/ขนมปัง|bread/i, 'bread'],
  [/แกง|ซุป|soup/i, 'steaming_bowl'],
  [/ผลไม้|กล้วย|มะม่วง|แตงโม|fruit|banana|mango|watermelon/i, 'red_apple'],
  [/ห่อข้าว|กล่องข้าว|bento/i, 'bento_box'],
  [/กิน|ทาน|มื้อ|อาหาร|ข้าว|eat|meal/i, 'steaming_bowl'],
  [/น้ำ/, 'droplet'],
  [/ผิว|ครีม|โลชั่น|สกินแคร์|skin/i, 'lotion_bottle'],
  [/ยิ้ม|smile/i, 'smiling_face_with_smiling_eyes'],
  [/กอด|hug/i, 'hugging_face'],
  [/รักกัน|บอกรัก|ใส่ใจคนรอบข้าง/i, 'heart_hands'],
  [/เล่นกับลูก|ของเล่น/i, 'teddy_bear'],
  [/ครอบครัว|พ่อแม่|ลูก|family/i, 'house_with_garden'],
  [/ของขวัญ|gift/i, 'wrapped_gift'],
  [/ขยะ|รีไซเคิล|recycl/i, 'recycling_symbol'],
  [/สมอง|brain/i, 'brain'],
  [/ลงทุน|หุ้น|invest/i, 'chart_increasing'],
  [/ออม|เงิน|money|sav(e|ing)/i, 'money_bag'],
  [/จ่ายตลาด|ซื้อของ|grocer/i, 'shopping_cart'],
  [/ทะเล|ชายหาด|beach/i, 'beach_with_umbrella'],
  [/กีตาร์|guitar/i, 'guitar'],
  [/พอดแคสต์|ฟังเพลง|podcast/i, 'headphone'],
  [/เพลง|ดนตรี|เปียโน|music/i, 'musical_note'],
  [/ถ่ายรูป|ถ่ายภาพ|photo/i, 'camera'],
  [/ถัก|ไหมพรม|เย็บ|ปักผ้า|ปักลาย|knit|crochet|sew|embroider/i, 'yarn'],
  [/ปั้น|เซรามิก|ceramic|pottery/i, 'amphora'],
  [/ทำสวน|garden/i, 'potted_plant'],
  [/วาด|ระบาย|ศิลปะ|draw|paint/i, 'artist_palette'],
  [/เครือข่าย|คอนเนกชัน|คอนเน็กชัน|connection|network/i, 'busts_in_silhouette'],
  [/ทักเพื่อน|นัดเพื่อน|เจอเพื่อน|ลูกค้า|พันธมิตร|handshake|partner/i, 'handshake'],
  [/โทรหา|คุยกับ|call/i, 'telephone_receiver'],
  [/ภาษา|ศัพท์|language|english|vocab/i, 'input_latin_letters'],
  [/คิดเลข|คณิต|math/i, 'abacus'],
  [/วิทยาศาสตร์|science/i, 'microscope'],
  [/เครื่องบิน|ต่างประเทศ|flight/i, 'airplane'],
  [/ภูเขา|ดอย|mountain/i, 'mountain'],
  [/แคมป์|camp/i, 'camping'],
  [/เที่ยว|travel/i, 'globe_showing_asia_australia'],
  [/เรียน|ไอเดีย|learn|study/i, 'graduation_cap'],
  [/เป้าหมาย|goal/i, 'direct_hit'],
];

export function guessHabitIcon(name: string): string {
  const n = (name ?? '').trim();
  if (!n) return DEFAULT_HABIT_ICON;
  for (const [re, id] of GUESS) if (re.test(n)) return id;
  return DEFAULT_HABIT_ICON;
}

/** ไอคอนที่จะแสดง: ที่เลือกไว้ หรือเดาจากชื่อ */
export function habitIconOf(habit: { name: string; icon?: string }): string {
  return resolveHabitIcon(habit.icon) ?? guessHabitIcon(habit.name);
}
