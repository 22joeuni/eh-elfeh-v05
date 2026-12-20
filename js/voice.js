/* علي صوتك — إجابة بالصوت: لازم تبقى صح الأول، وبعدين الصوت بيرتّب النقط */
(function () {
  'use strict';
  var QSEC = 7;         /* ثواني السؤال */
  var CAL = 1600;       /* مدة قياس السكوت */
  var QN = 8;           /* عدد الأسئلة في الجولة */
  var FINAL_WAIT = 1400;/* استنى النتيجة النهائية من السمّاع بعد ما الوقت يخلص */
  var DECAY = 0.72;     /* كل ١٠٠ مللي من غير rms جديد، المقياس بينزل ٢٨٪ */

  var V = {
    stream: null, ctx: null, an: null, buf: null, base: 0.006,
    deck: [], i: 0, pts: 0, team: false, timer: null, raf: 0, on: false,
    mode: 'volume',       /* native | browser | volume */
    rec: null,
    spk: { alive: false, want: false, starting: false, restarts: 0, lastErr: '', text: '', primed: false, capFails: 0 },
    micNote: '',          /* اللي مكتوب على زرار المايك */
    log: [], langIdx: 0, langOk: '',
    roundStart: 0,
    text: '', interim: '', finalText: null, done: false, wait: 0, it: null,
    /* الصوت */
    hasRms: false,        /* عندنا مقياس صوت فعلاً؟ */
    micErr: '',
    round: { floor: null, peak: null },
    sess: { lo: null, hi: null, n: 0 },
    lastRms: 0, lastRmsAt: 0, meter: 0, per: 4, testRms: null
  };

  /* ---------- السمّاع: التطبيق الأول، بعدين المتصفح، وبعدين الصوت بس ---------- */
  function speechMode() {
    if (window.EhSpeech && typeof window.EhSpeech.start === 'function') return 'native';
    if (window.SpeechRecognition || window.webkitSpeechRecognition) return 'browser';
    return 'volume';
  }
  function checksAnswers() { return V.mode !== 'volume'; }


  function stop() {
    V.on = false;
    if (V.raf) { cancelAnimationFrame(V.raf); V.raf = 0; }
    if (V.timer) { clearInterval(V.timer); V.timer = null; }
    if (V.wait) { clearInterval(V.wait); V.wait = 0; }
    stopSpeech();
    if (V.stream) { try { V.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} V.stream = null; }
    if (V.ctx) { try { V.ctx.close(); } catch (e) {} V.ctx = null; }
    V.an = null; V.buf = null; V.lastRms = 0; V.meter = 0;
  }

  function rmsNow() {
    if (!V.an || !V.buf) return 0;
    V.an.getFloatTimeDomainData(V.buf);
    var s = 0;
    for (var k = 0; k < V.buf.length; k++) s += V.buf[k] * V.buf[k];
    return Math.sqrt(s / V.buf.length);
  }
  function sampleRms() { return V.testRms ? V.testRms() : rmsNow(); }

  /* ---------- الصوت: كله نسبي للي المايك بيطلعه فعلاً ---------- */
  function observe(r) {
    if (!(r >= 0)) return;
    if (V.round.peak === null || r > V.round.peak) V.round.peak = r;
    if (V.mode === 'native') return;            /* التطبيق: مفيش أرضية، المستوى مُطبَّع */
    if (V.round.floor === null || r < V.round.floor) V.round.floor = r;
  }

  function meterRef() { return Math.max(V.sess.hi || 0, V.round.peak || 0, 0.01); }

  /* أرضية السكوت: أقل حاجة اتسمعت في الجلسة (أو في السؤال) */
  function floorRef() {
    var f = V.sess.lo;
    if (V.round.floor !== null) f = (f === null ? V.round.floor : Math.min(f, V.round.floor));
    if (f === null) f = 0.002;
    return Math.max(f, 0.0015);
  }

  /* علو الصوت بالديسيبل فوق أرضية السكوت — مش مستوى خام */
  function peakDb() {
    if (!V.round.peak) return 0;
    return 20 * Math.log10(Math.max(V.round.peak, 1e-6) / floorRef());
  }

  /* مسار التطبيق: التطبيق بيبعت مستوى مُطبَّع من ٠ لـ١ (هو اللي بيعمل التحويل)،
     فالصفحة بتستخدمه زي ما هو ومابتحوّلوش لديسيبل ومابتحسبش أرضية. */
  function bandFromLevel(v) {
    if (!(v > 0)) return 0;
    if (v < 0.12) return 1;      /* هادي / صوت الأوضة */
    if (v < 0.35) return 2;      /* صوت واطي */
    if (v < 0.62) return 3;      /* كلام عادي (~0.41) */
    return 4;                    /* صوت مرفوع أو صرخة (0.71–1.0) */
  }

  /* مسار المتصفح: إحنا اللي بنحوّل، وبنقيس الديسيبل فوق أرضية سكوت الأوضة.
     المدى واسع (٣ / ٥ / ١٤ / ٢٦ ديسيبل) عشان الكلام العادي ما يقفزش على ٤ */
  function bandFromDb(db) {
    if (db < 3) return 0;
    if (db <= 5) return 1;
    if (db <= 14) return 2;
    if (db <= 26) return 3;
    return 4;
  }

  /* السلم بيتحدد حسب مصدر المستوى: التطبيق بيسلّم مُطبَّع، والمتصفح بيسلّم rms خام */
  function bandForRound() {
    if (V.round.peak === null) return 0;
    if (V.mode === 'native') return bandFromLevel(V.round.peak);
    return bandFromDb(peakDb());
  }

  function foldSession() {
    if (V.round.floor !== null) V.sess.lo = V.sess.lo === null ? V.round.floor : Math.min(V.sess.lo, V.round.floor);
    if (V.round.peak !== null) V.sess.hi = V.sess.hi === null ? V.round.peak : Math.max(V.sess.hi, V.round.peak);
    V.sess.n++;
  }

  /* ---------- رسايل المايك ---------- */
  function micErrText(err) {
    var name = (err && (err.name || err.code)) || '';
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'المايك مرفوض';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'مفيش مايك';
    if (name === 'NotReadableError' || name === 'TrackStartError') return 'المايك مشغول';
    return 'المتصفح مش عارف يفتح المايك';
  }

  function micFail(err) {
    stop();
    var name = (err && (err.name || err.code)) || '';
    var msg = 'المتصفح مش عارف يفتح المايك.';
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
      msg = 'المايك مرفوض. المود ده كله بالصوت، فمن غير إذن المايك مش هيشتغل.';
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      msg = 'مفيش مايك متوصل بالتليفون.';
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      msg = 'المايك مشغول بتطبيق تاني. اقفل المكالمة أو التطبيق وجرب.';
    } else if (name === 'NotSupportedError' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      msg = 'المتصفح ده مش بيدعم تسجيل الصوت. جرّب كروم أو سفاري.';
    }
    screen(
      topbar(backBtn(), pill('علي صوتك')) +
      '<h1>محتاجين المايك</h1>' +
      '<p class="lede">' + esc(msg) + '</p>' +
      '<div class="micnote"><b>إزاي تسمح بالمايك:</b><br>' +
      'من علامة القفل جنب العنوان ← الأذونات ← المايك ← اسمح، وبعدين اضغط «جرّب تاني».</div>' +
      '<div class="btnrow" style="margin-top:12px">' +
      '<button class="btn primary" data-act="v-retry">جرّب تاني</button>' +
      '<button class="btn ghost" data-act="home">الرئيسية</button></div>'
    );
  }

  function speechFail(code, msg) {
    stop();
    var title = 'السمّاع وقف';
    var body = msg || 'حصلت مشكلة في سماع الكلام.';
    if (code === 'denied') { title = 'محتاجين إذن المايك'; body = msg || 'السمّاع محتاج إذن المايك عشان يسمع إجابتك.'; }
    else if (code === 'busy') { title = 'المايك مشغول'; body = msg || 'في تطبيق تاني شغّال على المايك. اقفله وجرب تاني.'; }
    else if (code === 'unsupported') { title = 'السمّاع مش متاح'; body = msg || 'الجهاز ده مش بيعرف يسمع الكلام.'; }
    screen(
      topbar(backBtn(), pill('علي صوتك')) +
      '<h1>' + esc(title) + '</h1>' +
      '<p class="lede">' + esc(body) + '</p>' +
      '<div class="btnrow" style="margin-top:12px">' +
      '<button class="btn primary" data-act="v-retry">جرّب تاني</button>' +
      '<button class="btn ghost" data-act="home">الرئيسية</button></div>'
    );
  }

  /* ---------- الشاشات ---------- */
  function open() {
    stop();
    V.mode = speechMode();
    V.langIdx = 0; V.langOk = '';
    if (!V.log.length) {
      addLog('SpeechRecognition=' + (srCtor() ? 'yes' : 'NO') + '  EhSpeech=' + (window.EhSpeech ? 'yes' : 'no') +
        '  mode=' + V.mode);
      addLog('UA: ' + (navigator.userAgent || '?'));
    }
    var note;
    if (V.mode === 'browser') {
      note = 'الإجابة بتتسمع من كلامك في المتصفح. الإجابة الصح = نقطتين، ومفيش قياس علو صوت هنا (ده في التطبيق).';
    } else if (V.mode === 'volume') {
      note = 'المتصفح ده مش بيعرف يسمع الكلام، فهنحسب الصوت بس ومش هنتأكد من الإجابة. نزّل تطبيق أندرويد عشان الإجابة تتحقق.';
    } else {
      note = 'الإجابة لازم تبقى صح عشان تاخد نقط. بين الصح، أعلى صوت = نقط أكتر (من ١ لـ ٤).';
    }
    screen(
      topbar(backBtn(), pill('مود جديد')) +
      '<h1>علي صوتك</h1>' +
      '<p class="lede">مفيش كتابة. بتتكلم والإجابة بتتسمع.</p>' +
      '<p class="lede" style="font-size:14px">' + esc(note) + '</p>' +
      '<div class="btnrow" style="margin-top:10px">' +
      '<button class="btn primary" data-act="v-go" data-team="0">سينجل — لوحدي</button></div>' +
      '<div class="btnrow" style="margin-top:10px">' +
      '<button class="btn ghost" data-act="v-go" data-team="1">شلة — كلكم مع بعض</button></div>' +
      '<p class="foot" style="margin-top:14px">كل سؤال ليه ' + num(QSEC) + ' ثواني. لو مسمعناش كلام، السؤال بيتلغي.</p>' +
      '<p class="foot" style="opacity:.6;font-size:11px">v0.5 · build 4</p>'
    );
  }

  function startDeck() {
    V.per = V.hasRms ? 4 : 2;
    V.deck = deckFor(S.cat, QN);
    V.i = 0; V.pts = 0;
    if (!V.deck.length) { stop(); toast('مفيش أسئلة في القسم ده'); return renderHome(); }
    renderQ();
  }

  function begin(team) {
    V.team = !!team;
    V.mode = speechMode();
    V.micErr = '';
    V.sess = { lo: null, hi: null, n: 0 };
    V.spk.restarts = 0; V.spk.lastErr = ''; V.spk.primed = true;
    V.langIdx = 0; V.langOk = '';
    addLog('begin mode=' + V.mode + '  SR=' + (srCtor() ? 'yes' : 'NO'));

    /* بنشغّل السمّاع هنا جوّه ضغطة الزرار نفسها — كروم بيطلب إنه يبدأ من جيستشر،
       مش بعد سلسلة وعود (جيت يوميديا + ثانيتين كاليبريشن) */
    if (V.mode === 'browser') startSpeech();

    /* التطبيق بيملك المايك بنفسه — مش بنفتح getUserMedia خالص */
    if (V.mode === 'native') {
      V.hasRms = true;
      return startDeck();
    }
    /* وضع التجربة: مصدر rms متحكم فيه، بنتخطى المايك والكالوبريشن */
    if (V.testRms) {
      V.hasRms = true;
      return startDeck();
    }

    /* المتصفح: السمّاع لوحده بيملك المايك. مفيش getUserMedia خالص —
       على أندرويد الاتنين مع بعض بيخنقوا السمّاع (audiostart وبعدها سكوت وaborted) */
    if (V.mode === 'browser') {
      V.hasRms = false;
      V.micErr = '';
      addLog('browser path: no getUserMedia, recogniser owns the mic');
      return startDeck();
    }

    screen(
      topbar(backBtn(), pill('علي صوتك')) +
      '<h1>بنفتح المايك…</h1>' +
      '<p class="lede">المتصفح هيسألك إذن المايك. وافق، وبعدها هنقيس السكوت ثانيتين وبعدين نبدأ.</p>'
    );
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      V.hasRms = false;
      V.micErr = 'المتصفح مش بيدعم تسجيل الصوت';
      if (V.mode === 'browser') return startDeck();
      return micFail({ name: 'NotSupportedError' });
    }
    navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    }).then(function (st) {
      V.stream = st;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) {
        V.hasRms = false; V.micErr = 'مفيش AudioContext';
        if (V.mode === 'browser') return startDeck();
        return micFail({ name: 'NotSupportedError' });
      }
      V.ctx = new AC();
      if (V.ctx.state === 'suspended') { try { V.ctx.resume(); } catch (e) {} }
      var src = V.ctx.createMediaStreamSource(st);
      V.an = V.ctx.createAnalyser();
      V.an.fftSize = 2048;
      V.an.smoothingTimeConstant = 0.2;
      V.buf = new Float32Array(V.an.fftSize);
      src.connect(V.an);
      V.hasRms = true;
      /* أول محاولة ممكن تكون اترفضت قبل إذن المايك — بنعيد بعد ما الإذن اتاخد */
      if (V.mode === 'browser') startSpeech();
      calibrate();
    }).catch(function (e) {
      V.hasRms = false;
      V.micErr = micErrText(e);
      /* في المتصفح بنقدر نكمل بالكلام بس، وفي وضع الصوت مفيش حاجة نكمل بيها */
      if (V.mode === 'browser') { startSpeech(); return startDeck(); }
      micFail(e);
    });
  }

  /* قياس سكوت البداية */
  function calibrate() {
    screen(
      topbar(backBtn(), pill('علي صوتك')) +
      '<h1>اسكتوا لحظة</h1>' +
      '<p class="lede">بنسجل مستوى السكوت عندكم عشان نحسب الصوت نسبة للي مايككم بيطلعه. خليكوا ساكتين ثانيتين.</p>' +
      '<div class="vtime"><i id="calbar" style="width:0%"></i></div>'
    );
    var t0 = performance.now(), sum = 0, n = 0, mx = 0;
    V.on = true;
    (function loop() {
      if (!V.on) return;
      var r = sampleRms();
      sum += r; n++; if (r > mx) mx = r;
      var p = Math.min(100, (performance.now() - t0) / CAL * 100);
      var b = document.getElementById('calbar');
      if (b) b.style.width = p.toFixed(1) + '%';
      if (performance.now() - t0 < CAL) { V.raf = requestAnimationFrame(loop); return; }
      var avg = n ? sum / n : 0.005;
      V.base = Math.max(avg * 1.6, 0.004, Math.min(mx * 1.2, avg * 4));
      startDeck();
    })();
  }

  function renderQ() {
    if (V.i >= V.deck.length) return renderEnd();
    var it = V.deck[V.i];
    V.interim = ''; V.finalText = null; V.done = false; V.it = it;
    V.micNote = 'المايك شغّال';
    V.round = { floor: null, peak: null };
    V.lastRms = 0; V.meter = 0;
    V.roundStart = performance.now();
    var vs = document.getElementById('vsnd');
    if (vs && !vs.style.width) vs.style.width = '0%';
    var meterHtml = V.mode === 'browser'
      ? '<div class="vmeter"><i id="vsnd" style="width:0%"></i></div>' +
        '<p class="lede" style="font-size:12.5px;margin-top:-4px">الشريط بيثبت على آخر قيمة والسمّاع شغّال (المتصفح مايسمحش بالمقياس والسمّاع مع بعض) — بيتحرك لما السمّاع يقول إنه سمع صوت. الإجابة الصح = نقطتين.</p>'
      : (V.hasRms
        ? '<div class="vmeter"><i id="vbar"></i></div>'
        : '<div class="vmeter off" aria-disabled="true"><i id="vbar" style="width:0%"></i></div>' +
          '<p class="lede" style="font-size:12.5px;margin-top:-4px">مقياس الصوت مش شغال (' + esc(V.micErr || 'المايك مقفول') + ') — بنحسب الإجابة بس.</p>');
    var listen = checksAnswers() ? 'بنسمعك…' : 'اتكلم بصوت عالي';
    screen(
      topbar(backBtn(), pill('سؤال ' + num(V.i + 1) + ' من ' + num(V.deck.length))) +
      qCard(it, { label: 'علي صوتك' }) +
      '<p class="lede" id="vmsg">' + esc(V.team ? 'كلكم مع بعض، صوتوا بأعلى حاجة عندكم' : listen) + '</p>' +
      (checksAnswers() ? '<div class="vheard" id="vheard"><span class="lbl">بتقول</span><span class="txt" id="vheard-txt"></span></div>' : '') +
      (V.mode === 'browser' ? '<p class="lede" id="vspk" style="font-size:11.5px;opacity:.72;margin-top:2px">' + esc(V.spk.text || '') + '</p>' : '') +
      meterHtml +
      (V.mode !== 'volume'
        ? '<div class="btnrow" style="margin:10px 0 0"><button class="btn ghost" id="vmic" data-act="v-mic">' +
          esc(V.micNote || 'المايك شغّال') + '</button></div>'
        : '') +
      '<div class="vtime"><i id="vtime"></i></div>' +
      '<div class="vpts" id="vpts">' + (V.hasRms ? '٠ من ٤' : (V.mode === 'browser' ? '٠ من ٢' : 'الإجابة بس')) + '</div>' +
      logHtml()
    );
    round(it);
  }

  /* ---------- السمّاع (بيشتغل جنب المقياس في نفس الوقت) ---------- */
  function srCtor() { return window.SpeechRecognition || window.webkitSpeechRecognition; }

  /* ---------- سجل أحداث السمّاع: بنشوف بعيننا هو بيحصل إيه — للتشخيص بس ---------- */
  var LANGS = ['ar-EG', 'ar', 'ar-SA', ''];   /* آخر واحد = لغة المتصفح زي ما هي */

  function stamp() {
    var d = new Date(), p = function (n, w) { return String(n).padStart(w || 2, '0'); };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + '.' + p(d.getMilliseconds(), 3);
  }
  function addLog(m) {
    V.log.push(stamp() + '  ' + m);
    if (V.log.length > 240) V.log.shift();
    var el = document.getElementById('vlog');
    if (el) { el.textContent = V.log.join('\n'); el.scrollTop = el.scrollHeight; }
  }
  function logHtml() {
    if (!V.log.length) return '';
    return '<div id="vlog" style="max-height:26vh;overflow:auto;background:#14201F;color:#EFE0BE;' +
      'font:11px/1.45 ui-monospace,Menlo,Consolas,monospace;direction:ltr;text-align:left;padding:8px 10px;' +
      'border-radius:8px;white-space:pre-wrap;margin:12px 0 70px;opacity:.94">' + esc(V.log.join('\n')) + '</div>';
  }

  function setSpk(txt) {
    V.spk.text = txt || '';
    var el = document.getElementById('vspk');
    if (!el) return;
    el.textContent = V.spk.text;
    el.style.display = V.spk.text ? '' : 'none';
  }

  function newRec() {
    var SR = srCtor();
    var rec = new SR();
    var L = LANGS[V.langIdx] || '';
    if (L) rec.lang = L;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    /* بنطلب خدمة جوجل مش الموديل اللي على الجهاز: عربي (مصر) مالوش باك على الجهاز،
       ولما الموديل مش موجود السمّاع بيفضل ساكت من غير أي خطأ */
    try { rec.processLocally = false; } catch (e) {}
    addLog('constructed  lang=' + (L || '(default)') + '  processLocally=' + (rec.processLocally === true));

    var snd = function (w) { var el = document.getElementById('vsnd'); if (el) el.style.width = w; };
    rec.onaudiostart = function () { addLog('audiostart'); };
    rec.onsoundstart = function () { addLog('soundstart'); snd('35%'); };
    rec.onspeechstart = function () { addLog('speechstart'); snd('100%'); };
    rec.onspeechend = function () { addLog('speechend'); snd('20%'); };
    rec.onnomatch = function () { addLog('nomatch'); };

    rec.onstart = function () {
      addLog('onstart');
      V.spk.alive = true; V.spk.starting = false; V.spk.restarts = 0; V.spk.lastErr = '';
      V.spk.capFails = 0;
      micBtn('المايك شغّال', false);
      setSpk('السمّاع شغّال');
    };
    rec.onresult = function (ev) {
      /* كلام اتقال قبل ما السؤال يبدأ مايتحسبش على السؤال ده */
      if (ev && ev.timeStamp && V.roundStart && ev.timeStamp < V.roundStart) return;
      var fin = '', mid = '';
      for (var k = ev.resultIndex; k < ev.results.length; k++) {
        var r = ev.results[k];
        if (!r) continue;
        var txt = (r[0] && r[0].transcript) ? r[0].transcript : '';
        if (r.isFinal) fin += txt + ' ';
        else mid += txt + ' ';
      }
      if (fin.trim() || mid.trim()) {
        addLog('result ' + (fin.trim() ? 'FINAL' : 'interim') + ' "' + (fin.trim() || mid.trim()) + '"' +
          (V.langOk ? '' : '  lang=' + (LANGS[V.langIdx] || 'default')));
        if (!V.langOk) V.langOk = LANGS[V.langIdx] || 'default';
      }
      if (mid.trim()) { V.interim = mid.trim(); showHeard(V.interim); }
      if (fin.trim()) {
        V.finalText = ((V.finalText || '') + ' ' + fin.trim()).trim();
        showHeard(V.finalText);
        if (V.on && !V.done) finishRound();
      }
    };
    rec.onerror = function (ev) {
      var code = (ev && ev.error) || '';
      V.spk.lastErr = code;
      V.spk.alive = false;
      addLog('error ' + code);
      try {
        var tr = V.stream ? V.stream.getTracks() : [];
        var live = 0;
        for (var ti = 0; ti < tr.length; ti++) if (tr[ti].readyState === 'live') live++;
        addLog('tracks live=' + live + ' total=' + tr.length + '  hasRms=' + V.hasRms);
      } catch (e) { addLog('tracks ?'); }
      /* اللغة مش مدعومة أو الشبكة رفضت: بنجرّب اللغة اللي بعدها بدل ما نقف */
      if ((code === 'language-not-supported' || code === 'network') && V.langIdx < LANGS.length - 1) {
        V.langIdx++;
        addLog('lang fallback -> ' + (LANGS[V.langIdx] || 'default'));
        try { if (V.rec) V.rec.abort(); } catch (e) {}
        V.rec = null; V.spk.starting = false;
        setTimeout(function () { if (V.spk.want) startSpeech(); }, 300);
        return;
      }
      if (code === 'no-speech' || code === 'aborted') { setSpk('مسمعناش كلام لسه (' + code + ')'); return; }
      if (code === 'not-allowed' || code === 'service-not-allowed') return speechFail('denied', 'السمّاع محتاج إذن المايك (' + code + ').');
      /* المايك اتسحب مننا (مكالمة/واتساب/تطبيق تاني) — ده مش نهاية الجولة:
         بنسجّله ونعيد التسليح لوحدنا، ولو فشل مرتين ورا بعض بنستنى ضغطة من اللاعب */
      if (code === 'audio-capture') {
        V.spk.capFails = (V.spk.capFails || 0) + 1;
        V.spk.alive = false; V.spk.starting = false;
        try { if (V.rec) { V.rec.onend = null; V.rec.abort(); } } catch (e) {}
        V.rec = null;
        if (V.spk.capFails >= 2) {
          addLog('audio-capture x' + V.spk.capFails + ' — بنستنى ضغطة على المايك');
          micBtn('اضغط مرة تانية', true);
          setSpk('المايك مشغول — اضغط مرة تانية');
          return;
        }
        addLog('audio-capture — بنعيد التسليح لوحدنا');
        micBtn('المايك اتسحب — بنرجّعه', false);
        setSpk('المايك اتسحب — بنرجّعه…');
        setTimeout(function () {
          if (!V.spk.want || !V.on || V.done) return;
          V.spk.starting = false; V.spk.alive = false;
          startSpeech();
        }, 600);
        return;
      }
      if (code === 'network') return speechFail('unsupported', 'السمّاع محتاج نت عشان يشتغل (network).');
      if (code === 'language-not-supported') return speechFail('unsupported', 'السمّاع مش بيدعم عربي (مصر) على الجهاز ده (language-not-supported).');
      return speechFail('unsupported', 'السمّاع وقف: ' + code);
    };
    /* كروم بينهي السمّاع لوحده (وبيتجاهل continuous على أندرويد) — بنعيد تشغيله طول الجولة */
    rec.onend = function () {
      addLog('end');
      V.spk.alive = false; V.spk.starting = false;
      if (!V.spk.want) return;
      if (V.spk.restarts >= 400) { setSpk('السمّاع وقف (' + (V.spk.lastErr || 'ended') + ')'); return; }
      V.spk.restarts++;
      setSpk('بشغّل السمّاع تاني…');
      setTimeout(function () { if (V.spk.want) startSpeech(); }, 220);
    };
    return rec;
  }

  function micBtn(txt, alert) {
    V.micNote = txt || '';
    var el = document.getElementById('vmic');
    if (!el) return;
    el.textContent = txt || 'المايك';
    el.className = 'btn ' + (alert ? 'primary' : 'ghost');
    el.style.fontSize = '13px';
    el.style.padding = '9px 14px';
  }

  /* إعادة تسليح السمّاع بضغطة من اللاعب — من غير ما نلمس السؤال ولا النقط.
     لازم تتنادى جوه الضغطة نفسها، لأن آيفون مش بيدّي المايك من غير جيستشر */
  function rearm() {
    if (!V.on || V.done) return;
    addLog('mic tap — إعادة تسليح');
    V.spk.capFails = 0;
    V.spk.want = true;
    if (V.mode === 'native') {
      /* كوبري التطبيق بيمسك علم on؛ لازم stop الأول وإلا start مش هيعمل حاجة */
      try { if (window.EhSpeech && window.EhSpeech.stop) window.EhSpeech.stop(); } catch (e) {}
      micBtn('بنشغّل المايك…', false);
      try { window.EhSpeech.start(); } catch (e) {}
      return;
    }
    try {
      if (V.rec) { V.rec.onend = null; V.rec.onerror = null; V.rec.abort(); }
    } catch (e) {}
    V.rec = null;
    V.spk.alive = false; V.spk.starting = false;
    micBtn('بنشغّل المايك…', false);
    startSpeech();
  }

  function startSpeech() {
    if (V.mode === 'native') {
      try { window.EhSpeech.start(); } catch (e) {}
      return;
    }
    if (V.mode !== 'browser') return;
    if (!srCtor()) { setSpk('المتصفح مش بيدعم سماع الكلام'); return; }
    V.spk.want = true;
    if (V.spk.alive || V.spk.starting) return;
    V.spk.starting = true;
    try {
      if (!V.rec) V.rec = newRec();
      addLog('start()');
      V.rec.start();
    } catch (e) {
      V.spk.starting = false;
      var name = (e && (e.name || e.code)) || 'error';
      if (name === 'InvalidStateError') { V.spk.alive = true; return; }
      V.spk.lastErr = name;
      addLog('start() threw ' + name + (e && e.message ? ': ' + e.message : ''));
      setSpk('السمّاع مش راضي يبدأ: ' + name);
      /* بنعرض السبب على الشاشة بدل ما نفضل ساكتين */
      if (V.on) speechFail('denied', 'السمّاع مش راضي يبدأ (' + name + (e && e.message ? ': ' + e.message : '') + ').');
    }
  }

  function stopSpeech() {
    V.spk.want = false;
    if (V.rec) { try { V.rec.stop(); } catch (e) {} try { V.rec.abort(); } catch (e) {} V.rec = null; }
    V.spk.alive = false; V.spk.starting = false;
    if (window.EhSpeech && typeof window.EhSpeech.stop === 'function') { try { window.EhSpeech.stop(); } catch (e) {} }
  }

  /* الكلام الحي: بنكتب بس لما ييجي نص فعلاً — الفريمات اللي بتبعت rms من غير كلام مابتلمسش السطر */
  function showHeard(txt) {
    var box = document.getElementById('vheard');
    var el = document.getElementById('vheard-txt');
    if (!box || !el) return;
    var t = String(txt == null ? '' : txt).trim();
    if (!t) return;
    if (el.textContent === t) return;
    el.textContent = t;
    box.classList.add('on');
  }

  /* ---------- الجولة ---------- */
  function round(it) {
    var t0 = performance.now(), lastPts = -1;
    V.on = true;
    startSpeech();
    if (V.timer) clearInterval(V.timer);
    V.timer = setInterval(function () {
      if (!V.on || V.done) return;

      if (V.mode === 'native') {
        /* التطبيق بيبعت مستوى كل ~١٠٠ مللي — بننزّل المقياس بس لما تسكت الفريمات فعلاً */
        if (performance.now() - (V.lastRmsAt || 0) > 150) {
          V.lastRms *= DECAY;
          if (V.lastRms < 0.002) V.lastRms = 0;
        }
      } else if (V.hasRms) {
        V.lastRms = sampleRms();             /* الأنالايزر بيقيس باستمرار */
        observe(V.lastRms);
      }
      V.meter = !V.hasRms ? 0
        : (V.mode === 'native' ? Math.min(1, Math.max(0, V.lastRms))
                               : Math.min(1, V.lastRms / (meterRef() * 1.25)));

      var bar = document.getElementById('vbar');
      if (bar) bar.style.width = (V.meter * 100).toFixed(1) + '%';

      if (V.hasRms) {
        var p = bandForRound();
        if (p !== lastPts) {
          lastPts = p;
          var vp = document.getElementById('vpts');
          if (vp) vp.textContent = num(p) + ' من ٤';
          if (p >= 1) buzz(12);
        }
      }
      var el = performance.now() - t0;
      var tb = document.getElementById('vtime');
      if (tb) tb.style.width = Math.max(0, 100 - el / (QSEC * 1000) * 100).toFixed(1) + '%';
      if (el >= QSEC * 1000) finishRound();
    }, 100);
  }

  function finishRound() {
    if (V.done) return;
    V.done = true;
    if (V.timer) { clearInterval(V.timer); V.timer = null; }
    V.lastRms = 0; V.meter = 0;
    var bar = document.getElementById('vbar');
    if (bar) bar.style.width = '0%';
    if (!checksAnswers()) return scoreCard();
    if (V.finalText !== null) return scoreCard();
    /* في المتصفح بنسيب السمّاع شغّال: النتيجة النهائية بتوصل بعد آخر الوقت بشوية، ولو قفلناه بنضيّع الإجابة.
       في التطبيق زي الأول — بنقفله عشان مايفضلش يسمع وإحنا على شاشة النتيجة */
    if (V.mode !== 'browser') stopSpeech();
    var waited = 0;
    V.wait = setInterval(function () {
      waited += 100;
      if (V.finalText !== null || waited >= FINAL_WAIT) {
        clearInterval(V.wait); V.wait = 0;
        scoreCard();
      }
    }, 100);
  }

  function scoreCard() {
    var it = V.it;
    if (!it) return;
    var band = V.hasRms ? bandForRound() : 0;
    var heard = (V.finalText || V.interim || '').trim();
    var ok, p, why;
    if (!checksAnswers()) {
      ok = band > 0; p = band; why = 'volume';
    } else if (!heard) {
      ok = false; p = 0; why = 'silent';
    } else if (!ARMATCH.matches(heard, it.answer)) {
      ok = false; p = 0; why = 'wrong';
    } else {
      ok = true; p = V.hasRms ? Math.max(1, band) : 2; why = 'ok';
    }
    foldSession();
    V.pts += p;
    sfx(p > 0 ? 'correct' : 'wrong');
    showResult(it, { ok: ok, p: p, heard: heard, why: why, band: band });
  }

  function showResult(it, r) {
    var head, cls = r.p ? 'good' : 'bad';
    if (r.why === 'volume') {
      head = r.p === 0 ? 'مسمعناش صوت — السؤال اتلغى'
        : 'الصوت: ' + num(r.p) + ' من ٤ — ' + num(r.p) + (r.p === 1 ? ' نقطة' : ' نقط');
    } else if (r.ok) {
      head = 'صح — ' + num(r.p) + (r.p === 1 ? ' نقطة' : ' نقط');
    } else if (r.why === 'silent') {
      head = 'مسمعناش إجابة — صفر';
    } else {
      head = 'الإجابة مش صح — صفر';
    }
    var heardLine;
    if (r.why === 'volume') {
      heardLine = '<p class="lede" style="font-size:13px">المتصفح ده مش بيعرف يسمع الكلام — النقط على الصوت بس.</p>';
    } else {
      heardLine = '<p class="lede" style="font-size:14px">' +
        (r.heard ? 'سمعنا: «' + esc(r.heard) + '» ' + (r.ok ? '✓' : '✗') : 'مسمعناش كلام واضح.') + '</p>' +
        (r.ok && !V.hasRms ? '<p class="lede" style="font-size:12.5px">مقياس الصوت مش شغال هنا، فالإجابة لوحدها اللي بتحسب.</p>' : '');
    }
    screen(
      topbar(backBtn(), pill('سؤال ' + num(V.i + 1))) +
      '<h1 class="vres ' + cls + '">' + esc(head) + '</h1>' +
      heardLine +
      '<div class="ansbox big"><span class="lbl">الإجابة</span><span class="val">' + esc(it.answer) + '</span>' +
      (it.src ? '<span class="src">' + esc(it.src) + '</span>' : '') + '</div>' +
      '<div class="scorebar"><span class="lbl">مجموعك</span>' +
      '<span class="val"><b>' + num(V.pts) + '</b><i>من ' + num(V.deck.length * V.per) + '</i></span></div>' +
      '<div class="btnrow" style="margin-top:10px">' +
      '<button class="btn primary" data-act="v-next">السؤال اللي بعده</button></div>' +
      logHtml()
    );
  }

  function next() { V.i++; if (V.i >= V.deck.length) return renderEnd(); renderQ(); }

  function renderEnd() {
    stop();
    var max = V.deck.length * V.per;
    var g = (window.ACC && ACC.group) ? ACC.group() : null;
    var saved = false;
    if (V.team && g && window.ACC && ACC.voiceEnd) { ACC.voiceEnd(V.pts, max); saved = true; }
    var note = V.team
      ? (saved ? 'اتسجلت لشلة «' + esc(g.name) + '» في الداشبورد.' : 'سجّل دخولك وشلتك عشان النقط تتسجل في الداشبورد.')
      : 'مود السينجل بالصوت مش بيدخل ترتيب سينجل بائس، عشان الترتيب لسه على الكتابة.';
    sfx(V.pts >= max / 2 ? 'win' : 'tap');
    if (V.pts >= max / 2) confetti(60);
    screen(
      topbar(backBtn(), pill('خلصت الجولة')) +
      '<h1>' + num(V.pts) + ' من ' + num(max) + '</h1>' +
      '<p class="lede">' + esc(note) + '</p>' +
      '<div class="btnrow" style="margin-top:10px">' +
      '<button class="btn primary" data-act="v-again">جولة تانية</button>' +
      '<button class="btn ghost" data-act="home">الرئيسية</button></div>'
    );
  }

  function onAction(act, el) {
    if (act === 'v-go') { begin(el.dataset.team === '1'); return true; }
    if (act === 'v-retry') { begin(V.team); return true; }
    if (act === 'v-mic') { rearm(); return true; }
    if (act === 'v-next') { next(); return true; }
    if (act === 'v-again') { open(); return true; }
    return false;
  }

  /* ---------- كوبري الكلام ---------- */
  window.EhSpeechResult = function (r) {
    if (!r) return;
    if (typeof r.rms === 'number' && r.rms >= 0) {
      V.lastRms = r.rms;
      V.lastRmsAt = performance.now();
      observe(r.rms);
    }
    if (r.text) {
      if (V.spk.capFails) { V.spk.capFails = 0; micBtn('المايك شغّال', false); }
      if (r.final) V.finalText = String(r.text).trim();
      else { V.interim = String(r.text).trim(); showHeard(V.interim); }
    }
    if (r.final) {
      if (V.finalText) showHeard(V.finalText);
      if (V.on && !V.done) finishRound();
    }
  };

  /* التطبيق: لما تطبيق تاني ياخد المايك الكوبري بيبعت busy (أو audio-capture).
     ده مش نهاية الجولة — بنعيد التسليح لوحدنا، ولو فشل مرتين ورا بعض بنستنى ضغطة */
  var MIC_TAKEN = { 'busy': 1, 'audio-capture': 1, 'audio': 1, 'client': 1, 'recognizer-busy': 1 };
  window.EhSpeechError = function (e) {
    var code = (e && e.code) || 'unsupported';
    var msg = (e && e.message) || '';
    if (code === 'no-speech') return;
    if (MIC_TAKEN[code]) {
      V.spk.capFails = (V.spk.capFails || 0) + 1;
      V.spk.lastErr = code;
      addLog('app error ' + code);
      try { if (window.EhSpeech && window.EhSpeech.stop) window.EhSpeech.stop(); } catch (x) {}
      if (V.spk.capFails >= 2) {
        addLog('app error x' + V.spk.capFails + ' — بنستنى ضغطة على المايك');
        micBtn('اضغط مرة تانية', true);
        setSpk('المايك مشغول — اضغط مرة تانية');
        return;
      }
      micBtn('المايك اتسحب — بنرجّعه', false);
      setSpk('المايك اتسحب — بنرجّعه…');
      setTimeout(function () {
        if (!V.on || V.done) return;
        try { window.EhSpeech.start(); } catch (x) {}
      }, 600);
      return;
    }
    speechFail(code, msg);
  };

  window.VOICE = {
    start: open,
    stop: stop,
    handle: onAction,
    mic: function () { return !!V.stream; },
    mode: function () { return V.mode; },
    _test: {
      state: V,
      setMode: function (m) { V.mode = m; },
      setRms: function (fn) { V.testRms = fn; },
      setQSEC: function (n) { QSEC = n; },
      setHasRms: function (b) { V.hasRms = !!b; V.per = b ? 4 : 2; },
      band: bandForRound,
      bandLevel: bandFromLevel,
      bandDb: bandFromDb,
      score: scoreCard
    }
  };
})();
