-- เลื่อนสิทธิ์ผู้ใช้เป็นบรรณารักษ์ (รันใน SQL Editor หลังสร้างผู้ใช้แล้ว)
-- 1) Authentication > Users > Add user > Create new user
--    Email: librarian@library.example.com   (ต้องตรงกับ EMAIL_DOMAIN ใน js/config.js)
--    ติ๊ก "Auto Confirm User"
-- 2) รันคำสั่งนี้ (เปลี่ยน username ตามที่สร้าง)
update public.profiles
   set role = 'librarian', name = 'บรรณารักษ์'
 where username = 'librarian';
