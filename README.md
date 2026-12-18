# ระบบยืม-คืนหนังสือห้องสมุด

เว็บไซต์ **GitHub Pages (HTML/CSS/JS) + Supabase** พัฒนาจาก DFD Level 0
(เดิมเป็น Flask + SQLite — ตอนนี้ไม่มีเซิร์ฟเวอร์ของตัวเองแล้ว)

| DFD | หน้าเว็บ (hash route) |
|---|---|
| 1.0 เข้าสู่ระบบ | `#/login`, `#/register` |
| 2.0 ค้นหาหนังสือ | `#/` |
| 3.0 ยืมหนังสือ / 4.0 คืนหนังสือ | `#/staff` |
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
supabase/make-librarian.sql   เลื่อนสิทธิ์เป็นบรรณารักษ์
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

### 4) สร้างบัญชีบรรณารักษ์
1. Authentication → Users → **Add user → Create new user**
   อีเมล `librarian@library.example.com` + ตั้งรหัสผ่าน + ติ๊ก **Auto Confirm User**
2. รัน `supabase/make-librarian.sql` ใน SQL Editor

นักเรียนสมัครเองได้ที่หน้า "สมัครสมาชิกใหม่" (ได้สิทธิ์ `member` เสมอ)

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
| สมัครแล้วขึ้น email invalid | Supabase ปฏิเสธโดเมนในอีเมลภายใน → เปลี่ยน `EMAIL_DOMAIN` ใน `config.js` (บัญชีที่สร้างไว้แล้วต้องใช้โดเมนเดิม) |
| สมัครแล้วล็อกอินไม่ได้ | ยังไม่ได้ปิด "Confirm email" (ข้อ 2) |
| ล็อกอินได้แต่ไม่เห็นหนังสือ | ยังไม่ได้รัน `schema.sql` หรือรันไม่ครบ |
| บรรณารักษ์ล็อกอินแล้วโดนเด้งออก | ยังไม่ได้รัน `make-librarian.sql` / username ไม่ตรงกับอีเมล |
