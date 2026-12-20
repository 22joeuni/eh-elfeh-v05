'use strict';
/* ايه الإفيه - تطبيق صفحة واحدة */
const $ = (s, el) => (el || document).querySelector(s);
const app = document.getElementById('app');
let ALL = (window.ITEMS || []).slice();
let CATS = ['الكل', 'ميم', 'مثل', 'جملة'];
const AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const num = n => (+n === 0 ? '0' : String(n).replace(/\d/g, d => AR[+d]));

/* ---------- مطابقة الإجابة المصرية ---------- */
const TASH = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
/* نورملايز مصري: همزات، تاء مربوطة، ألف مقصورة، تشكيل، تطويل، مسافات، وحروف مكررة */
function normSp(v) {
  return String(v == null ? '' : v)
    .replace(TASH, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/[ئء]/g, 'ي')
    .replace(/[^\u0621-\u064Aa-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
const squash = s => s.replace(/(.)\1+/g, '$1');
const normAr = v => squash(normSp(v).replace(/\s+/g, ''));
const stripAl = t => t.replace(/(^|\s)ال/g, '$1');
function wordsAr(v) { return normSp(v).split(' ').filter(Boolean).map(w => squash(stripAl(w))); }
function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = [], cur = [];
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    const t = prev; prev = cur; cur = t;
  }
  return prev[n];
}
/* صح لو: نفس الكلام بعد النورملايز، أو فرق إملائي بسيط، أو كتب جزء من كلمات الإجابة */
function answerMatches(guess, target) {
  const gW = wordsAr(guess), tW = wordsAr(target);
  if (!gW.length || !tW.length) return false;
  const g = normAr(guess), t = normAr(target);
  if (!g || !t) return false;
  if (g === t) return true;
  if (squash(stripAl(normSp(guess)).replace(/\s+/g, '')) === squash(stripAl(normSp(target)).replace(/\s+/g, ''))) return true;
  // اختلاف إملائي بسيط: حرفين، أو ربع الطول في الإجابات الطويلة
  const allowed = t.length >= 12 ? Math.floor(t.length * 0.25) : (t.length <= 4 ? 1 : 2);
  if (lev(g, t) <= allowed) return true;
  // كتب جزء من كلمات الإجابة (مثال: "حبيب امي" لـ "حبيب مين امي")
  if (gW.length < tW.length) {
    const used = [];
    let all = true;
    for (let k = 0; k < gW.length; k++) {
      const w = gW[k];
      let hit = -1;
      for (let i = 0; i < tW.length; i++) {
        if (used.indexOf(i) >= 0) continue;
        if (tW[i] === w || (w.length >= 3 && lev(w, tW[i]) <= 1)) { hit = i; break; }
      }
      if (hit < 0) { all = false; break; }
      used.push(hit);
    }
    if (all) {
      const ratio = gW.length / tW.length;
      let longest = tW[0];
      for (let i = 1; i < tW.length; i++) if (tW[i].length > longest.length) longest = tW[i];
      const hasKey = gW.some(w => w === longest || (w.length >= 3 && lev(w, longest) <= 1));
      if (ratio >= 0.5 || hasKey) return true;
    }
  }
  return false;
}
const S = {
  cat: 'الكل', mode: null, deck: [], i: 0, score: 0, correct: 0, asked: 0,
  players: [], scores: [], turn: 0, round: 1, n: 4, seconds: 60,
  team: 0, teams: [0, 0], nwHits: 0, nwSkips: 0, timer: null, left: 0, locked: false, wakeLock: null,
  target: 10, judgeMode: 'fixed', judgeIdx: 0
};

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function shuffle(a) {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = x[i]; x[i] = x[j]; x[j] = t; }
  return x;
}
function pool(cat) { return cat === 'الكل' ? ALL.slice() : ALL.filter(x => x.cat === cat); }
function deckFor(cat, n) { const p = shuffle(pool(cat)); return p.slice(0, Math.min(n, p.length)); }
function sfx(name) { try { if (window.SFX && window.SFX[name]) window.SFX[name](); } catch (e) {} }
function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

