(() => {
  "use strict";

  const CFG = window.APP_CONFIG || {};
  const root = document.getElementById("app");

  if (!CFG.SUPABASE_URL || CFG.SUPABASE_URL.includes("YOUR-PROJECT") || !CFG.SUPABASE_ANON_KEY || CFG.SUPABASE_ANON_KEY.startsWith("YOUR-")) {
    root.innerHTML = '<main><div class="alert bad"><p>ยังไม่ได้ตั้งค่า Supabase — เปิดไฟล์ <b>js/config.js</b> แล้วใส่ SUPABASE_URL และ SUPABASE_ANON_KEY</p></div></main>';
    return;
  }

  const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  const TZ = "Asia/Bangkok";
  const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  const BELL = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';

  let me = null;        // { id, username, name, role }
  let pending = null;   // ข้อความแจ้งเตือน (flash) ที่จะแสดงในหน้าถัดไป
  let token = 0;        // กัน render ซ้อนกันเมื่อเปลี่ยนหน้าเร็ว ๆ

  // ───────────── ตัวช่วย ─────────────
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const flash = (m, c = "") => { pending = { m, c }; };
  const toEmail = (u) => `${u.trim().toLowerCase()}@${CFG.EMAIL_DOMAIN}`;
  const validUser = (u) => /^[A-Za-z0-9._-]+$/.test(u);


  // แปลงข้อผิดพลาดของ Supabase เป็นข้อความที่บอกสาเหตุจริง (เดิมแสดง "รหัสผิด" ทุกกรณี ทำให้หาต้นเหตุไม่เจอ)
  function loginErrorText(err) {
    const m = String((err && err.message) || "");
    const st = err && err.status;
    if (/not confirmed/i.test(m)) return "บัญชีนี้ยังไม่ได้ยืนยันอีเมล — ผู้ดูแลต้องปิด Confirm email ใน Supabase แล้วรันไฟล์ supabase/fix-auth.sql";
    if (/rate|too many|seconds/i.test(m) || st === 429) return "ลองเข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่";
    if (/invalid api key|apikey|jwt/i.test(m)) return "ตั้งค่า SUPABASE_ANON_KEY ใน js/config.js ไม่ถูกต้อง";
    if (/failed to fetch|network|load failed/i.test(m)) return "เชื่อมต่อ Supabase ไม่ได้ — ตรวจ SUPABASE_URL ใน js/config.js และอินเทอร์เน็ต";
    if (/database error|querying schema/i.test(m) || (st && st >= 500)) return "ฐานข้อมูลผู้ใช้ผิดพลาด — ผู้ดูแลต้องรันไฟล์ supabase/fix-auth.sql ใน SQL Editor";
    if (/profile|PGRST116|0 rows/i.test(m)) return "บัญชีนี้ไม่มีข้อมูลโปรไฟล์ — ผู้ดูแลต้องรันไฟล์ supabase/fix-auth.sql";
    return "รหัสหรือรหัสผ่านไม่ถูกต้อง";
  }

  function nav(hash) {
    if (location.hash === hash) route(); else location.hash = hash;
  }

  const thai = (s) => {
    const [y, m, d] = String(s).slice(0, 10).split("-").map(Number);
    return `${d} ${MONTHS[m - 1]} ${y + 543}`;
  };

  function bkk(ts) { // timestamptz -> { date:'YYYY-MM-DD', time:'HH:MM', dm:'DD/MM' } ตามเวลาไทย
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, dm: `${p.day}/${p.month}` };
  }
  const today = () => bkk(new Date()).date;
  const daysLeft = (due) => Math.round((Date.parse(due.slice(0, 10)) - Date.parse(today())) / 86400000);

  async function loadProfile() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { me = null; return; }
    const { data, error } = await sb.from("profiles").select("id,username,name,role").eq("id", session.user.id).single();
    if (error) throw error;
    me = data;
  }

  // ───────────── โครงหน้า (แทน base.html) ─────────────
  function layout({ title = "", sub = "", nav: on = "", bare = false, body = "" }) {
    const f = pending; pending = null;
    const fl = f ? `<div class="alert ${esc(f.c)}" role="status"><p>${esc(f.m)}</p></div>` : "";
    const hero = bare ? "" :
      `<header class="hero"><a class="out" href="#/logout">ออกจากระบบ</a><small>ห้องสมุดโรงเรียน</small><h1>${esc(title)}</h1><p>${esc(sub)}</p></header>`;
    const tabs = (me && !bare)
      ? `<nav class="tabs" aria-label="เมนูหลัก"><a href="#/" class="${on === "search" ? "on" : ""}">ค้นหา</a>` +
        (me.role === "librarian"
          ? `<a href="#/staff" class="${on === "staff" ? "on" : ""}">บันทึกยืม-คืน</a><a href="#/summary" class="${on === "summary" ? "on" : ""}">สรุปยอด</a>`
          : `<a href="#/my" class="${on === "loans" ? "on" : ""}">ที่ยืมอยู่</a>`) + "</nav>"
      : "";
    document.title = title || "ห้องสมุดโรงเรียน";
    return `${hero}<main>${fl}${body}</main>${tabs}`;
  }

  // ───────────── หน้า: เข้าสู่ระบบ / สมัครสมาชิก (DFD 1.0) ─────────────
  function pageLogin(q) {
    const who = q.get("as") === "librarian" ? "librarian" : "student";
    const html = layout({ title: "เข้าสู่ระบบ", bare: true, body: `
<div style="padding-top:2.5rem;display:flex;flex-direction:column;min-height:calc(100vh - 2.4rem)">
<span class="brand">ห้องสมุดโรงเรียน</span><h1 class="big">เข้าสู่ระบบ</h1><p class="mut" style="margin:0 0 1.6rem">ยืม-คืนหนังสือได้ง่ายขึ้น</p>
<div class="seg"><a href="#/login?as=student" class="${who === "student" ? "on" : ""}">นักเรียน</a><a href="#/login?as=librarian" class="${who === "librarian" ? "on" : ""}">บรรณารักษ์</a></div>
<form id="f">
<label for="u">${who === "student" ? "รหัสนักเรียน" : "ชื่อผู้ใช้บรรณารักษ์"}</label>
<input id="u" name="username" placeholder="${who === "student" ? "เช่น รหัสประจำตัวนักเรียน" : "ชื่อผู้ใช้"}" required autocomplete="username">
<label for="p">รหัสผ่าน</label><input id="p" name="password" type="password" placeholder="กรอกรหัสผ่าน" required autocomplete="current-password">
<button class="btn">เข้าสู่ระบบ</button></form>
${who === "student" ? '<p style="text-align:center;margin:1.2rem 0 0"><a href="#/register">สมัครสมาชิกใหม่</a></p>' : ""}
<p class="foot">ลืมรหัสผ่าน? ติดต่อบรรณารักษ์</p></div>` });
    return {
      html,
      bind() {
        document.getElementById("f").addEventListener("submit", async (e) => {
          e.preventDefault();
          const btn = e.target.querySelector("button"); btn.disabled = true;
          const username = e.target.elements.username.value.trim();
          const password = e.target.elements.password.value;
          try {
            if (!validUser(username)) throw new Error("bad");
            const { error } = await sb.auth.signInWithPassword({ email: toEmail(username), password });
            if (error) { console.error("login error:", error); throw error; }
            await loadProfile();
            if ((me.role === "librarian") !== (who === "librarian")) {
              await sb.auth.signOut(); me = null;
              flash("เลือกแท็บให้ตรงกับประเภทบัญชี (นักเรียน หรือ บรรณารักษ์)", "bad");
              return route();
            }
            nav(me.role === "librarian" ? "#/staff" : "#/");
          } catch (err) {
            console.error(err);
            flash(loginErrorText(err), "bad");
            route();
          }
        });
      },
    };
  }

  function pageRegister() {
    const html = layout({ title: "สมัครสมาชิก", bare: true, body: `
<div style="padding-top:2.5rem"><span class="brand">ห้องสมุดโรงเรียน</span><h1 class="big">สมัครสมาชิก</h1>
<form id="f"><label for="n">ชื่อ-นามสกุล</label><input id="n" name="name" required>
<label for="u">รหัสนักเรียน</label><input id="u" name="username" placeholder="เช่น รหัสประจำตัวนักเรียน" required autocomplete="username">
<label for="p">รหัสผ่าน (อย่างน้อย 6 ตัว)</label><input id="p" name="password" type="password" minlength="6" required autocomplete="new-password">
<button class="btn">สมัครสมาชิก</button></form>
<p style="text-align:center;margin-top:1.2rem"><a href="#/login">กลับไปหน้าเข้าสู่ระบบ</a></p></div>` });
    return {
      html,
      bind() {
        document.getElementById("f").addEventListener("submit", async (e) => {
          e.preventDefault();
          const f = e.target, btn = f.querySelector("button");
          const name = f.elements.name.value.trim(), username = f.elements.username.value.trim(), password = f.elements.password.value;
          if (!name || !username || password.length < 6) {
            flash("กรอกข้อมูลให้ครบ และรหัสผ่านอย่างน้อย 6 ตัวอักษร", "bad"); return route();
          }
          if (!validUser(username)) {
            flash("รหัสนักเรียนใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และ . _ -", "bad"); return route();
          }
          btn.disabled = true;
          // สมัครผ่านฟังก์ชันในฐานข้อมูล (register_student) → ไม่ส่งอีเมล จึงไม่ติด rate limit ของ Supabase Auth
          // ถ้ายังไม่ได้รัน supabase/fix-auth.sql จะถอยกลับไปใช้ signUp แบบเดิม
          let { error } = await sb.rpc("register_student", { p_email: toEmail(username), p_password: password, p_name: name });
          if (error && (error.code === "PGRST202" || /could not find the function|schema cache/i.test(error.message || ""))) {
            ({ error } = await sb.auth.signUp({ email: toEmail(username), password, options: { data: { name } } }));
          }
          if (error) {
            console.error("register error:", error);
            const m = error.message || "";
            flash(/username_taken|already|registered|exists/i.test(m) ? "รหัสนักเรียนนี้ถูกใช้แล้ว"
              : /invalid_username/i.test(m) ? "รหัสนักเรียนไม่ถูกต้อง"
              : /weak_password/i.test(m) ? "รหัสผ่านต้องยาว 6–72 ตัวอักษร"
              : /invalid_name/i.test(m) ? "กรอกชื่อ-นามสกุลให้ถูกต้อง"
              : /rate|too many|seconds/i.test(m) || error.status === 429
                ? "ลองสมัครบ่อยเกินไป กรุณารอสักครู่ — ผู้ดูแลควรรันไฟล์ supabase/fix-auth.sql เพื่อแก้ปัญหานี้ถาวร"
              : /invalid/i.test(m) ? "Supabase ไม่ยอมรับโดเมนอีเมลภายใน — ผู้ดูแลระบบต้องแก้ EMAIL_DOMAIN ใน js/config.js ให้เป็นโดเมนที่มีอยู่จริง"
              : `สมัครสมาชิกไม่สำเร็จ: ${m}`, "bad");
            return route();
          }
          await sb.auth.signOut(); me = null; // signUp อาจล็อกอินให้อัตโนมัติ ให้กลับไปล็อกอินเองเหมือนเดิม
          flash("สมัครสมาชิกแล้ว เข้าสู่ระบบได้เลย", "ok");
          nav("#/login");
        });
      },
    };
  }

  // ───────────── หน้า: ค้นหาหนังสือ (DFD 2.0) ─────────────
  async function pageIndex(q) {
    const term = (q.get("q") || "").trim();
    const safe = term.replace(/[,()\\"*]/g, " ").replace(/\s+/g, " ").trim(); // กันอักขระที่ทำให้ตัวกรอง or() ผิดรูป
    let query = sb.from("books").select("id,title,author,category,available").order("title");
    if (safe) query = query.or(`title.ilike."*${safe}*",author.ilike."*${safe}*",category.ilike."*${safe}*"`);
    const { data: books, error } = await query;
    if (error) throw error;
    const cards = books.map((b) => `<div class="card"><div class="row"><h3>${esc(b.title)}</h3>
${b.available ? '<span class="chip g">พร้อมให้ยืม</span>' : '<span class="chip a">ถูกยืมแล้ว</span>'}</div>
<p class="mut sm" style="margin:.5rem 0 0">${b.category ? `หมวด: ${esc(b.category)} · ` : ""}รหัส ${b.id}</p></div>`).join("")
      || '<div class="card mut">ไม่พบหนังสือ ลองใช้คำค้นอื่น</div>';
    return {
      html: layout({ title: "ค้นหาหนังสือ", sub: "พิมพ์ชื่อหนังสือเพื่อดูสถานะ", nav: "search", body: `
<form class="srch" id="f" role="search"><div><label for="q">ชื่อหนังสือ</label><input id="q" name="q" value="${esc(term)}"></div><button class="btn">ค้นหา</button></form>
<p class="mut" style="margin:1rem 0">พบ ${books.length} รายการ</p>${cards}` }),
      bind() {
        document.getElementById("f").addEventListener("submit", (e) => {
          e.preventDefault();
          const v = e.target.elements.q.value.trim();
          nav(v ? `#/?q=${encodeURIComponent(v)}` : "#/");
        });
      },
    };
  }

  // ───────────── หน้า: หนังสือที่ยืมอยู่ + แจ้งเตือนวันคืน (DFD 5.0) ─────────────
  async function pageMy() {
    const { data: rows, error } = await sb.from("loans")
      .select("id,borrow_date,due_date,return_date,books(title)")
      .eq("member_id", me.id).order("due_date");
    if (error) throw error;
    const active = rows.filter((r) => !r.return_date).map((r) => ({ ...r, left: daysLeft(r.due_date) }));
    const done = rows.filter((r) => r.return_date);
    const alerts = active.filter((l) => l.left <= 2);

    const alertBox = alerts.length ? `<div class="alert" role="alert">${BELL}<div>
<b>${alerts.some((l) => l.left >= 0) ? "ใกล้ครบกำหนด" : "เกินกำหนดคืน"}</b>
${alerts.map((l) => `<p>${esc(l.books.title)} ${l.left < 0 ? `เกินกำหนดคืนมา ${-l.left} วัน` : `ต้องคืนภายใน ${thai(l.due_date)}`}</p>`).join("")}</div></div>` : "";

    const cards = active.map((l) => {
      const cls = l.left < 0 ? "r" : l.left <= 2 ? "a" : "g";
      const txt = l.left < 0 ? `เกิน ${-l.left} วัน` : l.left === 0 ? "ครบกำหนดวันนี้" : `เหลือ ${l.left} วัน`;
      return `<div class="card"><div class="row"><h3>${esc(l.books.title)}</h3><span class="chip ${cls}">${txt}</span></div>
<p class="mut sm" style="margin:.5rem 0 .2rem">ยืมเมื่อ ${thai(l.borrow_date)}</p><p style="margin:0;font-weight:500">ครบกำหนดคืน ${thai(l.due_date)}</p></div>`;
    }).join("") || '<div class="card mut">ยังไม่มีหนังสือที่ยืมอยู่ ไปที่แท็บค้นหาเพื่อเลือกเล่มที่สนใจ</div>';

    const history = done.length ? `<p class="mut" style="margin:1.4rem 0 .6rem">คืนแล้ว</p>` +
      done.map((l) => `<div class="card mut sm">${esc(l.books.title)} · คืนเมื่อ ${thai(l.return_date)}</div>`).join("") : "";

    return { html: layout({ title: "หนังสือที่ยืมอยู่", sub: `${active.length} เล่ม`, nav: "loans", body: alertBox + cards + history }) };
  }

  // ───────────── หน้า: บรรณารักษ์ ยืม-คืน / รายงาน (DFD 3.0, 4.0, 5.0) ─────────────
  async function pageStaff(q) {
    const tab = q.get("tab") === "return" ? "return" : "borrow";
    const [act, bor, ret] = await Promise.all([
      sb.from("loans").select("id,book_id,due_date,books(title),profiles(name)").is("return_date", null).order("due_date"),
      sb.from("loans").select("borrow_at,books(title)").not("borrow_at", "is", null).order("borrow_at", { ascending: false }).limit(6),
      sb.from("loans").select("return_at,books(title)").not("return_at", "is", null).order("return_at", { ascending: false }).limit(6),
    ]);
    for (const r of [act, bor, ret]) if (r.error) throw r.error;

    const events = [
      ...bor.data.map((x) => ({ act: "ยืม", title: x.books.title, t: x.borrow_at })),
      ...ret.data.map((x) => ({ act: "คืน", title: x.books.title, t: x.return_at })),
    ].sort((a, b) => new Date(b.t) - new Date(a.t)).slice(0, 6);

    const td = today();
    const evHtml = events.map((e) => {
      const t = bkk(e.t);
      return `<div class="ev"><span>${e.act}</span><span>${esc(e.title)}</span><span>${t.date === td ? t.time : t.dm}</span></div>`;
    }).join("") || '<p class="mut sm" style="margin:0">ยังไม่มีรายการ</p>';

    const activeHtml = act.data.map((l) =>
      `<div class="ev"><span>${l.book_id}</span><span>${esc(l.books.title)} · ${esc(l.profiles.name)}</span><span class="${l.due_date < td ? "chip r" : ""}">${thai(l.due_date)}</span></div>`
    ).join("") || '<p class="mut sm" style="margin:0">ไม่มีหนังสือค้างคืน</p>';

    const form = tab === "borrow"
      ? `<form id="fBorrow"><label for="u">รหัสนักเรียน</label><input id="u" name="username" placeholder="สแกนหรือพิมพ์รหัส" required autofocus>
<label for="b">รหัสหนังสือ</label><input id="b" name="book_id" inputmode="numeric" placeholder="สแกนหรือพิมพ์รหัส" required>
<button class="btn">บันทึกการยืม</button></form>`
      : `<form id="fReturn"><label for="b">รหัสหนังสือ</label><input id="b" name="book_id" inputmode="numeric" placeholder="สแกนหรือพิมพ์รหัส" required autofocus>
<button class="btn">บันทึกการคืน</button></form>`;

    const html = layout({ title: "บันทึกยืม-คืน", sub: "สำหรับบรรณารักษ์", nav: "staff", body: `
<div class="seg"><a href="#/staff?tab=borrow" class="${tab === "borrow" ? "on" : ""}">ยืม</a><a href="#/staff?tab=return" class="${tab === "return" ? "on" : ""}">คืน</a></div>
${form}
<div class="card" style="margin-top:1.2rem"><h2>รายการล่าสุด</h2>${evHtml}</div>
<div class="card"><h2>ยังไม่คืน (${act.data.length})</h2>${activeHtml}</div>
<details class="card"><summary>เพิ่มหนังสือใหม่</summary><form id="fAdd">
<label for="t">ชื่อหนังสือ</label><input id="t" name="title" required><label for="a">ผู้แต่ง</label><input id="a" name="author">
<label for="c">หมวด</label><input id="c" name="category" placeholder="เช่น ภาษาไทย"><button class="btn">เพิ่มหนังสือ</button></form></details>` });

    // รันหลังจาก action แล้วแสดงข้อความ และโหลดหน้าใหม่
    const done = (msg, cat, t) => { flash(msg, cat); nav(`#/staff?tab=${t}`); };
    const rpcError = (e) => e.message || "เกิดข้อผิดพลาด";

    return {
      html,
      bind() {
        const fB = document.getElementById("fBorrow");
        if (fB) fB.addEventListener("submit", async (e) => {
          e.preventDefault(); e.target.querySelector("button").disabled = true;
          const bookId = e.target.elements.book_id.value.trim();
          if (!/^\d+$/.test(bookId)) return done("ไม่พบรหัสหนังสือ หรือหนังสือเล่มนี้ถูกยืมอยู่", "bad", "borrow");
          const { data, error } = await sb.rpc("borrow_book", { p_username: e.target.elements.username.value, p_book_id: Number(bookId) });
          if (error) return done(rpcError(error), "bad", "borrow");
          done(`บันทึกการยืมแล้ว ครบกำหนดคืน ${thai(data)}`, "ok", "borrow");
        });

        const fR = document.getElementById("fReturn");
        if (fR) fR.addEventListener("submit", async (e) => {
          e.preventDefault(); e.target.querySelector("button").disabled = true;
          const bookId = e.target.elements.book_id.value.trim();
          if (!/^\d+$/.test(bookId)) return done("ไม่พบรายการยืมของหนังสือรหัสนี้", "bad", "return");
          const { error } = await sb.rpc("return_book", { p_book_id: Number(bookId) });
          if (error) return done(rpcError(error), "bad", "return");
          done("บันทึกการคืนแล้ว", "ok", "return");
        });

        document.getElementById("fAdd").addEventListener("submit", async (e) => {
          e.preventDefault();
          const f = e.target, title = f.elements.title.value.trim();
          if (!title) return;
          f.querySelector("button").disabled = true;
          const { error } = await sb.from("books").insert({
            title, author: f.elements.author.value.trim() || null, category: f.elements.category.value.trim() || null,
          });
          done(error ? rpcError(error) : "เพิ่มหนังสือแล้ว", error ? "bad" : "ok", tab);
        });
      },
    };
  }

  // ───────────── หน้า: สรุปยอด (บรรณารักษ์) ─────────────
  // Supabase ส่งกลับสูงสุด 1000 แถวต่อครั้ง จึงดึงทีละช่วงจนครบ เพื่อไม่ให้ยอดขาด
  async function fetchAll(make) {
    const all = [], size = 1000;
    for (let from = 0; ; from += size) {
      const { data, error } = await make().range(from, from + size - 1);
      if (error) throw error;
      all.push(...data);
      if (data.length < size) return all;
    }
  }

  async function pageSummary() {
    const [books, loans, members] = await Promise.all([
      fetchAll(() => sb.from("books").select("id,title,category,available").order("id")),
      fetchAll(() => sb.from("loans").select("id,book_id,borrow_date,due_date,return_date,books(title),profiles(name)").order("id")),
      sb.from("profiles").select("id", { count: "exact", head: true }).eq("role", "member"),
    ]);
    if (members.error) throw members.error;

    const td = today();
    const active = loans.filter((l) => !l.return_date);
    const late = active.filter((l) => l.due_date < td).sort((a, b) => a.due_date.localeCompare(b.due_date));
    const shelf = books.filter((b) => b.available).length;
    const out = books.length - shelf;
    const lateN = Math.min(late.length, out);
    const pct = (n, of) => (of ? (n / of) * 100 : 0);
    const empty = (t) => `<p class="mut sm" style="margin:0">${t}</p>`;

    // สัดส่วนสถานะหนังสือทั้งหมด
    const parts = [["shelf", "อยู่บนชั้น", shelf], ["lent", "กำลังยืม", out - lateN], ["late", "เกินกำหนด", lateN]];
    const total = `<section class="total"><p>หนังสือทั้งหมด</p><p class="num">${books.length.toLocaleString("th-TH")} <span>เล่ม</span></p>
<div class="meter" aria-hidden="true">${parts.map(([c, , n]) => `<i class="${c}" style="width:${pct(n, books.length)}%"></i>`).join("")}</div>
<ul class="legend">${parts.map(([c, label, n]) => `<li><i class="${c}"></i>${label}<b>${n}</b></li>`).join("")}</ul></section>`;

    const month = td.slice(0, 7);
    const stats = [
      ["ยืมวันนี้", loans.filter((l) => l.borrow_date === td).length],
      ["คืนวันนี้", loans.filter((l) => l.return_date === td).length],
      ["ยืมเดือนนี้", loans.filter((l) => l.borrow_date.startsWith(month)).length],
      ["สมาชิก", members.count ?? 0],
    ];
    const statHtml = `<dl class="stats">${stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v.toLocaleString("th-TH")}</dd></div>`).join("")}</dl>`;

    // ยืม-คืนย้อนหลัง 7 วัน
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(Date.parse(td) - (6 - i) * 86400000).toISOString().slice(0, 10);
      return { d, b: loans.filter((l) => l.borrow_date === d).length, r: loans.filter((l) => l.return_date === d).length };
    });
    const peak = Math.max(1, ...days.flatMap((x) => [x.b, x.r]));
    const week = `<div class="card"><h2>ยืม-คืน 7 วันล่าสุด</h2><div class="week">${days.map((x) =>
      `<div role="img" aria-label="${thai(x.d)} ยืม ${x.b} คืน ${x.r}"><div class="cols">${[["b", x.b], ["rt", x.r]].map(([c, n]) =>
        `<i class="${c}" style="height:${pct(n, peak)}%"><em>${n || ""}</em></i>`).join("")}</div><span>${Number(x.d.slice(8))}</span></div>`).join("")}</div>
<p class="key sm mut"><i class="b"></i>ยืม <i class="rt"></i>คืน</p></div>`;

    // หนังสือที่ถูกยืมบ่อย
    const count = new Map();
    for (const l of loans) {
      const c = count.get(l.book_id) || { title: l.books.title, n: 0 };
      c.n++; count.set(l.book_id, c);
    }
    const top = [...count.values()].sort((a, b) => b.n - a.n).slice(0, 5);
    const topHtml = top.map((t) => `<li><div class="row"><span>${esc(t.title)}</span><b>${t.n} ครั้ง</b></div>
<div class="track"><i style="width:${pct(t.n, top[0].n)}%"></i></div></li>`).join("");

    // แยกตามหมวด
    const cats = new Map();
    for (const b of books) {
      const k = b.category || "ไม่ระบุหมวด";
      const c = cats.get(k) || { all: 0, out: 0 };
      c.all++; if (!b.available) c.out++; cats.set(k, c);
    }
    const catHtml = [...cats].sort((a, b) => b[1].all - a[1].all).map(([k, c]) =>
      `<tr><th scope="row">${esc(k)}</th><td>${c.all}</td><td>${c.out}</td></tr>`).join("");

    const lateHtml = late.map((l) => `<div class="row late-row"><div>${esc(l.books.title)}<div class="mut sm">${esc(l.profiles.name)}</div></div>
<span class="chip r">เกิน ${-daysLeft(l.due_date)} วัน</span></div>`).join("");

    return { html: layout({ title: "สรุปยอด", sub: `ข้อมูล ณ ${thai(td)}`, nav: "summary", body: `${total}${statHtml}
<div class="card"><h2>เกินกำหนดคืน (${late.length})</h2>${lateHtml || empty("ไม่มีหนังสือเกินกำหนด")}</div>
${week}
<div class="card"><h2>ยืมบ่อยที่สุด</h2>${top.length ? `<ol class="top">${topHtml}</ol>` : empty("ยังไม่มีประวัติการยืม")}</div>
<div class="card"><h2>แยกตามหมวด</h2>${cats.size ? `<table class="cat"><thead><tr><th scope="col">หมวด</th><th scope="col">ทั้งหมด</th><th scope="col">ถูกยืม</th></tr></thead><tbody>${catHtml}</tbody></table>` : empty("ยังไม่มีหนังสือในระบบ")}</div>` }) };
  }

  // ───────────── Router ─────────────
  const PAGES = { "/": pageIndex, "/my": pageMy, "/staff": pageStaff, "/summary": pageSummary, "/login": pageLogin, "/register": pageRegister };

  async function route() {
    const mine = ++token;
    const [path, qs] = (location.hash.slice(1) || "/").split("?");
    const q = new URLSearchParams(qs || "");
    try {
      if (path === "/logout") {
        await sb.auth.signOut(); me = null;
        return nav("#/login");
      }
      const open = path === "/login" || path === "/register";
      if (!me && !open) return nav("#/login");
      if (me && open) return nav(me.role === "librarian" ? "#/staff" : "#/");
      if ((path === "/staff" || path === "/summary") && me.role !== "librarian") {
        flash("เมนูนี้สำหรับบรรณารักษ์เท่านั้น", "bad");
        return nav("#/");
      }
      const page = PAGES[path];
      if (!page) return nav("#/");
      const r = await page(q);
      if (mine !== token) return; // มีการเปลี่ยนหน้าระหว่างรอข้อมูล
      root.innerHTML = r.html;
      if (r.bind) r.bind();
      window.scrollTo(0, 0);
    } catch (err) {
      console.error(err);
      if (mine !== token) return;
      root.innerHTML = layout({ title: "เกิดข้อผิดพลาด", bare: !me, body:
        `<div class="alert bad"><p>เชื่อมต่อฐานข้อมูลไม่สำเร็จ: ${esc(err.message || err)}</p></div><p><a href="#/">ลองใหม่</a></p>` });
    }
  }

  window.addEventListener("hashchange", route);
  (async () => {
    try { await loadProfile(); } catch (e) { console.error(e); }
    route();
  })();
})();
