# Jigsawdays

<img src="public/logo-horizontal.png" alt="Jigsawdays" width="360">

แอปบันทึกนิสัย (Atomic Habits) + ไดอารี่สั้น ๆ แบบ PWA เก็บข้อมูลในเครื่องผู้ใช้เท่านั้น ไม่ต้องล็อกอิน
รายละเอียดสเปกอยู่ที่ [CLAUDE.md](CLAUDE.md)

## เปิดใช้งานออนไลน์

https://jigsawdays.com

Hosting: Cloudflare Pages (ย้าย 2026-12-30) เชื่อม GitHub repo นี้โดยตรง ทุกครั้งที่ push/merge เข้า `main` Cloudflare จะรัน `npm test && npm run build` แล้วเผยแพร่ `dist/` หากสำเร็จ (Node.js 22)

- เว็บไซต์ทดสอบ deployment: https://jigsawdays.pages.dev (ข้อมูลในเครื่องแยกจากเว็บจริง)
- โดเมนหลัก: `jigsawdays.com` และ `www.jigsawdays.com` → Cloudflare Pages; www redirect ไปโดเมนหลัก
- GitHub Actions `.github/workflows/deploy.yml` ใช้ตรวจ CI เท่านั้น; workflow สำรองฐานข้อมูลเดิมยังคงอยู่
- ดูรายละเอียดและวิธีย้อนกลับที่ [docs/hosting-migration.md](docs/hosting-migration.md)

หมายเหตุ: ข้อมูลในเครื่องผูกกับ origin; ให้ใช้งานผ่าน https://jigsawdays.com เสมอ ไม่ต้องย้ายข้อมูลเพียงเพราะเปลี่ยน Hosting

## รันในเครื่อง

แนะนำ Node.js 22 (เหมือนระบบ Build)

```bash
npm install
npm run dev        # เปิด http://localhost:5173
npm test           # เทสต์กฎการนับ + สำรอง/กู้คืน
npm run build      # สร้างไฟล์สำหรับ deploy ใน dist/
npm run preview    # ลองรันไฟล์ที่ build แล้ว
```

## ลองบน iPhone (Wi-Fi เดียวกับคอม)

```bash
npm run dev -- --host
```

จากนั้นเปิด Safari บน iPhone ไปที่ URL `Network:` ที่ขึ้นใน terminal เช่น `http://192.168.1.20:5173`

ข้อจำกัดตอนลองผ่าน http บน LAN: Service Worker (ใช้ offline/ติดตั้งแบบแอป) และการแชร์ไฟล์ทำงานเฉพาะบน HTTPS
ตอนลองแบบนี้ปุ่มแชร์จะดาวน์โหลดไฟล์แทน ฟีเจอร์ครบจะใช้ได้เมื่อ deploy บน HTTPS (Cloudflare Pages)
แล้วกด "แชร์ → เพิ่มไปยังหน้าจอโฮม" ใน Safari
