// ═══ DERBY DEL 118: "CENTRALINO IMPAZZITO" (29/11/2026, richiesta di Mat) ═══════════
// Giochino di Tempo libero: AUTISTI contro INFERMIERI. Si gioca da soli, 45 secondi:
// sul centralino si accendono le linee e bisogna rispondere toccandole.
//   🔴 codice rosso +30 (scappa in fretta; se lo perdi −15)   🟡 giallo +20 (perso −5)
//   🟢 verde +10   🤡 scherzo telefonico: NON toccarlo (−25 e perdi la serie)
//   ☕ pausa caffè: +3 secondi   📋 il coordinatore ti guarda: punti doppi per 5 secondi
// Ogni 5 risposte giuste di fila i punti valgono di più (fino a ×3).
// La squadra: ogni settimana (da lunedì a domenica) contano i 5 RECORD PERSONALI migliori
// di ogni squadra, così vince chi gioca bene, non chi è più numeroso.
// Firebase: UN SOLO documento admin_config/prova_gioco (cfgRef('gioco')):
//   { w: { 'AAAA-MM-GG' (lunedì): { 'A_NOME': { n, t:'A'|'I', s, at } } } }
// Si legge una volta quando si apre il gioco (e una dopo un record), si scrive SOLO quando
// batti il tuo record della settimana. Si tengono le ultime 10 settimane (albo d'oro).
// L'app infermieri usa lo stesso file con window.GIOCO_SQUADRA = 'I' e window.GIOCO_REF:
// una funzione (anche async) che restituisce il documento prova_gioco del Firebase AUTISTI,
// così le due squadre stanno sullo stesso tabellone.
const GK_SECS = 45, GK_TOP = 5, GK_WEEKS = 10, GK_MAX = 9000;
const GK_TYPES = {
    R: { e:'🚨', l:'ROSSO',   pts:30, miss:-15, life:[1250, 800],  w:[2, 3],   cls:'r' },
    G: { e:'📞', l:'GIALLO',  pts:20, miss:-5,  life:[1700, 1150], w:[3, 3],   cls:'g' },
    V: { e:'☎️', l:'VERDE',   pts:10, miss:0,   life:[2200, 1500], w:[4, 2.5], cls:'v' },
    S: { e:'🤡', l:'SCHERZO', pts:-25, miss:0,  life:[1900, 1500], w:[1.2, 3], cls:'s' },
    C: { e:'☕', l:'CAFFÈ',   pts:0,  miss:0,   life:[1300, 1000], w:[.35, .4], cls:'c' },
    K: { e:'📋', l:'COORD.',  pts:0,  miss:0,   life:[1300, 1000], w:[.3, .45], cls:'k' }
};
const GK_TEAMS = { A: { n:'AUTISTI', e:'🚑', col:'#d97706' }, I: { n:'INFERMIERI', e:'💉', col:'#0891b2' } };
let gkData = { w: {} }, gkLoaded = false, gkView = 'home', gkGame = null, gkLast = null;