function toast(msg) {
  let t = $('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1800);
}

const CONFETTI_COLORS = ['#D2232A', '#1E7F72', '#E0A03C', '#14201F', '#B4372C', '#EFE0BE'];
function confetti(n) {
  const wrap = document.createElement('div');
  wrap.className = 'confetti';
  const k = n || 46;
  for (let i = 0; i < k; i++) {
    const s = document.createElement('i');
    s.className = 'conf';
    s.style.left = (Math.random() * 100) + '%';
    s.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    s.style.setProperty('--x', (Math.random() * 120 - 60) + 'px');
    s.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
    s.style.setProperty('--d', (0.9 + Math.random() * 0.7) + 's');
    s.style.animationDelay = (Math.random() * 0.25) + 's';
    s.style.width = (6 + Math.random() * 7) + 'px';
    s.style.height = (9 + Math.random() * 9) + 'px';
    wrap.appendChild(s);
  }
  document.body.appendChild(wrap);
  setTimeout(() => wrap.remove(), 1900);
}

function soundBtn() {
  const m = window.SFX && window.SFX.isMuted();
  return '<button class="soundbtn" id="sndbtn" data-act="sound" aria-label="' + (m ? 'شغّل الصوت' : 'اقفل الصوت') + '">' + (m ? 'صامت' : 'صوت') + '</button>';
}
function brand() { return '<div class="brand"><img class="brand-mark" src="icons/logo.svg" alt="" width="32" height="32">ايه <em>الإفيه</em></div>'; }
function backBtn() { return '<button class="back" data-act="home">‹ الرئيسية</button>'; }
function pill(txt, cls) { return '<span class="pill' + (cls ? ' ' + cls : '') + '">' + txt + '</span>'; }
function topbar(right, left) { return '<div class="topbar"><div>' + (right || brand()) + '</div><div>' + (left || '') + '</div></div>'; }

/* ---------- موسيقى المنيو: بتشتغل في الرئيسية بس، وبتقف أول ما اللعبة تبدأ ---------- */
const MENU_SRC = 'media/menu.mp3';
const MENU = { el: null, playing: false };
let ON_HOME = false;
function menuEl() {
  if (!MENU.el) {
    MENU.el = new Audio(MENU_SRC);
    MENU.el.loop = true; MENU.el.volume = 0.45; MENU.el.preload = 'none';
  }
  return MENU.el;
}
function menuOn(force) {
  if (!MENU_SRC || !ON_HOME || MENU.playing) return;
  if (window.SFX && window.SFX.isMuted()) { if (force) window.SFX.setMuted(false); else return; }
  MENU.playing = true;
  const chip = document.querySelector('.musicbtn'); if (chip) chip.remove();
  try {
    const pr = menuEl().play();
    if (pr && pr.catch) pr.catch(function () { MENU.playing = false; musicChip(); });
  } catch (e) { MENU.playing = false; musicChip(); }
}
function musicChip() {
  if (!MENU_SRC || !ON_HOME || MENU.playing || window.SFX && window.SFX.isMuted()) return;
  if (document.querySelector('.musicbtn')) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'musicbtn'; b.setAttribute('data-act', 'music');
  b.textContent = '🎵 شغّل الموسيقى';
  document.body.appendChild(b);
}
function menuOff() {
  MENU.playing = false;
  if (!MENU.el) return;
  try { MENU.el.pause(); MENU.el.currentTime = 0; } catch (e) {}
}

function screen(html, home) {
  ON_HOME = !!home;
  app.innerHTML = soundBtn() + '<div class="screen">' + html + '</div>';
  window.scrollTo(0, 0);
  if (home) { menuOn(); setTimeout(musicChip, 500); }
  else {
    menuOff();
    /* زرار الموسيقى كان بيفضل معلّق فوق شاشات اللعب ويغطي أزرار تحتها */
    const mb = document.querySelector('.musicbtn');
    if (mb && mb.parentNode) mb.parentNode.removeChild(mb);
  }
}
function bump(el) { if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

/* ---------- قطع الوسائط ---------- */
function shot(src, cls) {
  if (!src) return '';
  return '<div class="shot' + (cls ? ' ' + cls : '') + '"><img src="' + esc(src) + '" alt=""></div>';
}
function ansbox(it, big) {
  return '<div class="ansbox' + (big ? ' big' : '') + '"><span class="lbl">الإجابة</span><span class="val">' + esc(it.answer) + '</span>' +
    (it.src ? '<span class="src">' + esc(it.src) + '</span>' : '') + '</div>';
}
function videoCard(it) {
  const v = it.video || {};
  const url = 'https://www.youtube.com/watch?v=' + v.id + (v.start ? '&t=' + v.start + 's' : '');
  return '<div class="vid" data-act="play" data-id="' + esc(v.id) + '" data-start="' + (v.start || 0) + '" data-end="' + (v.end || 0) + '">' +
    '<div class="playarea">' + shot(it.reveal, 'poster') +
    '<button class="playbtn" type="button">▶ شغّل الفيديو</button></div>' +
    '<a class="vidlink" href="' + esc(url) + '" target="_blank" rel="noopener">مش شغال؟ افتحه على يوتيوب</a></div>';
}
function mediaBlock(it) {
  if (it.video) return videoCard(it);
  if (it.reveal) return shot(it.reveal, 'big');
  return '';
}

/* ---------- الرئيسية ---------- */
const MODES = [
  { key: 'single', cls: 'm1', n: '١', ico: '', name: 'سينجل بائس', desc: 'لوحدك مع الموبايل. اكتب إجابتك واللعبة هتصحّحها.' },
  { key: 'judge', cls: 'm2', n: '٢', ico: '', name: 'الحكم نو فير', desc: 'انت الحكم. بتقرا السؤال والإجابة، وبتقرر مين عرف.' },
  { key: 'pass', cls: 'm3', n: '٣', ico: '', name: 'ما تباصي', desc: 'كل لاعب بياخد سؤاله. عرفت؟ بتكمل. غلطت؟ الدور بيروح للي بعدك.' },
  { key: 'nowords', cls: 'm4', n: '٤', ico: '', name: 'صوتك ميطلعش', desc: 'فريقين. شرح بالإيماء بس، والوقت بيجري.' },
  { key: 'voice', cls: 'm5', n: '٥', ico: '', name: 'علي صوتك', desc: 'إجابتك بالصوت. لازم تبقى صح، وأعلى صوت = نقط أكتر.' }
];

function renderHome() {
  S.mode = null;
  const counts = {};
  CATS.forEach(c => { counts[c] = pool(c).length; });
  const chips = CATS.map(c =>
    '<button class="chip' + (S.cat === c ? ' on' : '') + '" data-act="cat" data-cat="' + esc(c) + '">' +
    esc(c) + (c !== 'الكل' ? '<b>' + num(counts[c]) + '</b>' : '') + '</button>').join('');
  const cards = shuffle(MODES).map((m, mi) =>
    '<button class="mode ' + m.cls + '" data-act="mode" data-mode="' + m.key + '">' +
    '<span class="band"><span class="n">' + num(mi + 1) + '</span></span>' +
    '<span class="body"><span class="txt"><span class="name">' + m.name + '</span>' +
    '<span class="desc">' + m.desc + '</span></span></span></button>').join('');
  screen(
    topbar(brand(), pill(num(ALL.length) + ' سؤال') + (window.ACC ? ACC.chip() : '')) +
    '<div class="hero"><h1>امسح. اكشف.<br>واضحك.</h1><div class="sub">' + num(ALL.length) + ' سؤال مصري في ' + num(MODES.length) + ' ألعاب</div></div>' +
    '<div class="chips">' + chips + '</div>' +
    '<div class="modes">' + cards + '</div>' +
    '<div class="installbox">' +
    '<button class="btn primary" data-act="install">حفظ اللعبة على الهوم سكرين</button>' +
    '<button class="btn ghost" data-act="apk">تحميل الـ APK</button>' +
    '<p class="foot" style="margin-top:8px">اللعبة بتتثبّت زي أي تطبيق وبتشتغل أوفلاين.</p>' +
    '</div>' +
    '<h2 class="homeh">الشلل — آخر ٧ أيام</h2>' +
    '<div id="weekly-board" class="board"><p class="lede">بيحمّل…</p></div>' +
    '<p class="foot" style="padding-bottom:72px">أمثال وجمل وميمز. شغالة أوفلاين وبتتثبّت على الشاشة.<span class="ver">v0.5 · build 2</span></p>',
    true
  );
  if (window.ACC && ACC.weekly) { try { ACC.weekly(); } catch (e) {} }
}

/* ---------- كارت السؤال ---------- */
function qCard(it, opts) {
  opts = opts || {};
  const hint = it.hint ? '<p class="hint">' + esc(it.hint) + '</p>' : '';
  return '<div class="qcard' + (opts.open ? ' judge' : '') + '">' +
    '<div class="band"><span>' + esc(it.cat || 'سؤال') + '</span><span>' + esc(opts.label || 'ايه الإفيه') + '</span></div>' +
    '<div class="body">' + shot(it.img) +
    '<p class="prompt">' + esc(it.prompt) + '</p>' + hint +
    (opts.open ? ansbox(it, true) : '') + '</div></div>';
}

/* ---------- الفوز والنقط ---------- */
function atTarget(scores) { for (let i = 0; i < scores.length; i++) if (scores[i] >= S.target) return i; return -1; }
function scoreChips(names, scores) {
  return '<div class="chips scores">' + names.map(function (p, i) {
    const hot = scores[i] > 0 && scores[i] >= S.target - 2;
    return '<span class="chip score' + (hot ? ' hot' : '') + '">' + esc(p) + '<b>' + num(scores[i]) + '</b></span>';
  }).join('') + '</div>';
}
function renderWin(names, scores, i, againAct) {
  confetti(80); sfx('win');
  if (window.ACC) ACC.groupEnd(S.mode || 'game', names[i]);
  const rows = names.map(function (p, k) {
    return '<div class="row' + (k === i ? ' win' : '') + '"><span>' + esc(p) + '</span><b>' + num(scores[k]) + '</b></div>';
  }).join('');
  screen(
    topbar(backBtn(), pill('اللعبة خلصت')) +
    '<h1>الكسبان: ' + esc(names[i]) + '</h1>' +
    '<p class="lede">وصل ' + num(S.target) + ' نقط. عايز تلعب جولة تانية؟</p>' +
    '<div class="board">' + rows + '</div>' +
    '<div class="btnrow" style="margin-top:10px"><button class="btn ghost" data-act="home">الرئيسية</button>' +
    '<button class="btn primary" data-act="' + againAct + '">جولة تانية</button></div>'
  );
}

/* ---------- سينجل بائس ---------- */
function startSingle() {
  S.mode = 'single'; S.deck = deckFor(S.cat, 999); S.i = 0; S.score = 0;
  if (!S.deck.length) { toast('مفيش أسئلة في القسم ده'); return; }
  renderSingle();
}
function renderSingle() {
  if (S.i >= S.deck.length) return renderSingleEnd();
  const it = S.deck[S.i];
  screen(
    topbar(backBtn(), pill('سؤال ' + num(S.i + 1))) +
    qCard(it) +
    (mediaBlock(it) ? '<div class="answer hidden" id="ans">' + mediaBlock(it) + '</div>' : '') +
    '<div class="actions" id="actbox">' +
    '<div class="guessrow" id="guessrow"><input id="guess" type="text" inputmode="text" dir="rtl" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="اكتب إجابتك هنا"><button class="btn primary" data-act="s-check">اكد</button></div>' +
    '<button class="btn ghost sm" data-act="s-reveal" id="reveal">مش عارف، وريني الإجابة</button>' +
    '<div class="verdict" id="verdict"></div>' +
    '<button class="btn primary" data-act="s-next" id="nextbtn" style="display:none">السؤال اللي بعده</button>' +
    '<div class="scorebar"><span class="lbl">نقطتك</span>' +
    '<span class="val"><b id="score">' + num(S.score) + '</b><i>من ' + num(S.target) + '</i></span></div></div>'
  );
  const inp = $('#guess');
  if (inp) {
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); checkSingle(false); } });
    inp.addEventListener('focus', () => setTimeout(() => { try { inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) {} }, 350));
  }
}
function checkSingle(skip) {
  const it = S.deck[S.i]; if (!it) return;
  const inp = $('#guess');
  const guess = inp ? inp.value : '';
  if (!skip && !guess.trim()) { toast('اكتب إجابتك الأول'); if (inp) inp.focus(); return; }
  const ok = skip ? false : (answerMatches(guess, it.answer) || (it.extras || []).some(function (x) { return answerMatches(guess, x); }));
  if (ok) { S.score++; sfx('correct'); buzz(16); } else { sfx('wrong'); }
  const a = $('#ans'); if (a) { a.classList.remove('hidden'); a.classList.add('revealed'); }
  const qc = $('.qcard'); if (qc) qc.classList.add('revealed');
  const v = $('#verdict');
  if (v) {
    v.className = 'verdict show ' + (ok ? 'good' : 'bad');
    v.innerHTML = (ok ? 'صح ✔' : (skip ? 'الإجابة الصح:' : 'غلط ✘ — الإجابة الصح:')) +
      '<span class="ansv">' + esc(it.answer) + '</span>';
  }
  const sc = $('#score'); if (sc) sc.textContent = num(S.score);
  const gr = $('#guessrow'); if (gr) gr.style.display = 'none';
  const rv = $('#reveal'); if (rv) rv.style.display = 'none';
  const nb = $('#nextbtn'); if (nb) nb.style.display = 'block';
}
function renderSingleEnd() {
  const got = S.score, left = S.target - got;
  const line = got >= S.target - 2 ? 'قربت أوي، ناقصك ' + num(left) + ' نقط بس.' : 'محصلش نصيب المرة دي.';
  sfx('tap');
  screen(
    topbar(backBtn(), pill('خلصت الكروت')) +
    '<h1>خلصت الكروت</h1>' +
    '<p class="lede">جبت ' + num(got) + ' من ' + num(S.target) + '. ' + esc(line) + '</p>' +
    '<div class="board"><div class="row"><span>نقطك</span><b>' + num(got) + '</b></div>' +
    '<div class="row"><span>الهدف</span><b>' + num(S.target) + '</b></div></div>' +
    '<div class="btnrow" style="margin-top:10px"><button class="btn ghost" data-act="home">الرئيسية</button>' +
    '<button class="btn primary" data-act="s-again">جولة تانية</button></div>'
  );
}
function renderSingleWin() {
  confetti(80); sfx('win');
  if (window.ACC) ACC.singleEnd(S.score, S.target);
  screen(
    topbar(backBtn(), pill('اللعبة خلصت')) +
    '<h1>وصلت ' + num(S.target) + ' نقط</h1>' +
    '<p class="lede">جمعت ' + num(S.score) + ' نقط من ' + num(S.target) + '. عايز تلعب جولة تانية؟</p>' +
    '<div class="btnrow" style="margin-top:10px"><button class="btn ghost" data-act="home">الرئيسية</button>' +
    '<button class="btn primary" data-act="s-again">جولة تانية</button></div>'
  );
}

