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
const W = 640; let H = 480, FLOOR = 446, SC = 1, VW = 640, VX = 0;   // W = larghezza dell'arena (uguale per tutti, anche online); VW = larghezza visibile (più larga con il telefono in orizzontale)
 const GS = .78;   // ritmo del combattimento (più basso = più calmo)
 const GRAV = 2000, WALK = 230, JUMP = 760, ROUND_S = 60, WIN_ROUNDS = 2;
const MV = {
    p1: { st: 70, ac: 90, rc: 130, dmg: 5, rng: 96, kb: 70, hs: 230, nx: 'p2', snd: 1 },
    p2: { st: 70, ac: 90, rc: 150, dmg: 6, rng: 98, kb: 80, hs: 240, nx: 'p3', snd: 1 },
    p3: { st: 120, ac: 100, rc: 320, dmg: 11, rng: 102, kb: 250, hs: 430, up: -560, big: 1, nm: 'MONTANTE!' },
    k:  { st: 150, ac: 110, rc: 290, dmg: 9, rng: 132, kb: 170, hs: 330, snd: 2 },
    jk: { st: 80, ac: 220, rc: 120, dmg: 8, rng: 116, kb: 150, hs: 300, air: 1, snd: 2 },
    sp: { st: 300, ac: 0, rc: 360, dmg: 17, kb: 300, hs: 520, big: 1 },
    cl: { st: 130, ac: 140, rc: 300, dmg: 18, rng: 178, kb: 260, hs: 520, big: 1, nm: 'ARTIGLIATA!', dash: 1 },   // solo da evoluto
    // COMBO (19/12): pugno-pugno-calcio, calcio-calcio, avanti+calcio; giù (parata)+pugno = montante (p3)
    kc: { st: 120, ac: 110, rc: 300, dmg: 13, rng: 140, kb: 320, hs: 430, up: -380, big: 1, snd: 2, nm: 'CALCIO ROTANTE!' },
    k2: { st: 100, ac: 100, rc: 280, dmg: 10, rng: 136, kb: 200, hs: 340, snd: 2, nm: 'DOPPIO CALCIO!' },
    sl: { st: 110, ac: 150, rc: 300, dmg: 11, rng: 176, kb: 240, hs: 380, snd: 2, nm: 'SCIVOLATA!' }
};
const POSE_AS = { kc: 'k', k2: 'k', sl: 'k' };   // le combo usano le pose del calcio
// forma EVOLUTA (Gattino): colpi più veloci e più forti, in più l'ARTIGLIATA (pugno + avanti) e la super infuocata
const MVE = {
    p1: Object.assign({}, MV.p1, { st: 55, rc: 100, dmg: 8, rng: 108, kb: 100 }), p2: Object.assign({}, MV.p2, { st: 55, rc: 110, dmg: 9, rng: 110, kb: 110 }),
    p3: Object.assign({}, MV.p3, { st: 95, rc: 250, dmg: 16, rng: 118 }), k: Object.assign({}, MV.k, { st: 115, rc: 220, dmg: 14, rng: 152 }),
    jk: Object.assign({}, MV.jk, { dmg: 12, rng: 128 }), sp: Object.assign({}, MV.sp, { dmg: 28, kb: 360, nm: 'INFERNO!' }), cl: MV.cl
};
// Giorgia Castellani: la super è il lancio di un bilanciere super carico (danno altissimo)
const isGio = f => !!(f && f.ch && (f.ch.id === 'f23' || /^castellani/i.test(String(f.ch.n || ''))));
const MVW = Object.assign({}, MV.sp, { dmg: 34, kb: 430, hs: 900, nm: 'BILANCIERE!' });
const MVWE = Object.assign({}, MVW, { dmg: 44, kb: 480 });   // da evoluta il bilanciere fa ancora più danno
// Bianchi (SteBBia): la super sono palle di ghiaccio dalla bocca; chi è colpito resta GELATO 2 secondi (può essere colpito)
const isBia = f => !!(f && f.ch && (f.ch.id === 'f14' || /^bianchi/i.test(String(f.ch.n || ''))));
const MVI = Object.assign({}, MV.sp, { dmg: 9, kb: 60, hs: 300, nm: 'GELO!', frz: 2 });
const MVIE = Object.assign({}, MVI, { dmg: 12 });
// MICHELOTTI (Yan, il gommista "Birelli", 19/12): super = tre pneumatici lanciati che rimbalzano addosso all'avversario
const isMic = f => !!(f && f.ch && (f.ch.id === 'f32' || /^michelotti/i.test(String(f.ch.n || ''))));
const MVT = Object.assign({}, MV.sp, { dmg: 11, kb: 150, hs: 360, nm: 'PNEUMATICI!' });
const MVTE = Object.assign({}, MVT, { dmg: 14, kb: 190 });
// Gattino: la super sono artigliate profonde (corpo a corpo); dopo i colpi il sangue cola dai bordi dello schermo
const isGat = f => !!(f && f.ch && (f.ch.id === 'f26' || /^gatti\b/i.test(String(f.ch.n || ''))));
const MVG = Object.assign({}, MV.sp, { st: 240, ac: 200, rc: 420, dmg: 34, rng: 215, kb: 420, hs: 900, nm: 'ARTIGLIATE PROFONDE!', melee: 1, blood: 1 });
const mvf = (f, a) => { if(a === 'sp') { if(isGio(f)) return f.evo ? MVWE : MVW; if(isBia(f)) return f.evo ? MVIE : MVI; if(isMic(f)) return f.evo ? MVTE : MVT; if(isGat(f)) return MVG; } return f && f.evo && MVE[a] || MV[a]; };
const EVO_IDS = ['f26', 'f14', 'f23', 'f32'], EVO_T = 4;   // chi può evolversi, durata della trasformazione (s)
const canEvo = f => !!(f && EVO_IDS.includes(f.ch.id) && BODY[f.ch.id] && BODY[f.ch.id + 'e'] && !f.evo && !f.ko && f.hp <= 50 && f.hp > 0 && R && R.ph === 'fight' && !R.cut);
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
let BG = new Image(); BG.src = 'arena.webp'; const BGC = {};   // lo sfondo del combattimento (cambia con setArena)

