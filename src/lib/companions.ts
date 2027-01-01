// Staging-only companion UI; a friend rotates with the app's Bangkok calendar date.
export const COMPANIONS = [
  { id: 'jig', name: 'จิ๊ก', greeting: 'ลองดูสักนิดไหม', celebrate: 'เย้ ได้ต่ออีกหนึ่งชิ้นแล้ว' },
  { id: 'nim', name: 'นิ่ม', greeting: 'ไม่ต้องรีบ ค่อย ๆ ไปนะ', celebrate: 'ขอบคุณที่ให้เวลากับตัวเอง' },
  { id: 'za', name: 'ซ่า', greeting: 'เริ่มแค่นิดเดียวก็ได้!', celebrate: 'ก้าวเล็กก็เป็นก้าว!' },
  { id: 'it', name: 'อิฐ', greeting: 'ทีละชิ้น เดี๋ยวก็เต็ม', celebrate: 'อีกชิ้นเข้าที่แล้ว' },
  { id: 'zen', name: 'เซน', greeting: 'กลับมาอยู่กับตัวเองก่อน', celebrate: 'ลองรับรู้ว่าก้าวนี้เกิดขึ้นแล้ว' },
] as const;
export type Companion = typeof COMPANIONS[number];
export type CompanionPose = 'greet' | 'celebrate';
export function companionForDay(day: string): Companion {
  const epoch = Date.parse(day + 'T00:00:00Z');
  if (!Number.isFinite(epoch)) return COMPANIONS[0];
  const i = Math.floor(epoch / 86_400_000);
  return COMPANIONS[((i % COMPANIONS.length) + COMPANIONS.length) % COMPANIONS.length];
}
export const companionAsset = (friend: Companion, pose: CompanionPose) => './characters/' + friend.id + '-' + pose + '.webp';
