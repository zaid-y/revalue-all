# ReValue / Interactive pitch

เปิดเว็บ: https://revalue-pitch.vercel.app — deploy บน Vercel สำเร็จ 2026-10-18 สถานะ READY มี Vercel Authentication ตามการตั้งค่าปัจจุบัน

เว็บเปิดด้วยพื้นดำและข้อความ storytelling 6 ฉากแบบเลื่อนเปลี่ยนข้อความ เสื้อ หูฟัง และหนังสือลอยตามบรรทัดที่กล่าวถึง ก่อนเฟดเข้าสู่ฉากห้องและมุมกล้อง ก่อนเข้าสู่เนื้อหาหลัก 7 บท ภาษาไทย ใช้ Blender GLB + Three.js, GSAP/ScrollTrigger และ HTML/CSS โดยไม่ต้องติดตั้งหรือ build เพิ่ม ทุกฟอนต์และไลบรารีเก็บไว้ใน `dist/`

เปิด local HTTP server จากโฟลเดอร์นี้ด้วย Python ที่ใช้งานได้:

```powershell
python -u -B -m http.server 4173 --bind 127.0.0.1 --directory dist
```

จากนั้นเปิด http://127.0.0.1:4173/ หาก Python บน PATH ใช้งานไม่ได้ ให้ใช้ path ของ Python bundled ที่ติดตั้งไว้แทนคำว่า `python` ห้ามเปิด `index.html` ผ่าน `file://` เพราะโมเดลและ ES modules ต้องใช้ HTTP

ตรวจข้อมูลเดโมและลิงก์:

```powershell
node check.mjs
```

`dist/` พร้อมนำไปเสิร์ฟด้วย static hosting ส่วน `source-assets/` เก็บไฟล์สร้างโมเดล Blender และ `qa/` เก็บหลักฐานตรวจภาพ ข้อมูลเดโมทุกชุดเป็นข้อมูลจำลอง ไม่ได้เรียก AI อัปโหลดข้อมูล ประกาศขาย หรือชำระเงินจริง บทเปิดมีปุ่มข้าม และรองรับ reduced motion; ปุ่มลดการเคลื่อนไหวอยู่บนแถบด้านบน

คุณเลือก deploy ด้วย Vercel: ตั้งค่า static output เป็น `dist/` ใน `vercel.json` แล้ว ใช้ `npx vercel` จากโฟลเดอร์นี้เมื่อ CLI ล็อกอินสำเร็จ ไฟล์สำหรับสร้างโมเดลและหลักฐาน QA ไม่ถูกอัปโหลดตาม `.vercelignore`

สิทธิ์ไลบรารีอยู่ใน `dist/vendor/` และฟอนต์อยู่ใน `dist/fonts/` ดูแหล่งอ้างอิงการออกแบบได้จาก Design & credits ท้ายเว็บ