/* ---------- الحكم نو فير ---------- */
function startJudge() {
  S.mode = 'judge';
  if (!pool(S.cat).length) { toast('مفيش أسئلة في القسم ده'); return; }
  renderJudgeSetup();
}
function renderJudgeSetup() {
  const rotate = S.judgeMode === 'rotate';
  screen(
    topbar(backBtn(), pill(esc(S.cat))) +
    '<h1>الحكم نو فير</h1>' +
    '<p class="lede">الحكم بيقرا السؤال والإجابة بصوت عالي، وبيوزّع النقطة على اللي عرف. أول واحد يوصل ' + num(S.target) + ' نقط اللعبة تخلص.</p>' +
    '<div class="setup"><span class="lbl">عدد اللاعبين</span><div class="stepper">' +
    '<button data-act="p-minus" aria-label="أقل">−</button><span class="n">' + num(S.n) + '</span>' +
    '<button data-act="p-plus" aria-label="أكتر">+</button></div></div>' +
    '<div class="setup" style="margin-top:12px"><span class="lbl">الحكم</span><div class="seg">' +
    '<button data-act="j-mode" data-mode="fixed" class="' + (rotate ? '' : 'on') + '">ثابت</button>' +
    '<button data-act="j-mode" data-mode="rotate" class="' + (rotate ? 'on' : '') + '">بيتغير</button>' +
    '</div></div>' +
    '<div class="meta" style="margin-top:10px"><span>' + (rotate
      ? 'كل دور واحد من اللاعبين يبقى الحكم ويشرح السؤال، وبعدها الحكم يتغيّر للي بعده.'
      : 'حكم واحد طول اللعبة، مش بيلعب معاكم. هو اللي بيقرا ويوزّع النقط.') + '</span></div>' +
    '<button class="btn primary" data-act="j-go" style="margin-top:6px">يلا نبدأ</button>'
  );
}
function judgeStart() {
  S.players = []; for (let i = 0; i < S.n; i++) S.players.push('لاعب ' + num(i + 1));
  S.scores = S.players.map(function () { return 0; });
  S.judgeIdx = 0; S.i = 0;
  S.deck = deckFor(S.cat, 999);
  renderJudgeTurn();
}
function renderJudgeTurn() {
  if (S.i >= S.deck.length) S.deck = S.deck.concat(deckFor(S.cat, 60));
  const it = S.deck[S.i];
  const rotate = S.judgeMode === 'rotate';
  const btns = S.players.map(function (p, i) {
    if (rotate && i === S.judgeIdx) return '';
    return '<button class="btn wk" data-act="j-give" data-i="' + i + '">' + esc(p) + '</button>';
  }).join('');
  screen(
    topbar(backBtn(), pill(rotate ? ('الحكم: ' + S.players[S.judgeIdx]) : 'حكم ثابت', 'red')) +
    scoreChips(S.players, S.scores) +
    '<div class="meta"><span>اقرا السؤال والإجابة بصوت عالي</span><b>سؤال ' + num(S.i + 1) + '</b></div>' +
    qCard(it, { open: true }) +
    mediaBlock(it) +
    '<div class="whoknew"><div class="wk-h">مين اللي عرف؟</div>' +
    '<div class="wk-grid">' + btns + '</div>' +
    '<button class="btn ghost wk-none" data-act="j-skip">محدش عرف</button></div>'
  );
}
function judgeGive(i) {
  if (!(i >= 0 && i < S.scores.length)) return;
  S.scores[i] += 1; sfx('correct'); buzz(18);
  const w = atTarget(S.scores);
  if (w >= 0) return renderWin(S.players, S.scores, w, 'j-again');
  judgeNext();
}
function judgeSkip() { sfx('wrong'); judgeNext(); }
function judgeNext() {
  S.i++;
  if (S.judgeMode === 'rotate' && S.players.length) S.judgeIdx = (S.judgeIdx + 1) % S.players.length;
  renderJudgeTurn();
}

