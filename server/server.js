/* Bingo Online - optional Node.js backend.
 *
 * What it does
 *   1. Serves the game files (index.html, css/, js/, assets/) from the folder above.
 *   2. Runs its own PeerJS matchmaking server at /peerjs, so players do not depend on
 *      the free public server (which some networks block).
 *   3. Creates /js/config.js on the fly so the game talks to THIS server automatically.
 *
 * The game itself (turns, boards, chat, voice) still runs peer-to-peer between the
 * players' browsers. This server only helps them find each other.
 *
 * Run:  cd server && npm install && npm start      then open http://localhost:9000
 */
const path = require('path');
const http = require('http');
const express = require('express');
const { ExpressPeerServer } = require('peer');

const PORT = process.env.PORT || 9000;
const ROOT = path.join(__dirname, '..');

const app = express();
app.set('trust proxy', true); // behind Render / Fly / Railway proxies

app.get('/health', (req, res) => res.json({ ok: true }));

// Tell the browser to use this server for matchmaking.
app.get('/js/config.js', (req, res) => {
  const secure = req.protocol === 'https';
  const cfg = {
    host: req.hostname,
    port: Number(req.get('x-forwarded-port')) || (secure ? 443 : Number(PORT)),
    path: '/peerjs',
    secure: secure,
    debug: 0,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
        { urls: 'stun:global.stun.twilio.com:3478' }
      ],
      iceCandidatePoolSize: 4
    }
  };
  res.type('application/javascript').set('Cache-Control', 'no-store')
     .send('window.PEER_OPTS = ' + JSON.stringify(cfg) + ';\n' +
       // Optional free TURN relay for strict mobile networks: set METERED_APP and METERED_KEY on your host.
       (process.env.METERED_APP && process.env.METERED_KEY
         ? 'window.METERED_TURN = ' + JSON.stringify({ app: process.env.METERED_APP, key: process.env.METERED_KEY }) + ';\n' : ''));
});

// The game files.
app.use(express.static(ROOT, { index: 'index.html', extensions: ['html'], dotfiles: 'ignore' }));

const server = http.createServer(app);
const peerServer = ExpressPeerServer(server, { path: '/', proxied: true, allow_discovery: false });
app.use('/peerjs', peerServer);

server.listen(PORT, () => console.log('Bingo Online running on port ' + PORT));
