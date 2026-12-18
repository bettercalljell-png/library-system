-- ระบบยืม-คืนหนังสือห้องสมุด : Supabase (PostgreSQL)
-- รันทั้งไฟล์นี้ใน Supabase Dashboard > SQL Editor ครั้งเดียว
-- ตรงกับ Data Store ใน DFD: D1 profiles (สมาชิก), D2 books (หนังสือ), D3 loans (การยืม-คืน)
-- ส่วนการล็อกอิน (รหัสผ่าน) ให้ Supabase Auth จัดการ จึงไม่มี password_hash ในตาราง

-- ───────────── ตาราง ─────────────
create table if not exists public.profiles (
  id        uuid primary key references auth.users(id) on delete cascade,
  username  text unique not null,                       -- รหัสนักเรียน / ชื่อผู้ใช้บรรณารักษ์
  name      text not null,
  role      text not null default 'member' check (role in ('member','librarian'))
);

create table if not exists public.books (
  id        bigint generated always as identity primary key,
  title     text not null,
  author    text,
  category  text,
  available boolean not null default true
);

create table if not exists public.loans (
  id          bigint generated always as identity primary key,
  book_id     bigint not null references public.books(id),
  member_id   uuid   not null references public.profiles(id),
  borrow_date date   not null,
  due_date    date   not null,
  return_date date,
  borrow_at   timestamptz,
  return_at   timestamptz
);

-- หนังสือหนึ่งเล่มมีรายการยืมที่ยังไม่คืนได้แค่ 1 รายการ
create unique index if not exists loans_one_active_per_book
  on public.loans(book_id) where return_date is null;
create index if not exists loans_member_idx on public.loans(member_id);

-- ───────────── สมัครสมาชิก: สร้าง profile อัตโนมัติ ─────────────
-- role เป็น 'member' เสมอ (ไม่อ่านจากข้อมูลที่ client ส่งมา) ผู้ใช้จึงยกสิทธิ์ตัวเองไม่ได้
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, username, name)
  values (
    new.id,
    lower(split_part(new.email, '@', 1)),
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1))
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────── ตัวช่วยตรวจสิทธิ์ ─────────────
create or replace function public.is_librarian()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'librarian');
$$;

-- ───────────── Row Level Security ─────────────
alter table public.profiles enable row level security;
alter table public.books    enable row level security;
alter table public.loans    enable row level security;

-- profiles: เห็นของตัวเอง, บรรณารักษ์เห็นทุกคน (ไม่มี policy แก้ไข → แก้ role เองไม่ได้)
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_librarian());

-- books: คนล็อกอินแล้วดูได้ทุกคน, เพิ่มหนังสือได้เฉพาะบรรณารักษ์
-- (การเปลี่ยนสถานะ available ทำผ่านฟังก์ชัน borrow_book / return_book เท่านั้น)
drop policy if exists books_select on public.books;
create policy books_select on public.books for select to authenticated using (true);
drop policy if exists books_insert on public.books;
create policy books_insert on public.books for insert to authenticated
  with check (public.is_librarian());

-- loans: นักเรียนเห็นเฉพาะของตัวเอง, บรรณารักษ์เห็นทั้งหมด (เขียนผ่านฟังก์ชันเท่านั้น)
drop policy if exists loans_select on public.loans;
create policy loans_select on public.loans for select to authenticated
  using (member_id = auth.uid() or public.is_librarian());

-- ───────────── ฟังก์ชันยืม / คืน (ทำงานฝั่งฐานข้อมูล) ─────────────
-- กำหนดยืม 7 วัน (LOAN_DAYS เดิม) และใช้วันที่ตามเวลาประเทศไทย
create or replace function public.borrow_book(p_username text, p_book_id bigint)
returns date language plpgsql security definer set search_path = public as $$
declare
  v_member uuid;
  v_today  date := (now() at time zone 'Asia/Bangkok')::date;
  v_due    date := (now() at time zone 'Asia/Bangkok')::date + 7;
begin
  if not public.is_librarian() then
    raise exception 'เมนูนี้สำหรับบรรณารักษ์เท่านั้น';
  end if;

  select id into v_member from public.profiles
   where username = lower(trim(p_username)) and role = 'member';
  if v_member is null then
    raise exception 'ไม่พบรหัสนักเรียนนี้';
  end if;

  -- เปลี่ยนสถานะแบบ atomic กันสองคนยืมเล่มเดียวกันพร้อมกัน
  update public.books set available = false where id = p_book_id and available;
  if not found then
    raise exception 'ไม่พบรหัสหนังสือ หรือหนังสือเล่มนี้ถูกยืมอยู่';
  end if;

  insert into public.loans(book_id, member_id, borrow_date, due_date, borrow_at)
  values (p_book_id, v_member, v_today, v_due, now());

  return v_due;
end $$;

create or replace function public.return_book(p_book_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_librarian() then
    raise exception 'เมนูนี้สำหรับบรรณารักษ์เท่านั้น';
  end if;

  update public.loans
     set return_date = (now() at time zone 'Asia/Bangkok')::date, return_at = now()
   where book_id = p_book_id and return_date is null;
  if not found then
    raise exception 'ไม่พบรายการยืมของหนังสือรหัสนี้';
  end if;

  update public.books set available = true where id = p_book_id;
end $$;

revoke execute on function public.borrow_book(text, bigint) from public, anon;
revoke execute on function public.return_book(bigint)       from public, anon;
grant  execute on function public.borrow_book(text, bigint) to authenticated;
grant  execute on function public.return_book(bigint)       to authenticated;

-- ───────────── ข้อมูลหนังสือตัวอย่าง ─────────────
insert into public.books(title, author, category)
select * from (values
  ('พจนานุกรมไทย ฉบับนักเรียน',        'ราชบัณฑิตยสภา',  'ภาษาไทย'),
  ('พจนานุกรมอังกฤษ-ไทย',              'สมชาย ใจดี',     'ภาษาต่างประเทศ'),
  ('พจนานุกรมคำศัพท์วิทยาศาสตร์',      'วิภา รักเรียน',  'วิทยาศาสตร์'),
  ('วิทยาศาสตร์ ม.4',                  'ประเสริฐ ทองดี', 'วิทยาศาสตร์'),
  ('ประวัติศาสตร์ไทย',                 'ธีระ พัฒนา',     'สังคมศึกษา'),
  ('คู่มือการเขียนโปรแกรมภาษาไพทอน',   'นภา สว่างใจ',    'คอมพิวเตอร์')
) as v(title, author, category)
where not exists (select 1 from public.books);
