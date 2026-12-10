# Jigsawdays

<img src="public/logo-horizontal.png" alt="Jigsawdays" width="360">

แอปบันทึกนิสัย (Atomic Habits) + ไดอารี่สั้น ๆ แบบ PWA เก็บข้อมูลในเครื่องผู้ใช้เท่านั้น ไม่ต้องล็อกอิน
รายละเอียดสเปกอยู่ที่ [CLAUDE.md](CLAUDE.md)

## เปิดใช้งานออนไลน์

https://jigsawdays.com (ระหว่างรอโดเมน: https://17ver.github.io/jigsawdays/)

deploy อัตโนมัติด้วย GitHub Actions ทุกครั้งที่ merge เข้า `main` (ไฟล์ `.github/workflows/deploy.yml`)
ครั้งแรกต้องตั้ง Settings → Pages → Source เป็น **GitHub Actions**

### ผูกโดเมน jigsawdays.com (จดที่ Cloudflare)

1. Cloudflare → DNS → Records: เพิ่ม A record ของ `@` 4 ตัว → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` และ CNAME ของ `www` → `17ver.github.io` ทุกตัวตั้ง Proxy status เป็น **DNS only** (เมฆสีเทา)
2. GitHub → Settings → Pages → Custom domain ใส่ `jigsawdays.com` กด Save รอให้ตรวจ DNS ผ่าน แล้วติ๊ก **Enforce HTTPS**
3. ไม่ต้องแก้โค้ด และไม่ต้องมีไฟล์ CNAME (deploy ด้วย Actions; build ใช้ path แบบ relative)

หมายเหตุ: ข้อมูลในเครื่องผูกกับโดเมน คนที่เคยใช้ผ่านลิงก์ github.io ต้องสำรองไฟล์แล้วกู้คืนที่โดเมนใหม่

## รันในเครื่อง

ต้องมี Node.js 20 ขึ้นไป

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
ตอนลองแบบนี้ปุ่มแชร์จะดาวน์โหลดไฟล์แทน ฟีเจอร์ครบจะใช้ได้เมื่อ deploy บน HTTPS (GitHub Pages / Vercel / Netlify)
แล้วกด "แชร์ → เพิ่มไปยังหน้าจอโฮม" ใน Safari
