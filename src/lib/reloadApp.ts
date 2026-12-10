/**
 * โหลดแอปรุ่นล่าสุด: ล้างเฉพาะไฟล์ของแอปที่เก็บไว้ (Cache Storage + service worker)
 * ไม่แตะ IndexedDB จึงไม่ลบนิสัย บันทึก หรือไดอารี่
 */
export async function reloadLatestApp(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } finally {
    const url = new URL(window.location.href);
    url.searchParams.set('v', String(Date.now()));
    url.hash = '';
    window.location.replace(url.toString());
  }
}
