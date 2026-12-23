# คู่มือติดตั้งระบบยืม-คืนหนังสือห้องสมุด

เว็บไซต์ **GitHub Pages (HTML/CSS/JS) + Supabase** พัฒนาจาก DFD Level 0
(เดิมเป็น Flask + SQLite — ตอนนี้ไม่มีเซิร์ฟเวอร์ของตัวเองแล้ว)

| DFD | หน้าเว็บ (hash route) |
|---|---|
| 1.0 เข้าสู่ระบบ | `#/login`, `#/register` |
| 2.0 ค้นหาหนังสือ | `#/` |
| 3.0 ยืมหนังสือ / 4.0 คืนหนังสือ | `#/staff` |
| สรุปยอด (บรรณารักษ์) | `#/summary` |
| 5.0 แจ้งเตือน/รายงาน | `#/my` (แจ้งเตือนวันคืน), `#/staff` (รายงานล่าสุด) |

| Data Store | ตาราง Supabase |
|---|---|
| D1 members | `profiles` (+ รหัสผ่านอยู่ใน Supabase Auth) |
| D2 books | `books` |
| D3 loans | `loans` |

หน้าตาเหมือนเดิมทุกอย่าง (มือถือ, สีเขียวอมน้ำเงิน, พื้นครีม, Noto Sans Thai)

## โครงสร้างไฟล์
```
index.html            หน้าเดียว (SPA) โหลด CSS/JS
css/style.css         สไตล์เดิมจาก base.html
js/config.js          ใส่ URL + anon key ของ Supabase  ← ต้องแก้
js/app.js             ล็อกอิน, router, ทุกหน้า
supabase/schema.sql   ตาราง + RLS + ฟังก์ชันยืม/คืน + หนังสือตัวอย่าง
supabase/seed-accounts.sql   สร้างบรรณารักษ์ + สมาชิกตัวอย่าง
supabase/seed-more-books.sql  เพิ่มหนังสือตัวอย่าง
supabase/seed-demo-loans.sql  รายการยืมตัวอย่าง (ไว้ทดสอบแจ้งเตือน)
```

## ติดตั้ง

### 1) สร้างโปรเจกต์ Supabase
สมัครที่ https://supabase.com แล้วสร้าง Project ใหม่

### 2) ตั้งค่า Authentication
Authentication → Sign In / Providers → **Email**
- **ปิด "Confirm email"** (ระบบใช้รหัสนักเรียนแปลงเป็นอีเมลภายใน ไม่มีอีเมลจริงให้กดยืนยัน)
- รหัสผ่านขั้นต่ำของ Supabase คือ 6 ตัว (เดิมในระบบ Flask คือ 4 ตัว)

### 3) สร้างฐานข้อมูล
SQL Editor → วางเนื้อหา `supabase/schema.sql` ทั้งไฟล์ → Run

### 4) สร้างบัญชีบรรณารักษ์และสมาชิกตัวอย่าง
รัน `supabase/seed-accounts.sql` ใน SQL Editor (รหัสล็อกอินดูที่ README.md)
นักเรียนคนอื่นสมัครเองได้ที่หน้า "สมัครสมาชิกใหม่" (ได้สิทธิ์ `member` เสมอ)

### 4.1) แก้ปัญหาล็อกอินไม่ได้ / "ลองสมัครบ่อยเกินไป"
รัน `supabase/fix-auth.sql` ใน SQL Editor (รันซ้ำได้)
- ซ่อมบัญชีที่ seed ไว้ด้วยไฟล์เก่า (คอลัมน์ token เป็น NULL ทำให้ล็อกอินไม่ได้ทั้งที่รหัสถูก)
- ยืนยันบัญชีที่ค้างสถานะ "ยังไม่ยืนยันอีเมล"
- สร้างฟังก์ชัน `register_student` ให้หน้าสมัครสมาชิกไม่ต้องผ่านการส่งอีเมล จึงไม่ติด rate limit
และตรวจว่า Authentication → Sign In / Providers → Email **ปิด "Confirm email"** แล้ว

