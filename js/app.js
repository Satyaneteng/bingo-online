const $=id=>document.getElementById(id);
/* one shared loop for every repeating job (fewer wake-ups = less battery, smoother on budget phones).
 It ticks every 250 ms only while someone is talking (for the speaking glow), otherwise once a second. */
const JOBS=[];function every(ms,fn){JOBS.push({ms,fn,at:0})}
let fastTick=()=>false;
(function loop(){const now=Date.now();for(const j of JOBS){if(now-j.at>=j.ms-20){j.at=now;try{j.fn()}catch(e){}}}setTimeout(loop,fastTick()?250:1000)})();
const sizeBarEl=$('sizeBar');
const WORD="BINGO", NEED=5, CODE_CHARS="ABCDEFGHJKMNPQRSTUVWXYZ23456789", PEER_PREFIX='satya-bingo-';
for(let n=5;n<=10;n++){const o=document.createElement('option');o.value=n;o.textContent=n+' × '+n+' (1–'+n*n+')';$('size').appendChild(o)}
function lsGet(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
function lsSet(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function rid(n){const a=new Uint8Array(n||8);try{crypto.getRandomValues(a)}catch(e){for(let i=0;i<a.length;i++)a[i]=Math.random()*256}return [...a].map(x=>x.toString(36).padStart(2,'0')).join('').slice(0,(n||8)*2)}
const myTok=(()=>{let t=lsGet('bingo-token');if(!t){t=rid(8);lsSet('bingo-token',t)}return t})();
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
// ---------- board logic (shared by solo + online) ----------
let N=5, LINES=[], nums=[], marked=new Set(), done=[], won=false, mode='', player='';
function buildLines(){
LINES=[];
for(let r=0;r<N;r++)LINES.push({name:'Row '+(r+1),cells:[...Array(N)].map((_,c)=>r*N+c)});
for(let c=0;c<N;c++)LINES.push({name:'Column '+(c+1),cells:[...Array(N)].map((_,r)=>r*N+c)});
LINES.push({name:'Diagonal ↘',cells:[...Array(N)].map((_,i)=>i*N+i)});
LINES.push({name:'Diagonal ↙',cells:[...Array(N)].map((_,i)=>i*N+(N-1-i))});
}
function applySize(n){N=n;buildLines();$('board').style.setProperty('--n',N);$('board').classList.toggle('big',N>=8);$('title').textContent='Bingo 1–'+(N*N);$('size').value=String(N)}
function hash(str){let h=0x811c9dc5;for(const ch of str){h^=ch.codePointAt(0);h=Math.imul(h,0x01000193)}h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;return h>>>0}
function rng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function freshBoard(){
let salt=Date.now()+'|'+Math.random();
try{const r=new Uint32Array(2);crypto.getRandomValues(r);salt+='|'+r[0]+'|'+r[1]}catch(e){}
const rand=rng(hash(player.toLowerCase()+'|'+salt)), a=[...Array(N*N)].map((_,i)=>i+1), prev=nums.join(',');
do{for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}}while(a.join(',')===prev);
return a;
}
function evaluate(){done=LINES.filter(l=>l.cells.every(i=>marked.has(i)));won=done.length>=NEED}
/* the board is built once per new board; after that only the cells that changed are touched */
let boardSigDraw='', tapFn=null, fxSig='', fxSeen=new Set(), fxLetters=0, fxMarked=new Set(), seenPlay=-1, shownWin=-1, soloWon=false;
function drawBoard(lastIdx,canTap,onTap){
const L=$('letters');if(L.children.length!==WORD.length){L.textContent='';[...WORD].forEach(ch=>{const d=document.createElement('div');d.className='letter';d.textContent=ch;L.appendChild(d)})}
[...L.children].forEach((d,i)=>{const c='letter'+(i<Math.min(done.length,NEED)?' done':'')+(done.length===NEED-1&&i===NEED-1?' next':'');if(d.className.replace(/ lpop/,'')!==c)d.className=c});L.classList.toggle('won',done.length>=NEED);
const inLine=new Set(done.flatMap(l=>l.cells)), B=$('board'), sig=nums.join(',');tapFn=onTap;
if(sig!==boardSigDraw||B.children.length!==nums.length){boardSigDraw=sig;const f=document.createDocumentFragment();
nums.forEach((n,i)=>{const b=document.createElement('button');b.type='button';b.textContent=n;b.style.setProperty('--r',Math.floor(i/N));b.onclick=()=>tapFn&&tapFn(i);f.appendChild(b)});B.textContent='';B.appendChild(f)}
const kids=B.children;
nums.forEach((n,i)=>{const b=kids[i];
const c='cell'+(marked.has(i)?' marked':'')+(inLine.has(i)?' inline':'')+(i===lastIdx?' called':'')+(b.classList.contains('pending')?' pending':'');
if(b.className!==c)b.className=c;const dis=!canTap(i);if(b.disabled!==dis)b.disabled=dis;
const al=n+(marked.has(i)?' crossed':'');if(b.getAttribute('aria-label')!==al)b.setAttribute('aria-label',al)});
/* effects: a one-time sweep when a line completes, and a pop when its BINGO letter lights up */
const lk=done.map(l=>l.cells.join('-')), nl=Math.min(done.length,NEED);
if(sig!==fxSig){fxSig=sig}
else{let cnt=fxLetters;done.forEach((l,k)=>{if(!fxSeen.has(lk[k])&&window.bingoLineFx){const c=++cnt;setTimeout(()=>bingoLineFx(l.cells,c),30)}});
if(window.bingoMarkFx)marked.forEach(i=>{if(!fxMarked.has(i))bingoMarkFx(i)});
for(let k=fxLetters;k<nl;k++)if(window.bingoLetterFx)setTimeout(()=>bingoLetterFx(k),300)}
fxSeen=new Set(lk);fxLetters=nl;fxMarked=new Set(marked);
}
function show(view){$('home').hidden=view!=='home';$('room').hidden=view!=='online';$('game').hidden=view==='home';$('chatCard').hidden=view!=='online'}
function setMode(m){
mode=m;const solo=m==='solo';
$('soloTop').hidden=!solo;$('soloBtns').hidden=!solo;$('rulesSolo').hidden=!solo;
$('onlineBtns').hidden=solo;$('callsCard').hidden=solo;$('turnBar').hidden=solo;
}
function getName(){const n=$('pname').value.trim();if(!n){$('pname').focus();$('homeMsg').textContent='Please enter your name first.';return ''}player=n;lsSet('bingo-player',{player});return n}
{const s=lsGet('bingo-player');if(s&&s.player)$('pname').value=s.player}
// ---------- SOLO ----------
let undoStack=[], gameNo=1;
function soloNew(){
nums=freshBoard();marked=new Set();undoStack=[];evaluate();$('gno').textContent=gameNo;soloRender();
$('status').innerHTML=N+'×'+N+' board #'+gameNo+' for <b>'+esc(player)+'</b> — start crossing numbers!';
}
function soloRender(last){
drawBoard(last,()=>!won,soloToggle);
$('win').hidden=!won;$('win').textContent='🎉 BINGO! You won! 🎉';
if(won&&!soloWon&&window.bingoWinnerShow)bingoWinnerShow({names:[player],me:true,solo:true});soloWon=won;
$('call').disabled=won||marked.size===N*N;$('undo').disabled=!undoStack.length;
}
function soloToggle(i,fromUndo){
if(won&&!fromUndo)return;const before=done.length;
marked.has(i)?marked.delete(i):marked.add(i);if(!fromUndo)undoStack.push(i);
evaluate();soloRender(i);
if(fromUndo)$('status').innerHTML='Undone: <b>'+nums[i]+'</b> · Lines: '+done.length+'/5';
else if(won)$('status').innerHTML='<b>BINGO!</b> Lines: '+done.map(l=>l.name).join(', ')+'.';
else if(done.length>before)$('status').innerHTML='Line complete: <b>'+done.filter(l=>l.cells.includes(i)).map(l=>l.name).join(' + ')+'</b> — '+done.length+'/5';
else $('status').innerHTML=(marked.has(i)?'Crossed <b>':'Un-crossed <b>')+nums[i]+'</b> · Lines: '+done.length+'/5';
}
$('undo').onclick=()=>{if(undoStack.length)soloToggle(undoStack.pop(),true)};
$('call').onclick=()=>{const left=nums.map((_,i)=>i).filter(i=>!marked.has(i));if(left.length&&!won)soloToggle(left[Math.floor(Math.random()*left.length)])};
$('shuffle').onclick=()=>{gameNo++;soloNew()};
$('soloBtn').onclick=()=>{if(!getName())return;$('pshow').textContent=player;gameNo=1;setMode('solo');show('solo');$('soloTop').after(sizeBarEl);sizeBarEl.hidden=false;$('size').disabled=false;applySize(5);soloNew()};
$('homeBtn').onclick=()=>{show('home');$('title').textContent='Bingo 1–25'};
$('size').onchange=()=>{
if(mode==='solo'){applySize(+$('size').value);gameNo++;soloNew()}
else if(mode==='online'&&isHost&&G&&G.status!=='playing'){applySize(+$('size').value);S.size=N;hostBroadcast()}
else if(mode==='online'&&srvMode&&G&&G.host===myTok&&G.status!=='playing'){applySize(+$('size').value);send({t:'size',n:N})}
};
// ---------- ONLINE (peer-to-peer; the host's page is the game server) ----------
const ICE=[{urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']},{urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:global.stun.twilio.com:3478'}].concat(Array.isArray(window.BINGO_TURN)?window.BINGO_TURN:[]);
const PEER_OPTS=window.PEER_OPTS||{debug:0,config:{iceServers:ICE,iceCandidatePoolSize:4}};
/* ---- relay (TURN) with automatic fallback ----
 main relay (Metered) -> backup relay (window.BINGO_TURN_BACKUP, optional) -> direct only (previous flow).
 Each relay is tested before use, so a relay that hit its monthly limit or is down is simply skipped. */
window.__relay='direct';
{const m=window.METERED_TURN;PEER_OPTS.config=PEER_OPTS.config||{};const base=PEER_OPTS.config.iceServers||ICE;
const relayWorks=l=>new Promise(res=>{let pc,t,ok=false;const done=()=>{clearTimeout(t);try{pc&&pc.close()}catch(e){}res(ok)};
try{pc=new RTCPeerConnection({iceServers:l,iceTransportPolicy:'relay'});pc.onicecandidate=e=>{if(e.candidate&&/ typ relay /.test(e.candidate.candidate)){ok=true;done()}};pc.createDataChannel('t');pc.createOffer().then(o=>pc.setLocalDescription(o)).catch(done);t=setTimeout(done,5000)}catch(e){done()}});
const use=(l,name)=>{PEER_OPTS.config.iceServers=l?base.concat(l):base;window.__relay=name};
const backup=()=>{try{localStorage.removeItem('bingo-turn')}catch(e){}const b=window.BINGO_TURN_BACKUP;if(Array.isArray(b)&&b.length)return relayWorks(b).then(ok=>use(ok?b:null,ok?'backup':'direct'));use(null,'direct');return Promise.resolve()};
const check=()=>{
if(!(m&&m.app&&m.key))return backup();
return fetch('https://'+m.app+'.metered.live/api/v1/turn/credentials?apiKey='+encodeURIComponent(m.key)).then(r=>r.ok?r.json():null).catch(()=>null)
.then(l=>Array.isArray(l)&&l.length?relayWorks(l).then(ok=>{if(ok){use(l,'main');try{localStorage.setItem('bingo-turn',JSON.stringify({ts:Date.now(),l}))}catch(e){}}else return backup()}):backup());
};
/* use the last known-good relay at once (no waiting), then confirm it in the background */
try{const c=JSON.parse(localStorage.getItem('bingo-turn')||'null');if(c&&Array.isArray(c.l)&&Date.now()-c.ts<6*3600e3)use(c.l,'main')}catch(e){}
check();every(20*60*1000,check);}
/* ---- Cloudflare game server: set window.BINGO_SERVER in js/config.js. Empty = phone-to-phone mode only. ---- */
const SRV=String(window.BINGO_SERVER||'').replace(/\/+$/,'');
let srvMode=false, srvCreate=false;
function ServerConn(c){const h={},ws=new WebSocket(SRV.replace(/^http/,'ws')+'/room/'+c);
const me={open:false,peer:'server',on(ev,f){(h[ev]=h[ev]||[]).push(f)},send(m){if(ws.readyState===1)ws.send(JSON.stringify(m))},close(){try{ws.close()}catch(e){}end()}};
const emit=(ev,a)=>(h[ev]||[]).forEach(f=>{try{f(a)}catch(e){console.error(e)}});
let shut=false;me._t=Date.now();const end=()=>{if(shut)return;shut=true;me._shut=true;me.open=false;emit('close')};
ws.onopen=()=>{me.open=true;me._was=true;emit('open')};ws.onmessage=e=>{if(shut)return;let m;try{m=JSON.parse(e.data)}catch(x){return}emit('data',m)};ws.onclose=e=>{me.code=e.code;end()};ws.onerror=end;return me}
const canConnect=()=>srvMode?!leaving:!!(peer&&!peer.destroyed);
const awayText=()=>srvMode?'📶 Connection lost — reconnecting…':'⏳ Host is away — waiting for the host to come back…';
function srvFallback(){const c=code,mk=srvCreate,res=resuming;cleanupPeer();srvMode=false;srvCreate=false;
if(mk){homeMsg('Creating room…');startHost(newCode(),null)}else{homeMsg('Joining '+c+'…');startGuest(c,res,true)}}
let sentBoard='',pendIdx=-1,pendKey='',turnDeadline=0;
function tickTurn(){const tb=$('turnBar');if(!tb||!G||mode!=='online')return;const base=tb.dataset.base||tb.textContent;if(turnDeadline&&G.status==='playing'&&!hostAway){const s=Math.max(0,Math.ceil((turnDeadline-Date.now())/1000));const tx=base+' · ⏱ '+s+'s';if(tb.textContent!==tx)tb.textContent=tx;tb.classList.toggle('urgent',s<=5)}else{tb.classList.remove('urgent')}}
every(1000,tickTurn);
let hostAway=false, lastPong=0, pingTimer=null, resuming=false, roomClosed=false, restoreTimer=null, restoreTries=0, needTap=false;
let peer=null, isHost=false, code='', hostConn=null, G=null, S=null, P=new Map(), boardKey='', claimed='', lastLines=-1, myPid='', leaving=false, retryTimer=null, openTimer=null;
function newCode(){let s='';const r=new Uint32Array(5);try{crypto.getRandomValues(r)}catch(e){for(let i=0;i<5;i++)r[i]=Math.random()*1e9}for(let i=0;i<5;i++)s+=CODE_CHARS[r[i]%CODE_CHARS.length];return s}
function homeMsg(t){$('homeMsg').textContent=t}
function roomMsg(t){$('roomMsg').textContent=t}
function needPeer(){if(typeof Peer==='undefined'){homeMsg('Online play could not load. Check your internet connection and refresh. Solo play still works.');return false}return true}
function nameOf(tok){const p=G&&G.players.find(x=>x.tok===tok);return p&&p.name?p.name:'A player'}
function currentTurn(){return G&&G.order&&G.order.length?G.order[G.turn%G.order.length]:null}
/* a tap shows at once (highlighted). If the server has not answered in 2 s, ask again; after 5.5 s with no
   answer the link is treated as dead and replaced, so a tap is never silently lost. */
let tapT=null;
function tapCall(n){send({t:'call',n});clearTimeout(tapT);if(!srvMode||isHost||!G)return;const q=G.seq;
tapT=setTimeout(()=>{if(!G||G.seq!==q||hostAway||leaving)return;try{hostConn.send({t:'sync'});hostConn.send({t:'call',n})}catch(e){}
tapT=setTimeout(()=>{if(G&&G.seq===q&&!hostAway&&!leaving&&hostConn){try{hostConn.close()}catch(e){}markHostAway()}},3500)},2000)}
function send(msg){if(isHost)hostHandle(myTok,msg);else if(hostConn&&hostConn.open)hostConn.send(msg)}
// --- host side ---
function startHost(c,restore){
isHost=true;code=c;leaving=false;roomClosed=false;hostAway=false;
peer=new Peer(PEER_PREFIX+c,PEER_OPTS);
clearTimeout(openTimer);openTimer=setTimeout(()=>{if(!peer||!peer.open)homeMsg('Cannot reach the matchmaking server. Check your internet and try again.')},12000);
peer.on('open',id=>{
clearTimeout(openTimer);if(S&&myPid===id){restoreTries=0;return}myPid=id;restoreTries=0;
if(restore){S=restore.S;P=new Map();restore.players.forEach(p=>P.set(p.tok,Object.assign({conn:null,pid:'',online:false},p)));S.voice=[]}
else{S={size:N,status:'lobby',order:[],turn:0,calls:[],last:null,winners:null,round:0,voice:[]};P=new Map()}
const me=P.get(myTok)||{tok:myTok,name:player,joined:Date.now(),lines:0};
me.name=player;me.pid=myPid;me.online=true;me.conn=null;me.left=false;P.set(myTok,me);
lsSet('bingo-room',{code,host:true,ts:Date.now()});
enterRoomUI();hostBroadcast();
});
peer.on('connection',conn=>{
conn.on('data',m=>{
if(conn._tok){const q=P.get(conn._tok);if(q)q.seen=Date.now()}
if(m&&m.t==='ping'){try{conn.send({t:'pong',q:S?S.seq||0:0})}catch(e){}return}
if(m&&m.t==='sync'){if(S&&conn.open)try{conn.send({t:'state',s:viewState()})}catch(e){}return}
if(m&&m.t==='join'&&m.tok){
let p=P.get(m.tok);
if(!p){p={tok:m.tok,name:String(m.name||'Player').slice(0,20),joined:Date.now(),lines:0};P.set(m.tok,p)}
else p.name=String(m.name||p.name).slice(0,20);
p.conn=conn;p.pid=m.pid||conn.peer;p.online=true;p.left=false;conn._tok=m.tok;p.seen=Date.now();
sysMsg(p.name+' joined');hostBroadcast();
}else if(conn._tok)hostHandle(conn._tok,m);
});
const gone=()=>dropConn(conn);
conn.on('close',gone);conn.on('error',gone);
});
peer.on('error',e=>{
if(e.type==='unavailable-id'){
if(S&&peer&&!peer.destroyed){clearTimeout(brokerTimer);brokerTimer=setTimeout(reconnectBroker,3000);return}
if(restore){restoreTries++;try{peer.destroy()}catch(x){}
if(restoreTries>5){restoreTries=0;peer=null;lsSet('bingo-room',null);$('rejoinBtn').hidden=true;homeMsg('Room '+c+' is still open somewhere else (another tab or phone). Close it there, or create a new game.');return}
homeMsg('Reconnecting your room… ('+restoreTries+'/5)');clearTimeout(restoreTimer);restoreTimer=setTimeout(()=>{if(!leaving)startHost(c,restore)},3000);return}
peer.destroy();startHost(newCode(),null)}
else if(e.type==='network'||e.type==='server-error'||e.type==='socket-error')homeMsg('Cannot reach the matchmaking server. Check your internet.');
});
peer.on('disconnected',reconnectBroker);
peer.on('call',onIncomingCall);
}
function dropConn(conn){const p=conn._tok&&P.get(conn._tok);if(p&&p.conn===conn){p.online=false;p.conn=null;S.voice=S.voice.filter(t=>t!==p.tok);if(S.status==='playing'&&S.order[S.turn%S.order.length]===p.tok)advanceTurn();hostBroadcast()}}
every(5000,()=>{if(!isHost||!S)return;P.forEach(p=>{if(p.tok!==myTok&&p.online&&p.conn&&Date.now()-(p.seen||0)>16000){const c=p.conn;try{c.close()}catch(e){}dropConn(c)}})});
function viewState(){return{seq:S.seq||0,tl:turnLeft(),tie:S.tie||null,code,size:S.size,status:S.status,order:S.order,turn:S.turn,calls:S.calls,last:S.last,winners:S.winners,round:S.round,voice:S.voice,host:myTok,
players:[...P.values()].filter(p=>!p.left).sort((a,b)=>a.joined-b.joined).map(p=>({tok:p.tok,name:p.name,lines:p.lines||0,pid:p.pid,online:!!p.online,joined:p.joined,hb:!!(p.board&&p.board.r===S.round)}))}}
function persistHost(){lsSet('bingo-host-'+code,{S:{size:S.size,status:S.status,order:S.order,turn:S.turn,calls:S.calls,last:S.last,winners:S.winners,round:S.round},players:[...P.values()].map(p=>({tok:p.tok,name:p.name,lines:p.lines||0,joined:p.joined,left:!!p.left}))})}
const TURN_MS=20000;let lastTurnKey='';
function turnLeft(){return S&&S.status==='playing'?Math.max(0,TURN_MS-(Date.now()-(S.turnAt||Date.now()))):0}
function hostBroadcast(){
const tk=S.round+'|'+S.turn+'|'+S.calls.length+'|'+S.status;if(tk!==lastTurnKey){lastTurnKey=tk;S.turnAt=Date.now()}
S.seq=Math.max((S.seq||0)+1,Date.now());
const st=viewState();persistHost();P.forEach(p=>{if(p.conn&&p.conn.open)try{p.conn.send({t:'state',s:st})}catch(e){}});applyState(st)}
function linesOn(nums,n,set){let c=0;const at=(r,k)=>set.has(nums[r*n+k]);
for(let r=0;r<n;r++){let ok=true;for(let k=0;k<n;k++)if(!at(r,k)){ok=false;break}if(ok)c++}
for(let k=0;k<n;k++){let ok=true;for(let r=0;r<n;r++)if(!at(r,k)){ok=false;break}if(ok)c++}
let d1=true,d2=true;for(let i=0;i<n;i++){if(!at(i,i))d1=false;if(!at(i,n-1-i))d2=false}return c+(d1?1:0)+(d2?1:0)}
function checkWins(){
if(!S||S.status!=='playing')return;const set=new Set(S.calls),W=[];
S.order.forEach(t=>{const p=P.get(t);if(p&&!p.left&&p.board&&p.board.r===S.round){p.lines=linesOn(p.board.nums,S.size,set);if(p.lines>=NEED)W.push(t)}});
if(!W.length)return;
/* tie-break: the player who called the winning number wins; otherwise the next winner in turn order after the caller */
const by=S.last&&S.last.by;let w=W[0],why='only';
if(W.length>1){if(W.includes(by)){w=by;why='caller'}else{const n=S.order.length,i0=Math.max(0,S.order.indexOf(by));for(let k=1;k<=n;k++){const t=S.order[(i0+k)%n];if(W.includes(t)){w=t;break}}why='next'}}
S.status='done';S.winners={[w]:S.calls.length};S.tie=W.length>1?{also:W.filter(t=>t!==w),why}:null;
}
function autoCall(){
if(!isHost||!S||S.status!=='playing'||!S.order.length||leaving)return;
if(Date.now()-(S.turnAt||Date.now())<TURN_MS)return;
const cu=S.order[S.turn%S.order.length],left=[];for(let n=1;n<=S.size*S.size;n++)if(!S.calls.includes(n))left.push(n);
if(!left.length)return;const n=left[Math.floor(Math.random()*left.length)];
S.calls.push(n);S.last={n,by:cu,auto:1};advanceTurn();checkWins();hostBroadcast();
}
every(1000,autoCall);
function advanceTurn(){
const n=S.order.length;if(!n)return;S.turn++;
for(let i=0;i<n;i++){const p=P.get(S.order[S.turn%n]);if(p&&p.online&&!p.left)return;S.turn++}
}
function removePlayer(tok){
if(srvMode){send({t:'kick',tok});return}
if(!isHost||!S||tok===myTok)return;const p=P.get(tok);if(!p||p.online)return;
const n=S.order.length, idx=S.order.indexOf(tok), cu=n?S.order[S.turn%n]:null;
p.left=true;p.conn=null;S.voice=S.voice.filter(t=>t!==tok);
if(idx>=0){S.order=S.order.filter(t=>t!==tok);
if(S.order.length){if(cu===tok){S.turn=idx-1+S.order.length;advanceTurn()}else S.turn=Math.max(0,S.order.indexOf(cu))}else S.turn=0}
sysMsg((p.name||'Player')+' was removed');hostBroadcast();
}
function hostHandle(tok,m){
if(!m||!S)return;const p=P.get(tok);if(!p)return;
if(m.t==='call'){
const n=+m.n;if(S.status!=='playing'||S.order[S.turn%S.order.length]!==tok||!(n>=1&&n<=S.size*S.size)||S.calls.includes(n))return;
S.calls.push(n);S.last={n,by:tok};advanceTurn();checkWins();hostBroadcast();
}else if(m.t==='lines'){p.lines=Math.max(0,Math.min(99,+m.n||0));hostBroadcast()}
else if(m.t==='bingo'){
const cc=+m.cc;if(cc!==S.calls.length||!S.order.includes(tok))return;
if(p.board&&p.board.r===S.round)return; /* the host checks this player's board itself */
if(S.status==='playing'){S.status='done';S.winners={[tok]:cc};S.tie=null;hostBroadcast()}
}else if(m.t==='board'){
const nums=Array.isArray(m.nums)?m.nums.map(Number):[],sz=S.size*S.size;
if(m.r===S.round&&nums.length===sz&&new Set(nums).size===sz&&nums.every(x=>x>=1&&x<=sz)){p.board={r:S.round,nums};checkWins();hostBroadcast()}
}else if(m.t==='bye'){if(p.conn){const c=p.conn;try{c.close()}catch(e){}dropConn(c)}
}else if(m.t==='chat'){relay({t:'chat',from:tok,name:p.name,text:String(m.text||'').slice(0,200)},null)}
else if(m.t==='vm'){if(m.data&&m.data.byteLength<400000)relay({t:'vm',from:tok,name:p.name,data:m.data,mime:m.mime,dur:m.dur},tok)}
else if(m.t==='voice'){S.voice=S.voice.filter(t=>t!==tok);if(m.on)S.voice.push(tok);hostBroadcast()}
else if(m.t==='leave'){p.left=true;p.online=false;p.conn=null;S.voice=S.voice.filter(t=>t!==tok);if(S.status==='playing'&&S.order[S.turn%S.order.length]===tok)advanceTurn();hostBroadcast()}
}
function relay(msg,exceptTok){P.forEach(p=>{if(p.tok!==exceptTok&&p.tok!==myTok&&p.conn&&p.conn.open)try{p.conn.send(msg)}catch(e){}});if(exceptTok!==myTok)onChatMsg(msg)}
function startRound(){
if(srvMode){send({t:'start',size:N});return}
if(!isHost)return;
const live=[...P.values()].filter(p=>p.online&&!p.left).sort((a,b)=>a.joined-b.joined);if(live.length<2)return;
P.forEach(p=>p.lines=0);
S.order=live.map(p=>p.tok);S.turn=Math.floor(Math.random()*S.order.length);S.calls=[];S.tie=null;S.winners=null;S.last=null;S.status='playing';S.round++;S.size=N;hostBroadcast();
}
// --- guest side ---
function startGuest(c,resume,p2p){
isHost=false;code=c;leaving=false;roomClosed=false;hostAway=false;resuming=!!resume;srvMode=!!SRV&&!p2p;if(resume)enterWaitingUI(c);
try{peer=new Peer(undefined,PEER_OPTS)}catch(e){peer=null;if(!srvMode)throw e}
if(!srvMode){clearTimeout(openTimer);openTimer=setTimeout(()=>{if(!peer||!peer.open)homeMsg('Cannot reach the matchmaking server. Check your internet and try again.')},12000)}
if(srvMode)connectHost(true);
if(!peer)return;
peer.on('open',id=>{if(srvMode){myPid=id;if(hostConn&&hostConn.open)hostConn.send({t:'pid',pid:id});return}if(G&&myPid===id&&hostConn&&hostConn.open)return;myPid=id;connectHost(!G)});
peer.on('call',onIncomingCall);
peer.on('disconnected',reconnectBroker);
peer.on('error',e=>{
if(srvMode)return; /* with the game server, the matchmaking server is only needed for calls */
if(e.type==='peer-unavailable'){
if(!G&&!resuming){homeMsg('No game found with code '+c+'. Check the code, and make sure the host still has the game page open.');cleanupPeer()}
else markHostAway();
}else if(e.type==='network'||e.type==='server-error'||e.type==='socket-error')homeMsg('Cannot reach the matchmaking server. Check your internet.');
});
}
function connectHost(first,tries){
if(leaving||!canConnect())return;tries=tries||0;
/* only one connection at a time: two at once make the server keep replacing one with the other */
{const old=hostConn;hostConn=null;if(old)try{old.close()}catch(e){}}
const conn=srvMode?ServerConn(code):peer.connect(PEER_PREFIX+code,{reliable:true});hostConn=conn;
/* join watchdog: a link that never opens (blocked network path, lost handshake) is retried with a fresh one */
const wd=setTimeout(()=>{if(conn!==hostConn||conn.open||leaving)return;hostConn=null;try{conn.close()}catch(e){}
if(srvMode&&!G&&!resuming){srvFallback();return}
if(tries<6){if(!G)homeMsg('Still connecting to '+code+'… (try '+(tries+2)+')');connectHost(first,tries+1)}
else if(!G)homeMsg('Could not reach room '+code+'. Check the code and your internet, then tap Join again.');else markHostAway()},8000);
conn.on('open',()=>{if(conn!==hostConn){try{conn.close()}catch(e){}return}clearTimeout(wd);stopRetry();retryN=0;lastPong=Date.now();pingTimer=1;conn.send({t:'join',tok:myTok,name:player,pid:myPid,create:srvMode&&srvCreate,size:N})});
conn.on('data',m=>{
if(conn!==hostConn)return;lastPong=Date.now();
if(m.t==='state'){const firstState=!G;srvCreate=false;if(firstState)lsSet('bingo-room',{code,host:false,srv:srvMode,ts:Date.now()});if(m.s.status==='closed'){roomClosed=true;lsSet('bingo-room',null)}else if(hostAway){hostAway=false;clearTimeout(awayT);if(awayShown||!srvMode)sysMsg(srvMode?'📶 Reconnected — game continues':'Host is back — game resumed');awayShown=false;G=null}applyState(m.s);if(firstState&&m.s.status!=='closed')enterRoomUI()}
else if(m.t==='pong'){if(m.q&&(!G||G.seq!==m.q)&&!roomClosed){try{conn.send({t:'sync'})}catch(e){}}}
else if(m.t==='chat'||m.t==='vm')onChatMsg(m);
else if(m.t==='sys')sysMsg(String(m.text||''));
else if(m.t==='d'){/* small update from the game server: one called number */
if(G&&G.seq===m.q&&!hostAway){const ln=m.ln||{};applyState(Object.assign({},G,{seq:m.seq,calls:G.calls.concat([m.n]),last:m.a?{n:m.n,by:m.by,auto:1}:{n:m.n,by:m.by},turn:m.turn,tl:m.tl,players:G.players.map(p=>ln[p.tok]!=null?Object.assign({},p,{lines:ln[p.tok]}):p)}))}
else try{conn.send({t:'sync'})}catch(e){}}
else if(m.t==='nf'){clearTimeout(wd);hostConn=null;if(!G&&!resuming){const c=code;cleanupPeer();homeMsg('Joining '+c+'…');startGuest(c,false,true)}else{const c=code;lsSet('bingo-room',null);cleanupPeer();mode='';show('home');$('rejoinBtn').hidden=true;$('title').textContent='Bingo 1–25';homeMsg('Room '+c+' has ended. Create a new game or join another one.')}}
else if(m.t==='taken'){clearTimeout(wd);hostConn=null;cleanupPeer();srvCreate=true;startGuest(newCode(),false)}
});
const lost=()=>{if(leaving||roomClosed||conn!==hostConn)return;
if(srvMode&&conn.code===4000){cleanupPeer();mode='';show('home');$('title').textContent='Bingo 1–25';homeMsg('This game was opened in another tab or phone, so it was closed here.');return}
if(srvMode&&!G&&!resuming&&!conn._was){clearTimeout(wd);hostConn=null;srvFallback();return}if(G||resuming)markHostAway();else if(!first)scheduleRetry()};
conn.on('close',lost);conn.on('error',lost);
}
every(3000,()=>{if(pingTimer)pingHost()});
/* server mode safety net: during play, check every 6 s that this phone has the latest game */
every(6000,()=>{if(srvMode&&G&&G.status==='playing'&&hostConn&&hostConn.open&&!hostAway)try{hostConn.send({t:'chk',q:G.seq})}catch(e){}});
function pingHost(){if(leaving||isHost||roomClosed||hostAway)return;if(hostConn&&hostConn.open){try{hostConn.send({t:'ping'})}catch(e){}if(Date.now()-lastPong>9000){try{hostConn.close()}catch(e){}markHostAway()}}}
let awayShown=false,awayT=null,retryN=0;
function markHostAway(){
if(leaving||isHost||roomClosed)return;
if(G){if(!hostAway){hostAway=true;awayShown=!srvMode;
/* server mode: a short blip reconnects silently; only say something if it lasts more than 3 s */
if(srvMode){clearTimeout(awayT);awayT=setTimeout(()=>{if(hostAway&&!leaving){awayShown=true;sysMsg('📶 Connection lost — reconnecting…');onlineRender()}},3000)}
else sysMsg('Host is away — waiting for the host to come back…')}onlineRender()}
else{hostAway=true;roomMsg(srvMode?'📶 Connecting to the room…':'⏳ Looking for the host… you will join automatically when the host is back.')}
scheduleRetry();
}
function enterWaitingUI(c){
$('codeShow').textContent=c;setMode('online');show('online');$('game').hidden=true;$('plist').textContent='';$('lobbyCtl').hidden=true;
$('msgs').textContent='';sysMsg('Looking for the host…');
roomMsg('⏳ Looking for the host… you will join automatically when the host is back.');
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&hostAway&&!isHost&&!leaving&&!roomClosed&&canConnect()){stopRetry();connectHost(false)}});
let retryDue=0;
function stopRetry(){clearTimeout(retryTimer);retryDue=0}
const connecting=()=>srvMode&&hostConn&&!hostConn.open&&!hostConn._shut&&Date.now()-(hostConn._t||0)<8000;
function scheduleRetry(){if(retryDue>Date.now())return;clearTimeout(retryTimer);const ms=srvMode?[500,1500,3000][retryN]||3000:3000;retryN++;retryDue=Date.now()+ms;
retryTimer=setTimeout(()=>{retryDue=0;if(leaving||!canConnect()||(hostConn&&hostConn.open))return;if(connecting()){scheduleRetry();return}connectHost(false)},ms)}
let brokerTimer=null;
function reconnectBroker(){
clearTimeout(brokerTimer);if(leaving||!peer||peer.destroyed||!peer.disconnected)return;
try{peer.reconnect()}catch(e){}
brokerTimer=setTimeout(reconnectBroker,4000);
}
function healthCheck(){
if(leaving)return;
if(peer&&!peer.destroyed&&peer.disconnected)reconnectBroker();
if(!isHost&&G&&!(hostConn&&hostConn.open)&&!roomClosed&&canConnect()){stopRetry();connectHost(false)}
try{syncVoice()}catch(e){}
}
window.addEventListener('online',()=>setTimeout(healthCheck,800));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(healthCheck,300)});
function cleanupPeer(){clearTimeout(brokerTimer);leaving=true;clearTimeout(restoreTimer);restoreTries=0;hostAway=false;resuming=false;pingTimer=null;stopRetry();clearTimeout(openTimer);stopVoice(true);try{hostConn&&hostConn.close&&hostConn.close()}catch(e){}try{peer&&peer.destroy()}catch(e){}peer=null;hostConn=null;G=null;S=null;P=new Map()}
// --- UI entry / exit ---
function enterRoomUI(){
$('codeShow').textContent=code;setMode('online');show('online');
$('msgs').textContent='';sysMsg('Welcome '+player+'! Say hi to your friends.');
boardKey='';claimed='';lastLines=-1;
if(G)onlineRender();
}
$('createBtn').onclick=()=>{
if(!getName()||!needPeer())return;if(peer)cleanupPeer();homeMsg('Creating room…');
if(SRV){srvCreate=true;startGuest(newCode(),false)}else startHost(newCode(),null);
};
$('joinBtn').onclick=()=>joinCode($('codeIn').value.trim().toUpperCase());
$('codeIn').addEventListener('input',e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'')});
$('codeIn').addEventListener('keydown',e=>{if(e.key==='Enter')$('joinBtn').click()});
function joinCode(c){
if(!getName()||!needPeer())return;
if(!/^[A-Z0-9]{5}$/.test(c)){homeMsg('Enter the 5-character room code.');return}
if(peer)cleanupPeer();homeMsg('Joining '+c+'…');startGuest(c);
}
{const h=(location.hash||'').replace('#','').toUpperCase();if(/^[A-Z0-9]{5}$/.test(h))$('codeIn').value=h;
const r=lsGet('bingo-room');if(r&&r.code){$('rejoinBtn').hidden=false;$('rejoinBtn').textContent='Rejoin room '+r.code+(r.host?' (as host)':'')}}
$('rejoinBtn').onclick=()=>{
const r=lsGet('bingo-room');if(!r||!getName()||!needPeer())return;if(peer)cleanupPeer();
if(r.host&&!r.srv){const snap=lsGet('bingo-host-'+r.code);if(snap){homeMsg('Restoring your room…');startHost(r.code,snap)}else homeMsg('That room can no longer be restored. Create a new game.')}
else{homeMsg('Rejoining '+r.code+'…');startGuest(r.code,true,!r.srv)}
};
$('leaveBtn').onclick=()=>{
try{if(isHost){P.forEach(p=>{if(p.conn&&p.conn.open)try{p.conn.send({t:'state',s:Object.assign(viewState(),{status:'closed'})})}catch(e){}})}else send({t:'leave'})}catch(e){}
const old=code;cleanupPeer();lsSet('bingo-room',null);if(isHost)lsSet('bingo-host-'+old,null);$('rejoinBtn').hidden=true;mode='';
show('home');$('title').textContent='Bingo 1–25';homeMsg('You left the room.');
};
$('copyCode').onclick=async()=>{
const link=location.href.split('#')[0]+'#'+code;
const msg='Join my Bingo game! Open '+link+' and enter room code '+code;
try{await navigator.clipboard.writeText(msg);$('copyCode').textContent='Copied!'}catch(e){$('copyCode').textContent='Code: '+code}
setTimeout(()=>{$('copyCode').textContent='Copy invite'},2000);
};
// --- render online state ---
function applyState(st){
if(st.status==='closed'){roomMsg('The host closed this room.');$('turnBar').hidden=false;$('turnBar').textContent='Room closed';return}
if(G&&st.seq&&G.seq===st.seq&&!isHost)return;
G=st;if(mode==='online')onlineRender();
}
function onlineRender(){
if(!G)return;
const st0=G;
const inGame=G.order.includes(myTok), calls=G.calls, winners=G.winners||{}, amHost=G.host===myTok, away=hostAway&&!isHost&&awayShown, awayH=away&&!srvMode;
// players
const PL=$('plist'), plKey=JSON.stringify([G.players,G.status,G.voice,currentTurn(),winners,away,amHost&&isHost,myTok,G.order]);
if(PL._k!==plKey){PL._k=plKey;PL.textContent='';
G.players.forEach(p=>{
const c=document.createElement('span');c.dataset.pid=p.pid||'';
c.className='chip'+(G.status==='playing'&&currentTurn()===p.tok?' turn':'')+(winners[p.tok]!=null?' winner':'')+((p.online&&!(awayH&&p.tok===G.host))?'':' off');
const nm=document.createElement('b');nm.textContent=(G.voice.includes(p.tok)?'🎙️ ':'')+(p.name||'Player');c.appendChild(nm);
const sm=document.createElement('small');
sm.textContent=[p.tok===myTok?'you':'',p.tok===G.host?'host':'',(p.online&&!(awayH&&p.tok===G.host))?'':'offline',G.status!=='lobby'&&G.order.includes(p.tok)?(Math.min(p.lines,5)+'/5'):'',winners[p.tok]!=null?'🏆':''].filter(Boolean).join(' · ');
c.appendChild(sm);
if(amHost&&(isHost||srvMode)&&p.tok!==myTok&&!p.online){const x=document.createElement('button');x.type='button';x.textContent='✕';x.title='Remove '+(p.name||'player');x.setAttribute('aria-label','Remove '+(p.name||'player'));x.style.cssText='margin-left:6px;border:0;background:none;color:inherit;font:inherit;font-weight:900;cursor:pointer;padding:0 2px;line-height:1';x.onclick=e=>{e.stopPropagation();removePlayer(p.tok)};c.appendChild(x)}
PL.appendChild(c);
});lastSpk='';}
// lobby
const lob=$('lobbyCtl');$('game').prepend(sizeBarEl);lob.textContent='';lob.hidden=true;
sizeBarEl.hidden=!(amHost&&G.status!=='playing');
if(G.size!==N)applySize(G.size||5);
{const sel=$('size'),lock=!(amHost&&G.status!=='playing'&&!away);sel.disabled=lock;if(lock&&+sel.value!==N)sel.value=N}
if(G.status==='lobby'){
$('game').hidden=true;lob.hidden=false;
if(amHost){
lob.appendChild(sizeBarEl);sizeBarEl.hidden=false;
const live=G.players.filter(p=>p.online).length;
const b=document.createElement('button');b.className='act primary';b.type='button';b.textContent=live<2?'Waiting for friends to join…':'Start game ('+live+' players)';
b.disabled=live<2;b.onclick=startRound;lob.appendChild(b);
roomMsg('Share the code '+code+' with friends. Start when everyone has joined.');
}else roomMsg(away?awayText():'Waiting for the host to start the game…');
syncVoice();return;
}
$('game').hidden=false;{const spec=!inGame;$('letters').hidden=spec;$('board').hidden=spec}
const key=code+'|'+G.round+'|'+N;
if(boardKey!==key){
const saved=lsGet('bingo-board-'+code);
if(saved&&saved.key===key&&Array.isArray(saved.nums)&&saved.nums.length===N*N)nums=saved.nums;
else{nums=freshBoard();lsSet('bingo-board-'+code,{key,nums})}
boardKey=key;lastLines=-1;
}
{const me=G.players.find(p=>p.tok===myTok);if(inGame&&me&&!me.hb&&G.status!=='done'&&sentBoard!==key+'|'+G.seq){sentBoard=key+'|'+G.seq;send({t:'board',r:G.round,nums});if(G!==st0)return}}
marked=new Set(nums.map((n,i)=>calls.includes(n)?i:-1).filter(i=>i>=0));evaluate();
const lastIdx=G.last?nums.indexOf(G.last.n):-1, myTurn=G.status==='playing'&&currentTurn()===myTok&&inGame&&!away;
if(!myTurn||pendKey!==G.seq+'')pendIdx=-1;
drawBoard(lastIdx,i=>myTurn&&!marked.has(i),i=>{
/* one tap calls the number on every board size */
pendIdx=i;pendKey=G.seq+'';[...$('board').children].forEach((c,j)=>c.classList.toggle('pending',j===i));tapCall(nums[i])});
[...$('board').children].forEach((c,j)=>c.classList.toggle('pending',j===pendIdx));
$('board').classList.toggle('wait',!myTurn);$('board').classList.toggle('myturn',myTurn);
if(inGame&&done.length!==lastLines){lastLines=done.length;send({t:'lines',n:done.length});if(G!==st0)return}
const ckey=G.round+'|'+calls.length;
if(inGame&&won&&winners[myTok]==null&&claimed!==ckey&&(G.status==='playing'||Object.values(winners).includes(calls.length))){claimed=ckey;send({t:'bingo',cc:calls.length});if(G!==st0)return}
const tb=$('turnBar');tb.hidden=false;tb.classList.toggle('mine',myTurn);
if(G.status==='done'){
const ws=Object.keys(winners).map(nameOf);
tb.textContent='🏆 '+ws.join(' & ')+(ws.length>1?' win!':' wins!');
$('win').hidden=false;$('win').textContent=winners[myTok]!=null?'🎉 BINGO! You won! 🎉':ws.join(' & ')+' got BINGO first!';
if(seenPlay===G.round&&shownWin!==G.round&&window.bingoWinnerShow){shownWin=G.round;bingoWinnerShow({names:ws,me:winners[myTok]!=null,also:(G.tie&&G.tie.also||[]).map(nameOf),why:G.tie&&G.tie.why})}
if(G.tie&&G.tie.also&&G.tie.also.length)$('win').textContent+=' (Tie-break: '+(G.tie.why==='caller'?ws.join(' & ')+' called the winning number':ws.join(' & ')+' was next in turn after the caller')+'. Also had BINGO: '+G.tie.also.map(nameOf).join(', ')+')';
}else{
if(G.status==='playing')seenPlay=G.round;
$('win').hidden=true;
tb.textContent=away?awayText():!inGame?'Game in progress — you\'ll join next round':myTurn?(pendIdx>=0?'👆 Tap '+nums[pendIdx]+' again to call it':'Your turn — tap a number to call it'):'Waiting for '+nameOf(currentTurn())+' to call…';
}
tb.dataset.base=tb.textContent;turnDeadline=G.status==='playing'&&!away?Date.now()+(G.tl||0):0;tickTurn();
$('status').innerHTML=!inGame?'👀 Watching this round':G.last?esc(nameOf(G.last.by))+(G.last.auto?' ran out of time — auto-called <b>':' called <b>')+esc(G.last.n)+'</b> · Your lines: '+Math.min(done.length,5)+'/5':'Round '+G.round+' started — '+esc(nameOf(currentTurn()))+' calls first.';
const C=$('calls');{let ok=C.children.length<=calls.length;for(let i=0;ok&&i<C.children.length;i++)if(C.children[i].textContent!==String(calls[i]))ok=false;if(!ok)C.textContent='';for(let i=C.children.length;i<calls.length;i++){const s=document.createElement('span');s.textContent=calls[i];C.appendChild(s)}}if($('callCount').textContent!==String(calls.length))$('callCount').textContent=calls.length;
$('skipBtn').hidden=!(amHost&&G.status==='playing');
$('roundBtn').hidden=!(amHost&&G.status==='done');
roomMsg(away?(srvMode?'Your game is saved on the server — reconnecting…':'Your game is saved — it continues when the host returns.'):amHost&&G.status==='done'?'Pick a board size if you like, then start a new round.':!inGame?'You joined during a game — you will play in the next round.':'');
syncVoice();
}
$('skipBtn').onclick=()=>{if(srvMode){send({t:'skip'});return}if(isHost&&S.status==='playing'){advanceTurn();hostBroadcast()}};
$('roundBtn').onclick=startRound;
// ---------- chat ----------
function addMsg(cls,nodes){const d=document.createElement('div');d.className='msg '+cls;nodes.forEach(n=>d.appendChild(n));const M=$('msgs');M.appendChild(d);while(M.children.length>120)M.removeChild(M.firstChild);M.scrollTop=M.scrollHeight;return d}
function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
function sysMsg(t){addMsg('sys',[document.createTextNode(t)])}
function onChatMsg(m){
const me=m.from===myTok, who=me?'You':(m.name||'Player');
if(m.t==='chat')addMsg(me?'me':'',[el('b',who),document.createTextNode(m.text)]);
else if(m.t==='vm'){
const a=document.createElement('audio');a.controls=true;a.preload='metadata';
try{a.src=URL.createObjectURL(new Blob([m.data],{type:m.mime||'audio/webm'}))}catch(e){}
addMsg(me?'me':'',[el('b',who+' · 🎤 '+(m.dur?Math.round(m.dur)+'s':'')),a]);
if(!me&&document.hidden===false){try{a.play().catch(()=>{})}catch(e){}}
}
}
function sendChat(){const v=$('chatIn').value.trim();if(!v)return;if(!isHost&&hostAway){$('chatNote').textContent='Chat will work again when the host returns.';return}send({t:'chat',text:v});$('chatIn').value=''}
$('sendBtn').onclick=sendChat;$('chatIn').addEventListener('keydown',e=>{if(e.key==='Enter')sendChat()});
function micOK(){if(!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia)){$('chatNote').textContent='Calling needs a secure (https) page and a browser that supports the microphone. Open the game from its https link.';return false}return true}
// ---------- live voice call (group, peer-to-peer audio) ----------
let localStream=null, calls={}, muted=false, actx=null, meters={};
/* echo guard (walkie-talkie style): when a friend is talking and my mic is mostly hearing them
   (from my speaker or another phone nearby), my mic pauses for that moment so they never hear themselves back. */
