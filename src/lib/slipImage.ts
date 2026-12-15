// ย่อภาพสลิปก่อนส่ง (ภาพจากกล้องบางรุ่นใหญ่หลาย MB) ให้ไม่เกิน ~1600px ยังอ่าน QR ได้ชัด
const MAX_SIDE = 1600;
const KEEP_UNDER = 1_500_000;

export async function prepareSlip(file: File): Promise<Blob> {
  if (file.size <= KEEP_UNDER && /^image\/(jpeg|png)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
    return blob ?? file;
  } catch {
    return file; // เบราว์เซอร์อ่านภาพไม่ได้ (เช่น HEIC) ส่งไฟล์เดิมไปให้ตรวจ
  }
}