/* ---------- ما تباصي (كل لاعب بياخد سؤاله لوحده) ---------- */
function startPass() {
  S.mode = 'pass';
  if (!pool(S.cat).length) { toast('مفيش أسئلة في القسم ده'); return; }
  renderPassSetup();
}
function renderPassSetup() {
  screen(
    topbar(backBtn(), pill(esc(S.cat))) +
    '<h1>ما تباصي</h1>' +
    '<p class="lede">كل لاعب بياخد الموبايل لوحده ويشوف سؤاله. عرفت؟ بتكمل وتاخد اللي بعده. غلطت أو قلت «مش عارف»؟ الدور بيروح للاعب اللي بعدك.</p>' +
    '<div class="setup"><span class="lbl">عدد اللاعبين</span><div class="stepper">' +
    '<button data-act="p-minus" aria-label="أقل">−</button><span class="n">' + num(S.n) + '</span>' +
    '<button data-act="p-plus" aria-label="أكتر">+</button></div></div>' +
    '<button class="btn primary" data-act="p-go" style="margin-top:6px">يلا نبدأ</button>'
  );
}
function passStart() {
  S.players = []; for (let i = 0; i < S.n; i++) S.players.push('لاعب ' + num(i + 1));
  S.scores = S.players.map(() => 0);
  S.turn = 0; S.round = 1; S.pi = 0; S.tok = 0;
  S.deck = deckFor(S.cat, 999);
  if (!S.deck.length) { toast('مفيش أسئلة في القسم ده'); return; }
  renderHandoff();
}
function renderHandoff() {
  screen(
    topbar(backBtn(), pill('دور ' + esc(S.players[S.turn]))) +
    '<div class="handoff"><div class="who">سلّم الموبايل لـ</div><div class="name">' + esc(S.players[S.turn]) + '</div>' +
    '<p class="note">محدش يبص معاك. سؤالك هيطلع لوحده.</p>' +
    scoreChips(S.players, S.scores) +
    '<button class="btn primary" data-act="p-ready" style="max-width:320px">أنا جاهز</button></div>'
  );
}
function renderPassTurn() {
  if (S.pi >= S.deck.length) return renderBoard(true);
  const it = S.deck[S.pi];
  screen(
    topbar(pill(esc(S.players[S.turn]), 'red'), pill('سؤال ' + num(S.pi + 1))) +
    qCard(it) +
    (mediaBlock(it) ? '<div class="answer hidden" id="ans">' + mediaBlock(it) + '</div>' : '') +
    '<div class="actions" id="actbox">' +
    '<div class="guessrow" id="guessrow"><input id="guess" type="text" inputmode="text" dir="rtl" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="اكتب إجابتك هنا"><button class="btn primary" data-act="p-check">اكد</button></div>' +
    '<button class="btn ghost sm" data-act="p-pass" id="passbtn">مش عارف — باصي</button>' +
    '<div class="verdict" id="verdict"></div>' +
    '<div class="scorebar"><span class="lbl">' + esc(S.players[S.turn]) + '</span>' +
    '<span class="val"><b id="score">' + num(S.scores[S.turn]) + '</b><i>من ' + num(S.target) + '</i></span></div></div>'
  );
  const inp = $('#guess');
  if (inp) {
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); passCheck(false); } });
    inp.addEventListener('focus', () => setTimeout(() => { try { inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) {} }, 350));
  }
}
/* الإجابة بتتصحح بالكتابة، والسمّاع مابيدخلش هنا */
function passCheck(skip) {
  const it = S.deck[S.pi]; if (!it) return;
  const inp = $('#guess');
  const guess = inp ? inp.value : '';
  if (!skip && !guess.trim()) { toast('اكتب إجابتك الأول'); if (inp) inp.focus(); return; }
  const ok = skip ? false : (answerMatches(guess, it.answer) || (it.extras || []).some(x => answerMatches(guess, x)));
  const tok = ++S.tok;

  const a = $('#ans'); if (a) { a.classList.remove('hidden'); a.classList.add('revealed'); }
  const qc = $('.qcard'); if (qc) qc.classList.add('revealed');
  const gr = $('#guessrow'); if (gr) gr.style.display = 'none';
  const pb = $('#passbtn'); if (pb) pb.style.display = 'none';
  const v = $('#verdict');

  if (ok) {
    S.scores[S.turn] += 1;
    sfx('correct'); buzz(16);
    const sc = $('#score'); if (sc) sc.textContent = num(S.scores[S.turn]);
    if (v) { v.className = 'verdict show good'; v.innerHTML = 'صح ✔ — كمل يا ' + esc(S.players[S.turn]) + '<span class="ansv">' + esc(it.answer) + '</span>'; }
    const w = atTarget(S.scores);
    if (w >= 0) { setTimeout(function () { if (S.tok === tok) renderWin(S.players, S.scores, w, 'p-again'); }, 1100); return; }
    S.pi++;
    setTimeout(function () { if (S.tok === tok) renderPassTurn(); }, 1100);
    return;
  }

  sfx('wrong');
  S.pi++;
  if (v) {
    v.className = 'verdict show bad';
    v.innerHTML = (skip ? 'باصي للاعب اللي بعدك' : 'غلط ✘ — باصي للاعب اللي بعدك') +
      '<span class="ansv">' + esc(it.answer) + '</span>';
  }
  setTimeout(function () {
    if (S.tok !== tok) return;
    S.turn = (S.turn + 1) % S.players.length;
    S.round++;
    renderHandoff();
  }, 1900);
}
function renderBoard(final) {
  const best = Math.max.apply(null, S.scores);
  const rows = S.players.map((p, i) =>
    '<div class="row' + (S.scores[i] === best && best > 0 ? ' win' : '') + '"><span>' + esc(p) + '</span><b>' + num(S.scores[i]) + '</b></div>').join('');
  if (final) {
    const w = S.players[S.scores.indexOf(best)]; confetti(70); sfx('win');
    if (window.ACC) ACC.groupEnd('pass', w);
    screen(topbar(backBtn(), '') + '<h1>الكسبان: ' + esc(w) + '</h1><div class="board">' + rows + '</div>' +
      '<div class="btnrow" style="margin-top:10px"><button class="btn ghost" data-act="home">الرئيسية</button>' +
      '<button class="btn primary" data-act="p-again">لعبة تانية</button></div>');
    return;
  }
  sfx('tap');
  screen(topbar(backBtn(), pill('خلصت الأسئلة')) +
    '<h1>النتيجة</h1><div class="board">' + rows + '</div>' +
    '<div class="btnrow" style="margin-top:10px"><button class="btn ghost" data-act="home">الرئيسية</button>' +
    '<button class="btn primary" data-act="p-again">لعبة تانية</button></div>');
}

