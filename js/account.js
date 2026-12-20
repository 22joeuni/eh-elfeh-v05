/* ايه الإفيه v0.4 — حسابات اللاعبين والشلل */
(function () {
  'use strict';
  var SB = 'https://pafrvbjcejxhthtafgsy.supabase.co';
  var KEY = 'sb_publishable_I22c_OOIwS0slj7kNybYiA_IExDOsES';
  var KEY_LS = 'efeh_acct_v1';
  var A = { player: null, group: null, groups: [] };

  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY_LS) || 'null');
      if (d && d.player) { A.player = d.player; A.group = d.group || null; }
    } catch (e) {}
  }
  function save() {
    try { localStorage.setItem(KEY_LS, JSON.stringify({ player: A.player, group: A.group })); } catch (e) {}
  }
  function rpc(fn, body) {
    return fetch(SB + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.json().then(function (d) {
        if (!r.ok) throw new Error((d && (d.message || d.hint)) || 'مشكلة في الاتصال');
        return d;
      });
    });
  }
  function get(path) {
    return fetch(SB + '/rest/v1/' + path, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } })
      .then(function (r) { return r.json(); });
  }
  function toast2(msg) { try { if (typeof toast === 'function') toast(msg); } catch (e) {} }
  function back() { return '<button class="back" data-act="home">‹ الرئيسية</button>'; }

  /* ---------- لينك الدعوة (?join=CODE) ---------- */
  var PENDING_JOIN = null;

  function gameBase() {
    var u = location.origin + location.pathname;
    return u.replace(/index\.html?$/i, '');
  }
  function inviteLink(code) {
    /* لينك الدعوة بيودّي دايمًا على النسخة اللايف (v0.3) مهما كانت النسخة اللي بتبعت */
    var base = gameBase().replace(/\/eh-elfeh-v4\/?$/, '/eh-elfeh-v3/');
    return base + '?join=' + encodeURIComponent(code || '');
  }
  function readJoinParam() {
    var code = '';
    try {
      var m = /[?&]join=([^&#]*)/.exec(location.search || '');
      if (m) code = decodeURIComponent(m[1] || '');
    } catch (e) { code = ''; }
    code = (code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
    if (!code) return;
    PENDING_JOIN = code;
    try { if (history.replaceState) history.replaceState(null, '', gameBase()); } catch (e) {}
  }
  function fallbackCopy(t) {
    try {
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  function copyText(t, cb) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(function () { cb(true); }, function () { cb(fallbackCopy(t)); });
        return;
      }
    } catch (e) {}
    cb(fallbackCopy(t));
  }
  function linkSheet(link, msg) {
    var box = document.createElement('div');
    box.className = 'sheet';
    box.innerHTML = '<div class="inner">' +
      '<h1 style="margin-top:0">لينك الدعوة</h1>' +
      '<p class="lede">' + esc(msg) + '</p>' +
      '<div class="field"><input id="lnk-txt" type="text" dir="ltr" readonly value="' + esc(link) + '" style="font-size:13px"></div>' +
      '<div class="btnrow"><button class="btn ghost" id="lnk-close">تمام</button></div></div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (e) { if (e.target === box) box.remove(); });
    box.querySelector('#lnk-close').onclick = function () { box.remove(); };
    var inp = box.querySelector('#lnk-txt');
    try { inp.focus(); inp.select(); } catch (e) {}
  }
  function doCopyLink() {
    if (!A.group) return;
    var link = inviteLink(A.group.code);
    copyText(link, function (ok) {
      if (ok) toast2('اتنسخ اللينك — ابعته لأصحابك');
      else linkSheet(link, 'مش عارف أنسخ لوحده — علّم على اللينك وانسخه.');
    });
  }
  function doWaLink() {
    if (!A.group) return;
    var link = inviteLink(A.group.code);
    var msg = 'تعالى نلعب ايه الإفيه\nشلة: ' + A.group.name + '\n' + link;
    var w = null;
    try { w = window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank'); } catch (e) {}
    if (!w) linkSheet(link, 'افتح واتساب وابعت اللينك ده.');
  }

  /* ---------- شاشة الحساب ---------- */
  function open() {
    if (!A.player) return renderForm();
    if (PENDING_JOIN) return renderJoin(PENDING_JOIN);
    if (!A.group) return renderGroups();
    return renderGroupHome();
  }

  function chip() {
    if (!A.player) return '<button class="pill" data-act="account" style="margin-inline-start:6px">👤 حساب</button>';
    return '<button class="pill teal" data-act="account" style="margin-inline-start:6px">👤 ' + esc(A.player.username) + '</button>';
  }

  function renderForm() {
    screen(
      topbar(back(), pill('حساب جديد')) +
      '<h1>مين معانا؟</h1>' +
      '<p class="lede">اسمك ورقم موبايلك ورقم سري ٤ أرقام.</p>' +
      (PENDING_JOIN ? '<p class="lede" style="color:var(--teal);font-weight:700">داخل على شلة بالكود <b dir="ltr">' + esc(PENDING_JOIN) + '</b> — كمّل بياناتك وهتدخل على طول.</p>' : '') +
      '<div class="field"><label>الاسم</label><input id="acc-un" type="text" maxlength="24" placeholder="اسمك في اللعبة" autocomplete="nickname"></div>' +
      '<div class="field"><label>رقم الموبايل</label><input id="acc-ph" type="tel" inputmode="tel" placeholder="01xxxxxxxxx" dir="ltr" autocomplete="tel"></div>' +
      '<div class="field"><label>رقم سري ٤ أرقام</label><input id="acc-pin" type="tel" inputmode="numeric" maxlength="4" pattern="[0-9]*" placeholder="••••" dir="ltr" style="letter-spacing:10px;text-align:center;font-size:22px" autocomplete="off"></div>' +
      '<p class="lede" style="font-size:13px">أول مرة تختار الرقم السري بنفسك، وبعد كده بتدخل بيه. مش بنبعته على الموبايل.</p>' +
      '<div id="acc-err" class="lede" style="color:var(--red);min-height:20px"></div>' +
      '<button class="btn primary" data-act="acc-save" style="margin-top:6px">يلا</button>'
    );
  }

  function savePlayer() {
    var un = (document.getElementById('acc-un') || {}).value || '';
    var ph = (document.getElementById('acc-ph') || {}).value || '';
    var pin = (document.getElementById('acc-pin') || {}).value || '';
    var err = document.getElementById('acc-err');
    un = un.trim(); ph = ph.trim(); pin = pin.replace(/\D/g, '');
    if (un.length < 2) { if (err) err.textContent = 'اكتب اسمك (حرفين على الأقل)'; return; }
    if (ph.replace(/\D/g, '').length < 8) { if (err) err.textContent = 'اكتب رقم موبايل صح'; return; }
    if (!/^[0-9]{4}$/.test(pin)) { if (err) err.textContent = 'الرقم السري ٤ أرقام'; return; }
    if (err) err.textContent = '';
    rpc('player_login', { p_username: un, p_phone: ph, p_pin: pin }).then(function (d) {
      if (!d.ok) {
        var m = {
          username_taken: 'الاسم ده متاخد، جرب اسم تاني',
          bad_phone: 'رقم الموبايل مش صح',
          bad_username: 'اكتب اسمك',
          bad_pin: 'الرقم السري ٤ أرقام',
          wrong_pin: 'الرقم السري غلط'
        }[d.error] || 'مش عارف أسجلك';
        if (err) err.textContent = m;
        return;
      }
      A.player = d.player;
      save();
      if (d.pin_created) toast2('اتحفظ رقمك السري');
      if (PENDING_JOIN) renderJoin(PENDING_JOIN); else renderGroups();
    }).catch(function (e) { if (err) err.textContent = e.message; });
  }

  /* ---------- اختيار الشلة ---------- */
  function renderGroups() {
    rpc('player_groups', { p_player: A.player.id }).then(function (d) {
      A.groups = (d && d.groups) || [];
      var list = A.groups.map(function (g) {
        return '<button class="mode" data-act="acc-pick" data-id="' + g.id + '" data-name="' + esc(g.name) + '" data-code="' + esc(g.code) + '">' +
          '<span class="body"><span class="txt"><span class="name">' + esc(g.name) + '</span>' +
          '<span class="desc">' + num(g.members) + ' عضو · كود ' + esc(g.code) + '</span></span></span></button>';
      }).join('');
      screen(
        topbar(back(), pill(A.player.username)) +
        '<h1>شلتك مين؟</h1>' +
        '<p class="lede">شلة جديدة بيطلع لها كود، أو ادخل بكود شلة موجودة.</p>' +
        (list ? '<div class="modes">' + list + '</div>' : '') +
        '<div class="btnrow" style="margin-top:10px">' +
        '<button class="btn primary" data-act="acc-new">شلة جديدة</button>' +
        '<button class="btn ghost" data-act="acc-join">عندي كود</button></div>' +
        '<div class="btnrow" style="margin-top:10px">' +
        '<button class="btn ghost" data-act="acc-edit">✏️ تعديل بياناتي</button></div>' +
        '<p class="foot" style="margin-top:14px"><button class="btn ghost" data-act="acc-out">خروج من الحساب</button></p>'
      );
    }).catch(function () {
      screen(topbar(back(), '') + '<h1>مش عارف أجيب الشلل</h1><p class="lede">جرب تاني.</p>');
    });
  }

  function renderNewGroup() {
    screen(
      topbar(back(), pill('شلة جديدة')) +
      '<h1>اسم الشلة؟</h1>' +
      '<p class="lede">هيطلع لك كود تبعته لأصحابك.</p>' +
      '<div class="field"><label>اسم الشلة</label><input id="grp-name" type="text" maxlength="30" placeholder="مثال: شلة الشارع"></div>' +
      '<div id="acc-err" class="lede" style="color:var(--red);min-height:20px"></div>' +
      '<button class="btn primary" data-act="acc-make">اعمل الشلة</button>'
    );
  }

  function renderJoin(preset) {
    var code = (preset || '').toUpperCase();
    screen(
      topbar(back(), pill('كود الشلة')) +
      '<h1>' + (code ? 'هتدخل شلة؟' : 'اكتب الكود') + '</h1>' +
      '<p class="lede">الكود ٦ حروف/أرقام.</p>' +
      (code ? '<p class="lede" id="grp-look" style="min-height:22px;font-weight:700">بيدور على الشلة…</p>' : '') +
      '<div class="field"><label>كود الشلة</label><input id="grp-code" type="text" maxlength="6" dir="ltr" value="' + esc(code) + '" style="text-transform:uppercase;letter-spacing:3px;text-align:center;font-size:24px" placeholder="ABC123"></div>' +
      '<div id="acc-err" class="lede" style="color:var(--red);min-height:20px"></div>' +
      '<button class="btn primary" data-act="acc-dojoin">ادخل</button>' +
      (code ? '<p class="foot" style="margin-top:12px"><button class="btn ghost" data-act="acc-canceljoin">مش عايز أدخل شلة</button></p>' : '')
    );
    if (code) lookupCode(code);
  }

  function lookupCode(code) {
    rpc('group_by_code', { p_code: code }).then(function (d) {
      var el = document.getElementById('grp-look');
      if (!el) return;
      if (d && d.ok && d.group) {
        el.style.color = 'var(--teal)';
        el.textContent = 'هتدخل شلة «' + d.group.name + '» — ' + num(d.group.members) + ' عضو';
      } else {
        el.style.color = 'var(--red)';
        el.textContent = 'مفيش شلة بالكود ده — يمكن الكود غلط أو الشلة اتقفلت.';
      }
    }).catch(function () {
      var el = document.getElementById('grp-look');
      if (el) el.textContent = '';
    });
  }

  function makeGroup() {
    var nm = ((document.getElementById('grp-name') || {}).value || '').trim();
    var err = document.getElementById('acc-err');
    if (nm.length < 2) { if (err) err.textContent = 'اكتب اسم الشلة'; return; }
    rpc('group_create', { p_player: A.player.id, p_name: nm }).then(function (d) {
      if (!d.ok) { if (err) err.textContent = 'مش عارف أعمل الشلة'; return; }
      A.group = d.group; save(); renderGroupHome();
    }).catch(function (e) { if (err) err.textContent = e.message; });
  }

  function doJoin() {
    var cd = ((document.getElementById('grp-code') || {}).value || '').trim().toUpperCase();
    var err = document.getElementById('acc-err');
    if (cd.length < 4) { if (err) err.textContent = 'اكتب الكود كامل'; return; }
    rpc('group_join', { p_player: A.player.id, p_code: cd }).then(function (d) {
      if (!d.ok) {
        if (err) err.textContent = d.error === 'no_group'
          ? 'مفيش شلة بالكود ده — اتأكد من الكود أو اطلب لينك جديد من صاحب الشلة'
          : (d.error === 'no_player' ? 'ادخل بحسابك الأول' : 'مش عارف أدخلك، جرب تاني');
        return;
      }
      A.group = d.group; PENDING_JOIN = null; save(); renderGroupHome();
      toast2('دخلت شلة ' + d.group.name);
    }).catch(function (e) { if (err) err.textContent = e.message; });
  }

  /* ---------- شاشة الشلة ---------- */
  function renderGroupHome() {
    var g = A.group;
    var head = topbar(back(), pill(g.code));
    screen(head + '<h1>' + esc(g.name) + '</h1>' +
      '<p class="lede">كود الشلة: <b dir="ltr" style="font-size:19px;letter-spacing:2px">' + esc(g.code) + '</b></p>' +
      '<div style="margin-top:6px">' +
      '<button class="btn primary" data-act="acc-copy">🔗 انسخ لينك الدعوة</button></div>' +
      '<div style="margin-top:10px">' +
      '<button class="btn ghost" data-act="acc-wa">📤 ابعتها واتساب</button></div>' +
      '<h2 style="margin:14px 0 6px">الترتيب</h2>' +
      '<div id="acc-board" class="board"><p class="lede">بيحمّل…</p></div>' +
      '<div class="btnrow" style="margin-top:14px">' +
      '<button class="btn primary" data-act="home">العب</button>' +
      '<button class="btn ghost" data-act="acc-switch">شلة تانية</button></div>' +
      '<div class="btnrow" style="margin-top:10px">' +
      '<button class="btn ghost" data-act="acc-edit">✏️ تعديل بياناتي</button></div>' +
      '<div class="btnrow" style="margin-top:10px">' +
      '<button class="btn ghost" data-act="acc-leave" style="color:var(--red)">اطلع من الشلة</button></div>' +
      '<p class="foot" style="margin-top:12px"><button class="btn ghost" data-act="acc-out">خروج من الحساب</button></p>');
    loadBoard();
  }

  function loadBoard() {
    if (!A.group) return;
    var rank = [];
    get('group_ranking?select=player_id,username,points,games,best&group_id=eq.' + A.group.id + '&order=points.desc,username.asc')
      .then(function (rows) {
        rank = rows || [];
        var box = document.getElementById('acc-board');
        if (!box) return;
        if (!rows || !rows.length) { box.innerHTML = '<p class="lede">لسه محدش لعب.</p>'; return; }
        box.innerHTML = rows.map(function (r, i) {
          return '<div class="row' + (i === 0 && r.points > 0 ? ' win' : '') + '"><span>' + num(i + 1) + '. ' + esc(r.username) +
            '</span><b>' + num(r.points) + '</b></div>';
        }).join('') + '<p class="lede" style="margin-top:8px;font-size:12px">النقط = مجموع اللي جابه في سينجل بائس. الجلسات الجماعية بتتسجل في النشاط.</p>';
        return get('game_results?select=mode,points,total,winner_name,played_at,player_id&group_id=eq.' + A.group.id + '&order=played_at.desc&limit=6');
      })
      .then(function (res) {
        if (!res || !res.length) return;
        var box = document.getElementById('acc-board');
        if (!box) return;
        var names = { single: 'سينجل', judge: 'حكم', pass: 'ما تباصي', nowords: 'صوتك ميطلعش' };
        box.innerHTML += '<h2 style="margin:14px 0 6px;font-size:16px">آخر الجلسات</h2>' + res.map(function (r) {
          var pname = '';
          for (var k = 0; k < rank.length; k++) { if (rank[k].player_id === r.player_id) pname = rank[k].username; }
          var who = r.winner_name ? ('الكسبان: ' + esc(r.winner_name)) : (pname ? esc(pname) : 'جلسة');
          var pts = (r.points != null) ? (' — ' + num(r.points) + (r.total ? '/' + num(r.total) : '') + ' نقط') : '';
          return '<p class="lede" style="margin:2px 0">' + esc(names[r.mode] || r.mode) + ': ' + who + pts + '</p>';
        }).join('');
      })
      .catch(function () {});
  }

  /* ---------- تسجيل النتايج ---------- */
  function record(mode, points, total, winner) {
    if (!A.player || !A.group) return;
    rpc('result_add', {
      p_player: A.player.id, p_group: A.group.id, p_mode: mode,
      p_points: (points == null ? null : points), p_total: (total == null ? null : total),
      p_winner: winner || null
    }).catch(function () {});
  }

  function leaveGroup() {
    if (!A.player || !A.group) return;
    var g = A.group;
    var box = document.createElement('div');
    box.className = 'sheet';
    box.innerHTML = '<div class="inner">' +
      '<h1 style="margin-top:0">تطلع من ' + esc(g.name) + '؟</h1>' +
      '<p class="lede">هتتشال من الشلة والترتيب، ولو عايز ترجع تاني هتحتاج الكود من حد فيها.</p>' +
      '<div id="lv-err" class="lede" style="color:var(--red);min-height:18px"></div>' +
      '<div class="btnrow"><button class="btn ghost" id="lv-no">لا</button>' +
      '<button class="btn primary" id="lv-yes">اطلع</button></div></div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (e) { if (e.target === box) box.remove(); });
    var no = box.querySelector('#lv-no');
    no.onclick = function () { box.remove(); };
    box.querySelector('#lv-yes').onclick = function () {
      var btn = this; btn.disabled = true; btn.textContent = '...';
      rpc('group_leave', { p_player: A.player.id, p_group: g.id }).then(function (d) {
        if (!d.ok) { box.querySelector('#lv-err').textContent = 'مش عارف أطلعك، جرب تاني'; btn.disabled = false; btn.textContent = 'اطلع'; return; }
        box.remove();
        A.group = null; save();
        renderGroups();
        toast2(d.removed_group ? 'طلع، والشلة اتقفلت لأنها فضيت' : 'طلعت من الشلة');
      }).catch(function (e) { box.querySelector('#lv-err').textContent = e.message; btn.disabled = false; btn.textContent = 'اطلع'; });
    };
  }

  function onAction(act, el) {
    if (act === 'home') PENDING_JOIN = null;
    if (act === 'account') { open(); return true; }
    if (act === 'acc-save') { savePlayer(); return true; }
    if (act === 'acc-new') { renderNewGroup(); return true; }
    if (act === 'acc-join') { renderJoin(); return true; }
    if (act === 'acc-make') { makeGroup(); return true; }
    if (act === 'acc-dojoin') { doJoin(); return true; }
    if (act === 'acc-pick') {
      A.group = { id: el.dataset.id, name: el.dataset.name, code: el.dataset.code };
      save(); renderGroupHome(); return true;
    }
    if (act === 'acc-edit') { renderEdit(); return true; }
    if (act === 'acc-del') { confirmDelete(); return true; }
    if (act === 'acc-saveedit') { doEdit(); return true; }
    if (act === 'acc-backgrp') { open(); return true; }
    if (act === 'acc-copy') { doCopyLink(); return true; }
    if (act === 'acc-wa') { doWaLink(); return true; }
    if (act === 'acc-canceljoin') { PENDING_JOIN = null; if (A.group) renderGroupHome(); else renderGroups(); return true; }
    if (act === 'acc-switch') { A.group = null; save(); renderGroups(); return true; }
    if (act === 'acc-leave') { leaveGroup(); return true; }
    if (act === 'w-mode') { weekly(el.dataset.mode); return true; }
    if (act === 'acc-out') {
      A.player = null; A.group = null; save();
      if (typeof renderHome === 'function') renderHome();
      return true;
    }
    return false;
  }

  /* ---------- تعديل بياناتي ---------- */
  function renderEdit() {
    var p = A.player || {};
    var pinStyle = 'letter-spacing:10px;text-align:center;font-size:22px';
    screen(
      topbar(back(), pill('تعديل بياناتي')) +
      '<h1>بياناتك</h1>' +
      '<p class="lede">الاسم بيظهر في الترتيب. الموبايل هو اللي بتدخل بيه.</p>' +
      '<div class="field"><label>الاسم</label><input id="ed-un" type="text" maxlength="24" value="' + esc(p.username || '') + '" autocomplete="nickname"></div>' +
      '<div class="field"><label>رقم الموبايل</label><input id="ed-ph" type="tel" inputmode="tel" dir="ltr" value="' + esc(p.phone || '') + '" autocomplete="tel"></div>' +
      '<div class="field"><label>الرقم السري الحالي (لازم)</label><input id="ed-pin" type="tel" inputmode="numeric" maxlength="4" dir="ltr" placeholder="••••" style="' + pinStyle + '" autocomplete="off"></div>' +
      '<div class="field"><label>رقم سري جديد (اختياري)</label><input id="ed-npin" type="tel" inputmode="numeric" maxlength="4" dir="ltr" placeholder="••••" style="' + pinStyle + '" autocomplete="off"></div>' +
      '<div class="field"><label>تأكيد الرقم السري الجديد</label><input id="ed-npin2" type="tel" inputmode="numeric" maxlength="4" dir="ltr" placeholder="••••" style="' + pinStyle + '" autocomplete="off"></div>' +
      '<p class="lede" style="font-size:13px">لو غيرت الموبايل، من دلوقتي بتدخل بالرقم الجديد، والقديم مبقاش يفتح حسابك.</p>' +
      '<div id="acc-err" class="lede" style="color:var(--red);min-height:20px"></div>' +
      '<button class="btn primary" data-act="acc-saveedit">احفظ</button>' +
      '<div class="btnrow" style="margin-top:14px">' +
      '<button class="btn ghost" data-act="acc-del" style="color:var(--red)">🗑 حذف حسابي</button></div>' +
      '<p class="foot" style="margin-top:12px"><button class="btn ghost" data-act="acc-backgrp">رجوع</button></p>'
    );
  }

  function doEdit() {
    if (!A.player) return renderForm();
    var val = function (id) { return ((document.getElementById(id) || {}).value || ''); };
    var un = val('ed-un').trim();
    var ph = val('ed-ph').trim();
    var pin = val('ed-pin').replace(/\D/g, '');
    var np = val('ed-npin').replace(/\D/g, '');
    var np2 = val('ed-npin2').replace(/\D/g, '');
    var err = document.getElementById('acc-err');
    var bad = function (m) { if (err) err.textContent = m; };
    if (un.length < 2) return bad('اكتب اسمك (حرفين على الأقل)');
    if (ph.replace(/\D/g, '').length < 8) return bad('اكتب رقم موبايل صح');
    if (!/^[0-9]{4}$/.test(pin)) return bad('اكتب الرقم السري الحالي (٤ أرقام)');
    if (np || np2) {
      if (!/^[0-9]{4}$/.test(np)) return bad('الرقم السري الجديد ٤ أرقام');
      if (np !== np2) return bad('الرقم السري الجديد مش زي التأكيد');
    }
    if (err) err.textContent = '';
    var btn = document.querySelector('[data-act=acc-saveedit]');
    if (btn) { btn.disabled = true; btn.textContent = '...'; }
    rpc('player_update', { p_player: A.player.id, p_pin: pin, p_username: un, p_phone: ph, p_new_pin: np || null }).then(function (d) {
      if (!d.ok) {
        var m = {
          wrong_pin: 'الرقم السري الحالي غلط',
          phone_taken: 'الرقم ده متسجل بحساب تاني',
          username_taken: 'الاسم ده متاخد، جرب اسم تاني',
          bad_phone: 'رقم الموبايل مش صح',
          bad_username: 'اكتب اسمك',
          bad_pin: 'الرقم السري الجديد ٤ أرقام',
          no_player: 'مش لاقي حسابك',
          no_pin: 'حسابك مش متسجل عليه رقم سري'
        }[d.error] || 'مش عارف أحفظ التعديل';
        bad(m);
        if (btn) { btn.disabled = false; btn.textContent = 'احفظ'; }
        return;
      }
      A.player = d.player; save();
      if (d.nothing) { toast2('مفيش حاجة اتغيرت'); open(); return; }
      var changed = [];
      if (d.name_changed) changed.push('الاسم');
      if (d.phone_changed) changed.push('الموبايل');
      if (d.pin_changed) changed.push('الرقم السري');
      editDone(changed, !!d.phone_changed);
    }).catch(function (e) {
      bad(e.message);
      if (btn) { btn.disabled = false; btn.textContent = 'احفظ'; }
    });
  }

  function editDone(changed, phoneChanged) {
    var box = document.createElement('div');
    box.className = 'isheet-wrap';
    box.innerHTML = '<div class="isheet" role="dialog" aria-modal="true">' +
      '<h2>اتحفظ</h2>' +
      '<p class="lede">اتغير: ' + esc(changed.join(' و ')) + '.</p>' +
      (phoneChanged ? '<p class="lede" style="font-weight:700">من دلوقتي بتدخل برقم ' + esc(A.player.phone) + ' — الرقم القديم مبقاش يفتح حسابك.</p>' : '') +
      '<button class="btn primary" id="ed-ok">تمام</button></div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (e) { if (e.target === box) box.remove(); });
    box.querySelector('#ed-ok').onclick = function () { box.remove(); open(); };
  }

  /* ---------- حذف الحساب ---------- */
  function confirmDelete() {
    if (!A.player) return renderForm();
    var box = document.createElement('div');
    box.className = 'isheet-wrap';
    box.innerHTML = '<div class="isheet" role="dialog" aria-modal="true">' +
      '<h2>تحذف حسابك؟</h2>' +
      '<p class="lede">هيتشال خالص:</p>' +
      '<ol class="dellist" style="margin:0 0 10px;padding-inline-start:20px;font-weight:700;line-height:1.9">' +
      '<li>الحساب بالاسم والرقم — وتقدر تعمل حساب جديد بنفس الاسم والرقم.</li>' +
      '<li>نقطك وكل جلساتك المحفوظة في الشلة.</li>' +
      '<li>عضويتك في الشلة — هتطلع منها، ولو كنت صاحبها الشلة نفسها بتفضل للباقين، ولو مافيش حد تاني فيها بتتقفل.</li>' +
      '</ol>' +
      '<p class="lede">الحذف مش بيرجع، ومش محتاج رقمك السري.</p>' +
      '<div class="field"><label>اكتب «احذف» عشان تأكد</label><input id="del-word" type="text" placeholder="احذف" autocomplete="off"></div>' +
      '<div id="del-err" class="lede" style="color:var(--red);min-height:18px"></div>' +
      '<button class="btn primary" id="del-yes" disabled style="opacity:.5;margin-top:4px">احذف نهائيًا</button>' +
      '<button class="btn ghost" id="del-no" style="margin-top:8px">لا، خليه</button></div>';
    document.body.appendChild(box);
    var yes = box.querySelector('#del-yes');
    var word = box.querySelector('#del-word');
    var err = box.querySelector('#del-err');
    word.oninput = function () {
      var ok = word.value.trim() === 'احذف';
      yes.disabled = !ok;
      yes.style.opacity = ok ? '1' : '.5';
    };
    box.addEventListener('click', function (e) { if (e.target === box) box.remove(); });
    box.querySelector('#del-no').onclick = function () { box.remove(); };
    yes.onclick = function () {
      if (word.value.trim() !== 'احذف') { err.textContent = 'اكتب «احذف» بالظبط'; return; }
      var p = A.player;
      yes.disabled = true; yes.textContent = '...';
      rpc('player_delete', { p_player: p.id, p_phone: p.phone }).then(function (d) {
        if (!d.ok) {
          err.textContent = d.error === 'phone_mismatch'
            ? 'رقم الموبايل مش مطابق للحساب — جرب تاني'
            : 'مش عارف أحذف الحساب، جرب تاني';
          yes.disabled = false; yes.textContent = 'احذف نهائيًا';
          return;
        }
        box.remove();
        A.player = null; A.group = null; save();
        toast2('اتحذف حسابك');
        if (typeof renderHome === 'function') renderHome();
      }).catch(function (e) {
        err.textContent = e.message;
        yes.disabled = false; yes.textContent = 'احذف نهائيًا';
      });
    };
  }

  /* داشبورد الشلل — أعلى شلة في كل مود، آخر ٧ أيام */
  var WMODES = [
    { key: 'voice', name: 'علي صوتك', title: 'أكتر شلة عاملة دوشة', ico: '🎤' },
    { key: 'judge', name: 'الحكم نو فير', title: 'أكتر شلة نرجسية', ico: '👑' },
    { key: 'pass', name: 'ما تباصي', title: 'أكتر شلة مش بتخبي حاجة', ico: '👀' },
    { key: 'nowords', name: 'صوتك ميطلعش', title: 'أكتر شلة بتفهم بالإشارة', ico: '🤫' },
    { key: 'single', name: 'سينجل بائس', title: 'أكتر شلة بتلعب لوحدها', ico: '📱' }
  ];
  var W = { mode: 'all', rows: [], groups: [], loaded: false };

  function weekly(mode) {
    if (mode) W.mode = mode;
    var box = document.getElementById('weekly-board');
    if (!box) return;
    if (!W.loaded) {
      var since = new Date(Date.now() - 7 * 864e5).toISOString();
      get('groups?select=id,name,code').then(function (g) {
        W.groups = g || [];
        return get('game_results?select=group_id,mode,points&played_at=gte.' + encodeURIComponent(since));
      }).then(function (rows) {
        W.rows = rows || [];
        W.loaded = true;
        drawWeekly();
      }).catch(function () {
        var b = document.getElementById('weekly-board');
        if (b) b.innerHTML = '<p class="lede">الداشبورد محتاج نت.</p>';
      });
      return;
    }
    drawWeekly();
  }

  function aggFor(mode) {
    var names = {}, agg = {};
    W.groups.forEach(function (g) { names[g.id] = g.name; });
    W.rows.forEach(function (r) {
      if (!r.group_id || !names[r.group_id]) return;
      if (mode !== 'all' && r.mode !== mode) return;
      agg[r.group_id] = (agg[r.group_id] || 0) + (r.points || 0);
    });
    return Object.keys(agg).map(function (id) { return { name: names[id], pts: agg[id] }; })
      .sort(function (a, b) { return b.pts - a.pts || a.name.localeCompare(b.name, 'ar'); });
  }

  function rowsHtml(list, limit) {
    if (!list.length) return '<p class="lede">لسه مفيش جولات في المود ده.</p>';
    return list.slice(0, limit || 99).map(function (x, i) {
      return '<div class="row' + (i === 0 && x.pts > 0 ? ' win' : '') + '"><span>' + num(i + 1) + '. ' + esc(x.name) + '</span><b>' + num(x.pts) + '</b></div>';
    }).join('');
  }

  function drawWeekly() {
    var box = document.getElementById('weekly-board');
    if (!box) return;
    var chips = '<div class="chips wchips">' +
      '<button class="chip' + (W.mode === 'all' ? ' on' : '') + '" data-act="w-mode" data-mode="all">الكل</button>' +
      WMODES.map(function (m) {
        return '<button class="chip' + (W.mode === m.key ? ' on' : '') + '" data-act="w-mode" data-mode="' + m.key + '">' + m.ico + ' ' + esc(m.name) + '</button>';
      }).join('') + '</div>';
    var body;
    if (W.mode === 'all') {
      body = WMODES.map(function (m) {
        var list = aggFor(m.key);
        return '<h3 class="wtitle">' + m.ico + ' ' + esc(m.title) + '</h3>' +
          '<div class="board">' + rowsHtml(list, 3) + '</div>';
      }).join('');
    } else {
      var mm = WMODES.filter(function (x) { return x.key === W.mode; })[0];
      body = '<h3 class="wtitle">' + mm.ico + ' ' + esc(mm.title) + '</h3>' +
        '<div class="board">' + rowsHtml(aggFor(W.mode)) + '</div>';
    }
    box.innerHTML = chips + body +
      '<p class="lede" style="margin-top:6px;font-size:12px">نقط الشلل في آخر ٧ أيام، كل مود لوحده، وبتتحدث كل أسبوع.</p>';
  }

  readJoinParam();
  load();
  window.ACC = {
    chip: chip,
    open: open,
    handle: onAction,
    singleEnd: function (score, target) { record('single', score, target, null); },
    voiceEnd: function (points, total) { record('voice', points, total, null); },
    weekly: weekly,
    groupEnd: function (mode, winner) { record(mode || 'group', null, null, winner); },
    player: function () { return A.player; },
    group: function () { return A.group; }
  };

  /* لينك دعوة: افتح شاشة الانضمام لوحدها، ولو الصفحة الرئيسية رجعت ترسم بعدنا نفتحها تاني */
  function kickJoin() {
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      if (!PENDING_JOIN || tries > 14) { clearInterval(iv); return; }
      if (document.getElementById('grp-code') || document.getElementById('acc-un')) { clearInterval(iv); return; }
      try { open(); } catch (e) {}
    }, 250);
    setTimeout(function () {
      if (document.getElementById('grp-code') || document.getElementById('acc-un')) return;
      try { if (PENDING_JOIN) open(); } catch (e) {}
    }, 40);
  }
  if (PENDING_JOIN) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kickJoin);
    else kickJoin();
  }
})();
