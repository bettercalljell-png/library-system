// ใส่ค่าจาก Supabase Dashboard > Project Settings > API
// anon key เป็น "public key" ใส่ในเว็บได้ (ความปลอดภัยมาจาก RLS ใน schema.sql)
// ห้ามนำ service_role key มาใส่ที่นี่เด็ดขาด
window.APP_CONFIG = {
  SUPABASE_URL: "https://YOUR-PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "YOUR-ANON-KEY",

  // Supabase Auth ล็อกอินด้วยอีเมล ระบบนี้จึงแปลง "รหัสนักเรียน" เป็นอีเมลภายใน
  // เช่น 12345 -> 12345@library.example.com (ไม่มีการส่งอีเมลจริง)
  EMAIL_DOMAIN: "library.example.com",
};