### 5) ใส่ค่าเชื่อมต่อ
Project Settings → API → คัดลอก **Project URL** และ **anon public key** ไปใส่ใน `js/config.js`

### 6) ขึ้น GitHub Pages
```
git init && git add . && git commit -m "library system"
git branch -M main
git remote add origin https://github.com/<user>/<repo>.git
git push -u origin main
```
Repo → Settings → Pages → Source: **Deploy from a branch** → `main` / `(root)`
เว็บจะอยู่ที่ `https://<user>.github.io/<repo>/`

## ความปลอดภัย (สำคัญ)
- `anon key` เป็นคีย์สาธารณะ ใส่ใน GitHub ได้ — ความปลอดภัยมาจาก **Row Level Security** ใน `schema.sql`
  - นักเรียนเห็นเฉพาะรายการยืมของตัวเอง
  - เพิ่มหนังสือ / ยืม / คืน ทำได้เฉพาะบรรณารักษ์ (ตรวจสิทธิ์ในฐานข้อมูล ไม่ใช่แค่ซ่อนปุ่มในหน้าเว็บ)
  - ผู้ใช้แก้ `role` ของตัวเองไม่ได้
- **ห้าม** ใส่ `service_role` key ลงในโค้ดหรือ repo

## เรื่องอีเมลภายใน
รหัสนักเรียนถูกแปลงเป็นอีเมล `<รหัส>@<EMAIL_DOMAIN>` เพื่อใช้กับ Supabase Auth โดย **ไม่มีการส่งอีเมลจริง**
ตราบใดที่ไม่ได้ตั้งค่า Custom SMTP ใน Supabase อีเมลระบบจะไม่ถูกส่งไปหาคนทั่วไป และระบบนี้ไม่มีฟังก์ชันลืมรหัสผ่านทางอีเมล
(ลืมรหัสผ่านให้ติดต่อบรรณารักษ์) ถ้ามีโดเมนของโรงเรียน แนะนำให้ตั้ง `EMAIL_DOMAIN` เป็นโดเมนนั้นแทน `gmail.com`

## หมายเหตุการย้ายจากระบบเดิม
- **บัญชีเดิมย้ายรหัสผ่านไม่ได้** (Flask เก็บ hash แบบ werkzeug แต่ Supabase Auth ใช้รูปแบบของตัวเอง) ต้องให้นักเรียนสมัครใหม่
  หรือให้บรรณารักษ์สร้างบัญชีใน Dashboard
- รหัสนักเรียนใช้ได้เฉพาะ `A-Z a-z 0-9 . _ -` และไม่แยกตัวพิมพ์เล็ก/ใหญ่ (เพราะถูกแปลงเป็นอีเมล)
- หนังสือเดิมใน `books.db` ย้ายได้โดย export เป็น CSV
  (`sqlite3 -header -csv books.db "select title,author,category from books" > books.csv`)
  แล้ว Table Editor → `books` → Import data from CSV
- วันที่/เวลาคำนวณตามเขตเวลา `Asia/Bangkok`

## แก้ปัญหา
| อาการ | วิธีแก้ |
|---|---|
| สมัครแล้วขึ้น `Email address ... is invalid` | Supabase ปฏิเสธโดเมนที่ไม่มีอยู่จริง (เช่น example.com) → ตั้ง `EMAIL_DOMAIN` ใน `config.js` เป็นโดเมนจริง (ค่าเริ่มต้น `gmail.com`) บัญชีที่สร้างไว้ด้วยโดเมนเก่าต้องสร้างใหม่ |
| สมัครแล้วล็อกอินไม่ได้ | ยังไม่ได้ปิด "Confirm email" (ข้อ 2) |
| ล็อกอินได้แต่ไม่เห็นหนังสือ | ยังไม่ได้รัน `schema.sql` หรือรันไม่ครบ |
| บรรณารักษ์ล็อกอินแล้วโดนเด้งออก | ยังไม่ได้รัน `seed-accounts.sql` / `EMAIL_DOMAIN` ใน config.js ไม่ตรงกับโดเมนในสคริปต์ |
