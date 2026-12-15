/* Visual effects: floating bingo balls, big "last called" ball, confetti on a win.
 * Purely decorative. The game works the same if this file fails to load. */
(function () {
  'use strict';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var COLORS = ['#e4572e', '#f3a712', '#1a9e5c', '#2f6fde', '#8e44d6'];

  /* floating balls in the background */
  var bg = document.getElementById('bgballs');
  if (bg && !reduce) {
    for (var i = 0; i < 12; i++) {
      var b = document.createElement('i'), s = 28 + Math.random() * 56;
      b.style.cssText = 'width:' + s + 'px;height:' + s + 'px;left:' + Math.random() * 100 + '%;' +
        'background:' + COLORS[i % COLORS.length] + ';animation-duration:' + (22 + Math.random() * 26) + 's;' +
        'animation-delay:-' + Math.random() * 40 + 's';
      bg.appendChild(b);
    }
  }

  /* big ball showing the number just called */
  var calls = document.getElementById('calls'), card = document.getElementById('callsCard');
  if (calls && card) {
    var ball = document.createElement('div');
    ball.className = 'bigball'; ball.hidden = true; ball.setAttribute('aria-hidden', 'true');
    card.insertBefore(ball, card.firstChild);
    var lastSeen = '';
    new MutationObserver(function () {
      var last = calls.lastElementChild, n = last ? last.textContent.trim() : '';
      if (!n) { ball.hidden = true; lastSeen = ''; return; }
      ball.hidden = false;
      if (n !== lastSeen) {
        lastSeen = n; ball.textContent = n;
        ball.classList.remove('pop'); void ball.offsetWidth; ball.classList.add('pop');
      }
    }).observe(calls, { childList: true, subtree: true, characterData: true });
  }

  /* ---------- win music: an original ~5 second fanfare, made live with Web Audio ---------- */
  var actx = null;
  function audio() {
    if (!actx) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; actx = new C(); }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  /* phones only allow sound after a tap, so unlock audio on the first touch */
  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, function unlock() { audio(); document.removeEventListener(ev, unlock); }, { passive: true });
  });
  var FREQ = function (n) { return 440 * Math.pow(2, (n - 69) / 12); };
  function tone(ac, out, midi, t, dur, type, vol, bright) {
    var o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(FREQ(midi), t);
    f.type = 'lowpass'; f.frequency.setValueAtTime(bright || 2600, t); f.Q.value = 1;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.setValueAtTime(vol, t + Math.max(0.03, dur - 0.08)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(ac, out, t, dur, vol, hp) {
    var len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0), i;
    for (i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    var s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    s.buffer = buf; f.type = 'highpass'; f.frequency.value = hp || 1200; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(out); s.start(t);
  }
  function kick(ac, out, t) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
    g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.3);
  }
  function fanfare() {
    var ac = audio(); if (!ac) return;
    var out = ac.createGain(), t0 = ac.currentTime + 0.05, b = 0.2; /* one eighth note */
    out.gain.value = 0.5; out.connect(ac.destination);
    /* drum roll into the tune */
    for (var r = 0; r < 8; r++) noise(ac, out, t0 + r * 0.05, 0.06, 0.18 + r * 0.03, 1800);
    var s = t0 + 0.45;
    /* melody: [midi note, start in eighths, length in eighths] */
    var mel = [[67,0,1],[67,1,1],[67,2,1],[72,3,3],[76,6,1],[74,7,1],[72,8,1],[76,9,1],[79,10,4],
               [77,14,1],[76,15,1],[74,16,1],[77,17,1],[81,18,2],[79,20,1],[84,21,5]];
    mel.forEach(function (m) {
      tone(ac, out, m[0], s + m[1] * b, m[2] * b, 'sawtooth', 0.16, 3200);
      tone(ac, out, m[0] + 12, s + m[1] * b, m[2] * b, 'square', 0.035, 4200);
    });
    /* bass and chords */
    [[48,0,6],[53,6,4],[55,10,4],[53,14,4],[55,18,3],[48,21,5]].forEach(function (m) {
      tone(ac, out, m[0], s + m[1] * b, m[2] * b, 'triangle', 0.28, 900);
      tone(ac, out, m[0] + 16, s + m[1] * b, m[2] * b, 'triangle', 0.06, 1800);
      tone(ac, out, m[0] + 19, s + m[1] * b, m[2] * b, 'triangle', 0.06, 1800);
    });
    /* beat */
    for (var k = 0; k < 22; k += 2) { kick(ac, out, s + k * b); noise(ac, out, s + (k + 1) * b, 0.08, 0.12, 6000); }
    /* final cymbal and sparkle */
    noise(ac, out, s + 21 * b, 1.1, 0.25, 5000);
    [96, 100, 103, 108].forEach(function (n, i) { tone(ac, out, n, s + 21 * b + i * 0.07, 0.35, 'sine', 0.05, 9000); });
  }
  function chime() {
    var ac = audio(); if (!ac) return;
    var out = ac.createGain(), t = ac.currentTime + 0.05; out.gain.value = 0.45; out.connect(ac.destination);
    [72, 76, 79, 84].forEach(function (n, i) { tone(ac, out, n, t + i * 0.13, 0.5, 'triangle', 0.18, 3000); });
  }
  window.bingoFanfare = fanfare;

  /* ---------- keep the screen awake during online games (stops phones from sleeping mid-game) ---------- */
  var lock = null, chatCard = document.getElementById('chatCard');
  function wantLock() { return chatCard && !chatCard.hidden && document.visibilityState === 'visible'; }
  function syncLock() {
    if (!('wakeLock' in navigator)) return;
    if (wantLock() && !lock) {
      navigator.wakeLock.request('screen').then(function (l) { lock = l; l.addEventListener('release', function () { lock = null; }); }).catch(function () {});
    } else if (!wantLock() && lock) { lock.release().catch(function () {}); lock = null; }
  }
  if (chatCard) new MutationObserver(syncLock).observe(chatCard, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', syncLock);

  /* confetti when I win */
  var win = document.getElementById('win'), cv = null;
  function confetti() {
    if (reduce) return;
    if (!cv) { cv = document.createElement('canvas'); cv.id = 'confetti'; document.body.appendChild(cv); }
    var ctx = cv.getContext('2d'), W = cv.width = innerWidth, H = cv.height = innerHeight, parts = [], k;
    for (k = 0; k < 140; k++) parts.push({
      x: W / 2 + (Math.random() - .5) * W * .3, y: H * .35,
      vx: (Math.random() - .5) * 12, vy: -Math.random() * 11 - 3,
      r: 4 + Math.random() * 5, c: (k % 3 ? (getComputedStyle(document.body).getPropertyValue(k % 2 ? '--fx1' : '--fx2').trim() || COLORS[k % COLORS.length]) : COLORS[k % COLORS.length]), a: Math.random() * 6, va: (Math.random() - .5) * .4
    });
    var t0 = performance.now();
    (function frame(t) {
      var dt = t - t0; ctx.clearRect(0, 0, W, H);
      parts.forEach(function (p) {
        p.vy += .25; p.x += p.vx; p.y += p.vy; p.a += p.va;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
        ctx.globalAlpha = Math.max(0, 1 - dt / 3200); ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore();
      });
      if (dt < 3200) requestAnimationFrame(frame); else ctx.clearRect(0, 0, W, H);
    })(t0);
  }
  if (win) {
    var wasShown = false;
    new MutationObserver(function () {
      var txt = win.hidden ? '' : win.textContent, shown = /You won/.test(txt), other = !shown && /BINGO/.test(txt);
      if (shown && wasShown !== 'me') { confetti(); fanfare(); if (window.bingoWinFx) window.bingoWinFx(); }
      else if (other && wasShown !== 'other') chime();
      wasShown = shown ? 'me' : other ? 'other' : false;
    }).observe(win, { attributes: true, childList: true, characterData: true, subtree: true });
  }
  /* quick Call button at the top (mobile friendly): mirrors the Call / Mute buttons in the chat card */
  var vb = document.getElementById('voiceBtn'), mb = document.getElementById('muteBtn'),
      chat = document.getElementById('chatCard'), wrap = document.querySelector('.wrap');
  if (vb && mb && chat && wrap) {
    var st = document.createElement('style');
    st.textContent =
      '#callFab{position:sticky;top:max(8px,env(safe-area-inset-top));z-index:40;display:flex;justify-content:flex-end;gap:8px;margin-bottom:0;pointer-events:none}' +
      '#callFab[hidden]{display:none}' +
      '#callFab button{pointer-events:auto;min-height:44px;padding:8px 16px;border:0;border-radius:999px;font:inherit;font-weight:800;font-size:.95rem;color:#fff;background:#1a9e5c;box-shadow:0 4px 12px rgba(0,0,0,.28);cursor:pointer}' +
      '#callFab button:active{transform:scale(.96)}' +
      '#callFab button.on{background:#d64545}' +
      '#callFab button.mute{background:#4b5563}' +
      '#callFab button.ring{animation:fabRing 1.4s ease-in-out infinite}' +
      '@keyframes fabRing{0%,100%{box-shadow:0 4px 12px rgba(0,0,0,.28),0 0 0 0 rgba(26,158,92,.55)}50%{box-shadow:0 4px 12px rgba(0,0,0,.28),0 0 0 9px rgba(26,158,92,0)}}';
    document.head.appendChild(st);
    var fab = document.createElement('div'); fab.id = 'callFab'; fab.hidden = true;
    var fc = document.createElement('button'); fc.type = 'button'; fc.setAttribute('aria-label', 'Call');
    var fm = document.createElement('button'); fm.type = 'button'; fm.className = 'mute'; fm.hidden = true;
    fab.appendChild(fm); fab.appendChild(fc); wrap.insertBefore(fab, wrap.firstChild);
    fc.onclick = function () { vb.click(); };
    fm.onclick = function () { mb.click(); };
    var note = document.getElementById('chatNote');
    var syncFab = function () {
      fab.hidden = chat.hidden; document.body.classList.toggle('in-room', !chat.hidden);
      var on = vb.classList.contains('on');
      fc.textContent = on ? '\uD83D\uDCF4 End call' : '\uD83D\uDCDE Call';
      fc.classList.toggle('on', on);
      fc.classList.toggle('ring', !on && !!note && /^\uD83D\uDD0A/.test(note.textContent));
      fm.hidden = mb.hidden; fm.textContent = mb.textContent;
    };
    var obs = new MutationObserver(syncFab), o = { attributes: true, childList: true, subtree: true, characterData: true };
    obs.observe(vb, o); obs.observe(mb, o); obs.observe(chat, { attributes: true, attributeFilter: ['hidden'] });
    if (note) obs.observe(note, o);
    syncFab();
  }
  /* ---------- board themes: a random theme for every new game ---------- */
  var board = document.getElementById('board');
  if (board) {
    /* =====================================================================
       Theme engine: 12 very different theme FAMILIES (each with its own background style,
       cell style, marked style and matching effect colours/shape) x random palette shifts.
       Online: the theme comes from the room code + round, so everyone in the room sees the
       same theme and every new round gets a different family. Solo: random, never one of the
       last 4 families. Everything is built here in code: no downloads at all.
       ===================================================================== */
    var genStyle = document.createElement('style'); genStyle.id = 'genTheme'; document.head.appendChild(genStyle);
    var rng = Math.random;
    var seeded = function (s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
    var hashStr = function (s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
    var pick = function (a) { return a[Math.floor(rng() * a.length)]; }, rnd = function (a, b) { return a + rng() * (b - a); };
    var H = function (h, s, l, a) { return 'hsl' + (a != null ? 'a' : '') + '(' + Math.round(((h % 360) + 360) % 360) + ',' + Math.round(s) + '%,' + Math.round(l) + '%' + (a != null ? ',' + a : '') + ')'; };
    var SH = {
      heart: "<path d='M10 17c-7-5-7-10-3.5-11.2C8.6 5 10 6 10 7.6 10 6 11.4 5 13.5 5.8 17 7 17 12 10 17z'/>",
      star: "<path d='M10 2l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6L10 14.4 5 17.2l1.2-5.6L2 7.8l5.6-.6z'/>",
      flower: "<circle cx='10' cy='5' r='3.2'/><circle cx='15' cy='9' r='3.2'/><circle cx='13' cy='15' r='3.2'/><circle cx='7' cy='15' r='3.2'/><circle cx='5' cy='9' r='3.2'/>",
      sparkle: "<path d='M10 1q1.2 7.8 9 9-7.8 1.2-9 9-1.2-7.8-9-9 7.8-1.2 9-9z'/>",
      bubble: "<circle cx='10' cy='10' r='7'/>",
      bow: "<path d='M10 10L2 5v10zM10 10l8-5v10z'/><circle cx='10' cy='10' r='2.6'/>",
      crown: "<path d='M2 15l2-10 4 5 2-6 2 6 4-5 2 10z'/>",
      cloud: "<path d='M5 15a4 4 0 010-8 5.5 5.5 0 0110.5 1A3.5 3.5 0 0115 15z'/>",
      cherry: "<circle cx='6' cy='14' r='3.6'/><circle cx='14' cy='14' r='3.6'/><path d='M6 11q2-7 7-8M14 11q-1-5-1-8' stroke='currentColor' stroke-width='1.3' fill='none'/>",
      moon: "<path d='M13 2a8 8 0 100 16 6.5 6.5 0 010-16z'/>",
      butterfly: "<ellipse cx='6' cy='7' rx='4.5' ry='3.6'/><ellipse cx='14' cy='7' rx='4.5' ry='3.6'/><ellipse cx='7' cy='13.5' rx='3' ry='2.6'/><ellipse cx='13' cy='13.5' rx='3' ry='2.6'/>",
      shell: "<path d='M10 3c5 0 8 5 8 9-2 2-14 2-16 0 0-4 3-9 8-9zM10 3v11M6 5l2 9M14 5l-2 9'/>"
    };
    var svgUri = function (inner, color, size, rot, extra) {
      var s = "<svg xmlns='http://www.w3.org/2000/svg' width='" + size + "' height='" + size + "' viewBox='0 0 40 40' fill='" + color + "' color='" + color + "'><g transform='rotate(" + (rot || 0) + " 20 20)'><g transform='translate(0 0)'>" + inner + "</g>" + (extra || '') + "</g></svg>";
      return 'url("data:image/svg+xml,' + encodeURIComponent(s).replace(/'/g, '%27') + '")';
    };
    var shapeUri = function (name, color) { return svgUri(SH[name], color, 20, 0).replace("viewBox='0 0 40 40'", "viewBox='0 0 20 20'").replace('viewBox%3D%270%200%2040%2040%27', 'viewBox%3D%270%200%2020%2020%27'); };
    var pat2 = function (name, color, size, rot) { return svgUri(SH[name] + "<g transform='translate(20 20) scale(.55)'>" + SH[name] + '</g>', color, size, rot); };
    /* B = selector prefix; each family returns {css, fx:[c1,c2], shape, txt} */
    var B = 'body.th-gen ';
    var rule = function (sel, body) { return sel.split(',').map(function (x) { return B + x.trim(); }).join(',') + '{' + body + '}'; };
    var FAMILIES = {
      bubblegum: function () { var h = pick([330, 320, 345, 300]), h2 = h + pick([-130, -150, 40]); return { shape: 'bubble', fx: [H(h, 90, 66), H(h2, 85, 70)], css:
        rule('#board', 'background:' + pat2('bubble', H(h2, 90, 80, .55), 46, 0) + ',linear-gradient(160deg,' + H(h, 95, 93) + ',' + H(h2, 90, 90) + ');border:3px solid #fff;box-shadow:0 6px 22px ' + H(h, 80, 70, .35)) +
        rule('.cell', 'background:radial-gradient(circle at 32% 28%,#fff 0 22%,' + H(h, 90, 95) + ' 60%);color:' + H(h, 65, 40) + ';border:2px solid ' + H(h, 85, 85) + ';border-radius:50%') +
        rule('.cell.marked', 'background:radial-gradient(circle at 32% 28%,' + H(h, 100, 88) + ' 0 18%,' + H(h, 85, 64) + ' 70%);color:#fff;border-color:#fff;text-shadow:0 1px 2px ' + H(h, 60, 30, .6)) +
        rule('.cell.inline', 'background:radial-gradient(circle at 32% 28%,#fff 0 16%,' + H(h2, 90, 70) + ' 70%);color:#fff;border-color:#fff') }; },
      midnight: function () { var h = pick([255, 270, 285, 235]), g = pick([45, 330, 190]); return { shape: 'star', fx: [H(g, 95, 72), H(h + 40, 90, 78)], css:
        rule('#board', 'background:' + svgUri(SH.star, H(g, 90, 85, .5), 34, 15, "<circle cx='33' cy='8' r='1.2' fill='#fff'/><circle cx='6' cy='32' r='.9' fill='#fff'/>") + ',radial-gradient(circle at 30% 10%,' + H(h, 55, 30) + ',' + H(h, 60, 12) + ');border:2px solid ' + H(h, 50, 40) + ';box-shadow:0 0 26px ' + H(g, 90, 60, .3)) +
        rule('.cell', 'background:' + H(h, 45, 22, .85) + ';color:' + H(h + 40, 80, 88) + ';border:1.5px solid ' + H(h, 50, 45) + ';border-radius:12px') +
        rule('.cell.marked', 'background:linear-gradient(135deg,' + H(g, 95, 66) + ',' + H(g + 30, 90, 58) + ');color:' + H(h, 60, 14) + ';border-color:' + H(g, 100, 85) + ';box-shadow:0 0 12px ' + H(g, 95, 60, .7)) +
        rule('.cell.inline', 'background:' + H(h + 40, 90, 80) + ';color:' + H(h, 60, 14) + ';border-color:#fff;box-shadow:0 0 16px ' + H(h + 40, 90, 70)) }; },
      candyStripe: function () { var h = pick([340, 350, 320, 10]), h2 = pick([180, 50, 280]); return { shape: 'heart', fx: [H(h, 90, 62), H(h2, 85, 60)], css:
        rule('#board', 'background:repeating-linear-gradient(135deg,' + H(h, 90, 90) + ' 0 14px,#fff 14px 28px);border:3px solid ' + H(h, 85, 70) + ';box-shadow:6px 6px 0 ' + H(h, 70, 75)) +
        rule('.cell', 'background:#fff;color:' + H(h, 70, 42) + ';border:3px solid #fff;border-radius:10px;box-shadow:3px 3px 0 ' + H(h, 75, 78)) +
        rule('.cell.marked', 'background:' + H(h, 88, 60) + ';color:#fff;border-color:#fff;box-shadow:3px 3px 0 ' + H(h, 65, 42)) +
        rule('.cell.inline', 'background:' + H(h2, 85, 62) + ';color:#fff;border-color:#fff;box-shadow:3px 3px 0 ' + H(h2, 60, 40)) }; },
      gingham: function () { var h = pick([350, 0, 330, 200]); var c = H(h, 75, 72, .35); return { shape: 'cherry', fx: [H(h, 80, 55), H(120, 50, 55)], css:
        rule('#board', 'background:repeating-linear-gradient(0deg,' + c + ' 0 12px,transparent 12px 24px),repeating-linear-gradient(90deg,' + c + ' 0 12px,transparent 12px 24px),' + H(45, 80, 97) + ';border:2px dashed ' + H(h, 70, 55) + ';outline:4px solid ' + H(45, 80, 97)) +
        rule('.cell', 'background:' + H(45, 90, 97) + ';color:' + H(h, 60, 35) + ';border:2px dashed ' + H(h, 60, 70) + ';border-radius:8px') +
        rule('.cell.marked', 'background:' + H(h, 78, 56) + ';color:#fff;border:2px dashed #fff;outline:2px solid ' + H(h, 78, 56)) +
        rule('.cell.inline', 'background:' + H(120, 45, 52) + ';color:#fff;border:2px dashed #fff;outline:2px solid ' + H(120, 45, 52)) }; },
      rainbow: function () { var b = rnd(0, 360); return { shape: 'sparkle', fx: [H(b, 90, 62), H(b + 180, 90, 62)], rows: true, css:
        rule('#board', 'background:linear-gradient(90deg,' + [0, 60, 120, 180, 240, 300, 360].map(function (d) { return H(b + d, 90, 93); }).join(',') + ');border:3px solid #fff;box-shadow:0 6px 20px rgba(0,0,0,.12)') +
        rule('.cell', 'background:hsl(calc(' + Math.round(b) + 'deg + var(--r,0) * 55deg) 95% 87%);color:hsl(calc(' + Math.round(b) + 'deg + var(--r,0) * 55deg) 70% 30%);border:2px solid hsl(calc(' + Math.round(b) + 'deg + var(--r,0) * 55deg) 80% 66%);border-radius:14px') +
        rule('.cell.marked', 'background:hsl(calc(' + Math.round(b) + 'deg + var(--r,0) * 55deg) 80% 52%);color:#fff;border-color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.35)') +
        rule('.cell.inline', 'background:#fff;color:hsl(calc(' + Math.round(b) + 'deg + var(--r,0) * 55deg) 75% 38%);border:3px solid hsl(calc(' + Math.round(b) + 'deg + var(--r,0) * 55deg) 80% 52%)') }; },
      pearl: function () { var h = pick([175, 190, 200]), h2 = pick([280, 300, 320]); return { shape: 'shell', fx: [H(h, 70, 55), H(h2, 70, 72)], css:
        rule('#board', 'background:' + svgUri("<path d='M0 30q10-8 20 0t20 0' stroke='#fff' stroke-opacity='.45' stroke-width='2' fill='none'/>" + "<g transform='translate(8 2) scale(.6)'>" + SH.shell + '</g>', H(h2, 80, 92, .7), 48, 0) + ',linear-gradient(170deg,' + H(h, 70, 82) + ',' + H(h2, 60, 85) + ');border:2px solid #fff;box-shadow:0 6px 22px ' + H(h, 60, 50, .3)) +
        rule('.cell', 'background:radial-gradient(circle at 30% 25%,#fff 0 25%,' + H(h2, 60, 94) + ' 55%,' + H(h, 50, 88) + ');color:' + H(h, 60, 30) + ';border:1.5px solid #fff;border-radius:50% 50% 45% 45%') +
        rule('.cell.marked', 'background:radial-gradient(circle at 30% 25%,' + H(h, 80, 85) + ' 0 15%,' + H(h, 65, 50) + ' 75%);color:#fff;border-color:#fff') +
        rule('.cell.inline', 'background:radial-gradient(circle at 30% 25%,#fff 0 15%,' + H(h2, 70, 66) + ' 75%);color:#fff;border-color:#fff') }; },
      garden: function () { var g = pick([140, 150, 95]), p = pick([330, 300, 20]); return { shape: 'flower', fx: [H(p, 85, 66), H(50, 95, 60)], css:
        rule('#board', 'background:' + pat2('flower', H(p, 85, 80, .6), 50, 10) + ',linear-gradient(180deg,' + H(g, 55, 90) + ',' + H(g, 50, 80) + ');border:3px solid ' + H(g, 40, 60) + ';border-radius:22px') +
        rule('.cell', 'background:#fff;color:' + H(g, 50, 28) + ';border:2px solid ' + H(g, 45, 75) + ';border-radius:50% 50% 50% 12%') +
        rule('.cell.marked', 'background:' + H(p, 82, 68) + ';color:#fff;border-color:#fff;border-radius:50% 50% 12% 50%') +
        rule('.cell.inline', 'background:' + H(50, 95, 62) + ';color:' + H(30, 70, 25) + ';border-color:#fff') }; },
      royal: function () { var h = pick([280, 290, 300, 265]); var gold = H(44, 90, 58); return { shape: 'crown', fx: [gold, H(330, 85, 60)], css:
        rule('#board', 'background:' + pat2('crown', H(44, 90, 70, .35), 44, -8) + ',linear-gradient(160deg,' + H(h, 55, 32) + ',' + H(h + 30, 60, 45) + ');border:4px double ' + gold + ';box-shadow:0 0 22px ' + H(44, 90, 55, .35)) +
        rule('.cell', 'background:linear-gradient(160deg,' + H(44, 90, 96) + ',' + H(40, 80, 86) + ');color:' + H(h, 60, 30) + ';border:2px solid ' + gold + ';border-radius:14px 14px 50% 50%') +
        rule('.cell.marked', 'background:linear-gradient(160deg,' + H(335, 85, 58) + ',' + H(345, 80, 42) + ');color:' + H(44, 95, 85) + ';border-color:' + H(44, 95, 70)) +
        rule('.cell.inline', 'background:linear-gradient(160deg,' + H(48, 100, 70) + ',' + H(38, 90, 52) + ');color:' + H(h, 60, 20) + ';border-color:#fff') }; },
      neon: function () { var a = pick([320, 300, 340]), b = pick([180, 190, 160]); return { shape: 'sparkle', fx: [H(a, 100, 70), H(b, 100, 65)], css:
        rule('#board', 'background:' + svgUri("<circle cx='10' cy='10' r='1' fill='#fff'/><circle cx='30' cy='26' r='.8' fill='#fff'/>", '#fff', 30, 0) + ',' + H(260, 35, 9) + ';border:2px solid ' + H(a, 100, 65) + ';box-shadow:0 0 18px ' + H(a, 100, 60, .55) + ',inset 0 0 18px ' + H(b, 100, 55, .25)) +
        rule('.cell', 'background:transparent;color:' + H(b, 100, 80) + ';border:2px solid ' + H(b, 100, 60) + ';border-radius:10px;box-shadow:0 0 6px ' + H(b, 100, 55, .5) + ',inset 0 0 6px ' + H(b, 100, 55, .35)) +
        rule('.cell.marked', 'background:' + H(a, 100, 60, .9) + ';color:#fff;border-color:' + H(a, 100, 80) + ';box-shadow:0 0 12px ' + H(a, 100, 60)) +
        rule('.cell.inline', 'background:' + H(b, 100, 55) + ';color:' + H(260, 50, 10) + ';border-color:#fff;box-shadow:0 0 14px ' + H(b, 100, 60)) }; },
      sunset: function () { var h = pick([15, 25, 350]); return { shape: 'heart', fx: [H(h + 330, 90, 65), H(45, 95, 65)], css:
        rule('#board', 'background:linear-gradient(180deg,' + H(h + 20, 95, 75) + ',' + H(h + 340, 85, 70) + ' 55%,' + H(h + 290, 55, 55) + ');border:2px solid rgba(255,255,255,.7);box-shadow:0 8px 26px ' + H(h + 320, 70, 50, .35)) +
        rule('.cell', 'background:rgba(255,255,255,.32);color:#fff;border:1.5px solid rgba(255,255,255,.75);border-radius:16px;text-shadow:0 1px 3px rgba(80,20,60,.45)') +
        rule('.cell.marked', 'background:#fff;color:' + H(h + 330, 75, 50) + ';border-color:#fff;text-shadow:none') +
        rule('.cell.inline', 'background:' + H(48, 100, 72) + ';color:' + H(h + 330, 70, 35) + ';border-color:#fff;text-shadow:none') }; },
      doodle: function () { var h = pick([210, 330, 160, 270]), h2 = h + pick([120, 150, -120]); return { shape: 'star', fx: [H(h, 80, 58), H(h2, 80, 60)], css:
        rule('#board', 'background:radial-gradient(' + H(h, 30, 70, .45) + ' 1.2px,transparent 1.4px) 0 0/16px 16px,' + H(48, 60, 97) + ';border:2.5px solid ' + H(h, 40, 35) + ';border-radius:18px 8px 22px 10px') +
        rule('.cell', 'background:#fff;color:' + H(h, 45, 28) + ';border:2px solid ' + H(h, 35, 40) + ';border-radius:40% 55% 45% 60% / 55% 40% 60% 45%') +
        rule('.cell.marked', 'background:' + H(h2, 80, 72) + ';color:' + H(h2, 60, 22) + ';transform:rotate(-4deg);border-color:' + H(h, 35, 40)) +
        rule('.cell.inline', 'background:' + H(h, 85, 68) + ';color:#fff;transform:rotate(3deg);border-color:' + H(h, 40, 30)) }; },
      sky: function () { var h = pick([200, 205, 215]); return { shape: 'cloud', fx: [H(330, 85, 72), H(50, 95, 65)], css:
        rule('#board', 'background:' + pat2('cloud', 'rgba(255,255,255,.85)', 58, 0) + ',linear-gradient(180deg,' + H(h, 85, 80) + ',' + H(h + 10, 80, 92) + ');border:3px solid #fff;border-radius:24px') +
        rule('.cell', 'background:#fff;color:' + H(h, 60, 38) + ';border:2px solid ' + H(h, 70, 88) + ';border-radius:45% 45% 40% 40% / 55% 55% 40% 40%') +
        rule('.cell.marked', 'background:linear-gradient(180deg,' + H(350, 90, 75) + ',' + H(40, 95, 72) + ',' + H(120, 60, 70) + ',' + H(200, 80, 70) + ',' + H(270, 70, 75) + ');color:#fff;border-color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.35)') +
        rule('.cell.inline', 'background:' + H(50, 100, 72) + ';color:' + H(30, 70, 30) + ';border-color:#fff') }; }
    };
    var FAM_NAMES = Object.keys(FAMILIES);
    var lastFam = '', current = 'gen', boardSig = '';
    var hist = function () { try { return JSON.parse(localStorage.getItem('bingo-fam') || '[]'); } catch (e) { return []; } };
    var applyTheme = function (seed) {
      var fam;
      if (seed != null) {
        rng = seeded(seed);
        var round = seed & 0xffff, base = (seed >>> 16) % FAM_NAMES.length;
        fam = FAM_NAMES[(base + round * 5) % FAM_NAMES.length];          /* next round = a different family, same for everyone */
      } else {
        rng = Math.random;
        var avoid = hist();
        var choices = FAM_NAMES.filter(function (f) { return avoid.indexOf(f) < 0; });
        fam = choices[Math.floor(rng() * choices.length)];
        avoid.push(fam); while (avoid.length > 4) avoid.shift();
        try { localStorage.setItem('bingo-fam', JSON.stringify(avoid)); } catch (e) {}
      }
      var t = FAMILIES[fam]();
      lastFam = fam;
      /* letters + effects follow the theme's own colours */
      var fx1 = t.fx[0], fx2 = t.fx[1];
      genStyle.textContent = t.css +
        rule('.letter', 'background:#fff;color:' + fx1 + ';border:2px solid ' + fx1) +
        rule('.letter.done', 'background:linear-gradient(135deg,' + fx1 + ',' + fx2 + ');color:#fff;border-color:#fff;--glow:' + fx1) +
        'body.th-gen{--fx1:' + fx1 + ';--fx2:' + fx2 + '}';
      window.__fxShape = t.shape; window.__fxRows = !!t.rows;
      ['neon', 'candy', 'gold', 'ocean', 'sakura', 'wood', 'sunset', 'arcade', 'unicorn', 'hearts', 'mermaid', 'butterfly', 'princess'].forEach(function (x) { document.body.classList.remove('th-' + x); });
      document.body.classList.add('th-gen'); document.body.setAttribute('data-fam', fam);
      tagRows();
    };
    /* rainbow family colours each row differently */
    var tagRows = function () {
      var cells = board.querySelectorAll('.cell'), n = Math.round(Math.sqrt(cells.length)) || 5;
      for (var i = 0; i < cells.length; i++) cells[i].style.setProperty('--r', Math.floor(i / n));
    };
    var themeSeed = function () {
      try { if (typeof mode !== 'undefined' && mode === 'online' && typeof G !== 'undefined' && G && typeof code !== 'undefined' && code) return (hashStr(code) & 0xffff0000) | ((G.round || 0) & 0xffff); } catch (e) {}
      return null;
    };
    var pickTheme = function () { applyTheme(themeSeed()); };

    /* ---------- line complete: a one-time sweep along the line + a small burst in the theme's shape ---------- */
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var ting = function () {
      var ac = audio(); if (!ac) return;
      var out = ac.createGain(), t0 = ac.currentTime + 0.02; out.gain.value = 0.25; out.connect(ac.destination);
      [84, 88, 91].forEach(function (n, i) { tone(ac, out, n, t0 + i * 0.07, 0.35, 'sine', 0.12, 6000); });
    };
    window.bingoLineFx = function (idxs) {
      var cells = board.querySelectorAll('.cell'); if (!cells.length) return;
      try { ting(); } catch (e) {}
      if (reduce) return;
      idxs.forEach(function (i, k) { var c = cells[i]; if (!c) return; c.classList.remove('lnfx'); void c.offsetWidth; c.style.animationDelay = (k * 55) + 'ms'; c.classList.add('lnfx'); setTimeout(function () { c.classList.remove('lnfx'); c.style.animationDelay = ''; }, 900 + k * 55); });
      var br = board.getBoundingClientRect(), a = cells[idxs[0]].getBoundingClientRect(), z = cells[idxs[idxs.length - 1]].getBoundingClientRect();
      var x1 = a.left + a.width / 2 - br.left, y1 = a.top + a.height / 2 - br.top, x2 = z.left + z.width / 2 - br.left, y2 = z.top + z.height / 2 - br.top;
      var len = Math.hypot(x2 - x1, y2 - y1), ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
      var bar = document.createElement('div'); bar.className = 'lnbar';
      bar.style.cssText = 'left:' + x1 + 'px;top:' + (y1 - 3) + 'px;width:' + len + 'px;transform:rotate(' + ang + 'deg)';
      board.appendChild(bar); setTimeout(function () { bar.remove(); }, 1300);
      var img = shapeUri(window.__fxShape || 'sparkle', getComputedStyle(document.body).getPropertyValue('--fx2').trim() || '#ff7ab8');
      for (var p = 0; p < 12; p++) {
        var t = (p % 6) / 5, s = document.createElement('i'); s.className = 'lnpart';
        var dx = (rng() - 0.5) * 90, dy = -30 - Math.random() * 60;
        s.style.cssText = 'left:' + (x1 + (x2 - x1) * t) + 'px;top:' + (y1 + (y2 - y1) * t) + 'px;background-image:' + img + ';--dx:' + dx + 'px;--dy:' + dy + 'px;--rot:' + ((Math.random() - 0.5) * 300) + 'deg;animation-delay:' + (120 + p * 25) + 'ms';
        board.appendChild(s); (function (el) { setTimeout(function () { el.remove(); }, 1500); })(s);
      }
    };
    window.bingoLetterFx = function (i) {
      var L = document.querySelectorAll('#letters .letter, .letters .letter')[i]; if (!L || reduce) return;
      L.classList.remove('lpop'); void L.offsetWidth; L.classList.add('lpop'); setTimeout(function () { L.classList.remove('lpop'); }, 900);
    };
    /* ---------- more effects: tap ripple, line label + board shine, letter burst, win finale ---------- */
    var fxColor = function (v, d) { return getComputedStyle(document.body).getPropertyValue(v).trim() || d; };
    var burst = function (host, x, y, n, spread, size) {
      var sh = window.__fxShape || 'sparkle', i1 = shapeUri(sh, fxColor('--fx1', '#ff5fa2')), i2 = shapeUri(sh, fxColor('--fx2', '#ffd166'));
      for (var p = 0; p < n; p++) {
        var a = (p / n) * Math.PI * 2 + Math.random() * 0.5, r = spread * (0.6 + Math.random() * 0.6), s = document.createElement('i');
        s.className = 'lnpart';
        s.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + size + 'px;height:' + size + 'px;margin:' + (-size / 2) + 'px 0 0 ' + (-size / 2) + 'px;background-image:' + (p % 2 ? i2 : i1) + ';--dx:' + (Math.cos(a) * r).toFixed(1) + 'px;--dy:' + (Math.sin(a) * r).toFixed(1) + 'px;--rot:' + Math.round((Math.random() - 0.5) * 360) + 'deg;animation-delay:' + (p * 12) + 'ms';
        host.appendChild(s); (function (el) { setTimeout(function () { el.remove(); }, 1400); })(s);
      }
    };
    var centerIn = function (host, el) { var h = host.getBoundingClientRect(), r = el.getBoundingClientRect(); return [r.left - h.left + r.width / 2, r.top - h.top + r.height / 2, r.width]; };
    /* every newly crossed number: a ripple ring + a tiny spark */
    window.bingoMarkFx = function (i) {
      if (reduce) return; var c = board.querySelectorAll('.cell')[i]; if (!c) return;
      var p = centerIn(board, c), ring = document.createElement('i'); ring.className = 'mkring';
      ring.style.cssText = 'left:' + p[0] + 'px;top:' + p[1] + 'px;width:' + p[2] + 'px;height:' + p[2] + 'px';
      board.appendChild(ring); setTimeout(function () { ring.remove(); }, 700);
      burst(board, p[0], p[1], 4, p[2] * 0.9, 9);
    };
    /* line complete: on top of the sweep, the board bumps, a shine passes over it and a "LINE 2!" badge pops */
    var baseLine = window.bingoLineFx;
    window.bingoLineFx = function (idxs, count) {
      baseLine(idxs);
      if (reduce) return;
      board.classList.remove('bump', 'shine'); void board.offsetWidth; board.classList.add('bump', 'shine');
      setTimeout(function () { board.classList.remove('bump', 'shine'); }, 1300);
      var cells = board.querySelectorAll('.cell'), mid = cells[idxs[Math.floor(idxs.length / 2)]]; if (!mid || !count) return;
      var p = centerIn(board, mid), lab = document.createElement('div'); lab.className = 'lnlabel';
      lab.textContent = count >= 5 ? 'BINGO!' : 'LINE ' + count + '!';
      lab.style.left = Math.max(60, Math.min(board.clientWidth - 60, p[0])) + 'px'; lab.style.top = p[1] + 'px';
      board.appendChild(lab); setTimeout(function () { lab.remove(); }, 1600);
    };
    /* letter lights up: pop + a burst of theme shapes from the letter */
    var baseLetter = window.bingoLetterFx;
    window.bingoLetterFx = function (i) {
      baseLetter(i);
      var Ls = document.getElementById('letters'), L = Ls && Ls.children[i]; if (!L || reduce) return;
      var p = centerIn(Ls, L); burst(Ls, p[0], p[1], 8, p[2] * 0.9, 12);
    };
    /* my BINGO: the whole board does a wave, a big BINGO! zooms in and shapes burst from the centre */
    window.bingoWinFx = function () {
      if (reduce) return;
      var cells = board.querySelectorAll('.cell'), n = Math.round(Math.sqrt(cells.length)) || 5;
      for (var i = 0; i < cells.length; i++) cells[i].style.setProperty('--d', ((i % n) + Math.floor(i / n)) * 45 + 'ms');
      board.classList.remove('winwave'); void board.offsetWidth; board.classList.add('winwave');
      setTimeout(function () { board.classList.remove('winwave'); }, 2600);
      var big = document.createElement('div'); big.className = 'bigbingo'; big.textContent = 'BINGO!';
      board.appendChild(big); setTimeout(function () { big.remove(); }, 2600);
      burst(board, board.clientWidth / 2, board.clientHeight / 2, 22, Math.min(board.clientWidth, board.clientHeight) * 0.6, 18);
    };
    /* ---------- winner show: everyone sees who won. Single winner and tie get different animations ---------- */
    var wEl = null, wTimer = 0;
    var closeWin = function () { clearTimeout(wTimer); if (wEl) { var e = wEl; wEl = null; e.classList.add('out'); setTimeout(function () { e.remove(); }, 350); } };
    var esc2 = function (t) { return String(t).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); };
    /* the winner's name, one letter at a time; long names shrink to fit on one line */
    var nameHTML = function (n) { var a = Array.from(String(n)); return '<span class="wname" style="--len:' + Math.max(a.length, 1) + '">' + a.map(function (ch, k) { return '<b style="--i:' + k + '">' + (ch === ' ' ? '&nbsp;' : esc2(ch)) + '</b>'; }).join('') + '</span>'; };
    window.bingoCloseWin = function () { closeWin(); };
    window.bingoWinnerShow = function (o) {
      closeWin();
      var gold = shapeUri('crown', '#ffc928').replace(/"/g, "'"), w = (o.names && o.names[0]) || '', tie = o.also && o.also.length;
      var box = document.createElement('div'); box.className = 'wshow' + (tie ? ' tie' : '') + (reduce ? ' still' : '');
      var card = '<div class="wrays"></div><div class="wcard">';
      if (!tie) {
        card += '<div class="wcrown" style="background-image:' + gold + '"></div>' + nameHTML(w) +
          '<div class="wsub">' + (o.me ? (o.solo ? 'BINGO! You did it!' : 'YOU WON!') : 'WINS THE ROUND!') + '</div>';
      } else {
        var all = [w].concat(o.also);
        card += '<div class="wtie">TIE!</div><div class="wrow">' + all.map(function (n, k) {
          return '<div class="wchip ' + (k === 0 ? 'champ' : 'also') + '" style="--k:' + k + ';--from:' + (k % 2 ? '120%' : '-120%') + '"><i class="wcrown2" style="background-image:' + gold + '"></i>' + esc2(n) + '<em>also BINGO</em></div>' + (k < all.length - 1 ? '<div class="wvs">VS</div>' : '');
        }).join('') + '</div><div class="wrule">' + esc2(w) + (o.why === 'caller' ? ' called the winning number' : ' was next in turn after the caller') + '</div>' +
          '<div class="wsub late">' + (o.me ? 'YOU WIN THE TIE-BREAK!' : esc2(w) + ' WINS!') + '</div>';
      }
      box.innerHTML = card + '<div class="wtap">tap to close</div></div>';
      box.querySelector('.wcard').addEventListener('click', closeWin);
      document.body.appendChild(box); wEl = box;
      if (!reduce) {
        var c = box.querySelector('.wcard');
        setTimeout(function () { if (wEl === box) burst(box, innerWidth / 2, innerHeight / 2, tie ? 16 : 24, Math.min(innerWidth, 420) * 0.5, 20); }, tie ? 2300 : 600);
        if (tie) setTimeout(function () { if (wEl === box) burst(box, innerWidth / 2, innerHeight / 2 - 20, 10, 90, 14); }, 950);
      }
      wTimer = setTimeout(closeWin, tie ? 7500 : 5500);
    };
    /* a new game = the numbers on the board change (marking numbers does not change them) */
    new MutationObserver(function () {
      var cells = board.querySelectorAll('.cell'), sig = '';
      for (var c = 0; c < cells.length; c++) sig += cells[c].textContent + ',';
      if (sig && sig !== boardSig) { boardSig = sig; pickTheme(); if (window.bingoCloseWin) window.bingoCloseWin(); }
    }).observe(board, { childList: true });
    pickTheme();
  }
})();