// ── CORPI DISEGNATI (richiesta di Mat 14/12: "crea un corpo ad ognuno") ──────────────────────
// Le immagini NON stanno nel repo (è pubblico): derby118/corpi3 = { v, list: { f15: v, … } } e
// derby118/corpob_<id> = { img: sheet webp con i PEZZI (busto, braccia e gambe in due pezzi: gomito/ginocchio), m: json con pezzi e giunti, v }.
// Copia nel telefono (localStorage) finché v non cambia. Chi non ha ancora un corpo usa quello disegnato dal gioco.
const BODY = {};
let corpiList = null, corpiAt = 0;
function silh(im, col) {   // sagoma piena di un colore (lampo bianco quando si viene colpiti, scia del colpo)
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); return c;
}
const LIMBS = ['legB', 'legF', 'armB', 'armF'];   // ordine di disegno: gambe, busto, braccia
function bodyDraw(ctx, m, sheet, pose) {   // disegna il personaggio con tutti i pezzi, in coordinate dell'immagine; pose = {limb:{r1,r2}}
    const part = n => { const q = m.parts[n]; if(q) ctx.drawImage(sheet, 0, q.sy, q.w, q.h, q.ox, q.oy, q.w, q.h); };
    const limb = L => {
        const lb = m.limbs[L]; if(!lb) return; const p = pose && pose[L] || { r1: 0, r2: 0 };
        ctx.save(); ctx.translate(lb.sh[0], lb.sh[1]); ctx.rotate(p.r1); ctx.translate(-lb.sh[0], -lb.sh[1]);   // il pezzo alto gira attorno alla spalla / all'anca
        ctx.save(); ctx.translate(lb.jt[0], lb.jt[1]); ctx.rotate(p.r2); ctx.translate(-lb.jt[0], -lb.jt[1]); part(L + '_l'); ctx.restore();   // quello basso, in più, attorno al gomito / ginocchio
        part(L + '_u'); ctx.restore();
    };
    limb('legB'); limb('legF'); part('base'); limb('armB'); limb('armF');
}
function bodyFlat(m, sheet) {   // il disegno intero a riposo (anteprima nella scelta del lottatore)
    const c = document.createElement('canvas'); c.width = m.W; c.height = m.H; bodyDraw(c.getContext('2d'), m, sheet, null);
    return c.toDataURL('image/webp', .85);
}
// la musica dei combattimenti sta su Firebase (derby118/musica = {v, n}, pezzi musica_0…): si scarica una volta sola e resta nella cache del telefono
const FMP = { p: null, un: 0 };
const jg = n => { if(FM.ready) { if(!(R && R.ph === 'ko')) musicStop(); return; } jingle(n); };   // col brano di Mortal niente jingle sintetici
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
function loadFightMusic() {   // chiamata da un tocco: crea e sblocca subito l'audio, poi scarica il brano
    if(!FM.el) { try { const el = new Audio(SILENT); el.muted = true; const p = el.play(); if(p && p.then) p.then(() => { if(!FM.ready) el.pause(); }).catch(() => {}); FM.el = el; } catch(e) {} }
    if(FM.ready) return Promise.resolve();
    return FMP.p = FMP.p || (async () => {
        try {
            let v = LS.get('derby118_fm_v', 0), n = 0;
            try { await fb(); const m = await REF.parent.doc('musica').get(); if(m.exists) { v = m.data().v; n = m.data().n; } } catch(e) {}
            if(!v) return;
            const key = 'musica-' + v; let blob = null, cache = null;
            try { cache = await caches.open('derby118-fm'); const r = await cache.match(key); if(r) blob = await r.blob(); } catch(e) {}
            if(!blob && n) {
                const docs = await Promise.all(Array.from({ length: n }, (_, i) => REF.parent.doc('musica_' + i).get()));
                if(docs.some(d => !d.exists)) return;
                blob = await (await fetch('data:audio/mpeg;base64,' + docs.map(d => d.data().d).join(''))).blob();
                try { if(cache) { (await cache.keys()).forEach(k => cache.delete(k)); await cache.put(key, new Response(blob, { headers: { 'Content-Type': 'audio/mpeg' } })); LS.set('derby118_fm_v', v); } } catch(e) {}
            }
            if(!blob) return;
            const el = FM.el || new Audio(); el.pause(); el.muted = false; el.loop = true; el.preload = 'auto'; el.src = URL.createObjectURL(blob); try { el.load(); } catch(e) {} FM.el = el; FM.ready = true;
        } catch(e) {}
    })().then(() => { if(!FM.ready) FMP.p = null; });
}
const fmUnlock = () => loadFightMusic();
async function loadBodies() {
    try {
        if(!corpiList) { const c = LS.get('derby118_corpi3', null); if(c && c.list) { corpiList = c.list; corpiAt = c.at || 0; } }
        if(!corpiList || Date.now() - corpiAt > 600000) {
            await fb(); const s = await REF.parent.doc('corpi3').get();
            corpiList = (s.exists && s.data().list) || {}; corpiAt = Date.now(); LS.set('derby118_corpi3', { at: corpiAt, list: corpiList });
        }
    } catch(e) { corpiList = corpiList || {}; }
    const L = corpiList || {};
    await Promise.all(Object.keys(L).filter(id => !(BODY[id] && BODY[id].v === L[id])).map(async id => {
        let d = LS.get('derby118_corpob_' + id, null);
        if(!(d && d.v === L[id])) { d = null; try { await fb(); const s = await REF.parent.doc('corpob_' + id).get(); if(s.exists) { const q = s.data(); d = { v: L[id], img: q.img, m: q.m }; LS.set('derby118_corpob_' + id, d); } } catch(e) {} }
        if(!d) return;
        let m; try { m = JSON.parse(d.m); } catch(e) { return; }
        const im = new Image(); await new Promise(r => { im.onload = im.onerror = r; im.src = d.img; setTimeout(r, 5000); });
        if(im.naturalWidth) BODY[id] = { v: L[id], m, sheet: im, src: bodyFlat(m, im), wh: silh(im, '#fff'), red: silh(im, '#ef4444'), blue: silh(im, '#3b82f6') };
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
          <div class="rx-cv"><canvas id="rxCv" width="640" height="480"></canvas><button class="rx-x" id="rxX">✕</button><button class="rx-evo" id="rxEvo" style="display:none">⚡ EVOLVI ⚡</button><button class="rx-x rx-rot" id="rxRot" title="Ruota">⟳</button><button class="rx-x rx-snd" id="rxSnd" title="Musica">♪</button></div>
          <div class="rx-pad">
            <div class="rx-dir" id="rxDir"><i data-k="up">▲</i><i data-k="l">◀</i><i data-k="r">▶</i><i data-k="blk">▼</i></div>
            <div class="rx-btn" id="rxBtn"><button data-at="s" class="b-s" id="rxSup"><em>⚡</em>SUPER</button><button data-at="p" class="b-p"><em>👊</em>PUGNO</button><button data-in="blk" class="b-b"><em>🛡</em>PARA</button><button data-at="k" class="b-k"><em>🦶</em>CALCIO</button></div>
          </div>
        </div>`;
    document.body.appendChild(el);
    $r('rxX').onclick = () => quit();
    $r('rxSnd').onclick = () => toggleSnd(); $r('rxSnd').textContent = SND ? '♪' : '✕♪';
    { const eb = $r('rxEvo'); const go = e => { e.preventDefault(); if(R) evolve(R.me); }; eb.addEventListener('pointerdown', go); }
    $r('rxRot').onclick = async () => {
      const el = document.documentElement, so = screen.orientation;
      const isL = innerWidth > innerHeight;
      try { if (!document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen(); } catch (e) {}
      try { if (so && so.lock) await so.lock(isL ? 'portrait' : 'landscape'); } catch (e) {}
    };
    // PARATA: tenuta finché si tocca
    // PULSANTI: un solo ascoltatore sul gruppo, vince il pulsante più vicino al dito (niente tocchi a vuoto tra un tasto e l'altro)
    const grp = $r('rxBtn'), blkP = {};
    const near = e => { let best = null, bd = 1e9; grp.querySelectorAll('button').forEach(b => { const r = b.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = dx * dx + dy * dy; if(d < bd) { bd = d; best = b; } }); return best; };
    const flash = b => { b.classList.remove('hitb'); void b.offsetWidth; b.classList.add('hitb'); };
    grp.addEventListener('pointerdown', e => { e.preventDefault(); if(!R) return; const b = near(e); if(!b) return;
        if(b.dataset.in) { blkP[e.pointerId] = b; R.me.in.blk = true; b.classList.add('on'); vib(6); try { grp.setPointerCapture(e.pointerId); } catch(_) {} }
        else { press(R.me, b.dataset.at); vib(8); flash(b); } });
    const blkOff = e => { const b = blkP[e.pointerId]; if(!b) return; delete blkP[e.pointerId]; if(!Object.keys(blkP).length) { b.classList.remove('on'); if(R) R.me.in.blk = false; } };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => grp.addEventListener(t, blkOff));
    // CROCE: un solo dito che scorre decide la direzione (sinistra/destra, su = salto, giù = parata, anche in diagonale)
    const dir = $r('rxDir'), act = {};
    const zone = (e) => { const r = dir.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width * 2 - 1, ny = (e.clientY - r.top) / r.height * 2 - 1;
        return { l: nx < -.28, r: nx > .28, up: ny < -.4, blk: ny > .4 && Math.abs(nx) < .8 }; };
    const apply = (z) => { if(!R) return; const I = R.me.in, wasUp = I.up; I.l = z.l; I.r = z.r; I.up = z.up; I.blk = z.blk; if(z.up && !wasUp) { press(R.me, 'j'); vib(6); }
        dir.querySelectorAll('i').forEach(n => n.classList.toggle('on', !!z[n.dataset.k])); };
    const dirOn = e => { e.preventDefault(); try { dir.setPointerCapture(e.pointerId); } catch(_) {} act[e.pointerId] = 1; apply(zone(e)); };
    const dirMove = e => { if(!act[e.pointerId]) return; e.preventDefault(); apply(zone(e)); };
    const dirOff = e => { if(!act[e.pointerId]) return; delete act[e.pointerId]; apply({}); };
    dir.addEventListener('pointerdown', dirOn); dir.addEventListener('pointermove', dirMove); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => dir.addEventListener(t, dirOff));
    addEventListener('keydown', e => { if(!R || !R.me) return; const k = e.key.toLowerCase();
        if(k === 'arrowleft') R.me.in.l = true; else if(k === 'arrowright') R.me.in.r = true; else if(k === 'arrowup' && !e.repeat) { R.me.in.up = true; press(R.me, 'j'); }
        else if(k === 'c' || k === 'arrowdown') R.me.in.blk = true; else if(!e.repeat && k === 'e') evolve(R.me); else if(!e.repeat && (k === 'z' || k === 'x' || k === 'v')) press(R.me, { z: 'p', x: 'k', v: 's' }[k]); });
    addEventListener('keyup', e => { if(!R || !R.me) return; const k = e.key.toLowerCase();
        if(k === 'arrowleft') R.me.in.l = false; else if(k === 'arrowright') R.me.in.r = false; else if(k === 'arrowup') R.me.in.up = false; else if(k === 'c' || k === 'arrowdown') R.me.in.blk = false; });
    addEventListener('resize', fit);
    document.addEventListener('visibilitychange', () => { if(document.hidden && R && R.ph !== 'over') { if(R.net) netSend({ bye: 1 }, true); quit(true); } });
    return el;
}
const SEL = { me: '', foe: '', arena: (() => { try { return localStorage.getItem('derby118_ar') || 'rnd'; } catch(e) { return 'rnd'; } })() };
function selHtml(title, sub, pick, extra) {
    const ro = ROSTER(), lock = SEL.step === 'me' && myLock();
    return `<div class="rx-h"><button class="rx-back" onclick="RISSA.close()">◀ MENU</button><b>MORTAL PS</b><span></span></div>
        <div class="rx-t">${title}<small>${sub}</small></div>
        ${pick ? `<div class="rx-pv${lock ? ' rx-me' : ''}">${BODY[pick] ? `<img src="${BODY[pick].src}" alt="">` : `<img class="fc" src="${esc((ro.find(c => c.id === pick) || {}).img || '')}" alt="">`}<div><b>${esc(charOf(pick).nick)}</b>${story(pick)}</div></div>` : ''}
        ${lock ? '' : `<div class="rx-grid">${ro.map(c => `<button class="rx-c${pick === c.id ? ' on' : ''}${BODY[c.id] ? ' body' : ''}" onclick="RISSA.pick('${esc(c.id)}')"><img src="${esc(c.img)}" alt=""><span>${esc(c.nick)}</span></button>`).join('')}</div>`}${extra || ''}`;
}
function showSel(step) {
    ui(); const S = $r('rxSel'); SEL.step = step;
    $r('rissa').classList.remove('hide'); $r('rxPlay').classList.add('hide'); S.classList.remove('hide');
    if(step === 'me') {
        const lk = myLock(); if(lk) SEL.me = lk; else if(!SEL.me) { const k = ME && faceKeyOf(ME.n); SEL.me = k || ''; }
        S.innerHTML = selHtml(lk ? 'IL TUO LOTTATORE' : 'SCEGLI IL LOTTATORE', lk ? 'sei tu: l’hai scelto entrando nell’app' : 'tocca una faccia', SEL.me,
            `<div class="rx-mode"><button class="rx-go" ${SEL.me ? '' : 'disabled'} onclick="RISSA.mode('cpu')">CONTRO IL COMPUTER</button><button class="rx-go on2" ${SEL.me ? '' : 'disabled'} onclick="RISSA.mode('online')">SFIDA ONLINE</button><button class="rx-go sec" onclick="RISSA.rank()">🏆 CLASSIFICA DEI PIÙ FORTI</button></div>
            <div class="rx-cmb"><b>COMBO</b><span>👊 👊 🦶 <i>CALCIO ROTANTE</i></span><span>🦶 🦶 <i>DOPPIO CALCIO</i></span><span>▶ + 🦶 <i>SCIVOLATA</i></span><span>▼ + 👊 <i>MONTANTE</i></span><span>👊 👊 👊 <i>TRIPLETTA</i></span><span>⚡ <i>SUPER (barra piena)</i></span></div>`);
    } else if(step === 'foe') {
        S.innerHTML = selHtml('SCEGLI L’AVVERSARIO', 'il computer lo fa combattere', SEL.foe,
            `<div class="rx-mode"><button class="rx-go" onclick="RISSA.rand()">A CASO</button><button class="rx-go on2" ${SEL.foe ? '' : 'disabled'} onclick="RISSA.fightCpu()">COMBATTI!</button></div>`);
    }
    S.querySelector('.rx-c.on') && S.querySelector('.rx-c.on').scrollIntoView({ block: 'nearest' });
}
// STORIE BUFFE (19/12, Mat): compaiono quando scegli il lottatore
const STORY = {
    f1: 'Dicono che Matteo abbia imparato a combattere aspettando il caffè della macchinetta rotta: ogni giorno un pugno, ogni giorno un caffè gratis.',
    f2: 'Federica ha vinto il torneo segreto di braccio di ferro della sala relax. L’avversario era il frigorifero: ha perso lui.',
    f3: 'Sara lancia sguardi più veloci di una sirena. Chi la fa arrabbiare finisce in codice rosso… di vergogna.',
    f4: 'Savva arriva sempre dove serve, anche quando nessuno lo ha chiamato. Il navigatore lo chiama “maestro”.',
    f5: 'Federico si allena sollevando zaini di emergenza come fossero cuscini. Il suo segreto? Le scale del quarto piano senza ascensore.',
    f6: 'Stefano P. ha un sesto senso per i guai: li sente arrivare tre turni prima. E li prende a calci.',
    f7: 'Ludovica compila un verbale in 4 secondi e mette KO in 3. Il quarto secondo lo usa per sistemarsi i capelli.',
    f8: 'Moskow viene dal freddo… del parcheggio alle 6 del mattino. Non sente più niente, nemmeno i pugni.',
    f9: 'Mary sorride sempre. Anche mentre ti stende. Soprattutto mentre ti stende.',
    f10: 'Stefania conosce a memoria ogni turno del mese. Sa già quando perderai, e lo ha segnato in rosso.',
    f11: 'Flavio guida così liscio che i pazienti si addormentano. Gli avversari pure, ma dopo il suo calcio.',
    f12: 'Pax predica la pace. Poi suona la campanella e si dimentica completamente di cosa stava parlando.',
    f13: 'Pilu ha i riflessi di chi ha preso al volo un defibrillatore caduto dallo scaffale. Due volte.',
    f14: 'SteBBia beve solo acqua ghiacciata. Un giorno ha esagerato e si è trasformato in un rettile glaciale. Non ha ancora smesso.',
    f15: 'Sgangher è entrato in garage per cambiare una lampadina. Ne è uscito campione dei pesi massimi.',
    f16: 'Pepe è piccante come il suo nome: chi lo tocca resta con la bocca in fiamme per tutto il turno.',
    f17: 'Stefano A. dice che le ali gliele hanno date in dotazione con la divisa. Nessuno ha il coraggio di controllare il magazzino.',
    f18: 'Filo infila i colpi come un ago nel filo: precisi, sottili e quando te ne accorgi è troppo tardi.',
    f19: 'Ele ha messo KO un distributore di merendine che le aveva rubato un euro. Il distributore ora le regala le patatine.',
    f20b: 'Barbs ha un gancio sinistro famoso in tutta la provincia: dicono che una volta abbia aperto una portiera bloccata solo guardandola.',
    f21: 'Laura ha imparato le arti marziali smistando chiamate: tre al secondo, senza perdere la calma. Ora fa lo stesso con i calci.',
    f22: 'Kasa indossa il gilet giallo per farsi vedere da lontano. Peccato che chi lo vede da vicino non veda più niente.',
    f23: 'Giorgia Cast. va in palestra prima del turno, dopo il turno e durante la pausa. Il bilanciere ormai la chiama “mamma”.',
    f24: 'Giorgia Ces. è la calma in persona. Fino al primo pugno. Poi è la tempesta in persona.',
    f25: 'Francesco ha un passato misterioso: si dice che abbia vinto una rissa con una barella che non voleva aprirsi.',
    f26: 'Gattino è arrivato in moto da un altro pianeta. Ha ancora il casco, e ogni tanto anche gli artigli.',
    f27: 'Nicola ha la pazienza di un santo e il gancio di un camionista. Usa la prima, finché non serve il secondo.',
    f28: 'Luci accende la stanza quando entra. E spegne gli avversari quando esce.',
    f29: 'André parla francese solo quando colpisce: “Voilà!”. Nessuno ha mai sentito la fine della frase.',
    f30: 'Matteo B. ha creato questo gioco solo per potersi picchiare con i colleghi senza compilare moduli. Ufficialmente è “formazione”.',
    f31: 'Miky scambia i turni più veloce della luce. Anche i pugni: te li scambia, ma tu non hai niente da dargli in cambio.',
    f32: 'Yan ha lasciato l’officina BIRELLI per il 118, ma le gomme non hanno lasciato lui: quando si arrabbia diventa un uomo-pneumatico e te le tira addosso.'
};
function story(id) { const c = charOf(id) || {}, t = STORY[id] || `${(c.nick || 'Questo collega')} si allena di nascosto tra una chiamata e l’altra. Nessuno sa come, nessuno sa quando. Ma picchia.`; return `<p class="rx-st">${esc(t)}</p>`; }
function myLock() { try { return typeof LOGGED !== 'undefined' && LOGGED ? faceKeyOf(LOGGED.n) || '' : ''; } catch(e) { return ''; } }   // operatore entrato nell'app = lottatore fisso
function pick(id) { if(SEL.step === 'me' && myLock()) { if(id !== myLock()) toast('SEI ' + charOf(myLock()).nick.toUpperCase() + ': È IL TUO ACCESSO'); return; } gong(); if(SEL.step === 'me') SEL.me = id; else SEL.foe = id; showSel(SEL.step); }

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
    f.act = a; f.at = 0; f.atkId++; f.hitDone = false; f.q = 0; f.qk = '';
    if(!mvf(f, a).air) f.vx = (a === 'cl' ? 560 : a === 'sl' ? 430 : a === 'kc' ? 90 : a === 'sp' && isGat(f) ? 520 : a === 'p3' ? 120 : a === 'k' ? 40 : 70) * f.face;
    if(a === 'sp') { f.en = 0; R.superT = .45; R.superBy = f; txt(R, f.x, FLOOR - 250, isGio(f) ? 'BILANCIERE!' : isBia(f) ? 'GELO!' : isMic(f) ? 'PNEUMATICI!' : isGat(f) ? 'ARTIGLIATE!' : f.evo ? 'INFERNO!' : f.out[0] === '#f97316' || f.side === 0 ? 'SIRENA!' : 'SCARICA!', '#ffd23f', 30); beep(220, .5, 'sawtooth', .07, 880); vib(30); }
    else beep(a === 'k' || a === 'jk' || POSE_AS[a] ? 300 : 420, .06, 'triangle', .05, a === 'k' ? 120 : 200);
}
function press(f, k) {
    if(!R || R.ph !== 'fight' || f.ko || f.stun > 0 || f.frz > 0) return;
    if(R.net && f !== R.me) return;
    if(k === 'j') { if(onGround(f) && !ATK(f.act) && f.act !== 'block') { f.vy = -JUMP * Math.sqrt(SC); f.act = 'jump'; const d = (f.in.r ? 1 : 0) - (f.in.l ? 1 : 0); f.vx = d * WALK * 1.3; dust(f.x, FLOOR, 5); beep(600, .05, 'square', .03, 900); } return; }   // salto in avanti / indietro se si tiene premuta la direzione
    if(ATK(f.act)) {
        if(k === 'p' && (f.act === 'p1' || f.act === 'p2') && f.at > 35) f.q = Math.min(f.act === 'p1' ? 2 : 1, (f.q | 0) + 1);   // memorizza fino a 2 pugni: premendo veloce si fa tutta la combo
        else if(k === 'k' && f.at > 35) { if(f.act === 'p2' || (f.act === 'p1' && f.q > 0)) f.qk = 'kc'; else if(f.act === 'p1') f.qk = 'k'; else if(f.act === 'k') f.qk = 'k2'; }   // combo con il calcio
        return; }   // memorizza fino a 2 pugni: premendo veloce si fa tutta la combo
    if(!onGround(f)) { if(k === 'p' || k === 'k') startAct(f, 'jk'); return; }
    if(k === 'p' && f.evo && !isGio(f) && !isMic(f) && ((f.in.r ? 1 : 0) - (f.in.l ? 1 : 0)) === f.face) startAct(f, 'cl');   // evoluto: pugno + avanti = artigliata in scivolata
    else if(k === 'p' && f.in.blk) startAct(f, 'p3');   // dalla parata: montante
    else if(k === 'k' && ((f.in.r ? 1 : 0) - (f.in.l ? 1 : 0)) === f.face) startAct(f, 'sl');   // avanti + calcio: scivolata
    else if(k === 'p') startAct(f, 'p1'); else if(k === 'k') startAct(f, 'k'); else if(k === 's') { if(f.en >= 100) startAct(f, 'sp'); else { txt(R, f.x, FLOOR - 250, 'SUPER NON CARICA', '#94a3b8', 14); beep(150, .1, 'square', .04); } }
}
function foeOf(f) { return f === R.f[0] ? R.f[1] : R.f[0]; }
function evolveFx(f) {   // la trasformazione: lampo rosso, fiamme, scossa
    f.evo = true; f.evoT = EVO_T; f.act = 'evo'; f.at = 0; f.vx = 0; f.stun = 0; f.hitDone = true;
    R.cut = { f, t: 0 }; R.big = null; shake(6, 4);
    beep(55, 3.6, 'sawtooth', .1, 110); later(() => { noise(.6, 1.2); beep(60, 1, 'square', .12, 30); }, 2400); vib([80, 60, 80, 60, 400]);
}
function evolve(f) {
    if(!R || (R.net && f !== R.me) || !canEvo(f)) return;
    f.hp = Math.min(100, f.hp + 15); f.en = Math.max(f.en, 60); evolveFx(f);
    if(R.net) netSend(snap(), true);
}
function stepFighter(f, dt) {
    const o = foeOf(f), ms = dt * 1000;
    f.flash = Math.max(0, f.flash - dt);
    if(f.ko) { f.act = 'ko'; f.evoT = 0; }
    else if(f.evoT > 0) { f.evoT -= dt; f.act = 'evo'; f.vx = 0; if(f.evoT <= 0) f.act = 'idle'; }
    else if(f.frz > 0) { f.frz -= dt; f.act = 'frz'; f.vx = 0; f.stun = 0; if(f.frz <= 0) { f.frz = 0; f.act = 'idle'; iceBreak(f); } }
    else if(f.stun > 0) { f.stun -= dt; f.act = 'hit'; if(f.stun <= 0) f.act = 'idle'; }
    else if(ATK(f.act)) {
        const mv = mvf(f, f.act); f.at += ms;
        if(f.act === 'sp' && !f.spDone && f.at >= mv.st) {
            f.spDone = true;
            if(!mv.melee) { spawnProj(f); if(isBia(f) || isMic(f)) [230, 460].forEach(ms2 => later(() => { if(R && !f.ko && R.ph === 'fight') spawnProj(f); }, ms2)); }   // tre palle di ghiaccio di fila
        }
        if(!mv.air && onGround(f)) f.vx *= Math.pow(.0005, dt);
        if(f.at >= mv.st && f.at < mv.st + mv.ac && !f.hitDone && mv.ac) {
            if(!R.net || f === R.foe && R.remoteCheck) { if(reach(f, o, mv)) { f.hitDone = true; hit(o, f, mv); } }
        }
        if(f.at >= mv.st + mv.ac + mv.rc || (mv.air && onGround(f) && f.at > mv.st)) {
            const nx = f.q > 0 && mv.nx, qn = (f.q | 0) - 1, qk = f.qk; f.spDone = false;
            if(nx) { startAct(f, nx); f.q = qn; f.qk = qk; }
            else if(qk) { startAct(f, qk); if(qk !== 'k') txt(R, f.x, FLOOR - 270, 'COMBO!', '#22d3ee', 18); } else f.act = onGround(f) ? 'idle' : 'jump';
        }
    } else if(!R.net || f === R.me) {
        const I = f.in;
        if(I.blk && onGround(f)) { f.act = 'block'; f.vx = 0; }
        else if(onGround(f)) {
            const d = (I.r ? 1 : 0) - (I.l ? 1 : 0);
            f.vx = d * WALK * (d === f.face ? 1 : .8); f.act = d ? 'walk' : 'idle';
        } else f.act = 'jump';
    }
    if(!ATK(f.act) && !f.ko && f.stun <= 0 && !(f.frz > 0)) f.face = o.x >= f.x ? 1 : -1;
    // fisica
    f.x += f.vx * dt; f.vy += GRAV * dt; f.y += f.vy * dt;
    if(f.y >= FLOOR) { if(f.vy > 450 && !f.ko) { dust(f.x, FLOOR, 6); shake(3, .08); }
    if(f.vy > 600 && f.ko) { shake(6, .2); dust(f.x, FLOOR, 10); noise(.15, .3); if(R.arena) popTiles(R.arena, f.x, 3 + Math.round(arenaLevel() * 6), 90); } f.y = FLOOR; f.vy = 0; if(f.stun > 0 || f.ko) f.vx *= Math.pow(.02, dt); }
    // i corpi non si compenetrano: chi è troppo vicino viene spinto indietro (ognuno sposta solo sé stesso)
    if(!f.ko && !o.ko && onGround(f) && onGround(o)) { const md = 74 * SC, dd = o.x - f.x; if(Math.abs(dd) < md) f.x -= (dd >= 0 ? 1 : -1) * (md - Math.abs(dd)) / 2; }
    f.x = Math.max(40, Math.min(W - 40, f.x));
    if(f.act === 'walk' && onGround(f) && Math.floor(f.walkPh / Math.PI) !== f.stepN) { f.stepN = Math.floor(f.walkPh / Math.PI); dust(f.x - f.face * 14, FLOOR, 1); }   // passi: un po' di polvere
    if(f.act === 'walk') f.walkPh += dt * 11;
    f.hpShow += (f.hp - f.hpShow) * Math.min(1, dt * (f.hpShow > f.hp ? 2.2 : 10));
}
function reach(a, d, mv) {
    const dx = (d.x - a.x) * a.face, dy = Math.abs(d.y - a.y);
    return dx > -10 && dx <= mv.rng * SC && dy < (mv.air ? 150 : 110) * SC && !d.ko;
}
function blocking(d, a) { return d.act === 'block' && onGround(d) && (a.x - d.x) * d.face > 0; }
function hit(d, a, mv, proj) {
    if(d.ko || d.evoT > 0 || R.ph !== 'fight') return;
    const cx = (d.x + (proj ? proj.x : a.x)) / 2, cy = (proj ? proj.y : d.y - (mv.air ? 150 : 165) * SC);
    if(blocking(d, a)) {
        const chip = Math.ceil(mv.dmg * .15);
        d.hp = Math.max(1, d.hp - chip); d.vx = a.face * mv.kb * .7; d.en = Math.min(100, d.en + 4); a.en = Math.min(100, a.en + 2);
        sparks(cx, cy, 10, ['#93c5fd', '#e0f2fe', '#fff']); ring(cx, cy, '#93c5fd', 60); txt(R, cx, cy - 40, 'PARATA!', '#93c5fd', 16);
        beep(1500, .05, 'square', .06); beep(900, .08, 'triangle', .05); R.stop = .05; vib(10);
        if(proj) boom(cx, cy, .6);
    } else {
        const fz0 = d.frz > 0;   // già gelato: i colpi fanno danno ma non lo spostano
        d.hp = Math.max(0, d.hp - mv.dmg); d.flash = .12;
        if(!fz0) { d.stun = mv.hs / 1000; d.act = 'hit'; d.vx = a.face * mv.kb * 1.3; }
        if(mv.frz && !fz0) { d.frz = mv.frz; d.stun = 0; d.act = 'frz'; d.vx = 0; txt(R, d.x, FLOOR - 285, 'GELATO!', '#7dd3fc', 22); sparks(d.x, d.y - 150 * SC, 22, ['#e0f2fe', '#7dd3fc', '#fff']); beep(1800, .25, 'triangle', .06, 400); }
        if(mv.up && !fz0) d.vy = mv.up; d.en = Math.min(100, d.en + 6); a.en = Math.min(100, a.en + 10);
        const now = performance.now(); a.combo = now - a.lastHit < 900 ? a.combo + 1 : 1; a.lastHit = now;
        sparks(cx, cy, mv.big ? 26 : 14, mv.big ? ['#fde047', '#f97316', '#fff', '#ef4444'] : ['#fff', '#fde047', '#fb923c']);
        ring(cx, cy, mv.big ? '#f97316' : '#fde047', mv.big ? 130 : 70); txt(R, cx + (Math.random() * 30 - 15), cy - 30, '-' + mv.dmg, '#fff', mv.big ? 26 : 20);
        if(a.combo >= 3) txt(R, a.x, FLOOR - 270, a.combo + ' COLPI!', '#ffd23f', 24);
        if(R.arena && !(proj || mv.big)) arenaHit(cx, cy, .3);
        if(mv.nm) txt(R, a.x, FLOOR - 300, mv.nm, '#f97316', 22);
        if(proj || mv.big) { audCheer(R.arena); if(!mv.frz) boom(cx, cy, proj ? 1.3 : .8); shake(proj ? 16 : 9, .35); R.flashW = proj ? .25 : .1; R.zoom = Math.max(R.zoom || 0, proj ? .03 : .015); }
        else shake(4, .12);
        R.stop = mv.big ? .12 : .06;
        noise(mv.big ? .3 : .12, mv.big ? .5 : .3); beep(mv.big ? 90 : 160, mv.big ? .25 : .1, 'sawtooth', .1, 50); vib(mv.big ? [40, 20, 60] : 25);
        if(d.hp <= 0) { d.ko = true; d.frz = 0; d.vy = -520; d.vx = a.face * 320; d.stun = 9; }
        if(mv.blood) { bloodFx(a, d); if(R.net) d.blN = (d.blN || 0) + 1; }
    }
    if(R.net && d === R.me) netSend(snap(), true);   // chi viene colpito lo dice subito
}
function projKind(f) { return isGio(f) ? 'W' : isBia(f) ? 'F' : isMic(f) ? 'T' : f.evo ? 'E' : f.side ? 'I' : 'A'; }
function spawnProj(f) {
    f.pid++; const p = { id: f.pid, x: f.x + f.face * 70 * SC, y: f.y - 160 * SC, d: f.face, t: 0, kind: projKind(f) };
    if(p.kind === 'T') { p.x = f.x + f.face * 64 * SC; p.y = f.y - 150 * SC; }
    if(p.kind === 'F') { p.y = f.y - 222 * SC; p.x = f.x + f.face * 46 * SC; }
    (f.proj = f.proj || []).push(p); beep(500, .3, 'square', .06, 1400); shake(4, .15);
}
function stepProj(f, dt) {
    const o = foeOf(f);
    f.proj = (f.proj || []).filter(p => {
        p.x += p.d * (p.kind === 'W' ? 420 : p.kind === 'F' ? 520 : p.kind === 'T' ? 470 : 560) * dt; p.t += dt;
        if(p.kind === 'T') { const yb = p.y; p.y = FLOOR - 36 * SC - Math.abs(Math.cos(p.t * 5.5)) * 115 * SC * Math.max(.3, 1 - p.t * .55);   // la gomma rimbalza sul pavimento
            if(p.y > yb && p.y > FLOOR - 44 * SC && !p.bn) { p.bn = 1; dust(p.x, FLOOR, 2); beep(90, .06, 'square', .05, 50); } else if(p.y < yb) p.bn = 0; }
        if(Math.random() < .8) R.parts.push({ x: p.x - p.d * 20, y: p.y + (Math.random() * 30 - 15), vx: -p.d * 60, vy: (Math.random() - .5) * 60, life: .35, max: .35, ty: 'dot', col: p.kind === 'A' ? (Math.floor(p.t * 12) % 2 ? '#ef4444' : '#3b82f6') : p.kind === 'T' ? '#57534e' : '#a5f3fc', sz: p.kind === 'T' ? 4 : 6 });
        // scontro tra due super
        const q = (o.proj || []).find(q => Math.abs(q.x - p.x) < 40);
        if(q) { q.dead = p.dead = true; boom((p.x + q.x) / 2, p.y, 1.5); shake(14, .3); noise(.4, .5); return false; }
        if(p.dead) return false;
        // colpisce? (online decide chi viene colpito)
        if((!R.net || o === R.me) && !o.ko && Math.abs(p.x - o.x) < (p.kind === 'W' ? 74 : p.kind === 'T' ? 52 : 42) * SC && o.y > FLOOR - 140 * SC) { p.dead = true; (R.hitP = R.hitP || []).push(f.side + ':' + p.id); hit(o, f, mvf(f, 'sp'), p); return false; }
        return p.x > -60 && p.x < W + 60;
    });
}

// ═══════════════════════════════════════════════════════════════════════════
// EFFETTI
// ═══════════════════════════════════════════════════════════════════════════
function sparks(x, y, n, cols) { n = Math.ceil(n * .5); for(let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 180 + Math.random() * 420; R.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, life: .25 + Math.random() * .3, max: .5, ty: 'spark', col: cols[i % cols.length], sz: 2 + Math.random() * 3 }); } }
function ring(x, y, col, r) { R.parts.push({ x, y, life: .3, max: .3, ty: 'ring', col, sz: r }); }
function dust(x, y, n) { for(let i = 0; i < n; i++) R.parts.push({ x: x + (Math.random() - .5) * 60, y, vx: (Math.random() - .5) * 160, vy: -Math.random() * 80, life: .6, max: .6, ty: 'smoke', col: '200,200,200', sz: 10 + Math.random() * 10 }); }
function boom(x, y, k) {
    ring(x, y, '#f97316', 160 * k);
    sparks(x, y, Math.round(24 * k), ['#fde047', '#f97316', '#ef4444', '#fff']);
    for(let i = 0; i < 10 * k; i++) R.parts.push({ x: x + (Math.random() - .5) * 40, y: y + (Math.random() - .5) * 40, vx: (Math.random() - .5) * 140, vy: -40 - Math.random() * 120, life: .9, max: .9, ty: 'smoke', col: i % 2 ? '60,60,60' : '120,120,120', sz: 18 * k + Math.random() * 14 });
    R.parts.push({ x, y, life: .22, max: .22, ty: 'fire', sz: 40 * k });
    arenaHit(x, y, k);
}
function txt(r, x, y, t, col, sz) { x = Math.max(t.length * sz * .45 + 6, Math.min(W - t.length * sz * .45 - 6, x)); r.parts.push({ x, y, vx: 0, vy: -50, life: 1, max: 1, ty: 'txt', t, col, sz }); }
function shake(a, t) { a *= .5; R.shA = Math.max(R.shA, a); R.shT = Math.max(R.shT, t); }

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
    lift:  { lean: -.08, cr: 8, aF: [3.0, .2], aB: [2.9, .25], lF: [.32, -.25], lB: [-.3, -.15] },
    wind:  { lean: -.1, cr: 10, aF: [.2, 2.4], aB: [.1, 2.4], lF: [.4, -.5], lB: [-.4, -.3] }
};
function targetPose(f) {
    let k = POSE_AS[f.act] || f.act;
    if(R.ph === 'over' && !f.ko && f.wins >= WIN_ROUNDS) k = 'win';
    if(k === 'walk') { const s = Math.sin(f.walkPh); return Object.assign({}, P.idle, { lF: [.28 + s * .45, -.25 - Math.max(0, s) * .5], lB: [-.28 - s * .45, -.25 - Math.max(0, -s) * .5], cr: 4 + Math.abs(s) * 3 }); }
    if(ATK(k)) { const mv = mvf(f, k); if(k === 'sp' && isGio(f) && f.at < mv.st) return P.lift;
    if(f.at < mv.st * .6 && k !== 'p1' && k !== 'p2') return k === 'k' || k === 'jk' ? P[k === 'jk' ? 'jump' : 'idle'] : P.wind; return P[k]; }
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
function tyre(ctx, x, y, rot, s) {   // pneumatico: gomma nera con battistrada, cerchio grigio a 5 razze
    const R0 = 38 * s, R1 = 22 * s;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = '#18181b'; ctx.beginPath(); ctx.arc(0, 0, R0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#3f3f46'; ctx.lineWidth = 3 * s; for(let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (R0 - 7 * s), Math.sin(a) * (R0 - 7 * s)); ctx.lineTo(Math.cos(a + .12) * R0, Math.sin(a + .12) * R0); ctx.stroke(); }
    ctx.strokeStyle = '#27272a'; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.arc(0, 0, R0 - 10 * s, 0, 7); ctx.stroke();
    const g = ctx.createRadialGradient(-5 * s, -6 * s, 2, 0, 0, R1); g.addColorStop(0, '#f4f4f5'); g.addColorStop(1, '#71717a'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R1, 0, 7); ctx.fill();
    ctx.fillStyle = '#3f3f46'; for(let i = 0; i < 5; i++) { ctx.rotate(Math.PI * 2 / 5); ctx.beginPath(); ctx.moveTo(5 * s, -3 * s); ctx.lineTo(R1 - 3 * s, -6 * s); ctx.lineTo(R1 - 3 * s, 6 * s); ctx.lineTo(5 * s, 3 * s); ctx.closePath(); ctx.globalAlpha *= 1; ctx.fill(); }
    ctx.fillStyle = '#a1a1aa'; ctx.beginPath(); ctx.arc(0, 0, 5 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.arc(0, 0, R0 - 3 * s, 3.6, 4.6); ctx.stroke();
    ctx.restore();
}
function barbell(ctx, x, y, rot, s, alpha) {   // bilanciere: sbarra e dischi neri
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = '#9ca3af'; ctx.fillRect(-62 * s, -3 * s, 124 * s, 6 * s);
    [-1, 1].forEach(d => { for(let i = 0; i < 3; i++) { ctx.fillStyle = i % 2 ? '#334155' : '#1e293b'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.5; ctx.fillRect(d * (44 + i * 9) * s - 4.5 * s, -(34 - i * 4) * s, 9 * s, (68 - i * 8) * s); ctx.strokeRect(d * (44 + i * 9) * s - 4.5 * s, -(34 - i * 4) * s, 9 * s, (68 - i * 8) * s); }
        ctx.fillStyle = '#d1d5db'; ctx.fillRect(d * 70 * s - 3 * s, -4 * s, 6 * s, 8 * s); });
    ctx.restore();
}
function drawFighter(ctx, f, dt) {
    if(f.act === 'sp' && !f.ko && isGio(f) && f.at < mvf(f, 'sp').st) barbell(ctx, f.x + f.face * 6 * SC, f.y - 262 * SC - Math.min(1, f.at / 150) * 8, 0, SC * 1.05);   // lo solleva sopra la testa
    if(BODY[f.ch.id]) {
        const E = BODY[f.ch.id + 'e'];
        if(f.evo && E) {
            if(f.evoT > 0) {   // trasformazione: dissolvenza dal corpo debole a quello demoniaco, con scossa e bagliore rosso
                const u = Math.max(0, Math.min(1, 1 - f.evoT / EVO_T)), k = Math.max(0, Math.min(1, (u - .4) / .3)), sh = 4 * Math.sin(Math.max(0, Math.min(1, (u - .15) / .6)) * Math.PI);
                ctx.save(); ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 10 + 35 * Math.sin(u * Math.PI);
                drawBody(ctx, f, dt, BODY[f.ch.id], { al: 1 - k, shake: sh });
                drawBody(ctx, f, dt, E, { al: k, shake: sh, noShadow: true }); ctx.restore();
                if(u > .2 && Math.random() < dt * 60) R.parts.push({ x: f.x + (Math.random() - .5) * 80 * SC, y: f.y - (20 + Math.random() * 200) * SC, vx: (Math.random() - .5) * 40, vy: -70 - Math.random() * 90, life: .9, max: .9, ty: 'dot', col: Math.random() < .5 ? '#f97316' : '#ef4444', sz: 5 });
            } else {
                drawBody(ctx, f, dt, E);
                if(!f.ko && Math.random() < dt * 28) R.parts.push({ x: f.x + (Math.random() - .5) * 90 * SC, y: f.y - (40 + Math.random() * 190) * SC, vx: (Math.random() - .5) * 30, vy: -60 - Math.random() * 80, life: .7, max: .7, ty: 'dot', col: Math.random() < .5 ? '#f97316' : '#fde047', sz: 4 });   // braci attorno al demone
            }
            return;
        }
        return drawBody(ctx, f, dt, BODY[f.ch.id]);
    }
    f.pose = lerpPose(f.pose, targetPose(f), Math.min(1, dt * (ATK(f.act) ? 32 : 16)));
    const p = f.pose, wf = false, C = c => wf ? '#ffffff' : c;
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
    if(f.act === 'sp' && f.at < mvf(f, 'sp').st && !isGio(f)) { ctx.save(); ctx.globalAlpha = .5 + .5 * Math.sin(performance.now() / 40); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(f.x + f.face * 60 * SC, f.y - 160 * SC, 18 + f.at / 12, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
}
// Corpo vero (immagine tagliata in pezzi): busto, e braccia e gambe in DUE pezzi ciascuna (spalla→gomito→mano, anca→ginocchio→piede).
// Il pezzo alto gira attorno a spalla/anca, quello basso in più attorno a gomito/ginocchio: pugno e calcio si "distendono" davvero
// e non si staccano mai dal corpo. Le immagini guardano a sinistra: si specchiano per guardare a destra. Gli angoli sono nello spazio
// dell'immagine (davanti = sinistra = π, giù = π/2, su = −π/2).
const TAU = Math.PI * 2, FW = Math.PI, DN = Math.PI / 2, UPA = -Math.PI / 2;
const nrm = a => { a = (a + Math.PI) % TAU; if(a < 0) a += TAU; return a - Math.PI; };
function limbAng(B, n) { const q = B.m.limbs[n]; return { u0: Math.atan2(q.jt[1] - q.sh[1], q.jt[0] - q.sh[0]), l0: Math.atan2(q.end[1] - q.jt[1], q.end[0] - q.jt[0]) }; }
function bodyTarget(f, B) {
    const t = performance.now() / 1000, k = POSE_AS[f.act] || f.act, T = { rot: 0, dx: 0, dy: 0, sx: 1, sy: 1 }, G = {};
    // g(n, u, l, du, dl): angoli ASSOLUTI del pezzo alto (u) e basso (l); null = come nel disegno; du/dl = piccoli scarti
    const g = (n, u, l, du, dl) => { if(!B.m.limbs[n]) return; const a = limbAng(B, n); let r1 = (u == null ? 0 : nrm(u - a.u0)) + (du || 0), r2 = (l == null ? 0 : nrm(nrm(l - a.l0) - r1)) + (dl || 0); G[n] = { r1, r2 }; };
    if(R.ph === 'over' && !f.ko && f.wins >= WIN_ROUNDS) {
        T.dy = -Math.abs(Math.sin(t * 6)) * 16; T.sy = 1.02; g('armF', 4.2, 4.55); g('armB', 5.1, 4.85);
    } else if(k === 'evo') {   // ruggito: braccia aperte, corpo che vibra e si gonfia
        const u = 1 - Math.max(0, f.evoT || 0) / EVO_T; T.sy = 1 + Math.sin(u * 40) * .02 + u * .06; T.sx = 1 + u * .05; T.dy = -u * 8; T.rot = Math.sin(t * 60) * .02;
        g('armF', UPA - .35, UPA - .5, 0, 0); g('armB', UPA + .65, UPA + .6, 0, 0); g('legF', null, null, -.1 * u); g('legB', null, null, .1 * u);
    } else if(k === 'idle') {
        const b = Math.sin(t * 4 + f.side); T.sy = 1 + b * .015; T.sx = 1 - b * .01; T.rot = .02; g('armF', null, null, b * .05, -b * .05); g('armB', null, null, -b * .05, b * .05); g('legF', null, null, -b * .015); g('legB', null, null, b * .015);
    } else if(k === 'walk') {
        const sn = Math.sin(f.walkPh); T.dy = -Math.abs(sn) * 7; T.rot = sn * .035;
        g('legF', null, null, sn * .5, -Math.max(0, -sn) * .5); g('legB', null, null, -sn * .5, -Math.max(0, sn) * .5); g('armF', null, null, -sn * .15, 0); g('armB', null, null, sn * .15, 0);
    } else if(k === 'block') {
        T.sy = .93; T.sx = 1.03; T.rot = -.06; T.dx = -6; g('armF', 1.8, 4.42); g('armB', 1.55, 4.3);
    } else if(k === 'jump') {
        T.sy = .95; T.rot = .1; g('legF', FW + .45, DN + .15); g('legB', 2.3, .95); g('armF', null, null, -.35, -.2); g('armB', null, null, .3, .2);
    } else if(k === 'hit') {
        T.rot = -.2; T.dx = -14; T.sy = .97; g('armF', .9, .35); g('armB', 2.4, 2.9); g('legF', null, null, .25, .1); g('legB', null, null, -.2, 0);
    } else if(k === 'ko') {
        g('armF', 2.7, 2.95); g('armB', .5, .2); g('legF', null, null, .5, -.2); g('legB', null, null, -.4, .3);
    } else if(ATK(k)) {
        const mv = mvf(f, k), wind = f.at < mv.st, act = f.at >= mv.st && f.at < mv.st + mv.ac + 60;
        if(k === 'p1') {
            if(wind) { T.rot = -.03; T.dx = -4; g('armF', 1.7, 4.4); }
            else if(act) { T.rot = .1; T.dx = 22; T.sx = 1.04; g('armF', FW + .06, FW + .03); }
            else { T.rot = .04; T.dx = 8; g('armF', FW + .3, FW + .6); }
        } else if(k === 'p2') {
            if(wind) { T.rot = -.05; T.dx = -4; g('armB', 1.5, 4.2); }
            else if(act) { T.rot = .14; T.dx = 22; T.sx = 1.04; g('armB', FW + .12, FW + .05); g('armF', null, null, -.3, -.2); }
            else { T.rot = .05; T.dx = 8; g('armB', FW + .4, FW + .7); }
        } else if(k === 'p3') {
            if(wind) { T.rot = -.1; T.sy = .9; T.dx = -6; g('armF', 2.1, 2.7); }
            else if(act) { T.rot = -.05; T.dy = -26; T.sy = 1.1; T.sx = .95; T.dx = 16; g('armF', UPA - .55, UPA - .2); g('armB', null, null, -.4, -.2); }
            else { T.dy = -8; g('armF', UPA - .4, UPA + .3); }
        } else if(k === 'k') {
            if(wind) { T.rot = -.08; T.dx = -8; g('legF', FW + .12, DN + .5); }
            else if(act) { T.rot = -.2; T.dx = 24; T.sx = 1.03; g('legF', FW + .1, FW + .06); g('armF', null, null, .5, .3); }
            else { T.rot = -.08; T.dx = 8; g('legF', FW + .25, DN + .9); }
        } else if(k === 'jk') {
            T.rot = wind ? .1 : -.28; T.dx = wind ? 0 : 20; T.sy = .96; if(wind) g('legF', FW + .35, DN + .6); else g('legF', FW + .3, FW + .18); g('legB', 2.5, 1.1);
        } else if(k === 'cl' || (k === 'sp' && isGat(f))) {   // artigliata (e super di Gattino): scivolata in avanti con due fendenti
            if(wind) { T.rot = -.16; T.dx = -12; T.sy = .94; g('armF', 1.45, 3.9); g('armB', 1.7, 4.1); }
            else if(act) { T.rot = .22; T.dx = 38; T.sx = 1.1; T.dy = 4; g('armF', FW + .55, FW + .1); g('armB', FW + .8, FW + .3); }
            else { T.rot = .08; T.dx = 12; g('armF', FW + .4, FW + .7); g('armB', FW + .6, FW + .9); }
        } else if(k === 'sp' && (isBia(f) || isMic(f))) {   // soffia il ghiaccio / lancia le gomme: indietro, poi in avanti con la testa
            if(wind) { T.rot = -.2; T.dx = -12; T.dy = -3; g('armF', 2.1, 2.5); g('armB', 1.9, 2.4); }
            else { T.rot = .17; T.dx = 16; T.sx = 1.04; g('armF', FW + .55, FW + .9); g('armB', FW + .75, FW + 1.0); }
        } else if(k === 'sp') {
            if(wind) { T.rot = -.12; T.dx = -10; T.sy = .94 + Math.sin(t * 30) * .02; g('armF', 1.7, 4.4); g('armB', 1.5, 4.25); }
            else { T.rot = .12; T.dx = 22; T.sx = 1.06; g('armF', FW, FW); g('armB', FW + .1, FW + .08); }
        }
    }
    return { T, G };
}
function fistWorld(f, B, name) {   // dove si trova ora la mano / il piede (per il lampo del colpo)
    const lb = B.m.limbs[name]; if(!lb) { const low = name.startsWith('leg'); return { x: f.x + f.face * 92 * SC, y: f.y - (low ? 96 : 168) * SC }; }
    const p = f.bp.G[name] || { r1: 0, r2: 0 }, rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    let [x, y] = rot(lb.end[0] - lb.jt[0], lb.end[1] - lb.jt[1], p.r2); x += lb.jt[0] - lb.sh[0]; y += lb.jt[1] - lb.sh[1];
    [x, y] = rot(x, y, p.r1); x += lb.sh[0]; y += lb.sh[1];
    const sc = 238 * SC / B.m.H, b = f.bp.T;
    return { x: f.x + f.face * ((B.m.W / 2 - x) * sc + b.dx * SC), y: f.y + (y - B.m.H) * sc + b.dy * SC };
}
function drawBody(ctx, f, dt, B, o) {
    o = o || {};
    const tg = bodyTarget(f, B), q = Math.min(1, dt * (ATK(f.act) ? 34 : 15));
    const b = f.bp = f.bp || { T: Object.assign({}, tg.T), G: JSON.parse(JSON.stringify(tg.G)) };
    for(const k in tg.T) b.T[k] += (tg.T[k] - b.T[k]) * q;
    for(const n in tg.G) { if(!b.G[n]) b.G[n] = { r1: 0, r2: 0 }; b.G[n].r1 += (tg.G[n].r1 - b.G[n].r1) * q; b.G[n].r2 += (tg.G[n].r2 - b.G[n].r2) * q; }
    const m = B.m, sc = 238 * SC / m.H, fc = f.face, team = f.side ? '#3b82f6' : '#ef4444', T = b.T;
    if(!o.noShadow) { ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(f.x, FLOOR + 4, 62 * SC - Math.min(40, (FLOOR - f.y) / 6), 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = team; ctx.globalAlpha = .7; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(f.x, FLOOR + 4, 56 * SC, 9, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
    const place = (src, al, dx) => {   // disegna tutto il personaggio, tutti i pezzi
        ctx.save();
        if(f.ko && onGround(f)) { ctx.translate(f.x, f.y - m.W * sc * .28); ctx.rotate(-fc * 1.5); }
        else if(f.ko) { ctx.translate(f.x, f.y); ctx.rotate(-fc * Math.min(1.5, (FLOOR - f.y) / 60 + .5)); }
        else { ctx.translate(f.x + (T.dx + (dx || 0)) * fc * SC + (o.shake ? (Math.random() - .5) * o.shake * 2 : 0), f.y + T.dy * SC + (o.shake ? (Math.random() - .5) * o.shake : 0)); ctx.rotate(T.rot * fc); }
        ctx.scale(-fc * sc * T.sx, sc * T.sy); ctx.translate(-m.W / 2, -m.H);
        if(al !== undefined) ctx.globalAlpha = al * (o.al === undefined ? 1 : o.al);
        bodyDraw(ctx, m, src, b.G); ctx.restore();
    };
    if(ATK(f.act) && f.at >= mvf(f, f.act).st * .7) { const sl = f.side ? B.blue : B.red; place(sl, .2, -22); place(sl, .3, -11); }   // scia del colpo
    if(f.act === 'sp') { ctx.save(); ctx.shadowColor = '#c084fc'; ctx.shadowBlur = 30; place(f.side ? B.blue : B.red, .35 + .25 * Math.sin(performance.now() / 50), 0); ctx.restore(); }
    place(B.sheet, 1);
    if(f.act === 'block') {   // scudo blu davanti
        ctx.save(); ctx.globalAlpha = .45 + .2 * Math.sin(performance.now() / 70); ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 6; ctx.shadowColor = '#3b82f6'; ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.ellipse(f.x + fc * 52 * SC, f.y - 120 * SC, 22 * SC, 92 * SC, 0, -Math.PI / 2, Math.PI / 2, fc < 0); ctx.stroke(); ctx.restore();
    }
    if(ATK(f.act) && f.act !== 'sp' && !f.ko) {   // il colpo che parte: lampo e striscia dalla mano / dal piede
        const mv = mvf(f, f.act), u = (f.at - mv.st) / Math.max(1, mv.ac);
        if(u >= -.2 && u <= 1.2) {
            const nm = f.act === 'p2' ? 'armB' : f.act === 'k' || f.act === 'jk' || POSE_AS[f.act] ? 'legF' : 'armF', w = fistWorld(f, B, nm), hx = w.x, hy = w.y;
            ctx.save(); ctx.globalAlpha = Math.max(0, 1 - Math.max(0, u) * .7);
            const g = ctx.createLinearGradient(hx - fc * 70 * SC, hy, hx, hy); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, f.side ? '#bfdbfe' : '#fecaca');
            ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(hx - fc * 80 * SC, hy - 4); ctx.lineTo(hx, hy - 14 * SC); ctx.lineTo(hx + fc * 8, hy); ctx.lineTo(hx, hy + 14 * SC); ctx.lineTo(hx - fc * 80 * SC, hy + 4); ctx.fill();
            ctx.restore();
        }
    }
    if(f.act === 'cl' && !f.ko) {   // tre graffi rossi davanti
        const u = (f.at - mvf(f, 'cl').st) / mvf(f, 'cl').ac;
        if(u > -.1 && u < 1.6) { ctx.save(); ctx.globalAlpha = Math.max(0, 1 - Math.max(0, u) * .6); ctx.strokeStyle = '#fca5a5'; ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 14; ctx.lineCap = 'round';
            for(let i = 0; i < 3; i++) { ctx.lineWidth = 7 - i; const x0 = f.x + fc * (60 + i * 16) * SC, y0 = f.y - (230 - i * 22) * SC; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + fc * 46 * SC, y0 + 40 * SC, x0 + fc * 20 * SC, y0 + 100 * SC); ctx.stroke(); } ctx.restore(); }
    }
    if(f.act === 'sp' && !f.ko && !isBia(f) && !isGat(f) && !isMic(f)) {   // la super: due mani cariche di energia
        ['armF', 'armB'].forEach(nm => { const w = fistWorld(f, B, nm), r = 16 + (f.at < mvf(f, 'sp').st ? f.at / 14 : 10) + Math.sin(performance.now() / 40) * 4;
            const g = ctx.createRadialGradient(w.x, w.y, 2, w.x, w.y, r * 1.8); g.addColorStop(0, '#fff'); g.addColorStop(.4, f.side ? '#67e8f9' : '#fde047'); g.addColorStop(1, 'rgba(255,100,0,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(w.x, w.y, r * 1.8, 0, Math.PI * 2); ctx.fill(); });
    }
    if(f.act === 'sp' && !f.ko && isBia(f)) {   // fiato gelido dalla bocca
        const mv = mvf(f, 'sp'), u = Math.min(1, f.at / mv.st), mx = f.x + f.face * 22 * SC, my = f.y - 224 * SC;
        ctx.save(); const g = ctx.createRadialGradient(mx, my, 2, mx, my, 14 + u * 26); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.5, 'rgba(125,211,252,.6)'); g.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, 14 + u * 26, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        if(Math.random() < .7) R.parts.push({ x: mx + f.face * 10, y: my + (Math.random() * 14 - 7), vx: f.face * (60 + Math.random() * 120), vy: (Math.random() - .5) * 50, life: .5, max: .5, ty: 'dot', col: '#e0f2fe', sz: 5 });
    }
    if(f.act === 'sp' && !f.ko && isGat(f)) {   // artigliate profonde: tre grandi sfregi diagonali davanti, con il rosso che resta
        const mv = mvf(f, 'sp'), u = (f.at - mv.st) / (mv.ac + 260);
        if(u > -.15 && u < 1.2) {
            const k = Math.max(0, Math.min(1, u * 3)), al = Math.max(0, 1 - Math.max(0, u - .3) * 1.3);
            ctx.save(); ctx.lineCap = 'round'; ctx.globalAlpha = al; ctx.shadowColor = '#dc2626'; ctx.shadowBlur = 18;
            for(let i = 0; i < 3; i++) {
                const x0 = f.x + fc * (70 + i * 34) * SC, y0 = f.y - (290 - i * 8) * SC, x1 = x0 - fc * 34 * SC * k - fc * 20 * SC, y1 = y0 + 230 * SC * k, cx = x0 + fc * 30 * SC;
                ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 15 - i * 2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, (y0 + y1) / 2, x1, y1); ctx.stroke();
                ctx.strokeStyle = '#fecaca'; ctx.lineWidth = 5 - i * .6; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, (y0 + y1) / 2, x1, y1); ctx.stroke();
            }
            ctx.restore();
        }
    }
    if(f.frz > 0 && !f.ko) {   // blocco di ghiaccio attorno
        const w = 62 * SC, h0 = f.y, h1 = f.y - 262 * SC, tt = performance.now() / 300;
        ctx.save(); ctx.globalAlpha = .62; const gr = ctx.createLinearGradient(f.x - w, h1, f.x + w, h0); gr.addColorStop(0, '#e0f2fe'); gr.addColorStop(.5, '#7dd3fc'); gr.addColorStop(1, '#38bdf8');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(f.x - w * .8, h1 + 14); ctx.lineTo(f.x - w * .35, h1); ctx.lineTo(f.x + w * .4, h1 + 6); ctx.lineTo(f.x + w, h1 + 26); ctx.lineTo(f.x + w * .95, h0 - 6); ctx.lineTo(f.x + w * .2, h0 + 4); ctx.lineTo(f.x - w * .9, h0 - 2); ctx.lineTo(f.x - w, h1 + 60); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = .9; ctx.strokeStyle = '#f0f9ff'; ctx.lineWidth = 3; ctx.stroke();
        ctx.globalAlpha = .5; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(f.x - w * .5, h1 + 20); ctx.lineTo(f.x - w * .1, h0 - 80 * SC); ctx.moveTo(f.x + w * .3, h1 + 30); ctx.lineTo(f.x + w * .6, h0 - 140 * SC); ctx.stroke();
        ctx.globalAlpha = .8; ctx.fillStyle = '#fff'; for(let i = 0; i < 4; i++) { const sx = f.x + Math.cos(tt + i * 1.7) * w * .6, sy = f.y - 120 * SC + Math.sin(tt * 1.3 + i * 2.3) * 100 * SC; ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, 7); ctx.fill(); }
        ctx.restore();
    }
    if(f.ko) { ctx.font = '22px Arial'; ctx.textAlign = 'center'; const t = performance.now() / 300, sy = f.y - (onGround(f) ? 70 : 230) * SC; for(let i = 0; i < 3; i++) ctx.fillText('⭐', f.x + Math.cos(t + i * 2.1) * 40, sy + Math.sin(t + i * 2.1) * 10); }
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
        } else if(p.kind === 'W') {   // bilanciere lanciato: ruota lentamente, con scia
            for(let i = 3; i >= 1; i--) barbell(ctx, -p.d * i * 26, 0, p.t * 7 * p.d - i * .18 * p.d, SC * 1.05, .16);
            barbell(ctx, 0, 0, p.t * 7 * p.d, SC * 1.05);
        } else if(p.kind === 'T') {   // pneumatico che gira
            for(let i = 2; i >= 1; i--) { ctx.globalAlpha = .14 * (3 - i); tyre(ctx, -p.d * i * 22, 0, p.t * 14 * p.d - i * .3, SC); }
            ctx.globalAlpha = 1; tyre(ctx, 0, 0, p.t * 14 * p.d, SC);
        } else if(p.kind === 'F') {   // palla di ghiaccio con scia di cristalli
            for(let i = 4; i >= 1; i--) { ctx.globalAlpha = .12 * (5 - i); ctx.fillStyle = '#bae6fd'; ctx.beginPath(); ctx.arc(-p.d * i * 15, Math.sin(p.t * 20 + i) * 3, 14 - i * 1.5, 0, 7); ctx.fill(); }
            ctx.globalAlpha = 1; const g = ctx.createRadialGradient(-4, -4, 2, 0, 0, 24); g.addColorStop(0, '#fff'); g.addColorStop(.5, '#7dd3fc'); g.addColorStop(1, '#0ea5e9');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 22, 0, 7); ctx.fill(); ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 2.5; ctx.stroke();
            ctx.rotate(p.t * 6); ctx.fillStyle = '#e0f2fe'; for(let i = 0; i < 6; i++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(18, -4); ctx.lineTo(34, 0); ctx.lineTo(18, 4); ctx.closePath(); ctx.fill(); }
        } else if(p.kind === 'E') {   // inferno: palla di fuoco con coda
            for(let i = 4; i >= 0; i--) { const r = 26 - i * 3; const g = ctx.createRadialGradient(-p.d * i * 16, 0, 2, -p.d * i * 16, 0, r * 1.5); g.addColorStop(0, i ? 'rgba(253,224,71,.7)' : '#fff'); g.addColorStop(.4, i ? 'rgba(249,115,22,.6)' : '#fde047'); g.addColorStop(1, 'rgba(220,38,38,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(-p.d * i * 16, 0, r * 1.5, 0, Math.PI * 2); ctx.fill(); }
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
    if(R.parts.length > 450) R.parts.splice(0, R.parts.length - 450);   // tetto alle particelle: niente scatti nei momenti pieni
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
// Vetri dello sfondo (le grandi pareti scure del garage) fatti di tanti pezzi triangolari: dove si colpisce si frantumano,
// i pezzi vicini si crepano, quelli rotti cadono e restano i buchi scuri. Il pavimento è fatto di piastrelle che saltano via.
let PANES = [[122, 125, 358, 390], [402, 118, 670, 392], [718, 118, 935, 385], [0, 150, 88, 382]];   // nella foto del garage (960×720)
const BGW = 960, BGH = 720; let FLOOR_ROWS = [430, 456, 486, 520, 560, 606, 660, 720];
// SFONDI (richiesta di Mat 19/12): foto 960×720 con i vetri/pareti che si rompono (panes) e le righe del pavimento (rows)
const ARENAS = [
    { id: 'garage', nm: 'GARAGE', src: 'arena.webp', aud: [{ r: [403, 190, 480, 300], da: 'l', s: 86 }, { r: [600, 190, 672, 300], da: 'r', s: 86 }, { r: [88, 190, 160, 300], da: 'l', s: 81 }], img: BG, panes: PANES, rows: FLOOR_ROWS, tr: ['', 'IL GARAGE TREMA!', 'L’ARENA CEDE!', 'CROLLA TUTTO!'] },
    { id: 'relax', nm: 'SALA RELAX', src: 'arena-relax.webp', aud: [{ r: [180, 104, 390, 164], da: 'b', s: 70 }, { r: [402, 104, 612, 164], da: 'b', s: 70 }], panes: [[194, 104, 393, 164], [442, 104, 640, 164], [179, 170, 675, 387]], rows: [420, 444, 472, 505, 545, 592, 650, 720], tr: ['', 'LA SALA TREMA!', 'LA SALA CEDE!', 'CROLLA TUTTO!'] },
    { id: 'amb', nm: 'AMBULATORIO', src: 'arena-amb.webp', aud: [{ r: [272, 192, 512, 266], da: 'b', s: 78 }, { r: [510, 192, 688, 266], da: 'b', s: 78 }], panes: [[268, 184, 457, 278], [494, 184, 675, 278], [683, 144, 810, 422]], rows: [476, 498, 524, 556, 594, 638, 684, 720], tr: ['', 'L’AMBULATORIO TREMA!', 'L’AMBULATORIO CEDE!', 'CROLLA TUTTO!'] },
    { id: 'centrale', nm: 'CENTRALE 118', src: 'arena-centrale.webp', aud: [{ r: [832, 170, 930, 300], da: 'l', s: 89 }, { r: [690, 150, 800, 290], da: 'b', s: 76 }], panes: [[343, 151, 490, 242], [501, 151, 643, 242], [357, 252, 468, 314], [519, 252, 627, 314], [696, 156, 793, 288]], rows: [440, 462, 490, 525, 568, 620, 680, 720], tr: ['', 'LA CENTRALE TREMA!', 'LA CENTRALE CEDE!', 'CROLLA TUTTO!'] },
    { id: 'camera', nm: 'CAMERA', src: 'arena-camera.webp', aud: [{ r: [395, 160, 590, 300], da: 'b', s: 84 }, { r: [690, 140, 740, 290], da: 'l', s: 73 }], panes: [[378, 122, 597, 317], [633, 122, 748, 310]], rows: [440, 460, 485, 515, 555, 605, 665, 720], tr: ['', 'LA CAMERA TREMA!', 'LA CAMERA CEDE!', 'CROLLA TUTTO!'] },
    { id: 'magazzino', nm: 'MAGAZZINO DIVISE', src: 'arena-magazzino.webp', aud: [{ r: [502, 180, 572, 300], da: 'l', s: 76 }, { r: [502, 180, 572, 300], da: 'r', s: 70 }], panes: [[318, 184, 418, 324], [490, 180, 576, 396]], rows: [480, 500, 525, 556, 594, 638, 684, 720], tr: ['', 'IL MAGAZZINO TREMA!', 'IL MAGAZZINO CEDE!', 'CROLLA TUTTO!'] }
];
let AR = ARENAS[0];
function arImg(a) { if(!a.img) { a.img = new Image(); a.img.src = a.src; } return a.img; }
function setArena(a) { AR = a || ARENAS[0]; BG = arImg(AR); PANES = AR.panes; FLOOR_ROWS = AR.rows; }
let LAST_AR = '';
function pickArena() { if(SEL.force) { const f = ARENAS.find(a => a.id === SEL.force); SEL.force = ''; if(f) { LAST_AR = f.id; return f; } } const l = ARENAS.filter(a => a.id !== LAST_AR); const a = l[Math.floor(Math.random() * l.length)]; LAST_AR = a.id; return a; }   // sempre a caso, mai lo stesso due volte di fila
function bgMap() { const k = Math.max((W + 20) / BGW, (H + 20) / BGH), bw = BGW * k, bh = BGH * k; return { k, ox: (W - bw) / 2, oy: H + 10 - bh }; }
function mkArena() {
    const A = { glass: [], tiles: [], frags: [], rubble: [], deb: [], fires: [], stage: 0, beam: 0, dark: 0, snd: 0, bits: [] };
    PANES.forEach(([x0, y0, x1, y1]) => {
        const C = 32, nx = Math.max(2, Math.round((x1 - x0) / C)), ny = Math.max(2, Math.round((y1 - y0) / C)), V = [];
        for(let j = 0; j <= ny; j++) { V[j] = []; for(let i = 0; i <= nx; i++) { const edge = i === 0 || j === 0 || i === nx || j === ny; V[j][i] = [x0 + (x1 - x0) * i / nx + (edge ? 0 : (Math.random() - .5) * C * .55), y0 + (y1 - y0) * j / ny + (edge ? 0 : (Math.random() - .5) * C * .55)]; } }
        const sh = []; for(let j = 0; j < ny; j++) for(let i = 0; i < nx; i++) {
            const a = V[j][i], b = V[j][i + 1], c = V[j + 1][i + 1], d = V[j + 1][i];
            (Math.random() < .5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]).forEach(t => sh.push({ t, st: 0, cr: 0, cx: (t[0][0] + t[1][0] + t[2][0]) / 3, cy: (t[0][1] + t[1][1] + t[2][1]) / 3, dx: 0, dy: 0, vx: 0, vy: 0, rot: 0, vr: 0, age: 0 }));
        }
        A.glass.push({ x0, y0, x1, y1, sh });
    });
    for(let r = 0; r < FLOOR_ROWS.length - 1; r++) {   // piastrelle in prospettiva: più grandi vicino
        const ya = FLOOR_ROWS[r], yb = FLOOR_ROWS[r + 1], wa = 30 + r * 7, wb = 30 + (r + 1) * 7, n = 22;
        for(let c = -n; c < n; c++) {
            const q = [[480 + c * wa, ya], [480 + (c + 1) * wa, ya], [480 + (c + 1) * wb, yb], [480 + c * wb, yb]];
            if(q[1][0] < -40 || q[0][0] > BGW + 40) continue;
            A.tiles.push({ q, r, st: 0, cx: (q[0][0] + q[2][0]) / 2, cy: (ya + yb) / 2, t: 0, vx: 0, vy: 0, z: 0, vz: 0, rot: 0, vr: 0, j: q.map(() => [(Math.random() - .5) * 5, (Math.random() - .5) * 5]) });
        }
    }
    for(let i = 0; i < 3; i++) A.fires.push({ x: 60 + Math.random() * (W - 120), on: .55 + i * .14 });
    return A;
}
// PUBBLICO (19/12, Mat): i colleghi sbucano da finestre e porte e guardano il round; ai colpi forti esultano
const AUD_IMG = {};
function audImg(c) { if(!AUD_IMG[c.id]) { const i = new Image(); i.src = c.img; AUD_IMG[c.id] = i; } return AUD_IMG[c.id]; }
function audStep(A, dt) {
    const spots = AR.aud || []; if(!spots.length) return;
    if(!A.aud) A.aud = spots.map((sp, i) => ({ sp, c: null, u: 0, st: 'off', t: 1 + i * 1.7 + Math.random() * 2, ch: 0 }));
    const busy = A.aud.map(a => a.c && a.c.id), fighters = R.f.map(f => f.ch.id);
    A.aud.forEach(a => {
        a.t -= dt; a.ch = Math.max(0, a.ch - dt);
        if(a.st === 'off' && a.t <= 0) { const pool = ROSTER().filter(c => c.img && !fighters.includes(c.id) && !busy.includes(c.id)); if(pool.length) { a.c = pool[Math.floor(Math.random() * pool.length)]; audImg(a.c); a.st = 'in'; a.t = 3 + Math.random() * 4; } else a.t = 3; }
        else if(a.st === 'in') { a.u = Math.min(1, a.u + dt * 2.2); if(a.t <= 0) a.st = 'out'; }
        else if(a.st === 'out') { a.u = Math.max(0, a.u - dt * 3); if(!a.u) { a.st = 'off'; a.c = null; a.t = 1.5 + Math.random() * 4; } }
    });
}
function audCheer(A) { (A && A.aud || []).forEach(a => { if(a.st === 'in') a.ch = .7; }); }
function drawAud(ctx, A) {   // nelle coordinate della foto
    (A.aud || []).forEach(a => {
        if(!a.c || a.u <= 0) return; const im = AUD_IMG[a.c.id]; if(!im || !im.complete || !im.naturalWidth) return;
        const [x0, y0, x1, y1] = a.sp.r, s = a.sp.s, e = 1 - Math.pow(1 - a.u, 3), t = performance.now() / 1000, hop = a.ch ? Math.abs(Math.sin(a.ch * 18)) * s * .18 : 0;
        let x, y, rot = 0;
        if(a.sp.da === 'b') { x = (x0 + x1) / 2 - s / 2 + Math.sin(t * .7 + x0) * (x1 - x0 - s) * .3; y = y1 - s * .72 * e - hop; }
        else if(a.sp.da === 'l') { x = x0 - s + s * .62 * e; y = y0 + (y1 - y0) * .25 - hop; rot = .18; }
        else { x = x1 - s * .62 * e; y = y0 + (y1 - y0) * .25 - hop; rot = -.18; }
        ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
        ctx.translate(x + s / 2, y + s / 2); ctx.rotate(rot + Math.sin(t * 2 + x0) * .05);
        ctx.globalAlpha = .93; ctx.drawImage(im, -s / 2, -s / 2, s, s);
        if(a.sp.da === 'b') { ctx.fillStyle = 'rgba(0,0,0,.1)'; ctx.fillRect(-s / 2, -s / 2, s, s); }   // un po' in ombra, dietro al vetro
        ctx.restore();
        if(a.ch > .3) { ctx.save(); ctx.font = `${Math.round(s * .32)}px Arial`; ctx.textAlign = 'center'; ctx.fillText(['👏', '🔥', '😱', '💪'][Math.floor(x0) % 4], x + s / 2, y - 4); ctx.restore(); }
    });
}
function arenaLevel() {
    if(!R || !R.arena) return 0;
    const [a, b] = R.f;
    return Math.min(1, ((R.dmgBase || 0) + 200 - a.hp - b.hp) / 260 + (R.round - 1) * .08);
}
function glassPing(A) { const n = performance.now(); if(n - A.snd > 90) { A.snd = n; beep(2400 + Math.random() * 1800, .06, 'triangle', .03, 1200); if(Math.random() < .5) noise(.08, .25); } }
function breakGlass(A, x, y, rad) {   // x,y sullo schermo: rompe i pezzi vicini, crepa quelli attorno
    const m = bgMap(), bx = (x - m.ox) / m.k, by = (y - m.oy) / m.k, r = rad / m.k; let n = 0;
    A.glass.forEach(g => {
        if(bx < g.x0 - r * 1.8 || bx > g.x1 + r * 1.8 || by < g.y0 - r * 1.8 || by > g.y1 + r * 1.8) return;
        webCrack(A, g, Math.max(g.x0 + 4, Math.min(g.x1 - 4, bx)), Math.max(g.y0 + 4, Math.min(g.y1 - 4, by)), r * 2.2);
        g.sh.forEach(q => {
            if(q.st) return; const d = Math.hypot(q.cx - bx, q.cy - by);
            if(d < r * (.75 + Math.random() * .35)) { q.st = 1; const a = Math.atan2(q.cy - by, q.cx - bx); q.vx = Math.cos(a) * (60 + Math.random() * 160); q.vy = -80 + Math.sin(a) * 90 - Math.random() * 60; q.vr = (Math.random() - .5) * 9; n++; }
            else if(d < r * 1.9) q.cr = Math.max(q.cr, 1 - d / (r * 1.9) + .25);
        });
    });
    if(n) { glassPing(A); const wx = x, wy = y; for(let i = 0; i < Math.min(18, n * 2); i++) R.parts.push({ x: wx + (Math.random() - .5) * rad * 1.4, y: wy + (Math.random() - .5) * rad, vx: (Math.random() - .5) * 240, vy: -40 - Math.random() * 160, life: .5 + Math.random() * .5, max: 1, ty: 'spark', col: i % 3 ? '#e0f2fe' : '#fff', sz: 1 + Math.random() * 2 }); }
}
function webCrack(A, g, cx, cy, rr) {   // ragnatela: raggi spezzati dal punto colpito + anelli, tagliati dentro la vetrata
    if(!A.webs) A.webs = []; if(A.webs.length > 40) return;
    const nr = 7 + Math.floor(Math.random() * 5), rays = [];
    for(let i = 0; i < nr; i++) { const a = i / nr * Math.PI * 2 + (Math.random() - .5) * .5, len = rr * (.55 + Math.random() * .6), pts = [[cx, cy]]; let px = cx, py = cy;
        for(let k = 1; k <= 4; k++) { const d = len * k / 4, aa = a + (Math.random() - .5) * .35; px = cx + Math.cos(aa) * d; py = cy + Math.sin(aa) * d; pts.push([px, py]); } rays.push(pts); }
    A.webs.push({ g, rays, rings: [.25, .5, .8].map(f => f * rr * (.8 + Math.random() * .3)), cx, cy });
}
function jag(pts, amt) { return pts.map(p => [p[0] + (Math.random() - .5) * amt, p[1] + (Math.random() - .5) * amt]); }
function makeFrags(A, t, bx) {   // la piastrella si spacca in 5-7 pezzi irregolari con la vera texture del pavimento
    const q = t.q, c = [t.cx + (Math.random() - .5) * 8, t.cy + (Math.random() - .5) * 5], ring = [];
    for(let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; ring.push(a, [(a[0] + b[0]) / 2 + (Math.random() - .5) * 7, (a[1] + b[1]) / 2 + (Math.random() - .5) * 5]); }
    const tris = ring.map((p, i) => [c, p, ring[(i + 1) % 8]]), shards = [];
    for(let i = 0; i < tris.length; i++) { if(Math.random() < .45 && i + 1 < tris.length) { shards.push([c, ring[i], ring[(i + 1) % 8], ring[(i + 2) % 8]]); i++; } else shards.push(tris[i]); }
    shards.forEach(pts => {
        const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length, out = Math.atan2(cy - t.cy + (Math.random() - .5) * 8, cx - bx + (cx - t.cx) * .5);
        A.frags.push({ pts: pts.map(p => [p[0] - cx, p[1] - cy]), cx, cy, dx: 0, dy: 0, z: 0, vz: 220 + Math.random() * 480, vx: (cx - bx) * .6 + Math.cos(out) * 50 + (Math.random() - .5) * 120, vy: (Math.random() - .5) * 60, rot: 0, vr: (Math.random() - .5) * 13, st: 0, bn: 0, sh: Math.random() });
    });
    if(A.frags.length > 170) A.frags.splice(0, A.frags.length - 170);
}
function popTiles(A, x, count, wide) {   // fa saltare le piastrelle del pavimento vicino a x (schermo)
    const m = bgMap(), bx = (x - m.ox) / m.k; let c = 0;
    const cand = A.tiles.filter(t => !t.st && t.r >= 3 && Math.abs(t.cx - bx) < (wide || 110) * (1 + t.r * .1)).sort(() => Math.random() - .5);
    for(const t of cand) {
        if(c++ >= count) break;
        t.st = 2; makeFrags(A, t, bx);
        const ring = [t.q[0], t.q[1], t.q[2], t.q[3]], cx = t.cx, cy = t.cy;   // buco con il bordo sbriciolato
        t.hole = []; for(let i = 0; i < 4; i++) { const a = ring[i], b = ring[(i + 1) % 4]; t.hole.push([a[0] + (Math.random() - .5) * 8, a[1] + (Math.random() - .5) * 6]); for(let k = 1; k < 3; k++) t.hole.push([a[0] + (b[0] - a[0]) * k / 3 + (Math.random() - .5) * 9, a[1] + (b[1] - a[1]) * k / 3 + (Math.random() - .5) * 7]); }
        t.stones = [0, 1, 2, 3].map(() => [cx + (Math.random() - .5) * (t.q[1][0] - t.q[0][0]) * .7, cy + (Math.random() - .5) * 10, 1.5 + Math.random() * 2.5]);
        dust(t.cx * m.k + m.ox, Math.min(FLOOR, t.cy * m.k + m.oy), 3);
    }
    if(c) { noise(.18, .4); beep(95 + Math.random() * 60, .1, 'square', .05, 40); }
}
function debris(A, x, n, big) {   // calcinacci dal soffitto
    for(let i = 0; i < n; i++) { const r = (big ? 6 : 3) + Math.random() * (big ? 9 : 5), nv = 5 + (Math.random() * 3 | 0), sh = [];
        for(let k = 0; k < nv; k++) { const a = k / nv * Math.PI * 2, rr = r * (.6 + Math.random() * .5); sh.push([Math.cos(a) * rr, Math.sin(a) * rr * .8]); }
        A.deb.push({ x: x + (Math.random() - .5) * (big ? 260 : 80), y: -20 - Math.random() * 120, vx: (Math.random() - .5) * 60, vy: Math.random() * 120, r, sh, bn: 0, rot: Math.random() * 6, vr: (Math.random() - .5) * 8, c: ['#9ca3af', '#a8a29e', '#d6d3d1', '#78716c'][i % 4] }); }
}
function arenaHit(x, y, k) {   // chiamata dai colpi e dalle esplosioni
    const A = R && R.arena; if(!A) return;
    const L = arenaLevel();
    if(Math.random() < .35 + L * .6 + k * .3) breakGlass(A, x, Math.min(y, FLOOR - 40), (20 + 46 * k) * (.7 + L * 1.4));
    if(k >= .6 && (L > .08 || Math.random() < .4)) popTiles(A, x, Math.round(1 + k * 2 + L * 5));
    if(L > .2 && Math.random() < .25 + L * .5) debris(A, x, Math.round(2 + L * 6), false);
}
function arenaStep(dt) {
    const A = R.arena, L = arenaLevel(), m = bgMap();
    audStep(A, dt);
    const st = L >= .78 ? 3 : L >= .5 ? 2 : L >= .25 ? 1 : 0;
    if(st > A.stage) {   // il garage cede: un'intera vetrata esplode e il pavimento salta
        A.stage = st; shake(18, .7); noise(.6, .6); beep(60, .6, 'sawtooth', .12, 30); vib([60, 30, 120]);
        txt(R, W / 2, 130, AR.tr[st], '#f87171', 22);
        const g = A.glass[Math.floor(Math.random() * A.glass.length)], gx = (g.x0 + g.x1) / 2 * m.k + m.ox, gy = (g.y0 + g.y1) / 2 * m.k + m.oy;
        breakGlass(A, gx, gy, (90 + st * 55) * m.k);
        popTiles(A, W * (.25 + Math.random() * .5), 8 + st * 8, 180);
        debris(A, W * (.2 + Math.random() * .6), 6 + st * 5, true);
        if(st === 3) A.beam = .001;
    }
    if(A.beam && A.beam < 1) A.beam = Math.min(1, A.beam + dt * 1.6);
    if(L > .45 && Math.random() < dt * L * 1.2) debris(A, Math.random() * W, 1 + Math.round(Math.random()), false);
    if(L > .3 && Math.random() < dt * L * 1.5) popTiles(A, 60 + Math.random() * (W - 120), 1, 60);
    A.dark = L > .4 && Math.random() < dt * 6 * (L - .3) ? .08 + Math.random() * .12 : Math.max(0, A.dark - dt);
    // vetri che cadono
    A.glass.forEach(g => g.sh.forEach(q => {
        if(q.st !== 1) return;
        q.age += dt; q.vy += 1500 * dt; q.dx += q.vx * dt; q.dy += q.vy * dt; q.rot += q.vr * dt;
        if(q.cy + q.dy > 430 + Math.random() * 120) { q.st = 2; const gx = (q.cx + q.dx) * m.k + m.ox;   // si frantuma a terra: pezzetti che scivolano e brillano
            for(let i = 0, nb = 2 + (Math.random() * 3 | 0); i < nb; i++) A.bits.push({ x: gx, y: FLOOR + 4 + Math.random() * 16, r: 1.5 + Math.random() * 3.5, rot: Math.random() * 6, vx: (Math.random() - .5) * 260, vr: (Math.random() - .5) * 10, gl: Math.random() * 6 });
            if(Math.random() < .3) glassPing(A); if(A.bits.length > 140) A.bits.splice(0, A.bits.length - 140); }
    }));
    // frammenti di piastrella: volano, rimbalzano, si fermano a terra e restano
    A.frags.forEach(fr => {
        if(fr.st) return;
        fr.vz -= 1700 * dt; fr.z += fr.vz * dt; fr.dx += fr.vx * dt; fr.dy += fr.vy * dt; fr.rot += fr.vr * dt;
        if(fr.z <= 0) {
            fr.z = 0;
            if(fr.vz < -160 && fr.bn < 2) { fr.vz = -fr.vz * .34; fr.vx *= .55; fr.vy *= .55; fr.vr *= .5; fr.bn++; if(Math.random() < .4) { dust(fr.cx * m.k + m.ox + fr.dx * m.k, Math.min(FLOOR + 8, (fr.cy + fr.dy) * m.k + m.oy), 1); beep(260 + Math.random() * 300, .03, 'triangle', .025, 120); } }
            else { fr.st = 1; fr.vz = 0; }
        }
    });
    A.bits.forEach(d => { if(d.vx) { d.x += d.vx * dt; d.rot += d.vr * dt; const k = Math.pow(.02, dt); d.vx *= k; d.vr *= k; if(Math.abs(d.vx) < 4) d.vx = 0; } });
    A.deb = A.deb.filter(d => {
        d.vy += GRAV * .7 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt;
        if(d.y >= FLOOR + 10 - d.r * .4) {
            if(!d.bn && d.r > 4) { d.bn = 1; d.y = FLOOR + 10 - d.r * .4; d.vy = -d.vy * .3; d.vx = (Math.random() - .5) * 120; d.vr *= -.6; dust(d.x, FLOOR + 6, d.r > 8 ? 2 : 1); return true; }   // rimbalza una volta, sbuffo di polvere
            A.rubble.push({ x: d.x, y: FLOOR + 12 - Math.random() * 6, r: d.r, rot: d.rot, c: d.c, sh: d.sh }); if(A.rubble.length > 70) A.rubble.shift(); return false; }
        return true;
    });
}
function drawChunk(ctx, d) {   // pezzo di intonaco: forma irregolare, lato chiaro in alto, scuro in basso
    ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot); ctx.beginPath();
    if(d.sh) d.sh.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); else ctx.rect(-d.r / 2, -d.r / 2, d.r, d.r * .8);
    ctx.closePath(); ctx.fillStyle = d.c; ctx.fill();
    const g = ctx.createLinearGradient(0, -d.r, 0, d.r); g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(0,0,0,.35)'); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(30,28,25,.5)'; ctx.lineWidth = .8; ctx.stroke(); ctx.restore();
}
function tri(ctx, t, jx) { ctx.beginPath(); ctx.moveTo(t[0][0], t[0][1]); ctx.lineTo(t[1][0], t[1][1]); ctx.lineTo(t[2][0], t[2][1]); ctx.closePath(); }
function drawFrag(ctx, fr) {
    if(fr.z > 2) { ctx.fillStyle = `rgba(0,0,0,${Math.max(.08, .3 - fr.z / 500)})`; ctx.beginPath(); ctx.ellipse(fr.cx + fr.dx, fr.cy + fr.dy + 2, 9, 4, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.save(); ctx.translate(fr.cx + fr.dx, fr.cy + fr.dy - fr.z * .55); ctx.rotate(fr.rot); ctx.scale(1, .86);
    ctx.beginPath(); fr.pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
    ctx.save(); ctx.clip();
    if(BG.complete && BG.naturalWidth) ctx.drawImage(BG, -fr.cx, -fr.cy, BGW, BGH); else { ctx.fillStyle = '#9a9791'; ctx.fillRect(-30, -30, 60, 60); }   // la vera texture del pavimento
    ctx.fillStyle = `rgba(0,0,0,${.05 + fr.sh * .16})`; ctx.fillRect(-40, -40, 80, 80);
    const g = ctx.createLinearGradient(-12, -12, 12, 12); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(0,0,0,.25)'); ctx.fillStyle = g; ctx.fillRect(-40, -40, 80, 80);
    ctx.restore();
    ctx.strokeStyle = 'rgba(40,38,34,.85)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
}
// FLUIDITÀ (19/12): quello che resta fermo (buchi nel pavimento, pezzi a terra, vetri rotti e crepe) si disegna UNA volta
// su una tela a parte e si ridisegna solo quando cambia qualcosa; prima si ridisegnava tutto a ogni fotogramma (20 fps ad arena distrutta)
const LAYER_K = 1.5;
function arenaSig(A) {
    let h = 0, c = 0, f = 0, s = 0;
    A.tiles.forEach(q => { if(q.st === 2) h++; });
    A.frags.forEach(fr => { if(fr.st === 1) f++; });
    A.glass.forEach(g => g.sh.forEach(q => { if(q.st === 2 || (q.st === 1 && q.age > 1.3)) c++; else if(q.st === 0 && q.cr > .3) s += Math.round(q.cr * 10); }));
    return h + '|' + f + '|' + c + '|' + s + '|' + A.frags.length + '|' + (A.webs ? A.webs.length : 0);
}
function paintStatic(A) {   // a pezzi: disegna sulla tela solo quello che è cambiato dall'ultima volta (la tela non si cancella)
    if(!A.layer) { A.layer = document.createElement('canvas'); A.layer.width = BGW * LAYER_K; A.layer.height = BGH * LAYER_K; }
    const c = A.layer.getContext('2d'); c.setTransform(LAYER_K, 0, 0, LAYER_K, 0, 0); c.lineJoin = 'round';
    // buchi delle piastrelle saltate: sottofondo scuro, bordo sbriciolato, sassolini
    A.tiles.forEach(q => {
        if(q.st !== 2 || !q.hole || q.pt) return; q.pt = 1;
        c.beginPath(); q.hole.forEach((pt, i) => i ? c.lineTo(pt[0], pt[1]) : c.moveTo(pt[0], pt[1])); c.closePath();
        const g = c.createLinearGradient(0, q.cy - 14, 0, q.cy + 14); g.addColorStop(0, '#2b2824'); g.addColorStop(1, '#4d4944'); c.fillStyle = g; c.fill();
        c.save(); c.clip(); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(q.q[0][0] - 10, q.q[0][1] - 4, q.q[2][0] - q.q[0][0] + 30, 8); c.restore();
        c.strokeStyle = 'rgba(225,222,214,.55)'; c.lineWidth = 1.4; c.stroke();
        q.stones.forEach(st => { c.fillStyle = '#6b665f'; c.beginPath(); c.arc(st[0], st[1], st[2], 0, Math.PI * 2); c.fill(); });
    });
    A.frags.forEach(fr => { if(fr.st === 1 && !fr.pt) { fr.pt = 1; drawFrag(c, fr); } });
    (A.webs || []).forEach(w => { if(w.pt) return; w.pt = 1; const g = w.g;
        c.save(); c.beginPath(); c.rect(g.x0, g.y0, g.x1 - g.x0, g.y1 - g.y0); c.clip();
        c.lineCap = 'round';
        w.rays.forEach(pts => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]));
            c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1.6; c.stroke(); c.strokeStyle = 'rgba(240,250,255,.75)'; c.lineWidth = .8; c.stroke(); });
        w.rings.forEach((rr, ri) => { c.beginPath(); w.rays.forEach((pts, i) => { const k = Math.min(pts.length - 1, 1 + ri), p = pts[k]; i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }); c.closePath(); c.strokeStyle = 'rgba(235,248,255,.45)'; c.lineWidth = .7; c.stroke(); });
        const gl = c.createRadialGradient(w.cx, w.cy, 0, w.cx, w.cy, 14); gl.addColorStop(0, 'rgba(255,255,255,.55)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gl; c.fillRect(w.cx - 14, w.cy - 14, 28, 28);
        c.restore(); });
    // vetri: crepe nei pezzi vicini, buchi scuri dove sono caduti
    const hole = q => q.st === 2 || (q.st === 1 && q.age > 1.3), fresh = [];
    A.glass.forEach(g => g.sh.forEach(q => {
        if(hole(q)) { if(!q.ph) { q.ph = 1; fresh.push([g, q]); tri(c, q.t); const hg = c.createLinearGradient(0, g.y0, 0, g.y1); hg.addColorStop(0, '#0b1220'); hg.addColorStop(1, '#1c1a17'); c.fillStyle = hg; c.fill(); c.strokeStyle = hg; c.lineWidth = 1.2; c.stroke(); } }
        else if(q.st === 0 && q.cr > .3 && q.cr > (q.pc || 0) + .08) { const d = q.cr - (q.pc || 0); q.pc = q.cr; tri(c, q.t); c.fillStyle = `rgba(200,230,255,${d * .07})`; c.fill(); c.strokeStyle = `rgba(235,248,255,${Math.min(.55, .15 + d * .4)})`; c.lineWidth = .9; c.stroke(); }
    }));
    // bordi lucidi tra buco e vetro ancora intero (solo attorno ai pezzi appena caduti)
    const todo = new Set(); fresh.forEach(([g, q]) => { if(!q.nb) q.nb = g.sh.filter(o => o !== q && Math.hypot(o.cx - q.cx, o.cy - q.cy) < 60); todo.add(q); q.nb.forEach(o => { if(hole(o)) { if(!o.nb) o.nb = g.sh.filter(x => x !== o && Math.hypot(x.cx - o.cx, x.cy - o.cy) < 60); todo.add(o); } }); });
    todo.forEach(q => { for(let e = 0; e < 3; e++) { const p1 = q.t[e], p2 = q.t[(e + 1) % 3], mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2;
        const nb = q.nb.some(o => !hole(o) && Math.hypot(o.cx - mx, o.cy - my) < 22); if(nb) { c.strokeStyle = 'rgba(225,240,250,.8)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.stroke(); } } });
}
function drawArenaBack(ctx) {   // dietro ai lottatori: vetri rotti, buchi nel pavimento, macerie, fuoco
    const A = R.arena, L = arenaLevel(), t = performance.now() / 1000, m = bgMap(), now = performance.now();
    const sig = arenaSig(A);
    if(sig !== A.sig && (!A.paintT || now - A.paintT > 60)) { A.sig = sig; A.paintT = now; paintStatic(A); }
    ctx.save(); ctx.translate(m.ox, m.oy); ctx.scale(m.k, m.k); ctx.lineJoin = 'round';
    if(A.layer && A.sig) ctx.drawImage(A.layer, 0, 0, BGW, BGH);
    drawAud(ctx, A);
    // pezzi di vetro che cadono: trasparenti e lucidi
    A.glass.forEach(g => g.sh.forEach(q => {
        if(q.st !== 1 || q.age > 1.3) return;
        ctx.save(); ctx.translate(q.cx + q.dx, q.cy + q.dy); ctx.rotate(q.rot); ctx.translate(-q.cx, -q.cy); tri(ctx, q.t);
        ctx.save(); ctx.clip(); if(BG.complete && BG.naturalWidth) ctx.drawImage(BG, 0, 0, BGW, BGH);
        const sh = .25 + .35 * Math.abs(Math.sin(q.rot * 2)); ctx.fillStyle = `rgba(210,235,250,${sh})`; ctx.fillRect(q.cx - 40, q.cy - 40, 80, 80); ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.1; ctx.stroke(); ctx.restore();
    }));
    ctx.restore();
    // macerie e pezzetti di vetro a terra
    const tg = performance.now() / 1000;
    A.bits.forEach(d => { ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot); const gl = .45 + .4 * Math.max(0, Math.sin(tg * 2.3 + (d.gl || 0))); ctx.fillStyle = `rgba(215,240,255,${gl})`; ctx.beginPath(); ctx.moveTo(-d.r, d.r * .4); ctx.lineTo(0, -d.r); ctx.lineTo(d.r * 1.2, d.r * .3); ctx.closePath(); ctx.fill(); ctx.restore(); });
    A.rubble.forEach(d => { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(d.x + 2, d.y + d.r * .45, d.r * 1.1, d.r * .3, 0, 0, Math.PI * 2); ctx.fill(); drawChunk(ctx, d); });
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
function drawArenaFront(ctx) {   // davanti: piastrelle in volo, calcinacci che cadono, trave crollata, fumo, luci che saltano
    const A = R.arena, L = arenaLevel(), m = bgMap();
    ctx.save(); ctx.translate(m.ox, m.oy); ctx.scale(m.k, m.k);
    A.frags.forEach(fr => { if(fr.st === 0) drawFrag(ctx, fr); });
    ctx.restore();
    A.deb.forEach(d => drawChunk(ctx, d));
    if(A.beam) {   // trave del soffitto che si stacca da un lato
        const k = A.beam, ang = .32 * (1 - Math.pow(1 - k, 3));
        ctx.save(); ctx.translate(W - 10, 6); ctx.rotate(ang); ctx.fillStyle = '#44403c'; ctx.fillRect(-W * .62, 0, W * .62, 18); ctx.fillStyle = '#292524'; ctx.fillRect(-W * .62, 14, W * .62, 4);
        for(let x = -W * .6; x < 0; x += 34) { ctx.fillStyle = '#1c1917'; ctx.beginPath(); ctx.arc(x, 9, 3, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
        if(k < 1 && Math.random() < .5) debris(A, W * .5 + Math.random() * W * .3, 1, false);
        if(Math.random() < .05) sparks(W * .4 + Math.random() * W * .2, 40 + Math.random() * 60, 6, ['#fde047', '#fff']);   // fili elettrici
    }
    if(L > .15) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(60,55,50,${L * .4})`); g.addColorStop(.6, `rgba(60,55,50,${L * .1})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if(A.dark > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(.6, A.dark * 4)})`; ctx.fillRect(-VX, 0, VW, H); }
}
function iceBreak(f) { sparks(f.x, f.y - 140 * SC, 26, ['#e0f2fe', '#7dd3fc', '#fff']); noise(.2, .4); beep(2200, .15, 'triangle', .06, 600); txt(R, f.x, FLOOR - 285, 'SGELATO', '#bae6fd', 16); }
// artigliate profonde: sfregi sul colpito e sangue che cola dai bordi dello schermo
function bloodFx(a, d) {
    const drips = [], P = (side, n) => { for(let i = 0; i < n; i++) drips.push({ side, pos: Math.random(), w: 3 + Math.random() * 7, max: side === 0 ? .18 + Math.random() * .45 : .12 + Math.random() * .4, spd: .05 + Math.random() * .09, dl: Math.random() * 1.4 }); };
    P(0, 26); P(1, 10); P(2, 10);
    R.blood = { t: 0, drips };
    (R.slash = R.slash || []).push({ x: d.x, y: d.y - 150 * SC, fc: a.face, t: 0 });
    R.big = null; shake(10, .35); noise(.3, .5); beep(90, .35, 'sawtooth', .1, 40); vib([40, 30, 80]);
    for(let i = 0; i < 28; i++) R.parts.push({ x: d.x, y: d.y - 150 * SC + (Math.random() - .5) * 80, vx: a.face * (80 + Math.random() * 360), vy: -200 + Math.random() * 260, life: .7, max: .7, ty: 'spark', col: i % 3 ? '#b91c1c' : '#ef4444', sz: 3 });
}
function drawSlash(ctx, dt) {
    R.slash = (R.slash || []).filter(q => { q.t += dt; if(q.t > 1.6) return false; const al = Math.min(1, (1.6 - q.t) / .8);
        ctx.save(); ctx.lineCap = 'round'; ctx.globalAlpha = al; ctx.shadowColor = '#7f1d1d'; ctx.shadowBlur = 10;
        for(let i = 0; i < 3; i++) { const x0 = q.x + (i - 1) * 26 * SC * q.fc, y0 = q.y - 80 * SC + i * 6, x1 = x0 - q.fc * 30 * SC, y1 = y0 + 170 * SC; ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + q.fc * 22 * SC, (y0 + y1) / 2, x1, y1); ctx.stroke(); ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 5; ctx.stroke(); }
        ctx.restore(); return true; });
}
function drawBlood(ctx, dt) {
    const B = R.blood; if(!B) return; B.t += dt;
    const al = Math.min(1, B.t / .35) * (B.t > 5 ? Math.max(0, 1 - (B.t - 5) / 1.8) : 1); if(al <= 0) { if(B.t > 7) R.blood = null; return; }
    ctx.save(); ctx.globalAlpha = al;
    const t = Math.min(1, B.t / 1.2), e = 46 + 26 * t;
    [[0, 0, 0, e], [0, H, 0, H - e], [0, 0, e, 0], [VW, 0, VW - e, 0]].forEach(([x0, y0, x1, y1]) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(127,0,10,.85)'); g.addColorStop(1, 'rgba(127,0,10,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, H); });
    ctx.lineCap = 'round';
    B.drips.forEach(d => {
        const k = Math.max(0, B.t - d.dl); if(k <= 0) return; const L = Math.min(d.max, d.spd * k * (1 + Math.min(1, k) * .5)) * (d.side === 0 ? H : VW * .6);
        let x, y, x2, y2; if(d.side === 0) { x = d.pos * VW; y = 0; x2 = x; y2 = L; } else if(d.side === 1) { x = 0; y = d.pos * H * .7; x2 = L * .35; y2 = y + L * .8; } else { x = VW; y = d.pos * H * .7; x2 = x - L * .35; y2 = y + L * .8; }
        ctx.strokeStyle = '#8b0010'; ctx.lineWidth = d.w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.arc(x2, y2, d.w * .85, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(254,202,202,.55)'; ctx.beginPath(); ctx.arc(x2 - d.w * .25, y2 - d.w * .25, d.w * .25, 0, 7); ctx.fill();
    });
    ctx.restore();
}
function draw(dt) {
    const cv = $r('rxCv'), ctx = cv.getContext('2d');
    ctx.setTransform(cv.width / VW, 0, 0, cv.height / H, 0, 0);
    ctx.save();
    if(R.shT > 0) ctx.translate((Math.random() - .5) * R.shA, (Math.random() - .5) * R.shA);
    if(R.zoom > .001) { ctx.translate(VW / 2, H * .62); ctx.scale(1 + R.zoom, 1 + R.zoom); ctx.translate(-VW / 2, -H * .62); R.zoom = Math.max(0, R.zoom - dt * .22); }   // colpo forte: la scena si avvicina un attimo
    let cutE = 0, cutF = null;
    if(R.cut) {   // primo piano sul lottatore che evolve
        const t = R.cut.t; cutF = R.cut.f; cutE = t < .7 ? (t / .7) * (t / .7) * (3 - 2 * (t / .7)) : t > EVO_T - .5 ? Math.max(0, (EVO_T - t) / .5) : 1;
        const z = 1 + .45 * cutE, px = VX + cutF.x, py = cutF.y - 118 * SC, cx = px + (VW / 2 - px) * cutE, cy = py + (H * .5 - py) * cutE;
        ctx.translate(cx, cy); ctx.scale(z, z); ctx.translate(-px, -py);
    }
    ctx.translate(VX, 0);
    // sfondo: foto al centro + copie specchiate ai lati + velo scuro, preparati UNA volta su una tela (prima: 3 immagini e un velo a schermo intero a ogni fotogramma)
    const cvEl = ctx.canvas, key = VW + 'x' + H + '|' + cvEl.width + 'x' + cvEl.height + '|' + (BG && BG.src) + '|' + (BG.complete && BG.naturalWidth ? 1 : 0);
    if(!BGC.cv || BGC.key !== key) {
        BGC.key = key; BGC.cv = BGC.cv || document.createElement('canvas'); BGC.cv.width = cvEl.width; BGC.cv.height = cvEl.height;
        const c = BGC.cv.getContext('2d'); c.setTransform(cvEl.width / VW, 0, 0, cvEl.height / H, 0, 0); c.translate(VX, 0);
        if(BG.complete && BG.naturalWidth) {
            const m = bgMap(), bw = BGW * m.k, bh = BGH * m.k;
            for(let i = -Math.ceil((VX + 10) / bw); i <= Math.ceil((VX + 10) / bw); i++) {
                c.save(); if(Math.abs(i) % 2) { const cx = m.ox + bw * i + bw / 2; c.translate(cx, 0); c.scale(-1, 1); c.translate(-cx, 0); } c.drawImage(BG, m.ox + bw * i, m.oy, bw, bh); c.restore();
            }
        } else { c.fillStyle = '#334155'; c.fillRect(-VX, 0, VW, H); }
        c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(-VX, 0, VW, H);
    }
    ctx.drawImage(BGC.cv, -VX, 0, VW, H);
    if(R.arena) { arenaStep(dt); drawArenaBack(ctx); }
    if(R.superT > 0) { ctx.fillStyle = `rgba(10,0,30,${Math.min(.75, R.superT * 2)})`; ctx.fillRect(-VX, 0, VW, H); }
    const order = R.f.slice().sort((a, b) => (a.act === 'hit' || a.ko ? -1 : 0) - (b.act === 'hit' || b.ko ? -1 : 0));
    if(cutF) {
        order.filter(f => f !== cutF).forEach(f => drawFighter(ctx, f, dt));
        ctx.fillStyle = `rgba(10,0,5,${.62 * cutE})`; ctx.fillRect(-VX - 400, -400, VW + 800, H + 800);
        const gl = ctx.createRadialGradient(cutF.x, cutF.y - 130 * SC, 10, cutF.x, cutF.y - 130 * SC, 230 * SC); gl.addColorStop(0, `rgba(185,28,28,${.5 * cutE * (.8 + .2 * Math.sin(performance.now() / 120))})`); gl.addColorStop(1, 'rgba(127,29,29,0)');
        ctx.fillStyle = gl; ctx.fillRect(cutF.x - 300, cutF.y - 450, 600, 560);
        drawFighter(ctx, cutF, dt);
    } else order.forEach(f => drawFighter(ctx, f, dt));
    R.f.forEach(f => drawProj(ctx, f));
    drawSlash(ctx, dt);
    drawParts(ctx, dt);
    if(R.arena) drawArenaFront(ctx);
    ctx.restore();
    ctx.save(); ctx.translate(VX, 0); drawHud(ctx); ctx.restore();
    drawBlood(ctx, dt);
    if(R.cut) {   // bande da film e didascalia
        const t = R.cut.t, e = Math.min(1, t / .5, (EVO_T - t) / .4), bh = H * .13 * Math.max(0, e); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, bh); ctx.fillRect(0, H - bh, VW, bh);
        const cap = t < 1.6 ? 'QUALCOSA STA CAMBIANDO…' : t < 2.9 ? 'EVOLUZIONE!' : (R.cut.f.ch.nick || '') + (isBia(R.cut.f) ? ' RETTILE!' : isGio(R.cut.f) ? ' SUPER FORZA!' : isMic(R.cut.f) ? ' GOMMA UMANA!' : ' DEMONE!');
        ctx.font = '14px "Press Start 2P", monospace'; ctx.textAlign = 'center'; ctx.lineWidth = 6; ctx.strokeStyle = '#000'; ctx.strokeText(cap, VW / 2, H - bh - 16); ctx.fillStyle = t < 1.6 ? '#fca5a5' : '#ef4444'; ctx.fillText(cap, VW / 2, H - bh - 16);
    }
    const sb = $r('rxSup'); if(sb) sb.classList.toggle('full', R.me.en >= 100);
    const eb = $r('rxEvo'); if(eb) eb.style.display = canEvo(R.me) ? 'block' : 'none';
}

