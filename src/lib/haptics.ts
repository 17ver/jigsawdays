/**
 * สั่นสั้น ๆ ตอนได้ชิ้นจิ๊กซอว์ (Android เท่านั้น; iPhone ไม่เปิดให้เว็บสั่น จึงเงียบไปเอง)
 * ไม่สั่นถ้าผู้ใช้ตั้งลดการเคลื่อนไหวไว้
 */
export function tapHaptic(ms = 12): void {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate(ms);
  } catch {
    // บางเบราว์เซอร์ห้ามสั่นถ้ายังไม่เคยแตะหน้า: ไม่เป็นไร
  }
}
