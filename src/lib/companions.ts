import { APP_TIME_ZONE } from './dates';

// Staging-only companion UI; a friend rotates with the app's Bangkok calendar date.
export const COMPANIONS = [
  { id: 'jig', name: 'จิ๊ก' },
  { id: 'nim', name: 'นิ่ม' },
  { id: 'za', name: 'ซ่า' },
  { id: 'it', name: 'อิฐ' },
  { id: 'zen', name: 'เซน' },
] as const;
export type Companion = typeof COMPANIONS[number];
export const COMPANION_PREF = 'jigsawdays.companion-visible';
export function companionVisible(store?: Pick<Storage, 'getItem'>): boolean {
  try { return (store ?? localStorage).getItem(COMPANION_PREF) !== '0'; } catch { return true; }
}
export const COMPANION_LINES = {
  jig: {
    greet: [
      'เอ๊ะ วันนี้เริ่มจากข้อไหนดี',
      'มาพอดีเลย กำลังคิดอยู่ว่าจะต่อชิ้นไหนก่อน',
      'มีไอเดียอยู่สิบเจ็ดอย่าง แต่เอาทีละอย่างก่อนก็ได้',
      'ถ้าลองเริ่มจากข้อที่ง่ายสุดล่ะ',
      'วันนี้ภาพจะออกมาเป็นยังไงนะ อยากรู้แล้ว',
    ],
    done: [
      'อุ๊ย ได้อีกชิ้นแล้ว',
      'ชิ้นนี้เอง ที่หาอยู่',
      'เมื่อกี้ทำยังไงนะ ขอจดไว้หน่อย',
      'เข้าล็อกพอดีเลย เห็นไหม',
      'เดี๋ยวนะ เสร็จตอนไหนเนี่ย',
    ],
    light: [
      'ทำแบบเบา ๆ ก็ได้หนึ่งชิ้นเหมือนกัน รู้ยัง',
      'เอ๊ะ แบบเบา ๆ ก็สนุกดีนี่',
      'ใครคิดแบบเบา ๆ เนี่ย ฉลาดดี',
      'เบาขนาดนี้ ปลิวได้เลยไหมเนี่ย',
      'ย่อส่วนแล้วก็ยังต่อได้ น่าสนใจแฮะ',
    ],
    missed: [
      'เราก็มีไอเดียที่จดไว้แล้วยังไม่ได้ทำ เต็มเล่มเลย',
      'หรือว่ามีข้อไหนใหญ่ไปนิด ลองย่อดูไหม',
      'ภาพโปร่ง ๆ แบบนี้ ลมเข้าดีเหมือนกันนะ',
      'ถ้าลองเปลี่ยนเวลาทำล่ะ อาจจะเข้ากว่า',
      'ช่วงนี้เรื่องเยอะเหรอ ไว้มาต่อกันใหม่ก็ได้',
    ],
    allDone: [
      'ครบแล้ว! ขอดูภาพใกล้ ๆ หน่อยได้ไหม',
      'เอ๊ะ หมดแล้วเหรอ กำลังสนุกเลย',
      'ที่แท้ภาพวันนี้เป็นแบบนี้นี่เอง',
      'ครบทุกชิ้นแล้ว งั้นชิ้นที่เราถืออยู่นี่ของใครล่ะ',
      'ต่อครบแล้ว เอาไปใส่กรอบได้ไหมเนี่ย',
    ],
    rest: [
      'หัวแล่นมาทั้งวันแล้ว จอดพักแป๊บไหม',
      'ไอเดียดี ๆ ชอบมาตอนอาบน้ำ ไปอาบน้ำกันไหม',
      'ลองไม่ทำอะไรเลยสักห้านาทีไหม เรายังไม่เคยทำได้เลย',
      'เหลือไอเดียไว้คิดพรุ่งนี้บ้างดีไหม',
      'ถ้าพักตอนนี้จะเกิดอะไรขึ้นนะ ลองดูไหม',
    ],
    diary: [
      'ถ้าวันนี้เป็นหนัง จะตั้งชื่อเรื่องว่าอะไรดี',
      'วันนี้มีอะไรน่าสนใจบ้าง',
      'ถ้าเก็บไว้ได้เรื่องเดียวจากวันนี้ จะเก็บเรื่องไหน',
      'วันนี้มีเรื่องอะไรอยากเล่าบ้าง',
      'มีเรื่องไหนที่ยังคิดค้างอยู่ไหม',
    ],
  },
  nim: {
    greet: [
      'นั่งก่อนนะ ยังไม่ต้องรีบทำอะไร',
      'วันนี้เป็นยังไงบ้าง ไหวอยู่ไหม',
      'ดีใจที่แวะมานะ',
      'จิบน้ำก่อนไหม แล้วค่อยเริ่มกัน',
      'วันนี้เอาเท่าที่ไหวเนอะ',
    ],
    done: [
      'ชิ้นนี้ชื่นใจจังเนอะ',
      'ทำไปแล้วนะ สบายใจขึ้นไหม',
      'อันนี้ทำให้ตัวเองล้วน ๆ เลยเนอะ',
      'ได้มีเวลาเป็นของตัวเองบ้างแล้วนะ',
      'ค่อย ๆ ทำจนเสร็จเลยเนอะ',
    ],
    light: [
      'ทำแบบเบา ๆ ก็นับนะ นับเต็ม ๆ เลย',
      'วันนี้มีแรงเท่านี้ ก็ใช้เท่านี้เนอะ',
      'น้ำครึ่งแก้วก็ชื่นใจได้นะ',
      'แวะมาทำนิดนึง ก็ดีใจแล้วนะ',
      'วันนี้ขอเบา ๆ ก็ได้เนอะ ไม่ต้องฝืน',
    ],
    missed: [
      'ไม่ได้ทำก็ไม่เป็นไร กินข้าวหรือยัง',
      'วันแบบนี้ใครก็มีนะ',
      'เหนื่อยก็พักนะ ชิ้นอื่นยังอยู่ครบ',
      'ช่วงนี้หนักไหม ค่อย ๆ นะ',
      'ไว้มีแรงแล้วค่อยมาต่อกันเนอะ',
    ],
    allDone: [
      'ครบแล้วเนอะ มานั่งดูภาพด้วยกันหน่อย',
      'วันนี้ดูแลตัวเองครบเลย ปลื้มแทนเลยนะ',
      'ครบทุกชิ้นแล้ว ไปหาอะไรอร่อย ๆ ดื่มกันเนอะ',
      'ภาพเต็มแล้วนะ ที่เหลือของวันนี้ตามสบายเลย',
      'เห็นภาพเต็มแบบนี้ ยิ้มตามเลยนะ',
    ],
    rest: [
      'เอนหลังสักหน่อยไหม หมอนว่างอยู่นะ',
      'ไหล่ตึงอยู่หรือเปล่า คลายหน่อยนะ',
      'วางเรื่องหนัก ๆ ไว้ข้าง ๆ ก่อนก็ได้เนอะ',
      'ชงอะไรอุ่น ๆ สักแก้ว แล้วนั่งเฉย ๆ กันเนอะ',
      'พักก่อนนะ ไม่มีใครเร่งหรอก',
    ],
    diary: [
      'วันนี้ใจเป็นยังไงบ้าง เล่าให้ไดอารี่ฟังได้นะ',
      'ถ้าวันนี้ไม่ค่อยดี จะบ่นใส่หน้านี้ก็ได้นะ',
      'วันนี้มีเรื่องไหนทำให้ยิ้มได้บ้างไหม',
      'เขียนสั้น ๆ ก็พอนะ เอาเท่าที่อยากเล่า',
      'เรื่องที่ยังไม่ได้เล่าให้ใครฟัง เขียนไว้ตรงนี้ก็ได้นะ',
    ],
  },
  za: {
    greet: [
      'มาแล้ว! ข้อแรกเลยไหม',
      'วอร์มรอตั้งนานแล้วเนี่ย!',
      'ผ้าขนหนูพร้อม รองเท้าพร้อม ลุย!',
      'ปะ ลุกมาทำข้อนึงก่อน!',
      'ข้อไหนอยู่ใกล้มือ เอาข้อนั้นก่อนเลย!',
    ],
    done: [
      'ได้อีกหนึ่ง! มันต้องแบบนี้',
      'ปัง! ลงล็อก',
      'เครื่องติดแล้ว!',
      'ไฮไฟว์หน่อย!',
      'โห แรงดีไม่มีตก!',
    ],
    light: [
      'ยังไม่ทันเหงื่อออกเลย ได้ชิ้นนึงแล้ว!',
      'เบา ๆ แต่ลงสนามแล้วนะ!',
      'ไม่ต้องวิ่ง เดินก็ถึง!',
      'เบา ๆ ก็เอา ใจมันได้!',
      'ออกแรงนิดเดียว ได้ชิ้นเต็ม คุ้ม!',
    ],
    missed: [
      'ซ่าก็มีวันแบตหมดเหมือนกัน!',
      'พักยกก่อน เดี๋ยวค่อยลุยต่อ!',
      'หมดแรงก็นั่งก่อน ที่ข้าง ๆ ว่าง!',
      'พร้อมเมื่อไหร่ เริ่มแบบเบา ๆ พอ!',
      'เกมยังอีกยาว ไม่ต้องรีบลงสนาม!',
    ],
    allDone: [
      'ครบ! โบกผ้าขนหนูแล้วเนี่ย!',
      'เต็มภาพ! ขอวิ่งรอบบ้านหนึ่งรอบ!',
      'หมดทุกข้อ เอาเรื่องนะเรา!',
      'ครบแล้ว! ใครก็ได้เปิดเพลงที!',
      'จบสวย! เหงื่อยังไม่แห้งเลย!',
    ],
    rest: [
      'แข่งกันนอนไหม ใครหลับก่อนชนะ!',
      'พอก่อน! ขนาดซ่ายังต้องนั่งเลย',
      'เครื่องร้อนแล้ว ดับเครื่องพักแป๊บ!',
      'จะพักทั้งที พักให้สุดไปเลย!',
      'ยืดแขนยืดขาหน่อย แล้วนั่งยาว!',
    ],
    diary: [
      'วันนี้ผ่านอะไรมาได้บ้างเนี่ย',
      'เรื่องเดียวก็ได้ อยากฟัง!',
      'วันนี้มีอะไรทำให้หงุดหงิดบ้างไหม',
      'วันนี้มีเรื่องไหนที่ภูมิใจบ้าง',
      'คิดอะไรอยู่ใส่มาเลย ไม่ต้องเกลา!',
    ],
  },
  it: {
    greet: [
      'พร้อมแล้ว ยืนรอตรงนี้ตั้งแต่เมื่อวาน',
      'ตรวจรายการให้แล้ว เหลือแค่ลงมือ',
      'ตรงเวลาดี ถึงจะไม่ได้นัดไว้',
      'ยังไม่มีอะไรด่วน ทีละข้อพอ',
      'แผนวันนี้มีแค่นี้ เริ่มข้อไหนก่อนก็ได้',
    ],
    done: [
      'เรียบร้อยหนึ่งข้อ ขีดออกได้',
      'เข้าที่ ไม่โยก',
      'บันทึกแล้ว มีหลักฐาน',
      'ผ่าน ไม่มีข้อแก้ไข',
      'อีกหนึ่งชิ้น แน่นขึ้นอีกหน่อย',
    ],
    light: [
      'แผนสำรองก็คือแผน',
      'ทำแบบเบา ได้หนึ่งชิ้น บัญชีถูกต้อง',
      'วัดดูแล้ว ชิ้นนี้ไม่ได้เล็กกว่าชิ้นอื่น',
      'ปรับหน้างาน ถือว่าปกติ',
      'ใช้แรงน้อยลง งานยังส่งครบ',
    ],
    missed: [
      'รับทราบ ไม่มีการหักคะแนน',
      'แผนเผื่อวันแบบนี้ไว้อยู่แล้ว',
      'เว้นไปบ้าง โครงยังอยู่ดี',
      'ไม่ต้องทำชดเชย กลับมาทำต่อตามปกติพอ',
      'ข้อไหนหนักไป ลดขนาดได้ ไม่ต้องขออนุมัติ',
    ],
    allDone: [
      'ดีใจมาก ดูจากหน้าอาจไม่ออก',
      'ครบตามรายการ ปิดงานได้',
      'ตรวจนับสองรอบ ครบจริง',
      'ติ๊กครบทุกช่อง เห็นแล้วสบายตา',
      'งานวันนี้จบ ไม่มีวาระอื่น',
    ],
    rest: [
      'รายการถัดไป นั่งเฉย ๆ สิบนาที',
      'ปูนยังต้องรอแห้ง คนก็พักได้',
      'ปิดสมุดได้ รายการมันเดินหนีไม่เป็น',
      'ง่วงแล้วก็เลิกประชุม แยกย้ายไปนอน',
      'ช่วงพักอยู่ในแผนตั้งแต่แรก',
    ],
    diary: [
      'วันนี้มีอะไรที่อยากจดไว้บ้าง',
      'จดไว้สั้น ๆ เผื่อวันหลังกลับมาอ่านแล้วขำ',
      'วันนี้อะไรเวิร์ก อะไรไม่เวิร์ก จดไว้ใช้ต่อ',
      'พรุ่งนี้อยากลองปรับอะไรสักอย่างไหม',
      'วันนี้ได้เรียนรู้อะไรบ้าง',
    ],
  },
  zen: {
    greet: [
      'หายใจสักรอบก่อน แล้วค่อยเริ่ม',
      'วันนี้ใจมาด้วยไหม หรือยังอยู่ในที่ประชุม',
      'เช็ดแว่นแล้ว เห็นวันนี้ชัดขึ้นหน่อย',
      'ตอนนี้รู้สึกยังไงอยู่ ไม่ต้องตอบก็ได้',
      'วันนี้เป็นวันแบบไหน ยังไม่ต้องรีบสรุป',
    ],
    done: [
      'อืม ชิ้นนี้พอดีของมัน',
      'เมื่อกี้ยิ้มอยู่หรือเปล่า',
      'ตอนชิ้นลงล็อก ใจเป็นยังไง',
      'เสร็จแล้ว ยังไม่ต้องรีบไปข้อถัดไป',
      'ยิ้มให้ตัวเองสักหน่อยนะ',
    ],
    light: [
      'ทำน้อยลง แล้วก็ไม่มีอะไรพังด้วย',
      'เบามาก แว่นไม่ขยับเลยสักนิด',
      'รู้ว่าวันนี้ไหวแค่ไหน อันนี้ไม่ง่ายเลย',
      'เมื่อกี้ไม่ได้ฝืนใช่ไหม ดีแล้ว',
      'เบาหน่อย แต่ใจก็มาด้วย',
    ],
    missed: [
      'ไม่ได้ทำ ก็แค่ไม่ได้ทำ ยังไม่ต้องแปลว่าอะไร',
      'รู้สึกอะไรอยู่ ก็ให้มันนั่งด้วยกันก่อน เดี๋ยวมันก็ไปเอง',
      'ใบไม้ยังร่วงไม่ตรงเวลาเลย',
      'คงมีเรื่องอื่นเข้ามาก่อน เป็นแบบนั้นได้เหมือนกัน',
      'ที่ตรงนี้ไม่ได้ไปไหน กลับมาตอนไหนก็ได้',
    ],
    allDone: [
      'ครบแล้ว ขอเช็ดแว่นมองอีกที',
      'ดีใจให้เต็มที่เลย เดี๋ยวเซนนั่งยิ้มเป็นเพื่อน',
      'ดูภาพนี้สักครู่ แล้วค่อยปิดจอ',
      'เต็มภาพแล้ว ใจเบาลงบ้างไหม',
      'ครบพอดี เมื่อกี้เผลอกลั้นหายใจไปนิดนึง',
    ],
    rest: [
      'หลับตาสักสามลมหายใจ เดี๋ยวค่อยลืม',
      'ความคิดยังวิ่งอยู่ก็ปล่อยมันวิ่ง เรานั่งก่อน',
      'มองไปไกล ๆ สักพัก จอนี้รอได้',
      'ตาล้าหรือยัง แว่นเซนก็เริ่มล้าแล้ว',
      'ฟังเสียงรอบตัวสักนาที ไม่ต้องตั้งใจมาก',
    ],
    diary: [
      'ตอนนี้กำลังคิดอะไรอยู่',
      'ไม่รู้จะเขียนอะไร ก็เขียนว่าไม่รู้ได้เหมือนกัน',
      'วันนี้ใจแกว่งตอนไหนบ้าง เขียนไว้เฉย ๆ ก็พอ',
      'วันนี้มีช่วงไหนที่ใจสงบบ้าง',
      'เขียนตามที่เป็น ยังไม่ต้องบอกว่าดีหรือไม่ดี',
    ],
  },
} as const;
export type CompanionSituation = keyof typeof COMPANION_LINES.jig;
export type CompanionPose = 'greet' | 'celebrate' | 'happy' | 'comfort' | 'reflect' | 'rest';
export type CompanionMessage = { friend: Companion; line: string; pose: CompanionPose };
const POSES: Record<CompanionSituation, CompanionPose> = {
  greet: 'greet', done: 'happy', light: 'happy', missed: 'comfort', allDone: 'celebrate', diary: 'reflect', rest: 'rest',
};
const mod = (n: number, m: number) => ((n % m) + m) % m;
const dayNumber = (day: string) => {
  const epoch = Date.parse(day + 'T00:00:00Z');
  return Number.isFinite(epoch) ? Math.floor(epoch / 86_400_000) : 0;
};
export function companionForDay(day: string): Companion {
  return COMPANIONS[mod(dayNumber(day), COMPANIONS.length)];
}
export const companionAsset = (friend: Companion, pose: CompanionPose) => './characters/' + friend.id + '-' + pose + '.webp';
export const companionLineIndex = (day: string) => mod(Math.floor(dayNumber(day) / COMPANIONS.length), 5);
export function companionMessage(friend: Companion, situation: CompanionSituation, index: number): CompanionMessage {
  const lines = COMPANION_LINES[friend.id][situation];
  return { friend, line: lines[mod(index, lines.length)], pose: POSES[situation] };
}
/** A quiet writing prompt for today's unsaved diary, using the day's friend. */
export function diaryCompanion(today: string, date: string, enabled: boolean, written: boolean): CompanionMessage | undefined {
  if (!enabled || today !== date || written) return undefined;
  return companionMessage(companionForDay(today), 'diary', companionLineIndex(today));
}
/** คำถามของเพื่อนในส่วน "ทบทวนอีกนิด" ใช้แทนหัวข้อของช่อง จึงต้องอ่านแล้วรู้ทันทีว่าให้เขียนอะไร */
export const DIARY_QUESTIONS: Record<Companion['id'], { blocker: string; tomorrow: string }> = {
  jig: { blocker: 'วันนี้มีอะไรมาขวางทางบ้าง', tomorrow: 'พรุ่งนี้ลองอะไรเล็ก ๆ กันดี' },
  nim: { blocker: 'วันนี้มีตรงไหนที่ยากหรือเหนื่อยบ้าง', tomorrow: 'พรุ่งนี้อยากทำอะไรเบา ๆ ให้ตัวเองบ้าง' },
  za: { blocker: 'วันนี้ตัวป่วนคืออะไร บอกมาเลย!', tomorrow: 'พรุ่งนี้เอาท่าง่าย ๆ ท่าไหนดี!' },
  it: { blocker: 'วันนี้ติดตรงไหน ขอสาเหตุสั้น ๆ', tomorrow: 'แผนพรุ่งนี้ ขอข้อเดียวที่ทำได้จริง' },
  zen: { blocker: 'วันนี้มีอะไรที่ไม่เป็นอย่างที่คิดบ้าง', tomorrow: 'พรุ่งนี้อยากเริ่มจากตรงไหนก่อน' },
};
/** เพื่อนที่ถามในส่วน "ทบทวนอีกนิด" เฉพาะไดอารี่ของวันนี้ ถามต่อได้แม้บันทึกแล้ว เพราะยังกลับมาเขียนเพิ่มได้ */
export function diaryAsker(today: string, date: string, enabled: boolean): Companion | undefined {
  return enabled && today === date ? companionForDay(today) : undefined;
}
/** gold = แถบขึ้นหัวข้อ "ได้ชิ้นทอง!" อยู่ เพื่อนต้องดีใจด้วย ไม่ปลอบใจเรื่องนิสัยอื่น */
export function bannerSituation(input: { gold: boolean; missed: boolean; evening: boolean; diaryWritten: boolean | undefined; allDone: boolean; anyDone: boolean }): CompanionSituation | undefined {
  if (input.missed && !input.gold) return 'missed';
  if (input.evening && input.diaryWritten === false) return 'diary';
  if (input.evening && input.diaryWritten === true) return 'rest';
  if (input.gold) return 'done';
  if (input.allDone) return 'allDone';
  if (!input.anyDone) return 'greet';
  return undefined;
}
export function rewardSituation(kind: 'full' | 'short', gold: boolean, allDone: boolean): CompanionSituation {
  return gold ? 'done' : allDone ? 'allDone' : kind === 'short' ? 'light' : 'done';
}
const NEXT_LINE_KEY = 'jigsawdays.companion-next-line';
type LineStore = Pick<Storage, 'getItem' | 'setItem'>;
/** ประโยคถัดไปตอนติ๊ก จำไว้ในเครื่อง เพื่อไม่พูดซ้ำหลังสลับแท็บหรือเปิดแอปใหม่ */
export function nextRewardIndex(friend: Companion, situation: CompanionSituation, day: string, store?: LineStore): number {
  const key = friend.id + ':' + situation;
  let saved: Record<string, unknown> = {};
  try {
    const raw: unknown = JSON.parse((store ?? localStorage).getItem(NEXT_LINE_KEY) ?? '{}');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) saved = raw as Record<string, unknown>;
  } catch { /* อ่านไม่ได้ = เริ่มจากประโยคของวันนั้น */ }
  const value = saved[key];
  const index = typeof value === 'number' && Number.isInteger(value) ? mod(value, 5) : companionLineIndex(day);
  try { (store ?? localStorage).setItem(NEXT_LINE_KEY, JSON.stringify({ ...saved, [key]: mod(index + 1, 5) })); } catch { /* ไม่จำก็ยังใช้ได้ */ }
  return index;
}
const hourFormat = new Intl.DateTimeFormat('en-GB', { timeZone: APP_TIME_ZONE, hour: '2-digit', hourCycle: 'h23' });
export const isCompanionEvening = (now = new Date()) => Number(hourFormat.format(now)) >= 20;
