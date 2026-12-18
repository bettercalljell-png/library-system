// ใส่ค่าจาก Supabase Dashboard > Project Settings > API
// anon key เป็น "public key" ใส่ในเว็บได้ (ความปลอดภัยมาจาก RLS ใน schema.sql)
// ห้ามนำ service_role key มาใส่ที่นี่เด็ดขาด
window.APP_CONFIG = {
  SUPABASE_URL: "https://msrzepskinuumnolgqbp.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_1gIj_SGU59JwsEQbf1XCYw_lo44wpfp",

  // Supabase Auth ล็อกอินด้วยอีเมล ระบบนี้จึงแปลง "รหัสนักเรียน" เป็นอีเมลภายใน
  // เช่น 69319090067 -> 69319090067@gmail.com (ไม่มีการส่งอีเมลจริง)
  // ต้องเป็นโดเมนที่มีอยู่จริง (มี MX record) ไม่เช่นนั้น Supabase จะตอบ "Email address ... is invalid"
  // (โดเมนตัวอย่างอย่าง example.com / .local / .test จะใช้ไม่ได้)
  // ถ้ามีโดเมนของโรงเรียนเอง ใส่ที่นี่ได้เลย เช่น "school.ac.th"
  EMAIL_DOMAIN: "gmail.com",
};
