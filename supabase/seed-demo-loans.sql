-- สร้างรายการยืมตัวอย่างสำหรับ "ทดสอบระบบแจ้งเตือน" (ไม่จำเป็นต้องรันบน production)
-- เงื่อนไข: ต้องมีนักเรียนที่สมัครไว้แล้ว และเปลี่ยน '66001' ด้านล่างเป็น username ของคุณ
-- รันใน SQL Editor (รันด้วยสิทธิ์ผู้ดูแล จึงเขียนตารางได้โดยตรง)
do $$
declare
  v_member uuid;
  v_today  date := (now() at time zone 'Asia/Bangkok')::date;
  v_book   bigint;
  r        record;
begin
  select id into v_member from public.profiles where username = '66001' and role = 'member';
  if v_member is null then
    raise exception 'ไม่พบ username 66001 (สมัครสมาชิกก่อน หรือแก้ชื่อในสคริปต์)';
  end if;

  -- (offset วันที่ยืม, ระยะเวลา) : เกินกำหนด 3 วัน / ครบกำหนดพรุ่งนี้ / เหลือ 6 วัน / คืนแล้ว
  for r in
    select * from (values (-10, 7, false), (-6, 7, false), (-1, 7, false), (-12, 7, true)) as t(borrowed_ago, days, returned)
  loop
    select id into v_book from public.books
     where available order by id limit 1;
    exit when v_book is null;

    insert into public.loans(book_id, member_id, borrow_date, due_date, return_date, borrow_at, return_at)
    values (
      v_book, v_member,
      v_today + r.borrowed_ago, v_today + r.borrowed_ago + r.days,
      case when r.returned then v_today + r.borrowed_ago + 3 end,
      (v_today + r.borrowed_ago)::timestamptz,
      case when r.returned then (v_today + r.borrowed_ago + 3)::timestamptz end
    );
    update public.books set available = r.returned where id = v_book;
  end loop;
end $$;
