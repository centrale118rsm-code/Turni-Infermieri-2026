// ═══ MORTAL PS — terzo gioco del Derby del 118 (14/12/2026, richiesta di Mat) ═══════════════
// Picchiaduro originale: i colleghi (le loro facce su un corpo disegnato) si sfidano nel garage.
// Si gioca da telefono: frecce a sinistra, PUGNO / CALCIO / PARATA / SUPER a destra.
// Contro il computer (2 round su 3) o ONLINE nella "sala" (derby118/sala): chi è libero si vede e si sfida.
// Online: prima si prova il collegamento diretto tra i due telefoni (WebRTC, Firebase serve solo a
// presentarli: 2 scritture); se non va, si passa per Firebase con pochi messaggi (al massimo ~3 al secondo).
// Gli ascolti di Firebase si spengono appena si esce dalla sala o finisce l'incontro.
// Usa le funzioni della pagina del Derby (FACES, faceSrc, beep, noise, saveGame, …).
'use strict';
(function () {
// SC: lottatori più grandi quando il garage è più alto
const W = 640; let H = 480, FLOOR = 446, SC = 1; const GRAV = 2000, WALK = 230, JUMP = 760, ROUND_S = 60, WIN_ROUNDS = 2;
const MV = {
    p1: { st: 70, ac: 90, rc: 130, dmg: 5, rng: 96, kb: 70, hs: 230, nx: 'p2', snd: 1 },
    p2: { st: 70, ac: 90, rc: 150, dmg: 6, rng: 98, kb: 80, hs: 240, nx: 'p3', snd: 1 },
    p3: { st: 120, ac: 100, rc: 320, dmg: 11, rng: 102, kb: 250, hs: 430, up: -560, big: 1, nm: 'MONTANTE!' },
    k:  { st: 150, ac: 110, rc: 290, dmg: 9, rng: 132, kb: 170, hs: 330, snd: 2 },
    jk: { st: 80, ac: 220, rc: 120, dmg: 8, rng: 116, kb: 150, hs: 300, air: 1, snd: 2 },
    sp: { st: 300, ac: 0, rc: 360, dmg: 17, kb: 300, hs: 520, big: 1 }
};
const ATK = a => !!MV[a];
const OUTFIT = [   // divise: maglia, pantaloni, strisce
    ['#f97316', '#1f2937', '#e5e7eb'], ['#2563eb', '#1e3a8a', ''], ['#16a34a', '#14532d', ''], ['#dc2626', '#111827', '#fde047'],
    ['#0ea5e9', '#0c4a6e', '#e5e7eb'], ['#7c3aed', '#312e81', ''], ['#111827', '#374151', '#f97316'], ['#facc15', '#1f2937', '#9ca3af']
];
const SKIN = ['#f1c7a2', '#e8b48f', '#d39b72', '#c98b62', '#f5d0b0'];
const ROSTER = () => {
    const ids = Object.keys((typeof FACES !== 'undefined' && FACES.f) || {});
    if(ids.length) return ids.map(id => ({ id, nick: (FACES.f[id].k || nice(String(FACES.f[id].n).split(' ')[0])).toUpperCase(), img: FACES.f[id].img, n: FACES.f[id].n }));
    const S = monthData(); return S.cols.slice(0, 12).map(n => ({ id: 'n:' + n, nick: nice(String(n).split(' ')[0]).toUpperCase(), img: faceSrc(n), n }));
};
const charOf = id => { const r = ROSTER(); return r.find(c => c.id === id) || r[0]; };
const IMG = {};
function img(src) { if(!IMG[src]) { const i = new Image(); i.src = src; IMG[src] = i; } return IMG[src]; }
const BG = new Image(); BG.src = 'arena.webp';

// ── CORPI DISEGNATI (richiesta di Mat 14/12: "crea un corpo ad ognuno") ──────────────────────
// Le immagini NON stanno nel repo (è pubblico): derby118/corpi = { v, list: { f15: v, … } } e
// derby118/corpo_<id> = { img: data:image/webp, v }. Copia nel telefono (localStorage) finché v non cambia.
// Chi non ha ancora un corpo usa quello disegnato dal gioco.
const BODY = {};
let corpiList = null, corpiAt = 0;
function silh(im, col) {   // sagoma piena di un colore (lampo bianco quando si viene colpiti, scia del colpo)
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); return c;
}
async function loadBodies() {
    try {
        if(!corpiList) { const c = LS.get('derby118_corpi', null); if(c && c.list) { corpiList = c.list; corpiAt = c.at || 0; } }
        if(!corpiList || Date.now() - corpiAt > 600000) {
            await fb(); const s = await REF.parent.doc('corpi').get();
            corpiList = (s.exists && s.data().list) || {}; corpiAt = Date.now(); LS.set('derby118_corpi', { at: corpiAt, list: corpiList });
        }
    } catch(e) { corpiList = corpiList || {}; }
    const L = corpiList || {};
    await Promise.all(Object.keys(L).filter(id => !(BODY[id] && BODY[id].v === L[id])).map(async id => {
        let src = null; const c = LS.get('derby118_corpo_' + id, null);
        if(c && c.v === L[id]) src = c.img;
        if(!src) { try { await fb(); const s = await REF.parent.doc('corpo_' + id).get(); if(s.exists) { src = s.data().img; LS.set('derby118_corpo_' + id, { v: L[id], img: src }); } } catch(e) {} }
        if(!src) return;
        const im = new Image(); await new Promise(r => { im.onload = im.onerror = r; im.src = src; setTimeout(r, 5000); });
        if(im.naturalWidth) BODY[id] = { v: L[id], im, src, wh: silh(im, '#fff'), red: silh(im, '#ef4444'), blue: silh(im, '#3b82f6') };
    }));
    return BODY;
}

let R = null;   // l'incontro in corso
const $r = id => document.getElementById(id);

// ═══════════════════════════════════════════════════════════════════════════
// SCHERMATE: scelta del lottatore, modo, avversario
// ═══════════════════════════════════════════════════════════════════════════
function ui() {
    let el = $r('rissa'); if(el) return el;
    el = document.createElement('div'); el.id = 'rissa'; el.className = 'hide';
    el.innerHTML = `<div class="rx-sel" id="rxSel"></div>
        <div class="rx-play hide" id="rxPlay">
          <div class="rx-cv"><canvas id="rxCv" width="640" height="480"></canvas><button class="rx-x" id="rxX">✕</button></div>
          <div class="rx-pad">
            <div class="rx-dir"><button data-in="l">◀</button><button data-in="up">▲</button><button data-in="r">▶</button></div>
            <div class="rx-btn"><button data-at="p" class="b-p">PUGNO</button><button data-at="k" class="b-k">CALCIO</button><button data-in="blk" class="b-b">PARATA</button><button data-at="s" class="b-s" id="rxSup">SUPER</button></div>
          </div>
        </div>`;
    document.body.appendChild(el);
    $r('rxX').onclick = () => quit();
    el.querySelectorAll('[data-in]').forEach(b => {
        const k = b.dataset.in, on = v => e => { e.preventDefault(); if(!R) return; R.me.in[k] = v; b.classList.toggle('on', v); if(v && k === 'up') press(R.me, 'j'); if(v) vib(6); };
        b.addEventListener('pointerdown', on(true)); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => b.addEventListener(t, on(false)));
    });
    el.querySelectorAll('[data-at]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); if(R) { press(R.me, b.dataset.at); vib(8); b.classList.remove('hitb'); void b.offsetWidth; b.classList.add('hitb'); } }));
    addEventListener('keydown', e => { if(!R || !R.me) return; const k = e.key.toLowerCase();
        if(k === 'arrowleft') R.me.in.l = true; else if(k === 'arrowright') R.me.in.r = true; else if(k === 'arrowup' && !e.repeat) { R.me.in.up = true; press(R.me, 'j'); }
        else if(k === 'c' || k === 'arrowdown') R.me.in.blk = true; else if(!e.repeat && (k === 'z' || k === 'x' || k === 'v')) press(R.me, { z: 'p', x: 'k', v: 's' }[k]); });
    addEventListener('keyup', e => { if(!R || !R.me) return; const k = e.key.toLowerCase();
        if(k === 'arrowleft') R.me.in.l = false; else if(k === 'arrowright') R.me.in.r = false; else if(k === 'arrowup') R.me.in.up = false; else if(k === 'c' || k === 'arrowdown') R.me.in.blk = false; });
    addEventListener('resize', fit);
    document.addEventListener('visibilitychange', () => { if(document.hidden && R && R.ph !== 'over') { if(R.net) netSend({ bye: 1 }, true); quit(true); } });
    return el;
}
const SEL = { me: '', foe: '' };
function selHtml(title, sub, pick, extra) {
    const ro = ROSTER();
    return `<div class="rx-h"><button class="rx-back" onclick="RISSA.close()">◀ MENU</button><b>MORTAL PS</b><span></span></div>
        <div class="rx-t">${title}<small>${sub}</small></div>
        ${pick && BODY[pick] ? `<div class="rx-pv"><img src="${BODY[pick].src}" alt=""><b>${esc(charOf(pick).nick)}</b></div>` : ''}
        <div class="rx-grid">${ro.map(c => `<button class="rx-c${pick === c.id ? ' on' : ''}${BODY[c.id] ? ' body' : ''}" onclick="RISSA.pick('${esc(c.id)}')"><img src="${esc(c.img)}" alt=""><span>${esc(c.nick)}</span></button>`).join('')}</div>${extra || ''}`;
}
function showSel(step) {
    ui(); const S = $r('rxSel'); SEL.step = step;
    $r('rissa').classList.remove('hide'); $r('rxPlay').classList.add('hide'); S.classList.remove('hide');
    if(step === 'me') {
        if(!SEL.me) { const k = ME && faceKeyOf(ME.n); SEL.me = k || ''; }
        S.innerHTML = selHtml('SCEGLI IL LOTTATORE', 'tocca una faccia', SEL.me,
            `<div class="rx-mode"><button class="rx-go" ${SEL.me ? '' : 'disabled'} onclick="RISSA.mode('cpu')">CONTRO IL COMPUTER</button><button class="rx-go on2" ${SEL.me ? '' : 'disabled'} onclick="RISSA.mode('online')">SFIDA ONLINE</button></div>`);
    } else if(step === 'foe') {
        S.innerHTML = selHtml('SCEGLI L’AVVERSARIO', 'il computer lo fa combattere', SEL.foe,
            `<div class="rx-mode"><button class="rx-go" onclick="RISSA.rand()">A CASO</button><button class="rx-go on2" ${SEL.foe ? '' : 'disabled'} onclick="RISSA.fightCpu()">COMBATTI!</button></div>`);
    }
    S.querySelector('.rx-c.on') && S.querySelector('.rx-c.on').scrollIntoView({ block: 'nearest' });
}
function pick(id) { gong(); if(SEL.step === 'me') SEL.me = id; else SEL.foe = id; showSel(SEL.step); }

// ═══════════════════════════════════════════════════════════════════════════
// LOTTATORI
// ═══════════════════════════════════════════════════════════════════════════
function mkFighter(ch, side) {
    const h = hashStr(ch.id);
    return { ch, side, x: side ? W - 170 : 170, y: FLOOR, vx: 0, vy: 0, face: side ? -1 : 1, hp: 100, hpShow: 100, en: 0, act: 'idle', at: 0, atkId: 0, hitDone: false, q: '',
        stun: 0, ko: false, flash: 0, combo: 0, lastHit: 0, in: { l: false, r: false, up: false, blk: false }, wins: 0,
        out: OUTFIT[h % OUTFIT.length], skin: SKIN[(h >> 4) % SKIN.length], glove: side ? '#2563eb' : '#dc2626', pose: null, walkPh: 0, img: img(ch.img), proj: [], pid: 0 };
}
const onGround = f => f.y >= FLOOR - .5;
function startAct(f, a) {
    f.act = a; f.at = 0; f.atkId++; f.hitDone = false; f.q = '';
    if(!MV[a].air) f.vx = (a === 'p3' ? 120 : a === 'k' ? 40 : 70) * f.face;
    if(a === 'sp') { f.en = 0; R.superT = .45; R.superBy = f; txt(R, f.x, FLOOR - 250, f.out[0] === '#f97316' || f.side === 0 ? 'SIRENA!' : 'SCARICA!', '#ffd23f', 30); beep(220, .5, 'sawtooth', .07, 880); vib(30); }
    else beep(a === 'k' || a === 'jk' ? 300 : 420, .06, 'triangle', .05, a === 'k' ? 120 : 200);
}
function press(f, k) {
    if(!R || R.ph !== 'fight' || f.ko || f.stun > 0) return;
    if(R.net && f !== R.me) return;
    if(k === 'j') { if(onGround(f) && !ATK(f.act) && f.act !== 'block') { f.vy = -JUMP * Math.sqrt(SC); f.act = 'jump'; beep(600, .05, 'square', .03, 900); } return; }
    if(ATK(f.act)) { if(k === 'p' && (f.act === 'p1' || f.act === 'p2') && f.at > MV[f.act].st) f.q = 'p'; return; }
    if(!onGround(f)) { if(k === 'p' || k === 'k') startAct(f, 'jk'); return; }
    if(k === 'p') startAct(f, 'p1'); else if(k === 'k') startAct(f, 'k'); else if(k === 's') { if(f.en >= 100) startAct(f, 'sp'); else { txt(R, f.x, FLOOR - 250, 'SUPER NON CARICA', '#94a3b8', 14); beep(150, .1, 'square', .04); } }
}
function foeOf(f) { return f === R.f[0] ? R.f[1] : R.f[0]; }
function stepFighter(f, dt) {
    const o = foeOf(f), ms = dt * 1000;
    f.flash = Math.max(0, f.flash - dt);
    if(f.ko) { f.act = 'ko'; }
    else if(f.stun > 0) { f.stun -= dt; f.act = 'hit'; if(f.stun <= 0) f.act = 'idle'; }
    else if(ATK(f.act)) {
        const mv = MV[f.act]; f.at += ms;
        if(f.act === 'sp' && !f.spDone && f.at >= mv.st) { f.spDone = true; spawnProj(f); }
        if(!mv.air && onGround(f)) f.vx *= Math.pow(.0005, dt);
        if(f.at >= mv.st && f.at < mv.st + mv.ac && !f.hitDone && mv.ac) {
            if(!R.net || f === R.foe && R.remoteCheck) { if(reach(f, o, mv)) { f.hitDone = true; hit(o, f, mv); } }
        }
        if(f.at >= mv.st + mv.ac + mv.rc || (mv.air && onGround(f) && f.at > mv.st)) {
            const nx = f.q === 'p' && mv.nx; f.spDone = false;
            if(nx) startAct(f, nx); else f.act = onGround(f) ? 'idle' : 'jump';
        }
    } else if(!R.net || f === R.me) {
        const I = f.in;
        if(I.blk && onGround(f)) { f.act = 'block'; f.vx = 0; }
        else if(onGround(f)) {
            const d = (I.r ? 1 : 0) - (I.l ? 1 : 0);
            f.vx = d * WALK * (d === f.face ? 1 : .8); f.act = d ? 'walk' : 'idle';
        } else f.act = 'jump';
    }
    if(!ATK(f.act) && !f.ko && f.stun <= 0) f.face = o.x >= f.x ? 1 : -1;
    // fisica
    f.x += f.vx * dt; f.vy += GRAV * dt; f.y += f.vy * dt;
    if(f.y >= FLOOR) { if(f.vy > 600 && f.ko) { shake(6, .2); dust(f.x, FLOOR, 10); noise(.15, .3); } f.y = FLOOR; f.vy = 0; if(f.stun > 0 || f.ko) f.vx *= Math.pow(.02, dt); }
    // i corpi non si compenetrano: chi è troppo vicino viene spinto indietro (ognuno sposta solo sé stesso)
    if(!f.ko && !o.ko && onGround(f) && onGround(o)) { const md = 74 * SC, dd = o.x - f.x; if(Math.abs(dd) < md) f.x -= (dd >= 0 ? 1 : -1) * (md - Math.abs(dd)) / 2; }
    f.x = Math.max(40, Math.min(W - 40, f.x));
    if(f.act === 'walk') f.walkPh += dt * 11;
    f.hpShow += (f.hp - f.hpShow) * Math.min(1, dt * (f.hpShow > f.hp ? 2.2 : 10));
}
function reach(a, d, mv) {
    const dx = (d.x - a.x) * a.face, dy = Math.abs(d.y - a.y);
    return dx > -10 && dx <= mv.rng * SC && dy < (mv.air ? 150 : 110) * SC && !d.ko;
}
function blocking(d, a) { return d.act === 'block' && onGround(d) && (a.x - d.x) * d.face > 0; }
function hit(d, a, mv, proj) {
    if(d.ko || R.ph !== 'fight') return;
    const cx = (d.x + (proj ? proj.x : a.x)) / 2, cy = (proj ? proj.y : d.y - (mv.air ? 150 : 165) * SC);
    if(blocking(d, a)) {
        const chip = Math.ceil(mv.dmg * .15);
        d.hp = Math.max(1, d.hp - chip); d.vx = a.face * mv.kb * .7; d.en = Math.min(100, d.en + 4); a.en = Math.min(100, a.en + 2);
        sparks(cx, cy, 10, ['#93c5fd', '#e0f2fe', '#fff']); ring(cx, cy, '#93c5fd', 60); txt(R, cx, cy - 40, 'PARATA!', '#93c5fd', 16);
        beep(1500, .05, 'square', .06); beep(900, .08, 'triangle', .05); R.stop = .05; vib(10);
        if(proj) boom(cx, cy, .6);
    } else {
        d.hp = Math.max(0, d.hp - mv.dmg); d.stun = mv.hs / 1000; d.act = 'hit'; d.flash = .12; d.vx = a.face * mv.kb * 1.3;
        if(mv.up) d.vy = mv.up; d.en = Math.min(100, d.en + 6); a.en = Math.min(100, a.en + 10);
        const now = performance.now(); a.combo = now - a.lastHit < 900 ? a.combo + 1 : 1; a.lastHit = now;
        sparks(cx, cy, mv.big ? 26 : 14, mv.big ? ['#fde047', '#f97316', '#fff', '#ef4444'] : ['#fff', '#fde047', '#fb923c']);
        ring(cx, cy, mv.big ? '#f97316' : '#fde047', mv.big ? 130 : 70); txt(R, cx + (Math.random() * 30 - 15), cy - 30, '-' + mv.dmg, '#fff', mv.big ? 26 : 20);
        if(a.combo >= 3) txt(R, a.x, FLOOR - 270, a.combo + ' COLPI!', '#ffd23f', 24);
        if(mv.nm) txt(R, a.x, FLOOR - 300, mv.nm, '#f97316', 22);
        if(proj || mv.big) { boom(cx, cy, proj ? 1.3 : .8); shake(proj ? 16 : 9, .35); R.flashW = proj ? .25 : .1; }
        else shake(4, .12);
        R.stop = mv.big ? .12 : .06;
        noise(mv.big ? .3 : .12, mv.big ? .5 : .3); beep(mv.big ? 90 : 160, mv.big ? .25 : .1, 'sawtooth', .1, 50); vib(mv.big ? [40, 20, 60] : 25);
        if(d.hp <= 0) { d.ko = true; d.vy = -520; d.vx = a.face * 320; d.stun = 9; }
    }
    if(R.net && d === R.me) netSend(snap(), true);   // chi viene colpito lo dice subito
}
function spawnProj(f) {
    f.pid++; const p = { id: f.pid, x: f.x + f.face * 70 * SC, y: f.y - 160 * SC, d: f.face, t: 0, kind: f.side ? 'I' : 'A' };
    (f.proj = f.proj || []).push(p); beep(500, .3, 'square', .06, 1400); shake(4, .15);
}
function stepProj(f, dt) {
    const o = foeOf(f);
    f.proj = (f.proj || []).filter(p => {
        p.x += p.d * 560 * dt; p.t += dt;
        if(Math.random() < .8) R.parts.push({ x: p.x - p.d * 20, y: p.y + (Math.random() * 30 - 15), vx: -p.d * 60, vy: (Math.random() - .5) * 60, life: .35, max: .35, ty: 'dot', col: p.kind === 'A' ? (Math.floor(p.t * 12) % 2 ? '#ef4444' : '#3b82f6') : '#a5f3fc', sz: 6 });
        // scontro tra due super
        const q = (o.proj || []).find(q => Math.abs(q.x - p.x) < 40);
        if(q) { q.dead = p.dead = true; boom((p.x + q.x) / 2, p.y, 1.5); shake(14, .3); noise(.4, .5); return false; }
        if(p.dead) return false;
        // colpisce? (online decide chi viene colpito)
        if((!R.net || o === R.me) && !o.ko && Math.abs(p.x - o.x) < 42 * SC && o.y > FLOOR - 140 * SC) { p.dead = true; (R.hitP = R.hitP || []).push(f.side + ':' + p.id); hit(o, f, MV.sp, p); return false; }
        return p.x > -60 && p.x < W + 60;
    });
}

// ═══════════════════════════════════════════════════════════════════════════
// EFFETTI
// ═══════════════════════════════════════════════════════════════════════════
function sparks(x, y, n, cols) { for(let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 180 + Math.random() * 420; R.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, life: .25 + Math.random() * .3, max: .5, ty: 'spark', col: cols[i % cols.length], sz: 2 + Math.random() * 3 }); } }
function ring(x, y, col, r) { R.parts.push({ x, y, life: .3, max: .3, ty: 'ring', col, sz: r }); }
function dust(x, y, n) { for(let i = 0; i < n; i++) R.parts.push({ x: x + (Math.random() - .5) * 60, y, vx: (Math.random() - .5) * 160, vy: -Math.random() * 80, life: .6, max: .6, ty: 'smoke', col: '200,200,200', sz: 10 + Math.random() * 10 }); }
function boom(x, y, k) {
    ring(x, y, '#fff', 90 * k); ring(x, y, '#f97316', 160 * k);
    sparks(x, y, Math.round(24 * k), ['#fde047', '#f97316', '#ef4444', '#fff']);
    for(let i = 0; i < 10 * k; i++) R.parts.push({ x: x + (Math.random() - .5) * 40, y: y + (Math.random() - .5) * 40, vx: (Math.random() - .5) * 140, vy: -40 - Math.random() * 120, life: .9, max: .9, ty: 'smoke', col: i % 2 ? '60,60,60' : '120,120,120', sz: 18 * k + Math.random() * 14 });
    R.parts.push({ x, y, life: .22, max: .22, ty: 'fire', sz: 70 * k });
    arenaHit(x, y, k);
}
function txt(r, x, y, t, col, sz) { x = Math.max(t.length * sz * .45 + 6, Math.min(W - t.length * sz * .45 - 6, x)); r.parts.push({ x, y, vx: 0, vy: -50, life: 1, max: 1, ty: 'txt', t, col, sz }); }
function shake(a, t) { R.shA = Math.max(R.shA, a); R.shT = Math.max(R.shT, t); }

