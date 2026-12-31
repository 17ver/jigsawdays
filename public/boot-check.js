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
    // ขอไฟล์แอปจากเว็บใหม่ก่อน เผื่อเบราว์เซอร์จำไฟล์เสียไว้ แล้วค่อยโหลดหน้าใหม่
    var again = function () { location.reload(); };
    setTimeout(again, 5000);
    Promise.all(
      [].map.call(document.querySelectorAll('script[src*="/assets/"]'), function (s) {
        return fetch(s.src, { cache: 'reload' });
      }),
    ).then(again, again);
  }, 8000);
})();
