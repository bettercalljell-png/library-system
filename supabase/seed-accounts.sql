-- สร้างบัญชีสำเร็จรูป: บรรณารักษ์ 1 คน + สมาชิก (นักเรียน) ตัวอย่าง 3 คน
-- รันใน Supabase SQL Editor หลังรัน schema.sql แล้ว (รันซ้ำได้ ไม่สร้างซ้ำ)
-- อีเมลภายในต้องใช้โดเมนเดียวกับ EMAIL_DOMAIN ใน js/config.js (ค่าเริ่มต้น gmail.com)
-- !! รหัสผ่านด้านล่างเป็นรหัสตัวอย่าง ควรเปลี่ยนก่อนใช้งานจริง !!
do $$
declare
  v_domain text := 'gmail.com';   -- ต้องตรงกับ EMAIL_DOMAIN ใน js/config.js
  v_row    record;
  v_id     uuid;
  v_email  text;
begin
  for v_row in
    select * from (values
      -- username,    password,   ชื่อที่แสดง,       role
      ('librarian', 'admin123', 'บรรณารักษ์',     'librarian'),
      ('66001',     '123456',   'สมชาย ใจดี',     'member'),
      ('66002',     '123456',   'สมหญิง รักเรียน','member'),
      ('66003',     '123456',   'ประเสริฐ ทองดี', 'member')
    ) as t(username, pw, display_name, role)
  loop
    v_email := v_row.username || '@' || v_domain;

    select id into v_id from auth.users where email = v_email;
    if v_id is null then
      v_id := gen_random_uuid();

      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, email_change, email_change_token_new, recovery_token,
        email_change_token_current, phone_change, phone_change_token, reauthentication_token
      ) values (
        '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
        v_email, extensions.crypt(v_row.pw, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}',
        jsonb_build_object('name', v_row.display_name),
        now(), now(), '', '', '', '', '', '', '', ''
      );

      insert into auth.identities (
        id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
      ) values (
        gen_random_uuid(), v_id, v_id::text,
        jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
        'email', now(), now(), now()
      );
    end if;

    -- trigger handle_new_user สร้าง profiles ให้แล้ว (role = member) → ตั้ง role/ชื่อตามที่กำหนด
    update public.profiles
       set role = v_row.role, name = v_row.display_name
     where id = v_id;
  end loop;
end $$;

select username, name, role from public.profiles order by role, username;
