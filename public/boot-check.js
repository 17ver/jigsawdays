// ตัวเฝ้าตอนเปิดแอป (หมอนัท 2026-12-17): ถ้าผ่านไป 8 วินาทีแล้วแอปยังไม่ขึ้น (เช่น ไฟล์รุ่นเก่าหายไปหลังอัปเดต)
// โหลดหน้าใหม่ให้เองหนึ่งครั้ง ไม่แตะข้อมูลในเครื่อง — ไฟล์นี้ไม่มี hash ในชื่อ จึงมีอยู่เสมอทุกรุ่น
(function () {
  setTimeout(function () {
    if (window.__jdBooted) return;
    try {
      var at = Number(sessionStorage.getItem('jd-recover-at') || 0);
      if (at && Date.now() - at < 30000) return;
      sessionStorage.setItem('jd-recover-at', String(Date.now()));
    } catch (e) {
      return;
    }
    location.reload();
  }, 8000);
})();
