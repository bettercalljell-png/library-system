-- แก้ปัญหา "เข้าสู่ระบบไม่ได้" และ "ลองสมัครบ่อยเกินไป"
-- รันทั้งไฟล์ใน Supabase Dashboard > SQL Editor (รันซ้ำได้ ไม่เป็นอันตราย)

-- ───────────── 1) ซ่อมบัญชีที่สร้างด้วย seed-accounts.sql ฉบับเก่า ─────────────
-- seed เดิมปล่อยคอลัมน์ token บางตัวเป็น NULL ทำให้ Supabase Auth อ่านแถวไม่ได้
-- (Database error querying schema) แล้วหน้าเว็บแสดงว่า "รหัสหรือรหัสผ่านไม่ถูกต้อง" ทั้งที่รหัสถูก
update auth.users set
  confirmation_token         = coalesce(confirmation_token, ''),
  recovery_token             = coalesce(recovery_token, ''),
  email_change               = coalesce(email_change, ''),
  email_change_token_new     = coalesce(email_change_token_new, ''),
  email_change_token_current = coalesce(email_change_token_current, ''),
  phone_change               = coalesce(phone_change, ''),
  phone_change_token         = coalesce(phone_change_token, ''),
  reauthentication_token     = coalesce(reauthentication_token, '')
where confirmation_token is null or recovery_token is null or email_change is null
   or email_change_token_new is null or email_change_token_current is null
   or phone_change is null or phone_change_token is null or reauthentication_token is null;

-- บัญชีที่สมัครไว้แต่ค้าง "ยังไม่ยืนยันอีเมล" (ระบบนี้ไม่มีอีเมลจริงให้กดยืนยัน) → ยืนยันให้เลย
update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now())
where email_confirmed_at is null;

-- ผู้ใช้ที่ยังไม่มี profile (เช่น สมัครก่อนมี trigger) → สร้างให้
insert into public.profiles(id, username, name)
select u.id, lower(split_part(u.email, '@', 1)),
       coalesce(nullif(trim(u.raw_user_meta_data->>'name'), ''), split_part(u.email, '@', 1))
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict do nothing;

-- ───────────── 2) สมัครสมาชิกผ่านฟังก์ชัน (ไม่ส่งอีเมล → ไม่ติด rate limit) ─────────────
-- supabase.auth.signUp ถูกจำกัดจำนวนครั้ง (และถ้าเปิด Confirm email จะพยายามส่งอีเมลจริง)
-- ฟังก์ชันนี้สร้างผู้ใช้โดยตรง role เป็น member เสมอ (trigger handle_new_user สร้าง profile ให้)
create or replace function public.register_student(p_email text, p_password text, p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user  text := split_part(lower(trim(coalesce(p_email, ''))), '@', 1);
  v_name  text := trim(coalesce(p_name, ''));
  v_id    uuid := gen_random_uuid();
begin
  if v_email !~ '^[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,}$' or v_user in ('librarian', 'admin') then
    raise exception 'invalid_username';
  end if;
  if length(coalesce(p_password, '')) < 6 or length(p_password) > 72 then
    raise exception 'weak_password';
  end if;
  if v_name = '' or length(v_name) > 100 then
    raise exception 'invalid_name';
  end if;
  if exists (select 1 from auth.users where email = v_email)
     or exists (select 1 from public.profiles where username = v_user) then
    raise exception 'username_taken';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
    v_email, extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}',
    jsonb_build_object('name', v_name),
    now(), now(), '', '', '', '', '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(), v_id, v_id::text,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
    'email', now(), now(), now()
  );
end $$;

revoke execute on function public.register_student(text, text, text) from public;
grant  execute on function public.register_student(text, text, text) to anon, authenticated;

-- ───────────── 3) ตรวจผล ─────────────
-- ทุกแถวควรมี confirmed = true และมี profile
select u.email,
       u.email_confirmed_at is not null as confirmed,
       p.username, p.role
from auth.users u
left join public.profiles p on p.id = u.id
order by u.created_at;
