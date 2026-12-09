# Bingo Online

Play Bingo with friends on any phone or computer. Boards from 5x5 to 10x10, take turns calling numbers,
chat, and talk with a walkie-talkie style call. Prepared by Satya.

**Play:** https://satyaneteng.github.io/bingo-online/

## How it works

The game runs in the players' browsers. The host's page keeps the game state and the other players connect
to it directly (peer-to-peer, using PeerJS and WebRTC). A small matchmaking server only helps phones find
each other.

## Project layout

| Folder / file | Language | What it is |
| --- | --- | --- |
| `index.html` | HTML | The page |
| `css/style.css` | CSS | Layout, colours, animations |
| `js/app.js` | JavaScript | Game rules, online play, chat, call |
| `js/effects.js` | JavaScript | Floating balls, big "last called" ball, confetti |
| `js/config.js` | JavaScript | Which matchmaking server to use (set automatically by the backend) |
| `js/peerjs.min.js` | JavaScript | PeerJS library, bundled so no outside CDN is needed |
| `assets/` | SVG | Logo and icon |
| `server/` | Node.js | Optional backend: serves the game and runs its own matchmaking server |

## Optional backend (for networks that block the public matchmaking server)

```
cd server
npm install
npm start          # open http://localhost:9000
```

To put it online for free, create a web service on [Render](https://render.com) from this repository.
`render.yaml` is already set up. Then share your Render link instead of the GitHub Pages link.

## Rules

Tap a number to cross it out. Every completed row, column or diagonal crosses one letter of B-I-N-G-O.
Complete 5 lines to win.