function gkTeam() { return window.GIOCO_SQUADRA === 'I' ? 'I' : 'A'; }
function gkMe() {
    try { const d = myCalDriver(); if(d) return { key: gkTeam() + '_' + String(d.originalName).toUpperCase().replace(/[^A-Z0-9]+/g, '-'), name: d.name }; } catch(e) {}
    return null;
}
function gkWeekKey(dt) {
    const d = new Date(dt || Date.now()); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function gkWeekLabel(k) {
    const a = new Date(k + 'T12:00:00'), b = new Date(a); b.setDate(b.getDate() + 6);
    const m = x => x.toLocaleDateString('it-IT', { day:'numeric', month:'short' });
    return 'dal ' + m(a) + ' al ' + m(b);
}
function gkEntries(week) { const w = (gkData.w || {})[week] || {}; return Object.keys(w).map(k => Object.assign({ key: k }, w[k])).filter(x => x && (x.t === 'A' || x.t === 'I') && typeof x.s === 'number'); }
function gkBoard(week) {
    const all = gkEntries(week).sort((a, b) => b.s - a.s), res = {};
    ['A', 'I'].forEach(t => { const l = all.filter(x => x.t === t); res[t] = { list: l, tot: l.slice(0, GK_TOP).reduce((s, x) => s + x.s, 0), n: l.length }; });
    return res;
}

// ── Firebase ─────────────────────────────────────────────────────────────
function gkReady() { return !!window.GIOCO_REF || (typeof fbReady !== 'undefined' && fbReady); }
async function gkRef() { return window.GIOCO_REF ? await window.GIOCO_REF() : cfgRef('gioco'); }
async function gkLoad() {
    if(!gkReady()) return;
    try { const s = await (await gkRef()).get(); gkData = s.exists ? (s.data() || {}) : {}; if(!gkData.w) gkData.w = {}; gkLoaded = true; }
    catch(e) { console.warn('Derby: lettura non riuscita', e && (e.code || e.message)); }
}
async function gkSave(score) {
    const me = gkMe(), wk = gkWeekKey();
    if(!me || !gkReady()) return false;
    const entry = { n: me.name, t: gkTeam(), s: Math.min(GK_MAX, Math.round(score)), at: new Date().toISOString() };
    const patch = { w: { [wk]: { [me.key]: entry } } };
    // via le settimane troppo vecchie (restano le ultime GK_WEEKS)
    const old = Object.keys(gkData.w || {}).sort().reverse().slice(GK_WEEKS);
    if(old.length) { const del = firebase.firestore.FieldValue.delete(); old.forEach(k => { patch.w[k] = del; delete gkData.w[k]; }); }
    (gkData.w[wk] = gkData.w[wk] || {})[me.key] = entry;
    try { await (await gkRef()).set(patch, { merge: true }); return true; }
    catch(e) { console.error(e); try { ccToast('Punteggio non salvato: ' + (e.code || e.message), true); } catch(x) {} return false; }
}

// ── Finestra ─────────────────────────────────────────────────────────────
function gkEnsureModal() {
    let m = document.getElementById('gk-modal'); if(m) return m;
    m = document.createElement('div'); m.id = 'gk-modal';
    m.setAttribute('onclick', 'if(event.target===this)closeGioco()');
    m.innerHTML = '<div class="gk-box" onclick="event.stopPropagation()"><div id="gk-body"></div></div>';
    document.body.appendChild(m);
    try {   // tasto indietro del telefono: dalla partita torna alla classifica, poi chiude
        BACK_BUTTON_CLOSERS['gk-modal'] = () => { if(gkView !== 'home') { gkQuit(); setTimeout(syncModalHistoryState, 0); } else closeGioco(); };
        new MutationObserver(syncModalHistoryState).observe(m, { attributes: true, attributeFilter: ['class'] });
    } catch(e) {}
    return m;
}
async function openGioco() {
    try { closeMenu(); } catch(e) {}
    try { vibrate(); } catch(e) {}
    const m = gkEnsureModal(); gkView = 'home'; gkRender();
    m.style.display = 'flex'; setTimeout(() => m.classList.add('open'), 10);
    try { setCurrentView('Derby del 118'); } catch(e) {}
    await gkLoad(); if(gkView === 'home') gkRender();
}
function closeGioco() {
    gkStop();
    const m = document.getElementById('gk-modal'); if(!m) return;
    m.classList.remove('open'); setTimeout(() => { if(!m.classList.contains('open')) m.style.display = 'none'; }, 250);
}
function gkHead(sub) {
    return `<div class="gk-head"><div class="gk-hic">🏆</div><div class="gk-ht"><b>Derby del 118</b><small>${esc(sub)}</small></div>
        <button class="gk-ib" onclick="closeGioco()" aria-label="Chiudi"><span class="material-icons-round">close</span></button></div>`;
}
function gkTaunt(b, mine) {
    const other = mine === 'A' ? 'I' : 'A', d = b[mine].tot - b[other].tot, O = GK_TEAMS[other].n.toLowerCase();
    if(!b.A.n && !b.I.n) return 'Nessuno ha ancora giocato questa settimana. Fai il primo punteggio!';
    if(d === 0) return 'Parità perfetta. Serve qualcuno con i riflessi buoni…';
    if(d > 0) return d > 300 ? `State stracciando gli ${O}: ${d} punti di vantaggio!` : `Siete avanti di ${d} punti. Gli ${O} non dormono…`;
    return -d > 300 ? `Gli ${O} vi stanno umiliando di ${-d} punti. Riscatto!` : `Gli ${O} sono avanti di ${-d} punti. Rimonta possibile!`;
}
function gkTitle(s) {
    return s >= 1800 ? 'Leggenda della centrale' : s >= 1400 ? 'Re del 118' : s >= 1000 ? 'Operatore esperto' : s >= 650 ? 'Collega affidabile' : s >= 300 ? 'Centralinista in prova' : 'Ha risposto il cane';
}
function gkRender() {
    const body = document.getElementById('gk-body'); if(!body) return;
    if(gkView === 'play') return gkRenderPlay();
    if(gkView === 'end') return gkRenderEnd();
    const wk = gkWeekKey(), b = gkBoard(wk), mine = gkTeam(), me = gkMe();
    const myRec = me ? (gkEntries(wk).find(x => x.key === me.key) || null) : null;
    const tot = b.A.tot + b.I.tot, pa = tot ? Math.round(b.A.tot / tot * 100) : 50;
    const col = t => {
        const T = GK_TEAMS[t], l = b[t].list;
        return `<div class="gk-col"><div class="gk-ct" style="color:${T.col}">${T.e} ${T.n}</div>${l.length ? l.slice(0, 8).map((x, i) =>
            `<div class="gk-li${i < GK_TOP ? ' top' : ''}${me && x.key === me.key ? ' me' : ''}"><i>${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</i><span>${esc(x.n)}</span><b>${x.s}</b></div>`).join('')
            : '<div class="gk-none">Nessuno ancora</div>'}</div>`;
    };
    const past = Object.keys(gkData.w || {}).filter(k => k < wk).sort().reverse().slice(0, 6).map(k => {
        const p = gkBoard(k), win = p.A.tot === p.I.tot ? null : p.A.tot > p.I.tot ? 'A' : 'I';
        return `<div class="gk-al"><span>${esc(gkWeekLabel(k))}</span><b>${win ? GK_TEAMS[win].e + ' ' + GK_TEAMS[win].n : 'Pareggio'}</b><small>${p.A.tot} – ${p.I.tot}</small></div>`;
    }).join('');
    body.innerHTML = gkHead('Settimana ' + gkWeekLabel(wk)) + `<div class="gk-scroll">
        <div class="gk-score">
            <div class="gk-side a"><span>🚑</span><b>${b.A.tot}</b><small>AUTISTI · ${b.A.n} ${b.A.n === 1 ? 'giocatore' : 'giocatori'}</small></div>
            <div class="gk-vs">VS</div>
            <div class="gk-side i"><span>💉</span><b>${b.I.tot}</b><small>INFERMIERI · ${b.I.n} ${b.I.n === 1 ? 'giocatore' : 'giocatori'}</small></div>
        </div>
        <div class="gk-bar"><i style="width:${pa}%"></i></div>
        <div class="gk-taunt">${gkLoaded ? esc(gkTaunt(b, mine)) : 'Carico la classifica…'}</div>
        <button class="gk-play" onclick="gkStart()"><span class="material-icons-round">call</span>RISPONDI AL CENTRALINO</button>
        <div class="gk-mine">${me ? (myRec ? `Il tuo record della settimana: <b>${myRec.s}</b>` : 'Non hai ancora giocato questa settimana') : 'Scegli prima chi sei: senza nome giochi fuori classifica'}</div>
        <div class="gk-sec">Come si gioca (45 secondi)</div>
        <div class="gk-rules">
            <div><span class="gk-chip r">🚨</span><p><b>Codice rosso +30</b>scappa in fretta, se lo perdi −15</p></div>
            <div><span class="gk-chip g">📞</span><p><b>Giallo +20</b>se lo perdi −5</p></div>
            <div><span class="gk-chip v">☎️</span><p><b>Verde +10</b>con calma, ma non troppa</p></div>
            <div><span class="gk-chip s">🤡</span><p><b>Scherzo telefonico</b>NON toccarlo: −25 e perdi la serie</p></div>
            <div><span class="gk-chip c">☕</span><p><b>Pausa caffè</b>+3 secondi</p></div>
            <div><span class="gk-chip k">📋</span><p><b>Il coordinatore ti guarda</b>punti doppi per 5 secondi</p></div>
        </div>
        <div class="gk-hint">Ogni 5 risposte giuste di fila i punti valgono di più (fino a ×3). Per la squadra contano i ${GK_TOP} record migliori della settimana: si azzera ogni lunedì.</div>
        <div class="gk-sec">Classifica della settimana</div>
        <div class="gk-cols">${col('A')}${col('I')}</div>
        ${past ? `<div class="gk-sec">Albo d’oro</div><div class="gk-albo">${past}</div>` : ''}
    </div>`;
}

// ── Partita ──────────────────────────────────────────────────────────────
const GK_CELLS = 12;
function gkStart() {
    try { vibrate(); } catch(e) {}
    gkStop();
    gkGame = { score: 0, combo: 0, best: 0, left: GK_SECS * 1000, t0: 0, lastTs: 0, next: 900, cells: Array(GK_CELLS).fill(null), dbl: 0, raf: 0, counts: { R:0, G:0, V:0, S:0, lost:0 }, cd: 3, fx: [] };
    gkView = 'play'; gkRender();
    const tick = () => {
        if(!gkGame || gkView !== 'play') return;
        if(gkGame.cd > 0) { gkFlash('cd', gkGame.cd); gkGame.cd--; gkGame.cdT = setTimeout(tick, 650); return; }
        gkFlash('cd', 'VIA!'); gkBeep(880, .12);
        gkGame.lastTs = performance.now(); gkGame.raf = requestAnimationFrame(gkLoop);
    };
    tick();
}
function gkStop() { if(gkGame) { cancelAnimationFrame(gkGame.raf); clearTimeout(gkGame.cdT); gkGame.running = false; } }
function gkProgress() { return Math.min(1, 1 - gkGame.left / (GK_SECS * 1000)); }   // 0 → 1 durante la partita
function gkPickType() {
    const p = gkProgress(), ks = Object.keys(GK_TYPES), ws = ks.map(k => GK_TYPES[k].w[0] + (GK_TYPES[k].w[1] - GK_TYPES[k].w[0]) * p);
    if(gkGame.dbl > 0) ws[ks.indexOf('K')] = 0;
    let r = Math.random() * ws.reduce((a, b) => a + b, 0);
    for(let i = 0; i < ks.length; i++) { r -= ws[i]; if(r <= 0) return ks[i]; }
    return 'V';
}
function gkLoop(ts) {
    const g = gkGame; if(!g || gkView !== 'play') return;
    const dt = Math.min(100, ts - g.lastTs); g.lastTs = ts;
    g.left -= dt; if(g.dbl > 0) g.dbl -= dt;
    // nuove chiamate: sempre più fitte
    g.next -= dt;
    if(g.next <= 0) {
        const p = gkProgress(), free = g.cells.map((c, i) => c ? -1 : i).filter(i => i >= 0);
        const n = p > .55 && Math.random() < .35 ? 2 : 1;
        for(let k = 0; k < n && free.length; k++) {
            const i = free.splice(Math.floor(Math.random() * free.length), 1)[0], ty = gkPickType(), T = GK_TYPES[ty];
            const life = T.life[0] + (T.life[1] - T.life[0]) * p;
            g.cells[i] = { ty, born: ts, life };
        }
        g.next = 900 - 520 * p + Math.random() * 180;
    }
    // chiamate scadute
    g.cells.forEach((c, i) => {
        if(!c || ts - c.born < c.life) return;
        const T = GK_TYPES[c.ty]; g.cells[i] = null;
        if(T.miss) { g.score = Math.max(0, g.score + T.miss); g.combo = 0; g.counts.lost++; gkPop(i, T.miss, 'neg'); gkBeep(180, .15); }
        else if(c.ty === 'S') gkPop(i, 'scampato!', 'ok');
    });
    if(g.left <= 0) { g.left = 0; gkUpdateHud(ts); return gkEnd(); }
    gkUpdateHud(ts);
    g.raf = requestAnimationFrame(gkLoop);
}
function gkMult() { const g = gkGame; return Math.min(3, 1 + Math.floor(g.combo / 5) * .5) * (g.dbl > 0 ? 2 : 1); }
function gkTap(i) {
    const g = gkGame; if(!g || gkView !== 'play' || !g.lastTs) return;
    const c = g.cells[i]; if(!c) return;
    const T = GK_TYPES[c.ty]; g.cells[i] = null;
    if(c.ty === 'S') { g.score = Math.max(0, g.score + T.pts); g.combo = 0; g.counts.S++; gkPop(i, T.pts, 'neg'); gkBeep(140, .25, 'sawtooth'); gkShake(); try { if(navigator.vibrate) navigator.vibrate([40, 40, 40]); } catch(e) {} }
    else if(c.ty === 'C') { g.left += 3000; gkPop(i, '+3 sec', 'ok'); gkBeep(660, .1); gkBeep(990, .12, 'sine', .08); }
    else if(c.ty === 'K') { g.dbl = 5000; gkPop(i, 'punti ×2', 'ok'); gkBeep(520, .1); gkBeep(780, .14, 'sine', .09); }
    else {
        g.combo++; g.best = Math.max(g.best, g.combo); g.counts[c.ty]++;
        const pts = Math.round(T.pts * gkMult()); g.score += pts;
        gkPop(i, '+' + pts, c.ty === 'R' ? 'big' : 'pos'); gkBeep(c.ty === 'R' ? 1040 : c.ty === 'G' ? 820 : 640, .07);
        try { if(navigator.vibrate && !(prefs && prefs.haptics === false)) navigator.vibrate(12); } catch(e) {}
    }
    gkUpdateHud(performance.now());
}
function gkRenderPlay() {
    const body = document.getElementById('gk-body'), T = GK_TEAMS[gkTeam()];
    body.innerHTML = `<div class="gk-head play"><div class="gk-ht"><b>${T.e} Centralino impazzito</b><small>Rispondi alle linee che si accendono</small></div>
        <button class="gk-ib" onclick="gkQuit()" aria-label="Esci"><span class="material-icons-round">close</span></button></div>
        <div class="gk-hud"><div><small>PUNTI</small><b id="gk-sc">0</b></div><div class="gk-mul" id="gk-mul">×1</div><div><small>TEMPO</small><b id="gk-tm">${GK_SECS}</b></div></div>
        <div class="gk-time"><i id="gk-tb"></i></div>
        <div class="gk-board" id="gk-board">${Array.from({ length: GK_CELLS }, (_, i) =>
            `<button class="gk-cell" id="gk-c${i}" onpointerdown="event.preventDefault();gkTap(${i})"><span class="gk-ph">☎</span><span class="gk-em"></span><span class="gk-lb"></span><i class="gk-life"></i></button>`).join('')}
            <div class="gk-flash" id="gk-flash"></div></div>
        <div class="gk-foot" id="gk-foot">Serie: 0</div>`;
}
function gkUpdateHud(ts) {
    const g = gkGame; if(!g) return;
    const sc = document.getElementById('gk-sc'); if(!sc) return;
    sc.textContent = g.score;
    const tm = document.getElementById('gk-tm'); tm.textContent = Math.ceil(g.left / 1000); tm.classList.toggle('low', g.left < 10000);
    document.getElementById('gk-tb').style.width = Math.max(0, Math.min(100, g.left / (GK_SECS * 10))) + '%';
    const mul = document.getElementById('gk-mul'), m = gkMult(); mul.textContent = '×' + String(m).replace('.', ','); mul.classList.toggle('hot', m > 1); mul.classList.toggle('dbl', g.dbl > 0);
    document.getElementById('gk-foot').textContent = g.dbl > 0 ? '📋 Il coordinatore ti guarda: punti doppi!' : 'Serie: ' + g.combo + (g.combo >= 5 ? ' 🔥' : '');
    g.cells.forEach((c, i) => {
        const el = document.getElementById('gk-c' + i); if(!el) return;
        const ty = c ? c.ty : '';
        if(el.dataset.ty !== ty) {
            el.dataset.ty = ty; el.className = 'gk-cell' + (c ? ' on ' + GK_TYPES[ty].cls : '');
            el.querySelector('.gk-em').textContent = c ? GK_TYPES[ty].e : '';
            el.querySelector('.gk-lb').textContent = c ? GK_TYPES[ty].l : '';
        }
        if(c) el.querySelector('.gk-life').style.width = Math.max(0, 100 - (ts - c.born) / c.life * 100) + '%';
    });
}
function gkPop(i, txt, cls) {
    const el = document.getElementById('gk-c' + i); if(!el) return;
    const p = document.createElement('span'); p.className = 'gk-pop ' + cls; p.textContent = typeof txt === 'number' ? (txt > 0 ? '+' : '') + txt : txt;
    el.appendChild(p); setTimeout(() => p.remove(), 750);
}
function gkFlash(kind, txt) {
    const f = document.getElementById('gk-flash'); if(!f) return;
    f.textContent = txt; f.className = 'gk-flash show ' + kind; void f.offsetWidth;
    clearTimeout(f._t); f._t = setTimeout(() => f.classList.remove('show'), 640);
    if(kind === 'cd' && txt !== 'VIA!') gkBeep(440, .08);
}
function gkShake() { const b = document.getElementById('gk-board'); if(!b) return; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
let gkAudio = null;
function gkBeep(freq, dur, type, delay) {
    try {
        if(prefs && prefs.sound === false) return;
        gkAudio = gkAudio || new (window.AudioContext || window.webkitAudioContext)();
        const t = gkAudio.currentTime + (delay || 0), o = gkAudio.createOscillator(), v = gkAudio.createGain();
        o.type = type || 'square'; o.frequency.value = freq; v.gain.setValueAtTime(.05, t); v.gain.exponentialRampToValueAtTime(.0001, t + dur);
        o.connect(v); v.connect(gkAudio.destination); o.start(t); o.stop(t + dur + .02);
    } catch(e) {}
}
function gkQuit() { gkStop(); gkGame = null; gkView = 'home'; gkRender(); }

// ── Fine partita ─────────────────────────────────────────────────────────
async function gkEnd() {
    const g = gkGame; gkStop(); gkBeep(520, .15); gkBeep(390, .15, 'square', .16); gkBeep(260, .3, 'square', .32);
    const me = gkMe(), wk = gkWeekKey();
    const prev = me ? (gkEntries(wk).find(x => x.key === me.key) || null) : null;
    const isRec = !!me && (!prev || g.score > prev.s) && g.score > 0;
    gkLast = { score: g.score, prev: prev ? prev.s : null, rec: isRec, counts: g.counts, best: g.best, saving: isRec, saved: false };
    gkView = 'end'; gkRender();
    if(isRec) {
        const before = gkBoard(wk)[gkTeam()].tot;
        gkLast.saved = await gkSave(g.score); gkLast.saving = false;
        await gkLoad();
        gkLast.gain = gkBoard(wk)[gkTeam()].tot - before;
        if(gkView === 'end') gkRender();
    }
}
function gkRenderEnd() {
    const body = document.getElementById('gk-body'), r = gkLast, me = gkMe(), T = GK_TEAMS[gkTeam()];
    const wk = gkWeekKey(), b = gkBoard(wk), mine = gkTeam();
    const list = b[mine].list, pos = me ? list.findIndex(x => x.key === me.key) : -1;
    let note;
    if(!me) note = 'Hai giocato fuori classifica: scegli chi sei per far contare i punti alla squadra.';
    else if(r.saving) note = 'Salvo il tuo record…';
    else if(r.rec && r.saved) note = 'Nuovo record della settimana!' + (pos >= 0 ? ` Sei ${pos + 1}° tra gli ${T.n.toLowerCase()}.` : '') + (r.gain > 0 ? ` La squadra guadagna ${r.gain} punti.` : pos >= GK_TOP ? ` Per far punti alla squadra devi entrare nei primi ${GK_TOP}.` : '');
    else if(r.rec) note = 'Record non salvato: controlla la connessione.';
    else note = r.prev != null ? `Il tuo record resta ${r.prev}. Riprova!` : 'Riprova!';
    body.innerHTML = gkHead('Fine turno') + `<div class="gk-scroll"><div class="gk-end">
        <div class="gk-big">${r.score}</div><div class="gk-tt">${esc(gkTitle(r.score))}</div>
        ${r.rec && r.saved ? '<div class="gk-rec">🏆 RECORD!</div>' : ''}
        <div class="gk-stats"><span>🚨 ${r.counts.R}</span><span>📞 ${r.counts.G}</span><span>☎️ ${r.counts.V}</span><span>🤡 ${r.counts.S}</span><span>perse ${r.counts.lost}</span><span>serie max ${r.best}</span></div>
        <div class="gk-note">${esc(note)}</div>
        <div class="gk-taunt">${esc(gkTaunt(b, mine))}</div>
        <button class="gk-play" onclick="gkStart()"><span class="material-icons-round">replay</span>ANCORA UNA</button>
        <button class="gk-sec-btn" onclick="gkView='home';gkRender()"><span class="material-icons-round">leaderboard</span>Classifica</button>
    </div></div>`;
}