// ═══════════════════════════════════════════════════════════════════════════
// DISEGNO
// ═══════════════════════════════════════════════════════════════════════════
const P = {   // pose: inclinazione, abbassamento, braccio davanti [spalla, gomito], dietro, gamba davanti [anca, ginocchio], dietro
    idle:  { lean: .06, cr: 4, aF: [.9, 1.9], aB: [.55, 2.1], lF: [.28, -.2], lB: [-.28, -.12] },
    block: { lean: -.06, cr: 14, aF: [1.25, 2.5], aB: [1.05, 2.6], lF: [.35, -.45], lB: [-.3, -.35] },
    jump:  { lean: .1, cr: 0, aF: [1.1, 1.6], aB: [.4, 1.9], lF: [.9, -1.6], lB: [.3, -1.4] },
    hit:   { lean: -.4, cr: 6, aF: [-.4, .7], aB: [-.7, .5], lF: [.35, -.3], lB: [-.35, -.2] },
    ko:    { lean: -.2, cr: 0, aF: [2.6, .3], aB: [-2.2, .3], lF: [.3, -.1], lB: [-.2, -.1] },
    win:   { lean: -.05, cr: 0, aF: [3.0, .25], aB: [.5, 2.0], lF: [.25, -.1], lB: [-.25, -.1] },
    p1:    { lean: .14, cr: 4, aF: [1.6, .05], aB: [.6, 2.2], lF: [.38, -.2], lB: [-.32, -.1] },
    p2:    { lean: .2, cr: 4, aF: [.8, 1.9], aB: [1.6, .05], lF: [.38, -.2], lB: [-.4, -.1] },
    p3:    { lean: -.08, cr: 0, aF: [2.8, .35], aB: [.5, 2.1], lF: [.2, -.05], lB: [-.4, -.3] },
    k:     { lean: -.38, cr: 0, aF: [.3, 1.6], aB: [-.6, 1.2], lF: [1.65, -.05], lB: [-.15, -.05] },
    jk:    { lean: -.25, cr: 0, aF: [.5, 1.6], aB: [-.4, 1.2], lF: [1.4, -.1], lB: [.5, -1.7] },
    sp:    { lean: .15, cr: 8, aF: [1.55, 0], aB: [1.45, .08], lF: [.5, -.4], lB: [-.45, -.1] },
    wind:  { lean: -.1, cr: 10, aF: [.2, 2.4], aB: [.1, 2.4], lF: [.4, -.5], lB: [-.4, -.3] }
};
function targetPose(f) {
    let k = f.act;
    if(R.ph === 'over' && !f.ko && f.wins >= WIN_ROUNDS) k = 'win';
    if(k === 'walk') { const s = Math.sin(f.walkPh); return Object.assign({}, P.idle, { lF: [.28 + s * .45, -.25 - Math.max(0, s) * .5], lB: [-.28 - s * .45, -.25 - Math.max(0, -s) * .5], cr: 4 + Math.abs(s) * 3 }); }
    if(ATK(k)) { const mv = MV[k]; if(f.at < mv.st * .6 && k !== 'p1' && k !== 'p2') return k === 'k' || k === 'jk' ? P[k === 'jk' ? 'jump' : 'idle'] : P.wind; return P[k]; }
    if(k === 'idle') { const b = Math.sin(performance.now() / 260 + f.side) * .06; return Object.assign({}, P.idle, { cr: 4 + b * 30, aF: [.9 + b, 1.9], aB: [.55 - b, 2.1] }); }
    return P[k] || P.idle;
}
function lerpPose(c, t, k) {
    if(!c) return JSON.parse(JSON.stringify(t));
    c.lean += (t.lean - c.lean) * k; c.cr += (t.cr - c.cr) * k;
    ['aF', 'aB', 'lF', 'lB'].forEach(j => { c[j][0] += (t[j][0] - c[j][0]) * k; c[j][1] += (t[j][1] - c[j][1]) * k; });
    return c;
}
function limb(ctx, x, y, a1, a2, L1, L2, w1, w2, c1, c2) {
    const x1 = x + Math.sin(a1) * L1, y1 = y + Math.cos(a1) * L1, b = a1 + a2, x2 = x1 + Math.sin(b) * L2, y2 = y1 + Math.cos(b) * L2;
    ctx.strokeStyle = c1; ctx.lineWidth = w1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = c2; ctx.lineWidth = w2; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    return [x2, y2, b];
}
function shade(hex, k) { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255, m = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${m(r)},${m(g)},${m(b)})`; }
function drawFighter(ctx, f, dt) {
    if(BODY[f.ch.id]) return drawBody(ctx, f, dt, BODY[f.ch.id]);
    f.pose = lerpPose(f.pose, targetPose(f), Math.min(1, dt * (ATK(f.act) ? 32 : 16)));
    const p = f.pose, wf = f.flash > 0, C = c => wf ? '#ffffff' : c;
    // ombra
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(f.x, FLOOR + 4, 46 - Math.min(30, (FLOOR - f.y) / 6), 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(f.x, f.y);
    if(f.ko && onGround(f)) { ctx.rotate(-f.face * 1.45); ctx.translate(0, 20); }
    else if(f.ko) ctx.rotate(-f.face * Math.min(1.45, (FLOOR - f.y) / 60 + .5));
    ctx.scale(f.face * SC, SC); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const hipY = -104 + p.cr, sh = [Math.sin(p.lean) * 80, hipY - Math.cos(p.lean) * 80];
    const pants = C(f.out[1]), pantsB = C(shade(f.out[1], .7)), shirt = C(f.out[0]), shirtB = C(shade(f.out[0], .7)), skin = C(f.skin), skinB = C(shade(f.skin, .8));
    // gamba dietro, braccio dietro
    let e = limb(ctx, -6, hipY, p.lB[0], p.lB[1], 54, 52, 21, 18, pantsB, pantsB); shoe(ctx, e, C('#111'));
    e = limb(ctx, sh[0] - 6, sh[1] + 6, p.aB[0], p.aB[1], 40, 38, 15, 12, shirtB, skinB); glove(ctx, e, C(shade(f.glove, .75)));
    // busto
    ctx.save(); ctx.translate(0, hipY); ctx.rotate(p.lean);
    ctx.fillStyle = shirt; rr(ctx, -25, -86, 50, 92, 16); ctx.fill();
    if(f.out[2] && !wf) { ctx.fillStyle = f.out[2]; ctx.fillRect(-25, -40, 50, 6); ctx.fillRect(-25, -26, 50, 6); }
    if(!wf) { ctx.save(); ctx.scale(f.face, 1); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = '900 13px Arial'; ctx.textAlign = 'center'; ctx.fillText('118', 4 * f.face, -54); ctx.restore(); }
    ctx.fillStyle = pants; rr(ctx, -24, -6, 48, 16, 6); ctx.fill();
    ctx.restore();
    // gamba davanti
    e = limb(ctx, 6, hipY, p.lF[0], p.lF[1], 54, 52, 22, 19, pants, pants); shoe(ctx, e, C('#1f2937'));
    // testa = la foto
    const hx = sh[0] + Math.sin(p.lean) * 40, hy = sh[1] - Math.cos(p.lean) * 40;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(p.lean * .6);
    ctx.fillStyle = skin; ctx.fillRect(-8, 14, 16, 22);
    const I = f.img;
    if(I && I.complete && I.naturalWidth) {
        if(/svg/.test(I.src)) { ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 37, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(I, -37, -37, 74, 74); ctx.restore(); }
        else ctx.drawImage(I, -42, -46, 84, 84);
        if(wf) { ctx.globalAlpha = .6; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, -4, 34, 40, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
    } else { ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill(); }
    if(f.ko && !wf) { ctx.font = '22px Arial'; ctx.textAlign = 'center'; const t = performance.now() / 300; for(let i = 0; i < 3; i++) ctx.fillText('⭐', Math.cos(t + i * 2.1) * 40, -46 + Math.sin(t + i * 2.1) * 10); }
    ctx.restore();
    // braccio davanti
    e = limb(ctx, sh[0] + 6, sh[1] + 6, p.aF[0], p.aF[1], 40, 38, 16, 13, shirt, skin); glove(ctx, e, C(f.glove));
    ctx.restore();
    if(f.act === 'sp' && f.at < MV.sp.st) { ctx.save(); ctx.globalAlpha = .5 + .5 * Math.sin(performance.now() / 40); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(f.x + f.face * 60 * SC, f.y - 160 * SC, 18 + f.at / 12, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
}
// Corpo vero (immagine): le mosse sono spinte, inclinazioni e schiacciamenti dell'immagine intera,
// con scie del colore della squadra, lampo bianco quando si viene colpiti e il colpo che "parte" dal pugno o dal piede.
function bodyTarget(f) {
    const t = performance.now() / 1000, k = f.act;
    const T = { rot: 0, dx: 0, dy: 0, sx: 1, sy: 1 };
    if(R.ph === 'over' && !f.ko && f.wins >= WIN_ROUNDS) { T.dy = -Math.abs(Math.sin(t * 6)) * 16; T.sy = 1.02; return T; }
    if(k === 'idle') { T.sy = 1 + Math.sin(t * 4 + f.side) * .015; T.sx = 1 - Math.sin(t * 4 + f.side) * .01; T.rot = .02; }
    else if(k === 'walk') { T.dy = -Math.abs(Math.sin(f.walkPh)) * 7; T.rot = Math.sin(f.walkPh) * .035; }
    else if(k === 'block') { T.sy = .93; T.sx = 1.03; T.rot = -.06; T.dx = -6; }
    else if(k === 'jump') { T.sy = .9; T.sx = .96; T.rot = .12; }
    else if(k === 'hit') { T.rot = -.2; T.dx = -14; T.sy = .97; }
    else if(ATK(k)) {
        const mv = MV[k], wind = f.at < mv.st, act = f.at >= mv.st && f.at < mv.st + mv.ac + 60;
        if(k === 'p1' || k === 'p2') { if(wind) { T.rot = -.03; T.dx = -4; } else if(act) { T.rot = .1; T.dx = 26; T.sx = 1.04; } else { T.rot = .04; T.dx = 10; } }
        else if(k === 'p3') { if(wind) { T.rot = -.1; T.sy = .9; T.dx = -6; } else if(act) { T.rot = -.05; T.dy = -26; T.sy = 1.1; T.sx = .95; T.dx = 18; } else { T.dy = -8; } }
        else if(k === 'k') { if(wind) { T.rot = -.08; T.dx = -8; } else if(act) { T.rot = -.22; T.dx = 30; T.sx = 1.05; } else { T.rot = -.08; T.dx = 8; } }
        else if(k === 'jk') { T.rot = wind ? .1 : -.3; T.dx = wind ? 0 : 22; T.sy = .92; }
        else if(k === 'sp') { if(wind) { T.rot = -.12; T.dx = -10; T.sy = .94 + Math.sin(t * 30) * .02; } else { T.rot = .12; T.dx = 24; T.sx = 1.06; } }
    }
    return T;
}
function drawBody(ctx, f, dt, B) {
    const T = bodyTarget(f), q = Math.min(1, dt * (ATK(f.act) ? 30 : 14));
    const b = f.bp = f.bp || Object.assign({}, T);
    for(const k in T) b[k] += (T[k] - b[k]) * q;
    const im = B.im, hh = 238 * SC, ww = hh * im.naturalWidth / im.naturalHeight, fc = f.face, team = f.side ? '#3b82f6' : '#ef4444';
    // ombra + anello della squadra ai piedi (il corpo non ha i guantoni colorati)
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(f.x, FLOOR + 4, 62 * SC - Math.min(40, (FLOOR - f.y) / 6), 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = team; ctx.globalAlpha = .7; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(f.x, FLOOR + 4, 56 * SC, 9, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    const place = (dx, al, src) => {
        ctx.save();
        if(f.ko && onGround(f)) { ctx.translate(f.x, f.y - ww * .28); ctx.rotate(-fc * 1.5); }
        else if(f.ko) { ctx.translate(f.x, f.y); ctx.rotate(-fc * Math.min(1.5, (FLOOR - f.y) / 60 + .5)); }
        else { ctx.translate(f.x + (b.dx + dx) * fc * SC, f.y + b.dy * SC); ctx.rotate(b.rot * fc); }
        ctx.scale(-fc * b.sx, b.sy);   // le immagini guardano a sinistra: si specchiano per guardare a destra
        ctx.globalAlpha = al; ctx.drawImage(src, -ww / 2, -hh, ww, hh); ctx.restore();
    };
    // scia del colpo
    if(ATK(f.act) && f.at >= MV[f.act].st * .7) { place(-22, .22, f.side ? B.blue : B.red); place(-11, .32, f.side ? B.blue : B.red); }
    if(f.act === 'sp') { ctx.save(); ctx.globalAlpha = .35 + .25 * Math.sin(performance.now() / 50); ctx.shadowColor = '#c084fc'; ctx.shadowBlur = 30; place(0, .5, f.side ? B.blue : B.red); ctx.restore(); }
    place(0, 1, im);
    if(f.flash > 0) place(0, Math.min(.85, f.flash * 8), B.wh);
    if(f.act === 'block') {   // scudo blu davanti
        ctx.save(); ctx.globalAlpha = .45 + .2 * Math.sin(performance.now() / 70); ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 6; ctx.shadowColor = '#3b82f6'; ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.ellipse(f.x + fc * 52 * SC, f.y - 120 * SC, 22 * SC, 92 * SC, 0, -Math.PI / 2, Math.PI / 2, fc < 0); ctx.stroke(); ctx.restore();
    }
    if(ATK(f.act) && f.act !== 'sp') {   // il colpo che parte: lampo al pugno / al piede
        const mv = MV[f.act], u = (f.at - mv.st) / Math.max(1, mv.ac);
        if(u >= 0 && u <= 1.2) {
            const low = f.act === 'k', hy = f.y + (low ? -96 : f.act === 'p3' ? -205 : f.act === 'jk' ? -110 : -168) * SC, hx = f.x + fc * (mv.rng * .9) * SC;
            ctx.save(); ctx.globalAlpha = 1 - Math.min(1, u) * .7;
            const g = ctx.createLinearGradient(hx - fc * 70 * SC, hy, hx, hy); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, f.side ? '#bfdbfe' : '#fecaca');
            ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(hx - fc * 80 * SC, hy - 4); ctx.lineTo(hx, hy - 14 * SC); ctx.lineTo(hx + fc * 8, hy); ctx.lineTo(hx, hy + 14 * SC); ctx.lineTo(hx - fc * 80 * SC, hy + 4); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx, hy, 9 * SC * (1.2 - Math.min(1, u) * .5), 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
    }
    if(f.ko) { ctx.font = '22px Arial'; ctx.textAlign = 'center'; const t = performance.now() / 300, sy = f.y - (onGround(f) ? 70 : 230) * SC; for(let i = 0; i < 3; i++) ctx.fillText('⭐', f.x + Math.cos(t + i * 2.1) * 40, sy + Math.sin(t + i * 2.1) * 10); }
    if(f.act === 'sp' && f.at < MV.sp.st) { ctx.save(); ctx.globalAlpha = .5 + .5 * Math.sin(performance.now() / 40); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(f.x + fc * 60 * SC, f.y - 160 * SC, 18 + f.at / 12, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
}
function shoe(ctx, e, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(e[0] + 8 * Math.cos(e[2]), e[1] - 2, 15, 8, -e[2] + Math.PI / 2 - Math.PI / 2, 0, Math.PI * 2); ctx.fill(); }
function glove(ctx, e, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(e[0], e[1], 12, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(e[0] - 3, e[1] - 4, 4, 0, Math.PI * 2); ctx.fill(); }
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function drawProj(ctx, f) {
    (f.proj || []).forEach(p => {
        const t = performance.now() / 60;
        ctx.save(); ctx.translate(p.x, p.y);
        if(p.kind === 'A') {   // sirena: anelli rossi e blu
            for(let i = 0; i < 3; i++) { ctx.strokeStyle = (Math.floor(t) + i) % 2 ? '#ef4444' : '#3b82f6'; ctx.lineWidth = 6 - i * 1.5; ctx.beginPath(); ctx.ellipse(-p.d * i * 14, 0, 14 + i * 9, 26 + i * 12, 0, -1.2, 1.2); ctx.stroke(); }
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
        } else {   // scarica: palla elettrica
            const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 30); g.addColorStop(0, '#fff'); g.addColorStop(.4, '#67e8f9'); g.addColorStop(1, 'rgba(34,211,238,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#ecfeff'; ctx.lineWidth = 2; ctx.beginPath();
            for(let i = 0; i < 4; i++) { const a = Math.random() * 6.3; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 18 + Math.random() * 8, Math.sin(a) * 18); ctx.lineTo(Math.cos(a) * 32, Math.sin(a) * 32); }
            ctx.stroke();
        }
        ctx.restore();
    });
}
function drawParts(ctx, dt) {
    R.parts = R.parts.filter(q => {
        q.life -= dt; if(q.life <= 0) return false;
        const k = q.life / q.max;
        if(q.vx !== undefined) { q.x += q.vx * dt; q.y += q.vy * dt; if(q.ty === 'spark') q.vy += 900 * dt; }
        ctx.save();
        if(q.ty === 'spark') { ctx.strokeStyle = q.col; ctx.globalAlpha = k; ctx.lineWidth = q.sz; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * .03, q.y - q.vy * .03); ctx.stroke(); }
        else if(q.ty === 'dot') { ctx.fillStyle = q.col; ctx.globalAlpha = k; ctx.beginPath(); ctx.arc(q.x, q.y, q.sz * k + 1, 0, Math.PI * 2); ctx.fill(); }
        else if(q.ty === 'ring') { ctx.strokeStyle = q.col; ctx.globalAlpha = k; ctx.lineWidth = 6 * k + 1; ctx.beginPath(); ctx.arc(q.x, q.y, q.sz * (1 - k) + 8, 0, Math.PI * 2); ctx.stroke(); }
        else if(q.ty === 'smoke') { ctx.fillStyle = `rgba(${q.col},${.45 * k})`; ctx.beginPath(); ctx.arc(q.x, q.y, q.sz * (1.8 - k), 0, Math.PI * 2); ctx.fill(); }
        else if(q.ty === 'fire') { const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.sz * (1.4 - k * .4)); g.addColorStop(0, `rgba(255,255,220,${k})`); g.addColorStop(.35, `rgba(253,224,71,${k})`); g.addColorStop(.7, `rgba(249,115,22,${k * .8})`); g.addColorStop(1, 'rgba(220,38,38,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, q.sz * (1.4 - k * .4), 0, Math.PI * 2); ctx.fill(); }
        else if(q.ty === 'txt') { ctx.globalAlpha = Math.min(1, k * 2); ctx.font = `${q.sz}px "Press Start 2P", monospace`; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = '#000'; ctx.strokeText(q.t, q.x, q.y); ctx.fillStyle = q.col; ctx.fillText(q.t, q.x, q.y); }
        ctx.restore(); return true;
    });
}
function bar(ctx, x, y, w, h, v, show, col, rev) {
    ctx.fillStyle = '#000'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4); ctx.fillStyle = '#3f0d12'; ctx.fillRect(x, y, w, h);
    const a = w * Math.max(0, show) / 100, b = w * Math.max(0, v) / 100;
    ctx.fillStyle = '#fff7ae'; ctx.fillRect(rev ? x + w - a : x, y, a, h);
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, col[0]); g.addColorStop(1, col[1]); ctx.fillStyle = g; ctx.fillRect(rev ? x + w - b : x, y, b, h);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(rev ? x + w - b : x, y, b, 3);
}
function drawHud(ctx) {
    const [a, b] = R.f, px = '"Press Start 2P", monospace';
    const hpc = v => v > 50 ? ['#fde047', '#eab308'] : v > 25 ? ['#fb923c', '#ea580c'] : ['#f87171', '#dc2626'];
    bar(ctx, 64, 14, 220, 18, a.hp, a.hpShow, hpc(a.hp), true); bar(ctx, 356, 14, 220, 18, b.hp, b.hpShow, hpc(b.hp), false);
    [a, b].forEach((f, i) => {
        const x = i ? 588 : 8; ctx.fillStyle = '#000'; ctx.fillRect(x - 2, 6, 48, 48); ctx.fillStyle = i ? '#1d4ed8' : '#b91c1c'; ctx.fillRect(x, 8, 44, 44);
        if(f.img.complete && f.img.naturalWidth) ctx.drawImage(f.img, x - 2, 6, 48, 48);
        ctx.font = `10px ${px}`; ctx.textAlign = i ? 'right' : 'left'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
        const nm = f.ch.nick.slice(0, 12); ctx.strokeText(nm, i ? 576 : 64, 48); ctx.fillText(nm, i ? 576 : 64, 48);
        for(let w = 0; w < WIN_ROUNDS; w++) { const cx = i ? 356 + 230 - 10 - w * 16 - 200 : 284 - 10 - w * 16 + 0; ctx.fillStyle = w < f.wins ? '#ffd23f' : '#1f2937'; ctx.beginPath(); ctx.arc(i ? 366 + w * 16 : 274 - w * 16, 44, 5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke(); }
        // super
        const ex = i ? 356 : 154, full = f.en >= 100;
        const ey = H - 24; ctx.fillStyle = '#000'; ctx.fillRect(ex - 2, ey - 2, 134, 14); ctx.fillStyle = full ? (Math.floor(performance.now() / 120) % 2 ? '#a855f7' : '#f0abfc') : '#7c3aed';
        ctx.fillRect(i ? ex : ex + 130 - 130 * Math.min(100, f.en) / 100, ey, 130 * Math.min(100, f.en) / 100, 10);
        ctx.font = `8px ${px}`; ctx.textAlign = i ? 'left' : 'right'; ctx.fillStyle = full ? '#f0abfc' : '#c4b5fd'; ctx.fillText(full ? 'SUPER!' : 'SUPER', i ? ex + 138 : ex - 6, ey + 9);
    });
    ctx.fillStyle = '#000'; ctx.fillRect(296, 6, 48, 40); ctx.fillStyle = '#111827'; ctx.fillRect(298, 8, 44, 36);
    ctx.font = `18px ${px}`; ctx.textAlign = 'center'; ctx.fillStyle = R.time <= 10 ? '#f87171' : '#ffd23f'; ctx.fillText(String(Math.max(0, Math.ceil(R.time))).padStart(2, '0'), 320, 36);
    if(R.big) {   // scritte grandi: ROUND, VIA!, K.O.
        const k = Math.min(1, (performance.now() - R.big.at) / 220), s = 1 + (1 - k) * 2;
        ctx.save(); ctx.translate(320, H * .44); ctx.font = `${R.big.sz || 40}px ${px}`; const fitK = Math.min(1, 600 / Math.max(1, ctx.measureText(R.big.t).width)); ctx.scale(s * fitK, s * fitK); ctx.globalAlpha = k; ctx.textAlign = 'center';
        ctx.lineWidth = 10; ctx.strokeStyle = '#000'; ctx.strokeText(R.big.t, 0, 0); ctx.fillStyle = R.big.col || '#ffd23f'; ctx.fillText(R.big.t, 0, 0);
        if(R.big.sub) { ctx.font = `12px ${px}`; ctx.lineWidth = 5; ctx.strokeText(R.big.sub, 0, 34); ctx.fillStyle = '#fff'; ctx.fillText(R.big.sub, 0, 34); }
        ctx.restore();
    }
    if(R.netTxt) { ctx.font = `8px ${px}`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText(R.netTxt, 320, 84); }
}
// ═══════════════════════════════════════════════════════════════════════════
// L'ARENA CHE SI DISTRUGGE (richiesta di Mat 14/12): più colpi = più danni al garage.
// Il livello (0…1) viene dai punti vita persi da tutti e due in tutti i round, quindi online è uguale sui due telefoni.
// Crepe che si allargano, buchi nel muro, calcinacci che cadono e restano a terra, luci che saltano, fuoco e fumo.
// ═══════════════════════════════════════════════════════════════════════════
function crackPath(x, y, ang, len, out, d) {
    const pts = [[x, y]]; let a = ang;
    for(let i = 0; i < 6; i++) { a += (Math.random() - .5) * .9; x += Math.cos(a) * len / 6; y += Math.sin(a) * len / 6; pts.push([x, y]); if(d < 2 && Math.random() < .3) crackPath(x, y, a + (Math.random() < .5 ? -1 : 1) * (.6 + Math.random() * .6), len * .5, out, d + 1); }
    out.push({ pts, w: 2.6 - d * .7 });
}
function mkArena() {
    const A = { cracks: [], marks: [], rubble: [], deb: [], fires: [], stage: 0, beam: 0, dark: 0 };
    for(let i = 0; i < 16; i++) {   // crepe nei muri, ognuna compare a una soglia diversa
        const segs = [], fl = i % 4 === 3;
        const x = 30 + Math.random() * (W - 60), y = fl ? FLOOR + 6 : 40 + Math.random() * (FLOOR - 170);
        crackPath(x, y, fl ? (Math.random() < .5 ? 0 : Math.PI) + (Math.random() - .5) * .3 : Math.random() * Math.PI * 2, fl ? 140 : 90 + Math.random() * 90, segs, 0);
        A.cracks.push({ th: .04 + i / 16 * .9, segs, g: 0, fl });
    }
    for(let i = 0; i < 3; i++) A.fires.push({ x: 60 + Math.random() * (W - 120), on: .55 + i * .14 });
    return A;
}
function arenaLevel() {
    if(!R || !R.arena) return 0;
    const [a, b] = R.f;
    return Math.min(1, ((R.dmgBase || 0) + 200 - a.hp - b.hp) / 260 + (R.round - 1) * .08);
}
function hole(A, x, y, r) {   // buco nel muro: bordo frastagliato, mattoni sotto
    const n = 11, pts = []; for(let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, k = r * (.6 + Math.random() * .5); pts.push([x + Math.cos(a) * k, y + Math.sin(a) * k * .8]); }
    A.marks.push({ ty: 'hole', pts, x, y, r }); if(A.marks.length > 14) A.marks.shift();
}
function debris(A, x, n, big) {   // calcinacci dal soffitto
    for(let i = 0; i < n; i++) A.deb.push({ x: x + (Math.random() - .5) * (big ? 260 : 80), y: -20 - Math.random() * 120, vx: (Math.random() - .5) * 60, vy: Math.random() * 120, r: (big ? 7 : 4) + Math.random() * (big ? 12 : 7), rot: Math.random() * 6, vr: (Math.random() - .5) * 8, c: ['#6b7280', '#78716c', '#57534e', '#a8a29e'][i % 4] });
}
function arenaHit(x, y, k) {   // chiamata dalle esplosioni
    const A = R && R.arena; if(!A) return;
    const L = arenaLevel();
    if(L > .12) { A.marks.push({ ty: 'scorch', x, y: Math.min(y, FLOOR - 10), r: 28 * k + Math.random() * 16 }); if(A.marks.length > 14) A.marks.shift(); }
    if(L > .3 && k >= 1 && Math.random() < L) hole(A, x + (Math.random() - .5) * 80, Math.min(FLOOR - 120, y - 30), 26 + 30 * L);
    if(L > .2 && Math.random() < .3 + L * .6) debris(A, x, Math.round(3 + L * 8), false);
}
function arenaStep(dt) {
    const A = R.arena, L = arenaLevel();
    // soglie: il garage cede
    const st = L >= .78 ? 3 : L >= .5 ? 2 : L >= .25 ? 1 : 0;
    if(st > A.stage) {
        A.stage = st; shake(18, .7); noise(.6, .6); beep(60, .6, 'sawtooth', .12, 30); vib([60, 30, 120]);
        txt(R, W / 2, 130, ['', 'IL GARAGE TREMA!', 'L’ARENA CEDE!', 'CROLLA TUTTO!'][st], '#f87171', 22);
        debris(A, W * (.2 + Math.random() * .6), 10 + st * 8, true);
        hole(A, 60 + Math.random() * (W - 120), 70 + Math.random() * (FLOOR - 260), 34 + st * 14);
        if(st === 3) A.beam = .001;
    }
    A.cracks.forEach(c => { if(L >= c.th) c.g = Math.min(1, c.g + dt * 3); });
    if(A.beam && A.beam < 1) A.beam = Math.min(1, A.beam + dt * 1.6);
    if(L > .45 && Math.random() < dt * L * 1.5) debris(A, Math.random() * W, 1 + Math.round(Math.random() * 2), false);
    A.dark = L > .4 && Math.random() < dt * 6 * (L - .3) ? .08 + Math.random() * .12 : Math.max(0, A.dark - dt);
    A.deb = A.deb.filter(d => {
        d.vy += GRAV * .7 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt;
        if(d.y >= FLOOR + 10 - d.r * .4) { if(d.r > 9) { dust(d.x, FLOOR, 2); beep(90 + Math.random() * 60, .05, 'square', .02); } A.rubble.push({ x: d.x, y: FLOOR + 12 - Math.random() * 6, r: d.r, rot: d.rot, c: d.c }); if(A.rubble.length > 50) A.rubble.shift(); return false; }
        return true;
    });
}
function drawArenaBack(ctx) {   // dietro ai lottatori
    const A = R.arena, L = arenaLevel(), t = performance.now() / 1000;
    A.marks.forEach(m => {
        if(m.ty === 'scorch') { const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r); g.addColorStop(0, 'rgba(10,8,6,.75)'); g.addColorStop(.6, 'rgba(30,20,10,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill(); }
        else {
            ctx.save(); ctx.beginPath(); m.pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
            ctx.fillStyle = '#7c2d12'; ctx.fill(); ctx.clip();
            ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 2;   // mattoni
            for(let yy = m.y - m.r; yy < m.y + m.r; yy += 10) { ctx.beginPath(); ctx.moveTo(m.x - m.r, yy); ctx.lineTo(m.x + m.r, yy); ctx.stroke(); for(let xx = m.x - m.r + ((yy / 10) % 2) * 12; xx < m.x + m.r; xx += 24) { ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + 10); ctx.stroke(); } }
            const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * .7); g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(m.x - m.r, m.y - m.r, m.r * 2, m.r * 2);
            ctx.restore();
            ctx.strokeStyle = '#d6d3d1'; ctx.lineWidth = 2; ctx.beginPath(); m.pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.stroke();
        }
    });
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    A.cracks.forEach(c => {
        if(!c.g) return;
        c.segs.forEach(sg => {
            const n = Math.max(1, Math.round((sg.pts.length - 1) * c.g));
            ctx.beginPath(); for(let i = 0; i <= n; i++) i ? ctx.lineTo(sg.pts[i][0], sg.pts[i][1]) : ctx.moveTo(sg.pts[i][0], sg.pts[i][1]);
            ctx.strokeStyle = 'rgba(230,230,230,.35)'; ctx.lineWidth = sg.w + 2.5; ctx.stroke();
            ctx.strokeStyle = 'rgba(8,6,4,.9)'; ctx.lineWidth = sg.w * (1 + L * .8); ctx.stroke();
        });
    });
    // macerie a terra
    A.rubble.forEach(d => { ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot); ctx.fillStyle = d.c; ctx.beginPath(); ctx.moveTo(-d.r, d.r * .4); ctx.lineTo(-d.r * .6, -d.r * .6); ctx.lineTo(d.r * .5, -d.r * .7); ctx.lineTo(d.r, d.r * .3); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(-d.r * .5, -d.r * .5, d.r * .6, d.r * .25); ctx.restore(); });
    // fuoco
    A.fires.forEach((fi, i) => {
        if(L < fi.on) return;
        const k = Math.min(1, (L - fi.on) * 6), y = FLOOR + 6;
        for(let j = 0; j < 5; j++) {
            const h = (34 + 26 * Math.sin(t * 9 + j * 1.7 + i)) * k, x = fi.x + (j - 2) * 9;
            const g = ctx.createLinearGradient(0, y, 0, y - h); g.addColorStop(0, 'rgba(254,240,138,.95)'); g.addColorStop(.4, 'rgba(249,115,22,.85)'); g.addColorStop(1, 'rgba(220,38,38,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.quadraticCurveTo(x - 6, y - h * .6, x + Math.sin(t * 7 + j) * 5, y - h); ctx.quadraticCurveTo(x + 6, y - h * .6, x + 9, y); ctx.fill();
        }
        const gl = ctx.createRadialGradient(fi.x, y - 20, 0, fi.x, y - 20, 120); gl.addColorStop(0, `rgba(249,115,22,${.25 * k})`); gl.addColorStop(1, 'rgba(249,115,22,0)'); ctx.fillStyle = gl; ctx.fillRect(fi.x - 120, y - 140, 240, 160);
        if(Math.random() < .3) R.parts.push({ x: fi.x + (Math.random() - .5) * 30, y: y - 40, vx: (Math.random() - .5) * 20, vy: -40 - Math.random() * 40, life: 1.4, max: 1.4, ty: 'smoke', col: '40,40,40', sz: 10 + Math.random() * 8 });
    });
}
function drawArenaFront(ctx) {   // davanti: calcinacci che cadono, trave crollata, fumo, luci che saltano
    const A = R.arena, L = arenaLevel();
    A.deb.forEach(d => { ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot); ctx.fillStyle = d.c; ctx.fillRect(-d.r / 2, -d.r / 2, d.r, d.r * .8); ctx.restore(); });
    if(A.beam) {   // trave del soffitto che si stacca da un lato
        const k = A.beam, ang = .32 * (1 - Math.pow(1 - k, 3));
        ctx.save(); ctx.translate(W - 10, 6); ctx.rotate(ang); ctx.fillStyle = '#44403c'; ctx.fillRect(-W * .62, 0, W * .62, 18); ctx.fillStyle = '#292524'; ctx.fillRect(-W * .62, 14, W * .62, 4);
        for(let x = -W * .6; x < 0; x += 34) { ctx.fillStyle = '#1c1917'; ctx.beginPath(); ctx.arc(x, 9, 3, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
        if(k < 1 && Math.random() < .5) debris(A, W * .5 + Math.random() * W * .3, 1, false);
        if(Math.random() < .05) sparks(W * .4 + Math.random() * W * .2, 40 + Math.random() * 60, 6, ['#fde047', '#fff']);   // fili elettrici
    }
    if(L > .15) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(60,55,50,${L * .45})`); g.addColorStop(.6, `rgba(60,55,50,${L * .12})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if(A.dark > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(.6, A.dark * 4)})`; ctx.fillRect(0, 0, W, H); }
}
function draw(dt) {
    const cv = $r('rxCv'), ctx = cv.getContext('2d');
    ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    ctx.save();
    if(R.shT > 0) ctx.translate((Math.random() - .5) * R.shA, (Math.random() - .5) * R.shA);
    if(BG.complete && BG.naturalWidth) { const k = Math.max((W + 20) / BG.naturalWidth, (H + 20) / BG.naturalHeight), bw = BG.naturalWidth * k, bh = BG.naturalHeight * k; ctx.drawImage(BG, (W - bw) / 2, H + 10 - bh, bw, bh); } else { ctx.fillStyle = '#334155'; ctx.fillRect(0, 0, W, H); }
    // luci del garage che lampeggiano piano
    const L = .12 + .06 * Math.sin(performance.now() / 700);
    ctx.fillStyle = `rgba(56,189,248,${L * .6})`; ctx.fillRect(0, 0, W, 90);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, 0, W, H);
    if(R.arena) { arenaStep(dt); drawArenaBack(ctx); }
    if(R.superT > 0) { ctx.fillStyle = `rgba(10,0,30,${Math.min(.75, R.superT * 2)})`; ctx.fillRect(0, 0, W, H); }
    const order = R.f.slice().sort((a, b) => (a.act === 'hit' || a.ko ? -1 : 0) - (b.act === 'hit' || b.ko ? -1 : 0));
    order.forEach(f => drawFighter(ctx, f, dt));
    R.f.forEach(f => drawProj(ctx, f));
    drawParts(ctx, dt);
    if(R.arena) drawArenaFront(ctx);
    ctx.restore();
    if(R.flashW > 0) { ctx.fillStyle = `rgba(255,255,255,${R.flashW * 3})`; ctx.fillRect(0, 0, W, H); }
    drawHud(ctx);
    const sb = $r('rxSup'); if(sb) sb.classList.toggle('full', R.me.en >= 100);
}