/* ---------- صوتك ميطلعش ---------- */
function nwPool() {
  const ok = r => r.cat !== 'فزورة' && r.cat !== 'جملة';
  let p = ALL.filter(ok);
  if (S.cat !== 'الكل') {
    const narrow = p.filter(r => r.cat === S.cat);
    if (narrow.length) p = narrow;
    else toast('القسم ده مش ينفع هنا، جبنالك من الكل');
  }
  return p;
}
function startNoWords() {
  S.mode = 'nowords'; S.team = 0; S.teams = [0, 0]; S.round = 1;
  S.nwDeck = shuffle(nwPool()); S.nwIdx = 0; S.nwStarted = false;
  if (!S.nwDeck.length) { toast('مفيش أسئلة في القسم ده'); return; }
  renderNwSetup();
}
function renderNwSetup() {
  screen(
    topbar(backBtn(), pill(esc(S.cat))) +
    '<h1>صوتك ميطلعش</h1>' +
    '<p class="lede">فريقين. واحد بيشرح من غير ما ينطق ولا كلمة، وفريقه بيحزر. الوقت بيجري وانت بتعدّي.</p>' +
    '<div class="setup"><span class="lbl">وقت الدور</span><div class="stepper">' +
    '<button data-act="nw-minus" aria-label="أقل">−</button><span class="n">' + num(S.seconds) + '</span>' +
    '<button data-act="nw-plus" aria-label="أكتر">+</button></div></div>' +
    '<button class="btn primary" data-act="nw-go" style="margin-top:6px">يلا نبدأ</button>' +
    '<div class="meta"><span>٣٠ لـ ١٨٠ ثانية. الافتراضي دقيقة.</span></div>'
  );
}
function renderNwCover() {
  screen(
    topbar(backBtn(), pill('جولة ' + num(S.round))) +
    '<div class="handoff"><div class="who">الدور على</div><div class="name">' + esc(S.team === 0 ? 'فريق أ' : 'فريق ب') + '</div>' +
    '<p class="note">اللي هيشرح هو اللي يبص على الشاشة. الباقي يقفل عينه لحد ما تقول ابدأ.</p>' +
    '<button class="btn primary" data-act="nw-ready" style="max-width:320px">أنا جاهز</button></div>'
  );
}
function renderNwTurn() {
  const it = S.nwDeck[S.nwIdx % S.nwDeck.length];
  const head = S.nwStarted
    ? '<div class="timer" id="nwtimer">' + num(S.left) + '</div>'
    : '<button class="btn primary" data-act="nw-start">ابدأ المؤقت</button>';
  const acts = S.nwStarted
    ? '<div class="btnrow"><button class="btn no" data-act="nw-miss">عدّيها</button>' +
      '<button class="btn ok" data-act="nw-hit">عرفوها</button></div>' +
      '<button class="btn ghost sm" data-act="nw-stop">خلصنا الدور</button>'
    : '<div class="meta"><span>اقرا الكارت كويس قبل ما تبدأ</span></div>';
  screen(
    topbar(pill(esc(S.team === 0 ? 'فريق أ' : 'فريق ب'), 'red'), pill('جولة ' + num(S.round))) +
    head +
    '<div class="qcard nw"><div class="band"><span>' + esc(it.cat) + '</span><span>اشرح من غير كلام</span></div>' +
    '<div class="body">' + shot(it.img) +
    '<p class="prompt small">' + esc(it.prompt) + '</p>' +
    ansbox(it, true) + '</div></div>' +
    acts +
    '<div class="meta"><span>النقاط</span><b id="nwpts">' + num(S.teams[S.team]) + '</b></div>'
  );
}
function lockScreen() {
  try { if ('wakeLock' in navigator) navigator.wakeLock.request('screen').then(l => { S.wakeLock = l; }).catch(() => {}); } catch (e) {}
}
function unlockScreen() { try { if (S.wakeLock) { S.wakeLock.release(); S.wakeLock = null; } } catch (e) {} }
function nwBegin() {
  S.nwStarted = true; S.left = S.seconds;
  renderNwTurn(); lockScreen();
  clearInterval(S.timer);
  S.timer = setInterval(() => {
    S.left--;
    const t = $('#nwtimer');
    if (t) {
      t.textContent = num(S.left);
      if (S.left <= 10) t.classList.add('warn');
    }
    if (S.left <= 10 && S.left > 0) sfx('tick');
    if (S.left <= 0) nwEndTurn();
  }, 1000);
}
function nwNextCard() {
  S.nwIdx++;
  if (S.nwIdx >= S.nwDeck.length) { S.nwDeck = shuffle(nwPool()); S.nwIdx = 0; }
  renderNwTurn();
}
function nwEndTurn() {
  clearInterval(S.timer); S.timer = null; unlockScreen();
  sfx('win'); confetti(30);
  const rows = ['فريق أ', 'فريق ب'].map((p, i) =>
    '<div class="row' + (S.teams[i] > S.teams[1 - i] ? ' win' : '') + '"><span>' + p + '</span><b>' + num(S.teams[i]) + '</b></div>').join('');
  screen(
    topbar(backBtn(), pill('الدور خلص')) +
    '<h1>' + num(S.teams[S.team]) + ' نقطة</h1>' +
    '<p class="lede">' + esc(S.team === 0 ? 'فريق أ' : 'فريق ب') + ' خلص دوره. النتيجة دلوقتي:</p>' +
    '<div class="board">' + rows + '</div>' +
    '<div class="btnrow" style="margin-top:10px"><button class="btn ghost" data-act="nw-finish">اقفل اللعبة</button>' +
    '<button class="btn primary" data-act="nw-next-team">الدور على ' + (S.team === 0 ? 'فريق ب' : 'فريق أ') + '</button></div>'
  );
  S.nwStarted = false;
}
function nwNextTeam() {
  S.team = 1 - S.team;
  if (S.team === 0) S.round++;
  renderNwCover();
}
function nwFinish() {
  const best = Math.max(S.teams[0], S.teams[1]);
  const winner = S.teams[0] === S.teams[1] ? 'تعادل' : (S.teams[0] > S.teams[1] ? 'فريق أ' : 'فريق ب');
  confetti(80); sfx('win');
  if (window.ACC) ACC.groupEnd('nowords', winner);
  screen(topbar(backBtn(), '') +
    '<h1>' + (winner === 'تعادل' ? 'تعادل!' : 'الكسبان: ' + winner) + '</h1>' +
    '<div class="board"><div class="row"><span>فريق أ</span><b>' + num(S.teams[0]) + '</b></div>' +
    '<div class="row"><span>فريق ب</span><b>' + num(S.teams[1]) + '</b></div></div>' +
    '<div class="btnrow" style="margin-top:10px"><button class="btn ghost" data-act="home">الرئيسية</button>' +
    '<button class="btn primary" data-act="nw-again">لعبة تانية</button></div>');
}

