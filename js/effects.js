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
      var shown = !win.hidden && /You won/.test(win.textContent);
      if (shown && !wasShown) confetti();
      wasShown = shown;
    }).observe(win, { attributes: true, childList: true, characterData: true, subtree: true });
  }
})();