// ═══════════════════════════════════════════════════════════════════════════
// INCONTRO: round, tempo, computer
// ═══════════════════════════════════════════════════════════════════════════
function fit() {
    const cv = $r('rxCv'); if(!cv || !R) return;
    // in verticale il garage si allunga verso l'alto (fino a 640 × 640) per usare lo schermo; i comandi restano sotto
    const pad = 200, avail = innerHeight - pad, w = Math.min(innerWidth, avail * 4 / 3, 760), dpr = Math.min(2, devicePixelRatio || 1);
    H = Math.round(Math.max(480, Math.min(640, 640 * avail / w))); FLOOR = H - 34; SC = 1 + (H - 480) / 480 * .9;
    const h = w * H / W;
    cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    if(R) R.f.forEach(f => { if(f.y > FLOOR - 1 || f.y > FLOOR) f.y = FLOOR; });
}
function begin(opt) {
    ui(); $r('rxSel').classList.add('hide'); $r('rxPlay').classList.remove('hide'); $r('rissa').classList.remove('hide');
    const a = mkFighter(opt.c0, 0), b = mkFighter(opt.c1, 1);
    R = { f: [a, b], me: opt.meSide ? b : a, foe: opt.meSide ? a : b, cpu: opt.cpu, net: opt.net || null, parts: [], ph: 'intro', round: 1, time: ROUND_S, shA: 0, shT: 0, stop: 0,
        superT: 0, flashW: 0, slow: 1, slowT: 0, big: null, last: performance.now(), raf: 0, ai: { t: 0 }, counted: !isOver(), t0: Date.now(), timers: [], hitP: [], remoteCheck: true, dmgBase: 0 };
    if(turnoRule() === 'min') { const sh = myShiftNow(); if(sh) { R.sh = sh; R.lim = Math.max(0, turnoMin() * 60000 - turnoUsed(sh.k)); } }
    if(R.counted) ensureStarted();
    $r('home').classList.add('hide'); fit(); R.arena = mkArena();
    musicPlay('mpsFight');
    roundIntro();
    R.raf = requestAnimationFrame(loop);
}
function later(fn, ms) { const r = R; const t = setTimeout(() => { if(R === r) fn(); }, ms); R.timers.push(t); }
function bigTxt(t, col, sub, sz) { R.big = { t, col, sub, sz, at: performance.now() }; }
function roundIntro() {
    const [a, b] = R.f;
    if(R.arena && R.roundDone !== R.round) { R.roundDone = R.round; if(R.round > 1) R.dmgBase += Math.max(0, 200 - a.hp - b.hp); }   // i danni al garage restano tra un round e l'altro
    [a, b].forEach((f, i) => Object.assign(f, { x: i ? W - 170 : 170, y: FLOOR, vx: 0, vy: 0, hp: 100, hpShow: 100, act: 'idle', at: 0, stun: 0, ko: false, proj: [], q: '' }));
    R.time = ROUND_S; R.ph = 'intro';
    const last = a.wins === WIN_ROUNDS - 1 && b.wins === WIN_ROUNDS - 1;
    bigTxt(last ? 'ULTIMO ROUND' : 'ROUND ' + R.round, '#ffd23f', a.ch.nick + ' VS ' + b.ch.nick, last ? 30 : 40);
    musicStop(); gong();
    later(() => { bigTxt('VIA!', '#f97316', '', 54); beep(880, .3, 'square', .08); R.ph = 'fight'; if(SND) musicPlay('mpsFight'); later(() => { R.big = null; }, 700); }, 1700);
}
function roundEnd(why) {
    if(R.ph !== 'fight') return;
    const [a, b] = R.f; R.ph = 'ko';
    let w = a.hp === b.hp ? null : a.hp > b.hp ? a : b;
    if(why === 'ko') { bigTxt('K.O.!', '#ef4444', '', 64); R.slow = .25; R.slowT = 1.3; jingle('over'); vib([80, 40, 160]); shake(14, .5); }
    else { bigTxt('TEMPO!', '#ffd23f', '', 48); beep(440, .5, 'square', .07); }
    if(w) w.wins++;
    if(R.net && !R.net.host) return;   // online il risultato lo decide chi ha creato la sfida
    later(() => afterRound(w), 2200);
}
function afterRound(w) {
    const [a, b] = R.f;
    if(R.net && R.net.host) netSend(snap(), true);
    if(a.wins >= WIN_ROUNDS || b.wins >= WIN_ROUNDS) return matchEnd();
    bigTxt(w ? 'VINCE ' + w.ch.nick : 'PAREGGIO', w === R.me ? '#4ade80' : '#f87171', '', 26);
    later(() => { R.round++; roundIntro(); if(R.net && R.net.host) netSend(snap(), true); }, 1500);
}
function matchEnd() {
    if(R.ph === 'over') return;
    const [a, b] = R.f, w = a.wins > b.wins ? a : b, meWon = w === R.me;
    R.ph = 'over'; R.big = null;
    if(R.net && R.net.host) netSend(snap(), true);
    bigTxt(meWon ? 'HAI VINTO!' : 'HAI PERSO', meWon ? '#4ade80' : '#f87171', 'VINCE ' + w.ch.nick, 40);
    jingle(meWon ? 'record' : 'over');
    // punti per il Derby: contro il computer round vinti + vita rimasta; online la vittoria vale di più
    const score = R.net ? (meWon ? 500 : R.me.wins * 100) : R.me.wins * 200 + (meWon ? 300 + Math.round(R.me.hp * 2) : 0);
    later(() => finish(score, meWon), 2600);
}
function finish(score, meWon) {
    const r = R, counted = r.counted && !isOver();
    saveGame(3, score, counted);
    stopLoop(); netClose();
    showSheet(`<div class="res"><h3 class="go">${meWon ? 'YOU WIN' : 'GAME OVER'}</h3>
        <div class="big" style="color:${TEAM[ME.t].color}">${fmt(score)}</div>
        <p>${counted ? (score > 0 ? `+${fmt(score)} punti agli <b>${TEAM[ME.t].up}</b>` : 'Nessun punto questa volta') : 'Sfida finita: i punti non contano'}</p>
        <div class="st"><div><b>${r.me.wins}</b>round vinti</div><div><b>${r.foe.wins}</b>round persi</div><div><b>${r.round}</b>round</div></div>
        <p class="credit" style="font-family:var(--px);font-size:.6rem;margin-top:6px">CREDIT ${String(CRED).padStart(2, '0')}</p>
        <button class="btn sec" id="rxCoin">🪙 INSERISCI GETTONE</button>
        <button class="btn" id="rxAgain" style="margin-top:8px">${r.net ? 'TORNA IN SALA' : 'RIVINCITA'}</button><button class="btn sec" id="rxMenu">MENU</button></div>`, () => close());
    $r('rxCoin').onclick = () => insertCoin();
    $r('rxAgain').onclick = () => { if(!gateOk()) return; if(!CRED) { toast('INSERISCI UN GETTONE'); return; } CRED--; credTxt(); closeSheet(); if(r.net) openSala(); else begin({ c0: r.f[0].ch, c1: r.f[1].ch, cpu: true }); };
    $r('rxMenu').onclick = () => { closeSheet(); close(); };
}
function stopLoop() {
    if(!R) return; cancelAnimationFrame(R.raf); R.timers.forEach(clearTimeout); R.timers = [];
    if(R.sh && !R.acc) { R.acc = true; turnoAdd(R.sh.k, Date.now() - R.t0); }
}
function quit(silent) {
    if(R && R.ph !== 'over' && !silent && !confirmQuit()) return;
    if(R && R.net) netSend({ bye: 1 }, true);
    stopLoop(); netClose(); R = null; close();
}
function confirmQuit() { return true; }
function close() {
    if(R && R.net && R.ph !== 'over') netSend({ bye: 1 }, true);
    stopLoop(); netClose(); salaClose(); R = null;
    const el = $r('rissa'); if(el) el.classList.add('hide');
    $r('home').classList.remove('hide'); if(SND) musicPlay('menu'); renderAll(); conShow('menu');
}
function loop(now) {
    if(!R) return;
    let dt = Math.min(.05, (now - R.last) / 1000); R.last = now;
    const raw = dt;
    R.shT -= raw; if(R.shT <= 0) R.shA = 0; R.flashW = Math.max(0, R.flashW - raw);
    if(R.slowT > 0) { R.slowT -= raw; dt *= R.slow; }
    if(R.superT > 0) { R.superT -= raw; dt = 0; }
    if(R.stop > 0) { R.stop -= raw; dt = 0; }
    if(dt > 0) {
        if(R.cpu && R.ph === 'fight') cpuThink(R.foe, raw);
        R.f.forEach(f => stepFighter(f, dt));
        // non si passano attraverso
        const [a, b] = R.f, d = b.x - a.x;
        if(Math.abs(d) < 58 * SC && Math.abs(a.y - b.y) < 150 * SC && !a.ko && !b.ko) { const push = (58 * SC - Math.abs(d)) / 2 * (d >= 0 ? 1 : -1); if(!R.net || true) { a.x -= push; b.x += push; } }
        R.f.forEach(f => stepProj(f, dt));
        if(R.ph === 'fight') {
            if(!R.net || R.net.host) { R.time -= dt; if(R.time <= 0) roundEnd('time'); }
            if(R.f.some(f => f.ko)) roundEnd('ko');
        }
        if(R.net) netTick(raw);
    }
    if(R.sh && Date.now() - R.t0 >= R.lim && R.ph !== 'over') { R.f.forEach(f => f.wins = Math.max(f.wins, 0)); bigTxt('TEMPO IN TURNO FINITO', '#f87171', '', 16); R.ph = 'over'; later(() => finish(R.me.wins * 100, false), 1500); }
    draw(raw);
    R.raf = requestAnimationFrame(loop);
}
// ── il computer ──
function cpuThink(f, dt) {
    const A = R.ai, o = R.me; A.t -= dt;
    const lvl = Math.min(2, R.round - 1 + (o.wins > f.wins ? 1 : 0)), react = [.26, .19, .13][lvl];
    if(A.t > 0) return;
    A.t = react * (.7 + Math.random() * .6);
    const dx = o.x - f.x, dist = Math.abs(dx), dir = Math.sign(dx) || 1, I = f.in;
    I.l = I.r = I.blk = false;
    if(f.stun > 0 || f.ko || ATK(f.act)) { if(ATK(f.act) && (f.act === 'p1' || f.act === 'p2') && Math.random() < .5 + lvl * .15) f.q = 'p'; return; }
    const incoming = (o.proj || []).some(p => (f.x - p.x) * p.d > 0 && Math.abs(p.x - f.x) < 260);
    if(incoming) { if(Math.random() < .45) press(f, 'j'); else I.blk = true; return; }
    const oAtk = ATK(o.act) && o.at < (MV[o.act].st + MV[o.act].ac) && dist < 150;
    if(oAtk && Math.random() < [.3, .45, .6][lvl]) { I.blk = true; A.t = .35; return; }
    if(f.en >= 100 && dist > 180 && Math.random() < .6) { press(f, 's'); return; }
    const r = Math.random();
    if(dist > 150) { if(r < .75) I[dir > 0 ? 'r' : 'l'] = true; else if(r < .85) { press(f, 'j'); I[dir > 0 ? 'r' : 'l'] = true; } }
    else if(dist > 95) { if(r < .38) press(f, 'k'); else if(r < .72) I[dir > 0 ? 'r' : 'l'] = true; else if(r < .82) { I[dir > 0 ? 'r' : 'l'] = true; press(f, 'j'); } else if(r < .9) I[dir > 0 ? 'l' : 'r'] = true; }
    else { if(r < .55) press(f, 'p'); else if(r < .72) press(f, 'k'); else if(r < .85) I.blk = true; else I[dir > 0 ? 'l' : 'r'] = true; }
}