/* ---------- الأحداث ---------- */
function toggleSound() {
  if (!window.SFX) return;
  window.SFX.setMuted(!window.SFX.isMuted());
  const b = $('#sndbtn'), now = window.SFX.isMuted();
  if (b) { b.textContent = now ? 'صامت' : 'صوت'; b.setAttribute('aria-label', now ? 'شغّل الصوت' : 'اقفل الصوت'); }
  if (now) menuOff(); else if (ON_HOME) menuOn();
}
function playVideo(el) {
  const id = el.dataset.id, st = +el.dataset.start || 0, en = +el.dataset.end || 0;
  const q = '?autoplay=1&rel=0&modestbranding=1&playsinline=1' + (st ? '&start=' + st : '') + (en ? '&end=' + en : '');
  el.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + esc(id) + q + '" title="فيديو الإجابة" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
  el.classList.add('playing');
  el.removeAttribute('data-act');
  sfx('open');
}
function goHome() {
  clearInterval(S.timer); S.timer = null; unlockScreen();
  if (window.VOICE) { try { VOICE.stop(); } catch (e) {} }
  renderHome();
}
function onClick(e) {
  if (e.target.closest('a')) return;
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (window.SFX) window.SFX.unlock();
  const act = el.dataset.act;
  if (window.INSTALL && INSTALL.handle(act)) return;
  if (window.VOICE && VOICE.handle(act, el)) return;
  if (window.ACC && ACC.handle(act, el)) return;
  switch (act) {
    case 'sound': toggleSound(); return;
    case 'music': menuOn(true); sfx('tap'); return;
    case 'home': goHome(); return;
    case 'cat': S.cat = el.dataset.cat; renderHome(); sfx('tap'); return;
    case 'mode': {
      sfx('open');
      const m = el.dataset.mode;
      if (m === 'single') startSingle();
      else if (m === 'judge') startJudge();
      else if (m === 'pass') startPass();
      else if (m === 'nowords') startNoWords();
      else if (m === 'voice') { if (window.VOICE) VOICE.start(); }
      return;
    }
    case 'play': playVideo(el); return;

    case 's-reveal': checkSingle(true); return;
    case 's-check': checkSingle(false); return;
    case 's-next': if (S.score >= S.target) { renderSingleWin(); return; } S.i++; renderSingle(); return;
    case 's-no': S.i++; sfx('wrong'); renderSingle(); return;
    case 's-ok': S.i++; S.score++; sfx('correct'); renderSingle(); return;
    case 's-again': startSingle(); return;

    case 'j-mode': S.judgeMode = el.dataset.mode; sfx('tap'); renderJudgeSetup(); return;
    case 'j-go': sfx('open'); judgeStart(); return;
    case 'j-give': judgeGive(parseInt(el.dataset.i, 10)); return;
    case 'j-skip': judgeSkip(); return;
    case 'j-again': judgeStart(); return;

    case 'p-minus': if (S.n > 2) { S.n--; el.parentNode.querySelector('.n').textContent = num(S.n); sfx('tap'); } return;
    case 'p-plus': if (S.n < 12) { S.n++; el.parentNode.querySelector('.n').textContent = num(S.n); sfx('tap'); } return;
    case 'p-go': sfx('open'); passStart(); return;
    case 'p-ready': renderPassTurn(); sfx('open'); return;
    case 'p-check': passCheck(false); return;
    case 'p-pass': passCheck(true); return;
    case 'p-nextround': S.round++; renderHandoff(); return;
    case 'p-final': renderBoard(true); return;
    case 'p-again': passStart(); return;

    case 'nw-minus': if (S.seconds > 30) { S.seconds -= 15; el.parentNode.querySelector('.n').textContent = num(S.seconds); sfx('tap'); } return;
    case 'nw-plus': if (S.seconds < 180) { S.seconds += 15; el.parentNode.querySelector('.n').textContent = num(S.seconds); sfx('tap'); } return;
    case 'nw-go': sfx('open'); renderNwCover(); return;
    case 'nw-ready': renderNwTurn(); sfx('open'); return;
    case 'nw-start': nwBegin(); sfx('open'); return;
    case 'nw-hit': S.teams[S.team]++; sfx('correct'); buzz(16); nwNextCard(); return;
    case 'nw-miss': sfx('wrong'); nwNextCard(); return;
    case 'nw-stop': nwEndTurn(); return;
    case 'nw-next-team': sfx('open'); nwNextTeam(); return;
    case 'nw-finish': nwFinish(); return;
    case 'nw-again': startNoWords(); return;
    default: sfx('tap');
  }
}

/* ---------- البداية ---------- */
function boot() {
  renderHome();
  /* الكروت بتيجي من سوبابيز؛ لو النت وقع أو مفيش داتا، اللعبة بتكمل بالكروت المحفوظة */
  if (window.ITEMS_READY) {
    window.ITEMS_READY.then(function (items) {
      if (!items || !items.length) return;
      ALL = items.slice();
      var extra = [];
      ALL.forEach(function (x) { if (x.cat && extra.indexOf(x.cat) < 0) extra.push(x.cat); });
      CATS = ['الكل'].concat(extra.filter(function (c) { return c !== 'الكل'; }));
      if (!S.mode && !S.deck.length) renderHome();
    }).catch(function () {});
  }
  document.addEventListener('click', onClick);
  document.addEventListener('pointerdown', function once() {
    if (window.SFX) window.SFX.unlock();
    if (ON_HOME) menuOn();
    document.removeEventListener('pointerdown', once);
  });
  const sp = document.getElementById('splash');
  if (sp) setTimeout(() => { sp.classList.add('out'); setTimeout(() => { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 500); }, 1150);
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