// ═══════════════════════════════════════════════════════════════════════════
// INCONTRO: round, tempo, computer
// ═══════════════════════════════════════════════════════════════════════════
function fit() {
    const cv = $r('rxCv'); if(!cv || !R) return;
    const land = innerWidth > innerHeight * 1.05, dpr = Math.min(2, devicePixelRatio || 1);
    document.documentElement.classList.toggle('rx-land', land);
    let w, h;
    if(land) {   // telefono in orizzontale: tutto lo schermo è il garage (arena larga uguale per tutti, ai lati si vede solo lo sfondo); i comandi stanno SOPRA il gioco
        H = 480; SC = 1; VW = Math.max(640, 480 * innerWidth / innerHeight); VX = (VW - 640) / 2; w = innerWidth; h = w * 480 / VW;
        if(h > innerHeight) { h = innerHeight; w = h * VW / 480; }
    } else {   // in verticale il garage si allunga verso l'alto (fino a 640 × 640) per usare lo schermo; i comandi restano sotto
        const pad = 220, avail = innerHeight - pad; w = Math.min(innerWidth, avail * 4 / 3, 760);
        H = Math.round(Math.max(480, Math.min(640, 640 * avail / w))); SC = 1 + (H - 480) / 480 * .9; VW = 640; VX = 0; h = w * H / VW;
    }
    FLOOR = H - 34;
    cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    if(R) R.f.forEach(f => { if(f.y > FLOOR - 1 || f.y > FLOOR) f.y = FLOOR; });
}
// la partita parte sempre in orizzontale: si prova a bloccare lo schermo (tutto schermo + blocco), se non si può compare l'invito a ruotare il telefono
const isLand = () => innerWidth >= innerHeight * 1.05;
async function lockLand() {
    try { const el = document.documentElement; if(!document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen(); } catch(e) {}
    try { if(screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch(e) {}
}
async function waitMusic() {   // il combattimento parte solo col brano di Mortal già scaricato (al massimo 20 s)
    if(FM.ready) return;
    const w = document.createElement('div'); w.className = 'rx-rotwarn'; w.innerHTML = '<b>CARICO LA MUSICA…</b><span>solo la prima volta</span>'; document.body.appendChild(w);
    await Promise.race([loadFightMusic(), new Promise(r => setTimeout(r, 20000))]); w.remove();
}
async function gateLand(fn) {
    if(!isLand()) await Promise.race([lockLand(), new Promise(r => setTimeout(r, 900))]); else lockLand();
    await new Promise(r => setTimeout(r, 250));
    if(isLand()) { await waitMusic(); return fn(); }
    const w = document.createElement('div'); w.className = 'rx-rotwarn';
    w.innerHTML = '<div class="rx-ph">📱</div><b>RUOTA IL TELEFONO</b><span>MORTAL PS si gioca in orizzontale</span><button class="rx-go" id="rxRotNo">ANNULLA</button>';
    document.body.appendChild(w); let done = 0;
    const end = go => { if(done) return; done = 1; clearInterval(iv); removeEventListener('resize', chk); w.remove(); if(go) waitMusic().then(fn); };
    const chk = () => { if(isLand()) end(true); }; const iv = setInterval(chk, 200); addEventListener('resize', chk);
    w.querySelector('#rxRotNo').onclick = () => end(false);
}
function begin(opt) {
    ui(); $r('rxSel').classList.add('hide'); $r('rxPlay').classList.remove('hide'); $r('rissa').classList.remove('hide');
    const a = mkFighter(opt.c0, 0), b = mkFighter(opt.c1, 1);
    R = { f: [a, b], me: opt.meSide ? b : a, foe: opt.meSide ? a : b, cpu: opt.cpu, net: opt.net || null, parts: [], ph: 'intro', round: 1, time: ROUND_S, shA: 0, shT: 0, stop: 0,
        superT: 0, flashW: 0, slow: 1, slowT: 0, big: null, last: performance.now(), raf: 0, ai: { t: 0 }, counted: !isOver(), t0: Date.now(), timers: [], hitP: [], remoteCheck: true, dmgBase: 0 };
    if(turnoRule() === 'min') { const sh = myShiftNow(); if(sh) { R.sh = sh; R.lim = Math.max(0, turnoMin() * 60000 - turnoUsed(sh.k)); } }
    if(R.counted) ensureStarted();
    $r('home').classList.add('hide'); fit(); setArena(opt.arena || pickArena()); R.arena = mkArena();
    if(FM.ready) {   // prima dello scontro: riconoscimento all'autore del brano (e basta musica di scelta)
        musicStop();
        const c = document.createElement('div'); c.className = 'rx-credit';
        c.innerHTML = '<small>MUSICA DEL COMBATTIMENTO</small><b>MORTAL KOMBAT THEME</b><span>THE IMMORTALS · «TECHNO SYNDROME»</span><i>© I DIRITTI SONO DEI LORO AUTORI · USATA SENZA SCOPO DI LUCRO</i>';
        $r('rxCv').parentNode.appendChild(c); setTimeout(() => c.remove(), 2700);
    }
    if(FM.ready && !opt.net) { R.ph = 'wait'; later(() => roundIntro(), 2600); } else roundIntro();
    R.raf = requestAnimationFrame(loop);
}
function later(fn, ms) { const r = R; const t = setTimeout(() => { if(R === r) fn(); }, ms); R.timers.push(t); }
function bigTxt(t, col, sub, sz) { R.big = { t, col, sub, sz, at: performance.now() }; }
function roundIntro() {
    const [a, b] = R.f;
    if(R.arena && R.roundDone !== R.round) { R.roundDone = R.round; if(R.round > 1) R.dmgBase += Math.max(0, 200 - a.hp - b.hp); }   // i danni al garage restano tra un round e l'altro
    [a, b].forEach((f, i) => Object.assign(f, { x: i ? W - 170 : 170, y: FLOOR, vx: 0, vy: 0, hp: 100, hpShow: 100, act: 'idle', at: 0, stun: 0, ko: false, proj: [], q: '', evo: false, evoT: 0, frz: 0, blN: 0 })); R.blood = null; R.slash = [];
    R.time = ROUND_S; R.ph = 'intro';
    const last = a.wins === WIN_ROUNDS - 1 && b.wins === WIN_ROUNDS - 1;
    bigTxt(last ? 'ULTIMO ROUND' : 'ROUND ' + R.round, '#ffd23f', a.ch.nick + ' VS ' + b.ch.nick, last ? 30 : 40);
    const file = FM.ready;   // con il brano vero: parte da capo a ogni round e il VIA! scatta a 3 s, dopo il gong
    musicStop(); if(file) { try { FM.el.currentTime = 0; } catch(e) {} if(SND) musicPlay('mpsFight'); } else gong();
    later(() => { bigTxt('VIA!', '#f97316', '', 54); if(!file) beep(880, .3, 'square', .08); R.ph = 'fight'; if(SND && !file) musicPlay('mpsFight'); later(() => { R.big = null; }, 700); }, file ? 3000 : 1700);
}
function roundEnd(why) {
    if(R.ph !== 'fight') return;
    const [a, b] = R.f; R.ph = 'ko';
    let w = a.hp === b.hp ? null : a.hp > b.hp ? a : b;
    if(why === 'ko') { bigTxt('K.O.!', '#ef4444', '', 64); R.slow = .25; R.slowT = 1.3; jg('over'); vib([80, 40, 160]); shake(14, .5); }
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
    jg(meWon ? 'record' : 'over');
    // punti per il Derby: contro il computer round vinti + vita rimasta; online la vittoria vale di più
    const score = R.net ? (meWon ? 500 : R.me.wins * 100) : R.me.wins * 200 + (meWon ? 300 + Math.round(R.me.hp * 2) : 0);
    recordForza(R.net ? (R.net.host ? [[a.ch.id, w === a], [b.ch.id, w === b]] : []) : [[R.me.ch.id, meWon]]);   // classifica: online lo scrive chi ha creato la sfida, contro il computer conta solo chi gioca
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
    $r('rxAgain').onclick = () => { if(!gateOk()) return; if(!CRED) { toast('INSERISCI UN GETTONE'); return; } CRED--; credTxt(); closeSheet(); if(r.net) openSala(); else begin({ c0: r.f[0].ch, c1: r.f[1].ch, cpu: true, arena: pickArena() }); };
    $r('rxMenu').onclick = () => { closeSheet(); close(); };
}

// ═══════════════════════════════════════════════════════════════════════════
// CLASSIFICA DEI PIÙ FORTI (richiesta di Mat 19/12): vittorie e sconfitte per personaggio, salvate in derby118/forza
// ═══════════════════════════════════════════════════════════════════════════
const forzaRef = () => REF.parent.doc(DOC_ID === 'sfida' ? 'forza' : DOC_ID + '_forza');
async function recordForza(list) {
    const c = {}; let any = false;
    try {
        await fb(); const inc = firebase.firestore.FieldValue.increment;
        list.forEach(([id, won]) => { if(!/^f\w+$/.test(String(id))) return; c[id] = { [won ? 'w' : 'l']: inc(1) }; any = true; });
        if(any) await forzaRef().set({ c }, { merge: true });
    } catch(e) { console.warn('Derby: classifica non salvata', e && (e.code || e.message)); }
}
async function showRank() {
    ui(); const S = $r('rxSel'); SEL.step = 'rank';
    $r('rissa').classList.remove('hide'); $r('rxPlay').classList.add('hide'); S.classList.remove('hide');
    const head = `<div class="rx-h"><button class="rx-back" onclick="RISSA.back()">◀ INDIETRO</button><b>MORTAL PS</b><span></span></div><div class="rx-t">CLASSIFICA DEI PIÙ FORTI<small>vittorie e sconfitte di ogni personaggio</small></div>`;
    S.scrollTop = 0; S.innerHTML = head + '<p class="rx-wait">CARICO…</p>';
    let c = LS.get('derby118_forza', {});
    try { await fb(); const d = await forzaRef().get(); c = (d.exists && d.data().c) || {}; LS.set('derby118_forza', c); } catch(e) {}
    if(SEL.step !== 'rank') return;
    const ro = ROSTER().map(ch => { const s = c[ch.id] || {}, w = s.w || 0, l = s.l || 0; return { ch, w, l, n: w + l, p: (w + 1) / (w + l + 2) }; });
    const played = ro.filter(x => x.n > 0).sort((a, b) => b.p - a.p || b.w - a.w || a.l - b.l), rest = ro.filter(x => !x.n);
    const medal = i => ['🥇', '🥈', '🥉'][i] || (i + 1);
    S.scrollTop = 0; S.innerHTML = head + (played.length ? `<ol class="rx-rk">${played.map((x, i) => `<li class="${i < 3 ? 'top' : ''}"><b>${medal(i)}</b><img src="${esc(x.ch.img)}" alt=""><span>${esc(x.ch.nick)}</span><small>${x.w}V · ${x.l}S<br>${Math.round(x.w * 100 / x.n)}%</small></li>`).join('')}</ol>` : '<p class="rx-wait">ANCORA NESSUN INCONTRO: VINCI IL PRIMO!</p>')
        + (rest.length ? `<p class="rx-rest">Non ancora in classifica: ${rest.map(x => esc(x.ch.nick)).join(', ')}</p>` : '');
}
function stopLoop() {
    if(!R) return; cancelAnimationFrame(R.raf); R.timers.forEach(clearTimeout); R.timers = [];
    if(R.sh && !R.acc) { R.acc = true; turnoAdd(R.sh.k, Date.now() - R.t0); }
}
function quit(silent) {
    if(R && R.ph !== 'over' && !silent && !confirmQuit()) return;
    if(R && R.net) netSend({ bye: 1 }, true);
    stopLoop(); netClose(); R = null; close();
    try { if(document.fullscreenElement) document.exitFullscreen(); if(screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch(e) {}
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
    if(R.cut) {   // scena dell'evoluzione: tutto fermo, la telecamera sul lottatore
        const c = R.cut; c.t += raw; dt = 0; c.f.evoT = Math.max(0, EVO_T - c.t);
        if(c.t >= EVO_T) { c.f.evoT = 0; c.f.act = 'idle'; R.cut = null; }
    }
    dt *= GS;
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
    } else if(R.net && R.cut) netTick(raw);
    if(R.sh && Date.now() - R.t0 >= R.lim && R.ph !== 'over') { R.f.forEach(f => f.wins = Math.max(f.wins, 0)); bigTxt('TEMPO IN TURNO FINITO', '#f87171', '', 16); R.ph = 'over'; later(() => finish(R.me.wins * 100, false), 1500); }
    draw(raw);
    R.raf = requestAnimationFrame(loop);
}
// ── il computer ──
function cpuThink(f, dt) {
    const A = R.ai, o = R.me; A.t -= dt;
    const lvl = Math.min(2, R.round - 1 + (o.wins > f.wins ? 1 : 0)), react = [.36, .27, .2][lvl];
    if(A.t > 0) return;
    A.t = react * (.7 + Math.random() * .6);
    if(canEvo(f) && Math.random() < .6) { evolve(f); return; }
    const dx = o.x - f.x, dist = Math.abs(dx), dir = Math.sign(dx) || 1, I = f.in;
    I.l = I.r = I.blk = false;
    if(f.stun > 0 || f.frz > 0 || f.ko || ATK(f.act)) { if(ATK(f.act) && (f.act === 'p1' || f.act === 'p2') && Math.random() < .5 + lvl * .15) f.q = Math.max(f.q | 0, 1); return; }
    const incoming = (o.proj || []).some(p => (f.x - p.x) * p.d > 0 && Math.abs(p.x - f.x) < 260);
    if(incoming) { if(Math.random() < .45) press(f, 'j'); else I.blk = true; return; }
    const oAtk = ATK(o.act) && o.at < (mvf(o, o.act).st + mvf(o, o.act).ac) && dist < 150;
    if(oAtk && Math.random() < [.3, .45, .6][lvl]) { I.blk = true; A.t = .35; return; }
    if(f.en >= 100 && (isGat(f) ? dist < 200 : dist > 180) && Math.random() < .6) { press(f, 's'); return; }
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
function startOnline(id, host, d) { fmUnlock(); gateLand(() => startOnline0(id, host, d)); }
function startOnline0(id, host, d) {
    salaClose(true);
    salaRef().set({ p: { [myKey()]: { s: 'G', at: Date.now() } } }, { merge: true }).catch(() => {});
    const ca = charOf(d.a.f) || ROSTER()[0], cb = charOf(d.b.f) || ROSTER()[1];
    const c0 = Object.assign({}, ca, { nick: d.a.k || ca.nick }), c1 = Object.assign({}, cb, { nick: d.b.k || cb.nick });
    begin({ c0, c1, meSide: host ? 0 : 1, net: { id, host }, arena: ARENAS[hashStr(String(id)) % ARENAS.length] });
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
    const f = R.me, s = { x: Math.round(f.x), y: Math.round(f.y), vx: Math.round(f.vx), vy: Math.round(f.vy), fc: f.face, a: f.act, t: Math.round(f.at), id: f.atkId, hp: f.hp, en: Math.round(f.en), ko: f.ko ? 1 : 0, ev: f.evo ? 1 : 0, fz: Math.round((f.frz || 0) * 10) / 10, bl: f.blN || 0,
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
    f.frz = s.fz || 0; if((s.bl || 0) !== (f.blN || 0)) { f.blN = s.bl || 0; bloodFx(R.me, f); }
    if(s.ev && !f.evo && R.ph === 'fight') evolveFx(f); else if(!s.ev && f.evo) { f.evo = false; f.evoT = 0; }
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
    if(s.id !== f.atkId && mvf(f, s.a)) {   // un attacco nuovo: dopo la carica guardo se mi prende
        f.atkId = s.id; f.act = s.a; f.at = s.t; f.hitDone = true;
        const mv = mvf(f, s.a), id = s.id, wait = Math.max(0, mv.st - s.t) / GS;
        if(mv.ac) later(() => { if(R.foe.atkId === id && reach(R.foe, R.me, mv) && R.ph === 'fight') hit(R.me, R.foe, mv); }, wait + 20);
    } else if(!MV[s.a] || f.act !== s.a) { if(!MV[f.act] || !MV[s.a]) { f.act = s.a; f.at = s.t; } }
    // super dell'altro
    const pj = (s.pj || []).map(p => String(p).split(',').map(Number)), ids = pj.map(p => p[0]);
    pj.forEach(([id, x, y, d]) => { if(!(f.proj || []).some(p => p.id === id) && !NET.seen['p' + id]) { NET.seen['p' + id] = 1; f.proj.push({ id, x, y, d, t: 0, kind: projKind(f) }); } });
    f.proj = (f.proj || []).filter(p => ids.includes(p.id) || p.t < .4);
    // le mie super che lo hanno colpito
    (s.hp2 || []).forEach(k => { const [sd, id] = k.split(':'); if(+sd === R.me.side) { const p = (R.me.proj || []).find(p => p.id === +id); if(p) { boom(p.x, p.y, 1.2); p.dead = true; R.me.proj = R.me.proj.filter(q => q !== p); } } });
    // tempo e round (li decide l'host)
    if(!R.net.host && s.ph) {
        R.time = s.tm; R.f[0].wins = s.w[0]; R.f[1].wins = s.w[1];
        if(s.rd !== R.round || (s.ph === 'intro' && R.ph !== 'intro' && R.ph !== 'fight')) { R.round = s.rd; if(s.ph === 'intro' || s.ph === 'fight') { roundIntro(); } }
        if(s.ph === 'fight' && R.ph === 'intro') { R.ph = 'fight'; bigTxt('VIA!', '#f97316', '', 54); later(() => { R.big = null; }, 700); }
        if(s.ph === 'ko' && R.ph === 'fight') { R.ph = 'ko'; bigTxt(R.f.some(x => x.hp <= 0) ? 'K.O.!' : 'TEMPO!', '#ef4444', '', 56); R.slow = .25; R.slowT = 1.3; }
        if(s.ph === 'over' && R.ph !== 'over') { R.ph = 'over'; const meWon = R.me.wins > R.foe.wins; bigTxt(meWon ? 'HAI VINTO!' : 'HAI PERSO', meWon ? '#4ade80' : '#f87171', '', 40); jg(meWon ? 'record' : 'over'); later(() => finish(meWon ? 500 : R.me.wins * 100, meWon), 2600); }
    }
}

// ═══════════════════════════════════════════════════════════════════════════
window.RISSA = {
    open() { loadFightMusic(); ARENAS.forEach(arImg); ui(); SEL.foe = ''; showSel('me'); musicPlay('mpsSel'); loadBodies().then(() => { if(!R && SEL.step && !$r('rxSel').classList.contains('hide') && ($r('rxSel').querySelector('.rx-grid') || SEL.step === 'me')) showSel(SEL.step); }); },
    close, pick,
    mode(m) { if(!SEL.me) return; if(m === 'cpu') { salaClose(); showSel('foe'); } else openSala(); },
    rand() { const ro = ROSTER().filter(c => c.id !== SEL.me); SEL.foe = ro[Math.floor(Math.random() * ro.length)].id; showSel('foe'); later2(() => RISSA.fightCpu(), 500); },
    arena(id) { SEL.force = id; },   // solo per le prove: il prossimo sfondo (nel gioco è sempre a caso)
    rank() { gong(); showRank(); }, back() { gong(); showSel('me'); },
    fightCpu() { if(!SEL.foe) return; fmUnlock(); const o = { c0: charOf(SEL.me), c1: charOf(SEL.foe), cpu: true }; gateLand(() => begin(o)); },
    challenge,
    get R() { return R; }
};
function later2(fn, ms) { setTimeout(fn, ms); }
})();