// ═══════════════════════════════════════════════════════════════════════════
// ONLINE: la sala (chi è libero) e l'incontro a due
// ═══════════════════════════════════════════════════════════════════════════
const SALA = { un: null, hb: 0, list: {}, inv: null, wait: null };
const salaRef = () => REF.parent.doc(DOC_ID === 'sfida' ? 'sala' : DOC_ID + '_sala');
const myKey = () => pKey(ME.t, ME.n);
async function openSala() {
    ui(); $r('rissa').classList.remove('hide'); $r('rxPlay').classList.add('hide'); $r('rxSel').classList.remove('hide');
    $r('home').classList.add('hide'); SEL.step = 'sala'; renderSala('Entro nella sala…'); musicPlay('mpsSel');
    try {
        await fb();
        const me = { n: ME.n, k: charOf(SEL.me).nick, f: SEL.me, t: ME.t, at: Date.now(), s: 'L', inv: firebase.firestore.FieldValue.delete() };
        await salaRef().set({ p: { [myKey()]: me } }, { merge: true });
        clearInterval(SALA.hb); SALA.hb = setInterval(() => salaRef().set({ p: { [myKey()]: { at: Date.now() } } }, { merge: true }).catch(() => {}), 45000);
        if(SALA.un) SALA.un();
        SALA.un = salaRef().onSnapshot(s => { SALA.list = (s.data() || {}).p || {}; renderSala(); checkInvite(); }, e => renderSala('Sala non raggiungibile: ' + (e.code || e.message)));
    } catch(e) { renderSala('Sala non raggiungibile: controlla la rete'); }
}
function salaClose(keepPresence) {
    if(SALA.un) { SALA.un(); SALA.un = null; } clearInterval(SALA.hb); SALA.hb = 0;
    if(!keepPresence && ME) { try { salaRef().set({ p: { [myKey()]: firebase.firestore.FieldValue.delete() } }, { merge: true }).catch(() => {}); } catch(e) {} }
}
function renderSala(msg) {
    if(SEL.step !== 'sala') return;
    const now = Date.now(), mk = ME ? myKey() : '';
    const ps = Object.entries(SALA.list).filter(([k, p]) => k !== mk && p && p.at > now - 110000).sort((a, b) => (a[1].s === 'L' ? 0 : 1) - (b[1].s === 'L' ? 0 : 1));
    $r('rxSel').innerHTML = `<div class="rx-h"><button class="rx-back" onclick="RISSA.close()">◀ MENU</button><b>SALA SFIDE</b><span></span></div>
        <div class="rx-t">GIOCATORI IN SALA<small>${msg ? esc(msg) : 'tocca SFIDA su chi è libero · restano qui finché la pagina è aperta'}</small></div>
        <ul class="rx-sala">${ps.length ? ps.map(([k, p]) => { const c = charOf(p.f), free = p.s === 'L';
            return `<li><img src="${esc(c ? c.img : faceSrc(p.n))}" alt=""><span><b style="color:${TEAM[p.t] ? TEAM[p.t].color : '#fff'}">${esc(p.k || nice(p.n))}</b><small>${esc(nice(p.n))} · ${p.t === 'A' ? 'AUTISTI' : 'INFERMIERI'}</small></span>
                ${free ? `<button class="rx-go on2" onclick="RISSA.challenge('${esc(k)}')">SFIDA</button>` : '<em>IN GARA</em>'}</li>`; }).join('') : '<li class="muted">NESSUNO IN SALA… ASPETTA O GIOCA CONTRO IL COMPUTER</li>'}</ul>
        <div class="rx-mode"><button class="rx-go" onclick="RISSA.mode('cpu')">CONTRO IL COMPUTER</button></div>`;
}
const matchRef = id => REF.parent.doc((DOC_ID === 'sfida' ? '' : DOC_ID + '_') + id);
async function challenge(k) {
    const p = SALA.list[k]; if(!p) return;
    const id = 'm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const me = { key: myKey(), n: ME.n, k: charOf(SEL.me).nick, f: SEL.me, t: ME.t };
    try {
        await matchRef(id).set({ a: me, st: 'invito', at: Date.now(), to: k });
        await salaRef().set({ p: { [k]: { inv: { da: me.key, n: me.n, k: me.k, m: id, at: Date.now() } } } }, { merge: true });
    } catch(e) { toast('Sfida non inviata: rete'); return; }
    showSheet(`<div class="res"><h3>SFIDA INVIATA</h3><p>Aspetto <b>${esc(p.k || nice(p.n))}</b>…</p><button class="btn sec" id="rxNo">ANNULLA</button></div>`);
    let un = null; const stop = () => { if(un) { un(); un = null; } clearTimeout(to); };
    const to = setTimeout(() => { stop(); matchRef(id).set({ st: 'scaduta' }, { merge: true }).catch(() => {}); closeSheet(); toast('NESSUNA RISPOSTA'); }, 30000);
    $r('rxNo').onclick = () => { stop(); matchRef(id).set({ st: 'annullata' }, { merge: true }).catch(() => {}); closeSheet(); };
    un = matchRef(id).onSnapshot(s => { const d = s.data() || {};
        if(d.st === 'no') { stop(); closeSheet(); toast('SFIDA RIFIUTATA'); }
        else if(d.st === 'via' && d.b) { stop(); closeSheet(); startOnline(id, true, d); } });
}
function checkInvite() {
    const mine = SALA.list[myKey()], inv = mine && mine.inv;
    if(!inv || !inv.m || Date.now() - inv.at > 30000 || SALA.seen === inv.m || (R && R.ph !== 'over')) return;
    SALA.seen = inv.m;
    beep(880, .1, 'square', .07); setTimeout(() => beep(1320, .2, 'square', .07), 120); vib([60, 40, 60]);
    showSheet(`<div class="res"><h3 class="go">NUOVA SFIDA!</h3><p><b>${esc(inv.k || nice(inv.n))}</b> ti sfida nel garage</p><button class="btn" id="rxYes">ACCETTO!</button><button class="btn sec" id="rxNo">NO GRAZIE</button></div>`);
    const clear = () => salaRef().set({ p: { [myKey()]: { inv: firebase.firestore.FieldValue.delete() } } }, { merge: true }).catch(() => {});
    $r('rxNo').onclick = () => { closeSheet(); clear(); matchRef(inv.m).set({ st: 'no' }, { merge: true }).catch(() => {}); };
    $r('rxYes').onclick = async () => {
        closeSheet(); clear();
        if(!gateOk()) { matchRef(inv.m).set({ st: 'no' }, { merge: true }).catch(() => {}); return; }
        try { const s = await matchRef(inv.m).get(), d = s.data() || {};
            if(d.st !== 'invito') { toast('SFIDA NON PIÙ VALIDA'); return; }
            const b = { key: myKey(), n: ME.n, k: charOf(SEL.me).nick, f: SEL.me, t: ME.t };
            await matchRef(inv.m).set({ b, st: 'via' }, { merge: true });
            startOnline(inv.m, false, Object.assign(d, { b }));
        } catch(e) { toast('Non riesco a collegarmi'); }
    };
}
// ── l'incontro online ──
// Ognuno muove il proprio lottatore e decide se È STATO colpito (si fida di quello che vede chi le prende).
// Chi ha lanciato la sfida (host) tiene il tempo e i round.
const NET = { pc: null, dc: null, un: null, mode: '', last: 0, lastRx: 0, q: null, qT: 0, seen: {} };
function netClose() {
    if(NET.un) { NET.un(); NET.un = null; }
    try { NET.dc && NET.dc.close(); } catch(e) {} try { NET.pc && NET.pc.close(); } catch(e) {}
    NET.pc = NET.dc = null; NET.mode = ''; clearTimeout(NET.fallT);
}
function startOnline(id, host, d) {
    salaClose(true);
    salaRef().set({ p: { [myKey()]: { s: 'G', at: Date.now() } } }, { merge: true }).catch(() => {});
    const ca = charOf(d.a.f) || ROSTER()[0], cb = charOf(d.b.f) || ROSTER()[1];
    const c0 = Object.assign({}, ca, { nick: d.a.k || ca.nick }), c1 = Object.assign({}, cb, { nick: d.b.k || cb.nick });
    begin({ c0, c1, meSide: host ? 0 : 1, net: { id, host } });
    R.ph = 'wait'; R.timers.forEach(clearTimeout); R.timers = []; bigTxt('COLLEGAMENTO…', '#38bdf8', 'attendi l’avversario', 22);
    NET.last = 0; NET.lastRx = Date.now(); NET.seen = {}; NET.mode = '';
    const ref = matchRef(id), force = new URLSearchParams(location.search).get('net');
    // 1) collegamento diretto tra i telefoni
    if(force !== 'fs' && window.RTCPeerConnection) {
        try {
            const pc = NET.pc = new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] });
            const setup = dc => { NET.dc = dc; dc.onopen = () => { if(!NET.mode) { NET.mode = 'p2p'; netReady(); } }; dc.onmessage = e => netRx(JSON.parse(e.data)); };
            if(host) setup(pc.createDataChannel('f', { ordered: false, maxRetransmits: 0 })); else pc.ondatachannel = e => setup(e.channel);
            const gathered = () => new Promise(res => { if(pc.iceGatheringState === 'complete') return res(); const t = setTimeout(res, 2500); pc.onicegatheringstatechange = () => { if(pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } }; });
            if(host) (async () => { await pc.setLocalDescription(await pc.createOffer()); await gathered(); await ref.set({ off: JSON.stringify(pc.localDescription) }, { merge: true }); })().catch(() => {});
        } catch(e) { NET.pc = null; }
    }
    // 2) Firebase: segnali e, se serve, i messaggi della partita
    NET.un = ref.onSnapshot(async s => {
        const x = s.data() || {};
        try {
            if(NET.pc && !host && x.off && !NET.ansSent) { NET.ansSent = true; const pc = NET.pc; await pc.setRemoteDescription(JSON.parse(x.off)); await pc.setLocalDescription(await pc.createAnswer());
                await new Promise(r => { if(pc.iceGatheringState === 'complete') return r(); const t = setTimeout(r, 2500); pc.onicegatheringstatechange = () => { if(pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }; });
                await ref.set({ ans: JSON.stringify(pc.localDescription) }, { merge: true }); }
            if(NET.pc && host && x.ans && !NET.ansGot) { NET.ansGot = true; await NET.pc.setRemoteDescription(JSON.parse(x.ans)); }
        } catch(e) { console.warn('Rissa: collegamento diretto non riuscito', e); }
        if(x.net === 'fs' && !NET.mode) { NET.mode = 'fs'; netReady(); }
        const other = x[host ? 'sb' : 'sa'];
        if(other && NET.mode === 'fs') netRx(other);
        if(x.st === 'fine' && R && R.ph !== 'over') netGone();
    }, () => {});
    NET.ansSent = NET.ansGot = false;
    NET.fallT = setTimeout(() => { if(!NET.mode && host) { NET.mode = 'fs'; ref.set({ net: 'fs' }, { merge: true }).catch(() => {}); netReady(); } }, force === 'fs' ? 300 : 7000);
}
function netReady() {
    if(!R) return; R.netTxt = NET.mode === 'p2p' ? 'ONLINE · DIRETTO' : 'ONLINE · VIA FIREBASE';
    R.big = null; NET.lastRx = Date.now();
    if(R.net.host) { R.round = 1; roundIntro(); netSend(snap(), true); }
    else { R.ph = 'intro'; bigTxt('PRONTI…', '#ffd23f', '', 30); }
}
function snap() {
    const f = R.me, s = { x: Math.round(f.x), y: Math.round(f.y), vx: Math.round(f.vx), vy: Math.round(f.vy), fc: f.face, a: f.act, t: Math.round(f.at), id: f.atkId, hp: f.hp, en: Math.round(f.en), ko: f.ko ? 1 : 0,
        pj: (f.proj || []).map(p => [p.id, Math.round(p.x), Math.round(p.y), p.d].join(',')), hp2: R.hitP.slice(-6), ts: Date.now() };   // pj come testo: Firebase non vuole liste dentro liste
    if(R.net.host) Object.assign(s, { ph: R.ph, rd: R.round, w: [R.f[0].wins, R.f[1].wins], tm: Math.round(R.time * 10) / 10 });
    return s;
}
function netSend(m, now) {
    if(!R || !R.net) return;
    if(NET.mode === 'p2p' && NET.dc && NET.dc.readyState === 'open') { try { NET.dc.send(JSON.stringify(m)); } catch(e) {} return; }
    if(NET.mode !== 'fs') return;
    // via Firebase: al massimo un messaggio ogni 350 ms (le altre volte si tiene l'ultimo)
    NET.q = m; const t = Date.now();
    if(now || t - NET.last > 350) { NET.last = t; const q = NET.q; NET.q = null; matchRef(R.net.id).set({ [R.net.host ? 'sa' : 'sb']: q, st: m.bye ? 'fine' : 'via' }, { merge: true }).catch(() => {}); }
}
function netTick(dt) {
    NET.acc = (NET.acc || 0) + dt;
    const sig = R.me.act + R.me.atkId + (R.me.in.l ? 'l' : '') + (R.me.in.r ? 'r' : '') + R.me.hp + (R.me.proj || []).length + R.ph;
    if(NET.mode === 'p2p' && NET.acc > .05) { NET.acc = 0; netSend(snap()); }
    else if(NET.mode === 'fs' && (sig !== NET.sig || NET.acc > 2.5 || NET.q)) { if(sig !== NET.sig || NET.acc > 2.5) { NET.sig = sig; NET.acc = 0; netSend(snap()); } else if(NET.q) netSend(NET.q); }
    if(Date.now() - NET.lastRx > (NET.mode === 'fs' ? 9000 : 5000) && R.ph !== 'over' && R.ph !== 'wait') netGone();
}
function netGone() {
    if(!R || R.ph === 'over') return;
    R.foe.ko = true; R.foe.wins = WIN_ROUNDS; R.ph = 'over';
    bigTxt('AVVERSARIO USCITO', '#4ade80', 'vinci tu', 22); later(() => finish(300, true), 2000);
}
function netRx(s) {
    if(!R || !R.net) return;
    NET.lastRx = Date.now();
    if(s.bye) { netGone(); return; }
    if(s.ts && NET.seenTs && s.ts < NET.seenTs) return; NET.seenTs = s.ts;
    const f = R.foe;
    // è stato colpito da me?
    if(s.hp < f.hp && R.ph === 'fight') {
        const d = f.hp - s.hp; f.flash = .12; sparks(f.x, f.y - 160, d > 9 ? 22 : 12, ['#fff', '#fde047', '#fb923c']); txt(R, f.x, f.y - 190, '-' + d, '#fff', d > 9 ? 26 : 20);
        if(d > 9) { boom(f.x, f.y - 160, 1); shake(10, .3); } else shake(4, .12);
        noise(.12, .3); beep(160, .1, 'sawtooth', .1, 50); R.me.en = Math.min(100, R.me.en + 10);
        R.me.combo = performance.now() - R.me.lastHit < 900 ? R.me.combo + 1 : 1; R.me.lastHit = performance.now(); if(R.me.combo >= 3) txt(R, R.me.x, FLOOR - 270, R.me.combo + ' COLPI!', '#ffd23f', 24);
    }
    // posizione e azione
    f.x += (s.x - f.x) * (NET.mode === 'p2p' ? .6 : 1); f.y = s.y; f.vx = s.vx; f.vy = s.vy; f.face = s.fc; f.hp = s.hp; f.en = s.en;
    if(s.ko && !f.ko) { f.ko = true; f.vy = -420; }
    if(!s.ko) f.ko = false;
    if(s.id !== f.atkId && MV[s.a]) {   // un attacco nuovo: dopo la carica guardo se mi prende
        f.atkId = s.id; f.act = s.a; f.at = s.t; f.hitDone = true;
        const mv = MV[s.a], id = s.id, wait = Math.max(0, mv.st - s.t);
        if(mv.ac) later(() => { if(R.foe.atkId === id && reach(R.foe, R.me, mv) && R.ph === 'fight') hit(R.me, R.foe, mv); }, wait + 20);
    } else if(!MV[s.a] || f.act !== s.a) { if(!MV[f.act] || !MV[s.a]) { f.act = s.a; f.at = s.t; } }
    // super dell'altro
    const pj = (s.pj || []).map(p => String(p).split(',').map(Number)), ids = pj.map(p => p[0]);
    pj.forEach(([id, x, y, d]) => { if(!(f.proj || []).some(p => p.id === id) && !NET.seen['p' + id]) { NET.seen['p' + id] = 1; f.proj.push({ id, x, y, d, t: 0, kind: f.side ? 'I' : 'A' }); } });
    f.proj = (f.proj || []).filter(p => ids.includes(p.id) || p.t < .4);
    // le mie super che lo hanno colpito
    (s.hp2 || []).forEach(k => { const [sd, id] = k.split(':'); if(+sd === R.me.side) { const p = (R.me.proj || []).find(p => p.id === +id); if(p) { boom(p.x, p.y, 1.2); p.dead = true; R.me.proj = R.me.proj.filter(q => q !== p); } } });
    // tempo e round (li decide l'host)
    if(!R.net.host && s.ph) {
        R.time = s.tm; R.f[0].wins = s.w[0]; R.f[1].wins = s.w[1];
        if(s.rd !== R.round || (s.ph === 'intro' && R.ph !== 'intro' && R.ph !== 'fight')) { R.round = s.rd; if(s.ph === 'intro' || s.ph === 'fight') { roundIntro(); } }
        if(s.ph === 'fight' && R.ph === 'intro') { R.ph = 'fight'; bigTxt('VIA!', '#f97316', '', 54); later(() => { R.big = null; }, 700); }
        if(s.ph === 'ko' && R.ph === 'fight') { R.ph = 'ko'; bigTxt(R.f.some(x => x.hp <= 0) ? 'K.O.!' : 'TEMPO!', '#ef4444', '', 56); R.slow = .25; R.slowT = 1.3; }
        if(s.ph === 'over' && R.ph !== 'over') { R.ph = 'over'; const meWon = R.me.wins > R.foe.wins; bigTxt(meWon ? 'HAI VINTO!' : 'HAI PERSO', meWon ? '#4ade80' : '#f87171', '', 40); jingle(meWon ? 'record' : 'over'); later(() => finish(meWon ? 500 : R.me.wins * 100, meWon), 2600); }
    }
}

// ═══════════════════════════════════════════════════════════════════════════
window.RISSA = {
    open() { ui(); SEL.foe = ''; showSel('me'); musicPlay('mpsSel'); loadBodies().then(() => { if(!R && SEL.step && !$r('rxSel').classList.contains('hide') && $r('rxSel').querySelector('.rx-grid')) showSel(SEL.step); }); },
    close, pick,
    mode(m) { if(!SEL.me) return; if(m === 'cpu') { salaClose(); showSel('foe'); } else openSala(); },
    rand() { const ro = ROSTER().filter(c => c.id !== SEL.me); SEL.foe = ro[Math.floor(Math.random() * ro.length)].id; showSel('foe'); later2(() => RISSA.fightCpu(), 500); },
    fightCpu() { if(!SEL.foe) return; begin({ c0: charOf(SEL.me), c1: charOf(SEL.foe), cpu: true }); },
    challenge,
    get R() { return R; }
};
function later2(fn, ms) { setTimeout(fn, ms); }
})();
