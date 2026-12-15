/* Game server settings.
 *
 * By default the game uses the free public PeerJS matchmaking server, so there is
 * nothing to change for the game itself.
 *
 * VOICE CALLS ON STRICT MOBILE NETWORKS
 * Most phones can call each other directly. Some mobile networks block that, and
 * then the call needs a "TURN relay". To turn one on for free:
 *   1. Sign up at https://www.metered.ca/stun-turn  (free plan)
 *   2. Copy your app name (the part before .metered.live) and your API key
 *   3. Remove the two slashes in front of the line below and fill them in
 */
window.METERED_TURN = { app: 'satyabingo', key: '9194c59bc4cc03105c3ceb4760da0094728d' };

/* BACKUP RELAY (optional)
 * If the relay above reaches its free monthly limit or goes down, the game automatically
 * tries this backup relay, and if there is none it uses direct connections (the earlier call setup).
 * Fill it in with any other TURN relay's details to have a second relay ready:
 */
// window.BINGO_TURN_BACKUP = [{ urls: 'turn:example.com:3478', username: 'user', credential: 'pass' }];

/* If you run your own backend (see the /server folder), it creates this file for
 * you automatically. */

/* Cloudflare game server: runs rooms, turns, wins and saving, so the game keeps going if the host's phone drops.
   Leave it empty ('') to use phone-to-phone mode only. */
window.BINGO_SERVER = 'https://bingo-online.it-satyaban.workers.dev';
