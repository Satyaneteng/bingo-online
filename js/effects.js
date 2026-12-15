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
      r: 4 + Math.random() * 5, c: COLORS[k % COLORS.length], a: Math.random() * 6, va: (Math.random() - .5) * .4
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
      if (shown && wasShown !== 'me') { confetti(); fanfare(); }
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
    var THEMES = ['candy', 'sakura', 'unicorn', 'hearts', 'mermaid', 'butterfly', 'princess'];
    var current = '', boardSig = '';
    /* Unlimited cute themes: most new boards get a freshly made girly theme (pastel colours, cute pattern,
       soft cell shape), built here on the phone, so it costs no download. The hand-made cute themes also appear. */
    var R = Math.random, pick = function (a) { return a[Math.floor(R() * a.length)]; }, rnd = function (a, b) { return a + R() * (b - a); };
    var hsl = function (h, s, l, a) { return 'hsl' + (a != null ? 'a' : '') + '(' + Math.round(((h % 360) + 360) % 360) + ',' + Math.round(s) + '%,' + Math.round(l) + '%' + (a != null ? ',' + a : '') + ')'; };
    /* cute colour families: [main hue, second hue] - pink, rose, lavender, lilac, peach, coral, mint, baby blue, berry */
    var PALETTES = [[330, 290], [345, 20], [275, 320], [300, 200], [20, 340], [10, 330], [160, 320], [200, 300], [320, 260], [350, 45], [280, 170], [190, 330]];
    var SHAPES = {
      hearts: function (c) { return "<path d='M10 16c-6-5-6-9-3-10 2-1 3 0 3 2 0-2 1-3 3-2 3 1 3 5-3 10z' fill='" + c + "'/><path d='M30 34c-4-3-4-6-2-7 1-.5 2 0 2 1 0-1 1-1.5 2-1 2 1 2 4-2 7z' fill='" + c + "'/>"; },
      stars: function (c) { return "<path d='M10 3l2 5 5 .4-4 3.4 1.4 5L10 14l-4.4 2.8 1.4-5-4-3.4 5-.4z' fill='" + c + "'/><circle cx='31' cy='29' r='1.6' fill='" + c + "'/>"; },
      flowers: function (c) { return "<g fill='" + c + "'><circle cx='10' cy='6' r='2.8'/><circle cx='14' cy='10' r='2.8'/><circle cx='10' cy='14' r='2.8'/><circle cx='6' cy='10' r='2.8'/></g><circle cx='10' cy='10' r='1.8' fill='#fff' fill-opacity='.8'/><circle cx='30' cy='30' r='2' fill='" + c + "'/>"; },
      sparkle: function (c) { return "<path d='M10 2q1 7 8 8-7 1-8 8-1-7-8-8 7-1 8-8z' fill='" + c + "'/><circle cx='31' cy='31' r='1.5' fill='" + c + "'/>"; },
      bubbles: function (c) { return "<circle cx='12' cy='12' r='6' fill='" + c + "'/><circle cx='31' cy='28' r='3.5' fill='" + c + "'/><circle cx='26' cy='8' r='2' fill='" + c + "'/>"; },
      bows: function (c) { return "<path d='M10 10l-7-4v8zM10 10l7-4v8z' fill='" + c + "'/><circle cx='10' cy='10' r='2' fill='" + c + "'/><path d='M30 30l-4-2.5v5zM30 30l4-2.5v5z' fill='" + c + "'/>"; },
      butterflies: function (c) { return "<g fill='" + c + "'><ellipse cx='7' cy='9' rx='4' ry='3'/><ellipse cx='13' cy='9' rx='4' ry='3'/><ellipse cx='8' cy='13.5' rx='2.5' ry='2'/><ellipse cx='12' cy='13.5' rx='2.5' ry='2'/></g><circle cx='31' cy='30' r='1.5' fill='" + c + "'/>"; },
      crowns: function (c) { return "<path d='M4 14l2-8 4 4 4-4 2 8z' fill='" + c + "'/><circle cx='30' cy='30' r='1.8' fill='" + c + "'/>"; },
      clouds: function (c) { return "<path d='M6 14a4 4 0 010-8 5 5 0 019-1 4 4 0 013 9z' fill='" + c + "'/><circle cx='31' cy='30' r='2' fill='" + c + "'/>"; },
      cherries: function (c) { return "<path d='M10 4q2 5 -3 9M10 4q1 5 4 9' stroke='" + c + "' stroke-width='1.2' fill='none'/><circle cx='7' cy='14' r='3' fill='" + c + "'/><circle cx='14' cy='14' r='3' fill='" + c + "'/><circle cx='31' cy='30' r='1.6' fill='" + c + "'/>"; },
      moons: function (c) { return "<path d='M12 4a7 7 0 100 13 6 6 0 010-13z' fill='" + c + "'/><path d='M30 26l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2-1.5-1.4 2-.3z' fill='" + c + "'/>"; },
      dots: function (c) { return "<circle cx='10' cy='10' r='3.2' fill='" + c + "'/><circle cx='30' cy='30' r='2.4' fill='" + c + "'/>"; }
    };
    var CELLS = ['50%', '16px', '22px', '50% 50% 50% 12%', '40% 60% 55% 45% / 45% 45% 55% 55%', '22px 22px 10px 10px', '50% 50% 18px 18px', '14px 24px'];
    var genStyle = document.createElement('style'); genStyle.id = 'genTheme'; document.head.appendChild(genStyle);
    var makeTheme = function () {
      var pal = pick(PALETTES), h = pal[0] + rnd(-8, 8), h2 = pal[1] + rnd(-8, 8), h3 = pick([h + 25, h2 - 25, 50, 190]);
      var dark = R() < 0.2; /* now and then a deep berry / plum night look */
      var shape = pick(Object.keys(SHAPES)), size = Math.round(rnd(40, 76)), rot = Math.round(rnd(-25, 25));
      var bg1 = dark ? hsl(h, 55, rnd(20, 26)) : hsl(h, rnd(80, 95), rnd(90, 94)), bg2 = dark ? hsl(h2, 50, rnd(28, 34)) : hsl(h2, rnd(75, 92), rnd(84, 90));
      var patC = dark ? hsl(h3, 90, 80, (rnd(0.22, 0.34)).toFixed(2)) : (R() < 0.5 ? 'rgba(255,255,255,.75)' : hsl(h, 80, 62, (rnd(0.22, 0.32)).toFixed(2)));
      var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='" + size + "' height='" + size + "' viewBox='0 0 40 40'><g transform='rotate(" + rot + " 20 20)'>" + SHAPES[shape](patC) + "</g></svg>";
      var pat = 'url("data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27') + '")';
      var cellBg = dark ? 'linear-gradient(145deg,' + hsl(h, 35, 30) + ',' + hsl(h2, 35, 24) + ')' : 'linear-gradient(145deg,#fff,' + hsl(h, 85, 96) + ')';
      var cellTx = dark ? hsl(h, 90, 86) : hsl(h, 60, 38), cellBd = dark ? hsl(h, 70, 70, 0.6) : hsl(h, 80, 84);
      var acc1 = hsl(h, 85, dark ? 66 : 68), acc2 = hsl(h2, 75, dark ? 56 : 62), hi = hsl(pick([50, 190, 160, h2]), 95, dark ? 72 : 80);
      var radius = pick(CELLS), angle = Math.round(rnd(120, 200)), glow = dark ? '0 0 18px ' + hsl(h, 90, 70, 0.45) : '0 0 18px ' + hsl(h, 90, 75, 0.45);
      var B = 'body.th-gen ';
      genStyle.textContent =
        B + '#board{background:' + pat + ',linear-gradient(' + angle + 'deg,' + bg1 + ',' + bg2 + ');border:2px solid ' + (dark ? cellBd : '#fff') + ';box-shadow:' + glow + '}' +
        B + '.cell{background:' + cellBg + ';color:' + cellTx + ';border:2px solid ' + cellBd + ';border-radius:' + radius + ';box-shadow:0 2px 6px ' + hsl(h, 60, 50, dark ? 0.35 : 0.18) + '}' +
        B + '.cell.marked{background:linear-gradient(135deg,' + acc1 + ',' + acc2 + ');color:#fff;border-color:#fff;text-shadow:0 1px 2px ' + hsl(h, 60, 25, 0.55) + '}' +
        B + '.cell.inline{background:' + hi + ';color:' + hsl(h, 60, 25) + ';border-color:#fff;box-shadow:0 0 14px ' + hi + ';text-shadow:none}' +
        B + '.letter{background:linear-gradient(' + acc1 + ',' + acc2 + ');color:#fff;border-color:#fff;text-shadow:0 1px 2px ' + hsl(h, 60, 25, 0.5) + '}' +
        B + '.letter.done{background:#fff;color:' + hsl(h, 70, 45) + ';border-color:' + acc1 + ';text-shadow:none}';
    };
    var pickTheme = function () {
      var t;
      if (R() < 0.7) { t = 'gen'; makeTheme(); }
      else { var choices = THEMES.filter(function (x) { return x !== current; }); t = choices[Math.floor(R() * choices.length)]; }
      current = t;
      ['neon', 'candy', 'gold', 'ocean', 'sakura', 'wood', 'sunset', 'arcade', 'unicorn', 'hearts', 'mermaid', 'butterfly', 'princess', 'gen'].forEach(function (x) { document.body.classList.toggle('th-' + x, x === t); });
    };
    /* a new game = the numbers on the board change (marking numbers does not change them) */
    new MutationObserver(function () {
      var cells = board.querySelectorAll('.cell'), sig = '';
      for (var c = 0; c < cells.length; c++) sig += cells[c].textContent + ',';
      if (sig && sig !== boardSig) { if (boardSig) pickTheme(); boardSig = sig; }
    }).observe(board, { childList: true });
    pickTheme();
  }
})();