let egT=null,egHold=0,egDuck=false;
function lvl(m){try{m.an.getByteTimeDomainData(m.buf);let s=0;for(let i=0;i<m.buf.length;i++){const v=(m.buf[i]-128)/128;s+=v*v}return Math.sqrt(s/m.buf.length)}catch(e){return 0}}
function setMicOn(on){if(localStream)localStream.getAudioTracks().forEach(t=>t.enabled=on)}
function echoGuard(){
if(!localStream||muted){egDuck=false;return}
let remote=0;for(const k in meters)if(k!=='me')remote=Math.max(remote,lvl(meters[k]));
const mine=egDuck?0:(meters.me?lvl(meters.me):0),now=Date.now();
if(remote>0.02&&mine<remote*2.2+0.01)egHold=now+350;
const duck=now<egHold;if(duck!==egDuck){egDuck=duck;setMicOn(!duck)}}
function audioCtx(){if(!actx){try{actx=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}return actx}
function watch(key,stream){
const ctx=audioCtx();if(!ctx||meters[key])return;
try{const src=ctx.createMediaStreamSource(stream),an=ctx.createAnalyser();an.fftSize=256;src.connect(an);meters[key]={an,buf:new Uint8Array(an.frequencyBinCount)}}catch(e){}
}
let lastSpk='';fastTick=()=>{for(const k in meters)return true;return false};
every(250,()=>{if(!fastTick()){if(lastSpk){lastSpk='';document.querySelectorAll('#plist .chip.speaking').forEach(c=>c.classList.remove('speaking'))}return}
const speakers=new Set();
for(const k in meters){const m=meters[k];m.an.getByteTimeDomainData(m.buf);let mx=0;for(const v of m.buf)mx=Math.max(mx,Math.abs(v-128));if(mx>14)speakers.add(k)}
const sk=[...speakers].sort().join(',')+'|'+muted;if(sk===lastSpk)return;lastSpk=sk;
document.querySelectorAll('#plist .chip').forEach(c=>{const pid=c.dataset.pid;const mine=pid&&pid===myPid&&!muted;c.classList.toggle('speaking',!!pid&&(speakers.has(pid)||(mine&&speakers.has('me'))))})
});
function callName(pid){const p=G&&G.players.find(x=>x.pid===pid);return p&&p.name||'a friend'}
function wireCall(call){
calls[call.peer]=call;call._ok=false;
let dropT=null,giveUp=null,dead=false;
const end=()=>{if(dead)return;dead=true;clearTimeout(giveUp);clearTimeout(dropT);if(calls[call.peer]===call)delete calls[call.peer];const a=document.getElementById('a_'+call.peer);if(a)a.remove();delete meters[call.peer];callStatus()};
const kill=()=>{try{call.close()}catch(e){}end()};
call._end=kill;
const ok=()=>{if(dead)return;clearTimeout(dropT);if(!call._ok){call._ok=true;clearTimeout(giveUp);capBitrate(call)}callStatus()};
giveUp=setTimeout(()=>{if(!call._ok)kill()},20000);
const watchIce=pc=>{pc.addEventListener('iceconnectionstatechange',()=>{const s=pc.iceConnectionState;
if(s==='connected'||s==='completed')ok();
else if(s==='failed'||s==='closed')kill();
else if(s==='disconnected'){clearTimeout(dropT);dropT=setTimeout(()=>{const t=pc.iceConnectionState;if(t!=='connected'&&t!=='completed')kill()},12000)}
});const s=pc.iceConnectionState;if(s==='connected'||s==='completed')ok()};
if(call.peerConnection)watchIce(call.peerConnection);else{let n=0;const iv=setInterval(()=>{if(call.peerConnection){clearInterval(iv);watchIce(call.peerConnection)}else if(++n>40||dead)clearInterval(iv)},250)}
call.on('stream',s=>{
ok();
let a=document.getElementById('a_'+call.peer);if(!a){a=document.createElement('audio');a.id='a_'+call.peer;a.autoplay=true;a.setAttribute('playsinline','');$('audioBox').appendChild(a)}
a.srcObject=s;if(a.play)a.play().catch(()=>{needTap=true;callStatus();document.addEventListener('click',()=>{needTap=false;document.querySelectorAll('#audioBox audio').forEach(x=>x.play().catch(()=>{}));callStatus()},{once:true})});watch(call.peer,s);
});
call.on('close',end);call.on('error',end);
callStatus();
}
/* call data saver: Opus voice at about 20 kbps with silence suppression (DTX: almost no data while nobody talks),
 loss protection (FEC: clear voice on weak mobile data) and 40 ms packets (half the packet overhead). */
const VOICE_FMTP={minptime:'10',useinbandfec:'1',usedtx:'1',stereo:'0','sprop-stereo':'0',maxaveragebitrate:'16000'};
function voiceSdp(sdp){try{
const m=sdp.match(/a=rtpmap:(\d+) opus\/48000/i);if(!m)return sdp;const pt=m[1],re=new RegExp('a=fmtp:'+pt+' ([^\r\n]*)');
const cur={};const f=sdp.match(re);if(f)f[1].split(';').forEach(kv=>{const [k,v]=kv.split('=');if(k)cur[k.trim()]=(v||'').trim()});
Object.assign(cur,VOICE_FMTP);const line='a=fmtp:'+pt+' '+Object.keys(cur).map(k=>k+'='+cur[k]).join(';');
sdp=sdp.replace(/a=ptime:\d+\r?\n/g,'').replace(/a=maxptime:\d+\r?\n/g,'');
const full=line+'\r\na=ptime:60\r\na=maxptime:60';
return f?sdp.replace(re,full):sdp.replace(m[0],m[0]+'\r\n'+full);
}catch(e){return sdp}}
const CALL_OPTS={sdpTransform:voiceSdp};
function capBitrate(call){/* voice-quality cap: keeps group calls smooth on slow mobile data */
try{const pc=call.peerConnection;if(!pc||!pc.getSenders)return;pc.getSenders().forEach(s=>{if(!s.track||s.track.kind!=='audio'||!s.getParameters)return;const p=s.getParameters();if(!p.encodings||!p.encodings.length)p.encodings=[{}];p.encodings[0].maxBitrate=20000;p.encodings[0].networkPriority='high';p.encodings[0].priority='high';s.setParameters(p).catch(()=>{})})}catch(e){}}
function nameOfPid(pid){const p=G&&G.players.find(x=>x.pid===pid);return p&&p.name||'a friend'}
function callStatus(){
if(!G||mode!=='online')return;const note=$('chatNote');
if(needTap){note.textContent='👆 Tap anywhere on the page to hear the call.';return}
const isOk=p=>calls[p.pid]&&calls[p.pid]._ok;
if(localStream){
const others=G.players.filter(p=>p.tok!==myTok&&p.online&&p.pid);
const con=others.filter(isOk).map(p=>p.name), wait=others.filter(p=>!isOk(p)).map(p=>p.name);
note.textContent=!others.length?'📞 You are on the call. Nobody else is in the room yet.':'📞 On call with '+(con.length?con.join(', '):'nobody yet')+(wait.length?' · connecting to '+wait.join(', ')+'…':'')+(con.length?' · Use headphones to avoid echo.':'');
}else{
const talk=G.players.filter(p=>p.tok!==myTok&&p.online&&G.voice.includes(p.tok));
if(!talk.length){if(/^(🔊|📞|👆)/.test(note.textContent))note.textContent='Tap 📞 Call to talk. You hear anyone who is talking — no need to join.';return}
const con=talk.filter(isOk).map(p=>p.name), wait=talk.filter(p=>!isOk(p)).map(p=>p.name);
note.textContent='🔊 '+(con.length?con.join(', ')+' talking':'Connecting to the call')+(wait.length?' · connecting to '+wait.join(', ')+'…':'')+' · Tap 📞 Call to talk too.';
}
}
function onIncomingCall(call){const old=calls[call.peer];if(old){delete calls[call.peer];try{old._end?old._end():old.close()}catch(e){}}call.answer(localStream||undefined,CALL_OPTS);wireCall(call)}
every(4000,syncVoice);
async function startVoice(){
if(localStream)return;if(!micOK())return;
try{localStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1}})}catch(e){$('chatNote').textContent='Microphone blocked. Allow the microphone for this page in your browser settings.';return}
for(const k in calls){try{calls[k]._end?calls[k]._end():calls[k].close()}catch(e){}}calls={};$('audioBox').textContent='';meters={};
muted=false;watch('me',localStream);clearInterval(egT);egT=setInterval(echoGuard,100);egDuck=false;
const c=audioCtx();if(c&&c.state==='suspended')c.resume();
$('voiceBtn').textContent='📴 End call';$('voiceBtn').classList.add('on');$('muteBtn').hidden=false;$('muteBtn').textContent='🎙️ Mute';
send({t:'voice',on:true});callStatus();
}
function stopVoice(silent){
if(!localStream)return;
clearInterval(egT);egDuck=false;localStream.getTracks().forEach(t=>t.stop());localStream=null;delete meters.me;
for(const k in calls){try{calls[k].close()}catch(e){}}calls={};$('audioBox').textContent='';meters={};
$('voiceBtn').textContent='📞 Call';$('voiceBtn').classList.remove('on');$('muteBtn').hidden=true;
if(!silent){$('chatNote').textContent='You ended the call.';send({t:'voice',on:false})}
}
let voiceSeen={},voiceAnn=0;
function syncVoice(){
if(!G||!peer||mode!=='online')return;
const now=Date.now();G.voice.forEach(t=>voiceSeen[t]=now);
/* after a network blip the server drops me from the call list: put myself back */
if(localStream&&!hostAway&&!G.voice.includes(myTok)&&now-voiceAnn>3000){voiceAnn=now;send({t:'voice',on:true})}
for(const pid in calls){const p=G.players.find(x=>x.pid===pid),c=calls[pid];
/* a working call survives a short blip of that friend's game connection */
const keep=p&&(p.online||c._ok)&&(localStream||G.voice.includes(p.tok)||(c._ok&&now-(voiceSeen[p.tok]||0)<20000));if(!keep){const c=calls[pid];try{c._end?c._end():c.close()}catch(e){}delete calls[pid]}}
if(localStream){
const myIdx=G.voice.indexOf(myTok);
if(myIdx>=0)G.players.forEach(p=>{
if(p.tok===myTok||!p.pid||!p.online||calls[p.pid])return;
const j=G.voice.indexOf(p.tok);
if(j<0||j<myIdx){try{const c=peer.call(p.pid,localStream,CALL_OPTS);if(c)wireCall(c)}catch(e){}}
});
}
callStatus();
}
$('voiceBtn').onclick=()=>localStream?stopVoice():startVoice();
$('muteBtn').onclick=()=>{if(!localStream)return;muted=!muted;egDuck=false;egHold=0;localStream.getAudioTracks().forEach(t=>t.enabled=!muted);$('muteBtn').textContent=muted?'🔇 Unmute':'🎙️ Mute'};
const sayBye=()=>{try{if(!isHost&&hostConn&&hostConn.open)hostConn.send({t:'bye'})}catch(e){}};
window.addEventListener('beforeunload',e=>{sayBye();if(isHost&&S&&S.status==='playing'&&!leaving){e.preventDefault();e.returnValue=''}});
window.addEventListener('pagehide',sayBye);
applySize(5);
{const r=lsGet('bingo-room'),nm=lsGet('bingo-player'),uc=(location.hash||'').replace('#','').toUpperCase();
if(r&&r.ts&&Date.now()-r.ts<7200000&&nm&&nm.player&&typeof Peer!=='undefined'&&(!uc||uc===r.code)){$('pname').value=nm.player;$('rejoinBtn').click()}}
