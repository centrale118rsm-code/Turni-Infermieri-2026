// Motore delle notifiche e dei calendari del telefono.
// Gira su GitHub Actions ogni 15 minuti (vedi .github/workflows/motore.yml):
//  1. apre l'app pubblicata in un browser invisibile con ?server=1 e legge serverExport();
//  2. scrive cal/<nome>.ics (i calendari personali che il telefono controlla da solo);
//  3. confronta i turni con il giro precedente (push/state.json) e manda le notifiche Web Push.
//  4. (14/12/2026) con WATCH_UNTIL (secondi) tiene l'app aperta e ogni minuto guarda se turni, richieste o
//     messaggi sono cambiati: se sì esce subito, così il workflow rifà il giro e le notifiche partono in 2-3 minuti
//     invece che al giro dopo. L'app aperta riceve da Firebase solo i documenti cambiati: costa pochissime letture.
// La chiave privata VAPID sta SOLO nei "secrets" del repository (VAPID_PRIVATE), mai nei file.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import webpush from 'web-push';

const ROOT = process.cwd();
const APP_URL = process.env.APP_URL;
const VAPID_PUBLIC = process.env.VAPID_PUBLIC;
const VAPID_PRIVATE = (process.env.VAPID_PRIVATE || '').trim();
const STATE_FILE = path.join(ROOT, 'push', 'state.json');
const CAL_DIR = path.join(ROOT, 'cal');
const log = (...a) => console.log('[motore]', ...a);

const PREF_DEFAULTS = { notifyChanges: true, notifyRep: true, notifyTomorrow: false };
const romeHour = () => Number(new Intl.DateTimeFormat('it-IT', { hour: '2-digit', hour12: false, timeZone: 'Europe/Rome' }).format(new Date()));
const dayLabel = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }); };

async function readApp() {
  let browser;
  try { browser = await chromium.launch({ channel: 'chrome' }); }
  catch (e) { log('Chrome di sistema non trovato, uso Chromium di Playwright'); browser = await chromium.launch(); }
  try {
    const ctx = await browser.newContext({ timezoneId: 'Europe/Rome', locale: 'it-IT' });
    const page = await ctx.newPage();
    page.on('pageerror', e => log('errore nella pagina:', e.message));
    await page.goto(APP_URL + (APP_URL.includes('?') ? '&' : '?') + 'server=1', { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => typeof serverReady === 'function' && serverReady(), null, { timeout: 120000, polling: 1000 });
    await page.waitForTimeout(8000);   // reperibilità, caselle personalizzate e impostazioni arrivano da ascoltatori separati
    const X = await page.evaluate(() => serverExport());
    return { X, page, removeSubs: ids => page.evaluate(ids => serverRemoveSubs(ids), ids), close: () => browser.close() };
  } catch (e) { await browser.close(); throw e; }
}

function writeCalendars(X) {
  fs.mkdirSync(CAL_DIR, { recursive: true });
  let changed = 0;
  const keep = new Set();
  for (const [slug, ics] of Object.entries(X.ics)) {
    if (!slug) continue;
    const f = path.join(CAL_DIR, slug + '.ics'); keep.add(slug + '.ics');
    const old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    if (old !== ics) { fs.writeFileSync(f, ics); changed++; }
  }
  // chi non c'è più: il calendario resta ma vuoto (così il telefono non va in errore)
  for (const f of fs.readdirSync(CAL_DIR)) {
    if (!f.endsWith('.ics') || keep.has(f)) continue;
    const empty = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Turni 118 San Marino//IT\r\nEND:VCALENDAR\r\n';
    if (fs.readFileSync(path.join(CAL_DIR, f), 'utf8') !== empty) { fs.writeFileSync(path.join(CAL_DIR, f), empty); changed++; }
  }
  log(`calendari: ${Object.keys(X.ics).length}, aggiornati ${changed}`);
}

function buildMessages(X, old) {
  const out = [];   // { owner: 'NOME' | '*coord*', title, body, tag }
  const hour = romeHour();
  const sent = old.sent || {};
  const people = X.people;
  const prefsOf = orig => Object.assign({}, PREF_DEFAULTS, X.prefs[String(orig).toUpperCase()] || {});
  const noRes = c => String(c || '').replace('A-v', 'A-f');   // a Capodanno le ferie dell'anno chiuso diventano residue: il giorno è lo stesso, niente avviso
  const labelOf = code => code.split('+').map(c => X.labels[c] || c).join(' + ');

  // 1. cambi ai turni (solo giorni già noti al giro precedente)
  if (old.schedule) {
    for (const p of people) {
      const prev = old.schedule[p.orig]; if (!prev) continue;
      const now = X.schedule[p.orig] || {};
      if (!prefsOf(p.orig).notifyChanges) continue;
      const days = Object.keys(now).filter(d => d >= X.today && d in prev && noRes(prev[d]) !== noRes(now[d])).sort();
      const added = days.filter(d => !prev[d]), diffs = days.filter(d => prev[d]);
      if (added.length > 4) {   // mese nuovo pubblicato: un avviso solo
        out.push({ owner: p.orig, title: 'Nuovi turni', body: `Inseriti ${added.length} giorni, dal ${dayLabel(added[0])} al ${dayLabel(added[added.length - 1])}.`, tag: 'nuovi' });
      } else diffs.push(...added);
      if (!diffs.length) continue;
      diffs.sort();
      const lines = diffs.slice(0, 4).map(d => `${dayLabel(d)}: ${prev[d] ? labelOf(prev[d]) : 'vuoto'} → ${now[d] ? labelOf(now[d]) : 'vuoto'}`);
      if (diffs.length > 4) lines.push(`e altri ${diffs.length - 4} giorni`);
      out.push({ owner: p.orig, title: diffs.length === 1 ? 'Turno cambiato' : `${diffs.length} turni cambiati`, body: lines.join('\n'), tag: 'cambi' });
    }
  }
  // 2. promemoria del giorno dopo (dalle 12 in poi, una volta sola)
  if (hour >= 12) {
    for (const p of people) {
      const pr = prefsOf(p.orig);
      const kRep = `rep|${X.tomorrow}|${p.orig}`, kTom = `tom|${X.tomorrow}|${p.orig}`;
      if (pr.notifyRep && X.repTomorrow[p.orig] && !sent[kRep]) {
        out.push({ owner: p.orig, title: 'Reperibilità domani', body: 'Sei ' + X.repTomorrow[p.orig] + '.', tag: 'rep', key: kRep });
      }
      const code = (X.schedule[p.orig] || {})[X.tomorrow];
      if (pr.notifyTomorrow && code && !sent[kTom]) {
        out.push({ owner: p.orig, title: 'Domani', body: labelOf(code), tag: 'domani', key: kTom });
      }
    }
  }
  // 3. nuove richieste → coordinatori
  if (old.reqIds) {
    const seen = new Set(old.reqIds);
    for (const r of X.requests.filter(r => !seen.has(r.id)).reverse()) {
      const when = r.dateFrom ? ' dal ' + dayLabel(r.dateFrom) + (r.dateTo && r.dateTo !== r.dateFrom ? ' al ' + dayLabel(r.dateTo) : '') : '';
      // 14/12/2026 (Mat): cambio turno senza ok del collega: al collega arriva subito un avviso breve
      if (r.kind === 'cambio_turno' && r.swapWith && !r.shiftMove && !r.needsAccept && !r.obscured && (r.dateFrom || '') >= X.today) {
        const sh = c => ({ M: 'mattina', P: 'pomeriggio', N: 'notte', R: 'riposo', S: 'smonto' })[String(c || '').toUpperCase().charAt(0)] || String(c || '');
        const body = r.nightSwap && r.otherDate
          ? `${r.name} ha cambiato la notte con te: fai la sua notte del ${dayLabel(r.dateFrom)}, ${r.name} fa la tua del ${dayLabel(r.otherDate)}.`
          : `${r.name} ha cambiato il turno con te: ${dayLabel(r.dateFrom)}` + (r.myShift && r.otherShift ? ` fai ${sh(r.myShift)} invece di ${sh(r.otherShift)}.` : '.');
        out.push({ owner: String(r.swapWith).toUpperCase(), title: 'Cambio turno', body, tag: 'swap-' + r.id });
      }
      // ferie/permessi automatici: la conferma arriva dopo l'inserimento (messaggi "automatiche" qui sotto)
      if (r.autoCell) continue;
      // cessione di reperibilità: è già nel calendario, al coordinatore arriva solo come informazione
      if (r.kind === 'copertura_reperibilita' && r.auto) out.push({ owner: '*coord*', title: 'Cessione di reperibilità (già inserita)', body: `${r.name || '—'} cede a ${r.swapWith || '—'}${r.dateFrom ? ' il ' + dayLabel(r.dateFrom) : ''}${r.timeSlot ? ' (' + r.timeSlot + ')' : ''}. Inserita in automatico: non serve fare nulla.`, tag: 'req-' + r.id });
      else if (r.auto) out.push({ owner: '*coord*', title: `${r.type} passato in automatico`, body: `${r.name || '—'}${r.swapWith ? ' con ' + r.swapWith : ''}${when}. Già nei turni: se non va bene lo annulli nell'app (Area coordinatore › Automatiche).`, tag: 'req-' + r.id });
      else out.push({ owner: '*coord*', title: 'Nuova richiesta dal portale', body: `${r.name || '—'}: ${r.type}${r.swapWith ? ' con ' + r.swapWith : ''}${when}`, tag: 'req-' + r.id });
    }
  }
  // 3b. 25/12/2026 (Mat): la caposala ha detto no → avviso rosso a chi ha fatto la richiesta
  if (old.refused && X.refused) {
    const known = new Set(old.refused);
    for (const r of X.refused.filter(r => !known.has(r.id))) {
      const when = r.dateFrom ? (r.dateTo && r.dateTo !== r.dateFrom ? ` dal ${dayLabel(r.dateFrom)} al ${dayLabel(r.dateTo)}` : ` del ${dayLabel(r.dateFrom)}`) : '';
      out.push({ owner: String(r.name).toUpperCase(), title: '🔴 Richiesta NON autorizzata', body: `${r.type}${when}: la tua richiesta non è stata autorizzata. Per chiarimenti fai riferimento al coordinatore.`, tag: 'no-' + r.id, alert: true });
    }
  }
  // 4. messaggi preparati dall'app (Mi offro, note e risposte): chiave = una volta sola,
  // "*all*" = tutti, "*coord*" = i coordinatori, exclude = chi l'ha scritto; quelli dello
  // stesso gruppo per la stessa persona arrivano insieme. Solo degli ultimi 3 giorni; al primo
  // giro con questa funzione si segnano come già mandati senza inviarli (niente arretrati).
  const extra = [].concat(X.moMsgs || [], X.noteMsgs || [], X.autoMsgs || []);
  const recent = Date.now() - 3 * 86400000, groups = new Map();
  for (const m of extra) {
    if (!m || !m.key || sent[m.key] || (m.at && Date.parse(m.at) < recent)) continue;
    if (!old.msgInit) { m.skip = true; }
    const ex = new Set((m.exclude || []).map(x => String(x).toUpperCase()));
    const to = new Set();
    for (const t of m.to || []) { if (t === '*all*') people.forEach(p => to.add(p.orig)); else to.add(t); }
    for (const t of to) {
      if (ex.has(String(t).toUpperCase())) continue;
      const g = (m.group || m.key) + '|' + t;
      if (!groups.has(g)) groups.set(g, { owner: t, title: m.title, lines: [], tag: m.tag || m.group || 'msg', keys: [], url: m.url, skip: true });
      const G = groups.get(g); G.lines.push(m.line || m.body || ''); G.keys.push(m.key); if (!m.skip) G.skip = false;
    }
  }
  for (const G of groups.values()) {
    const body = G.lines.slice(0, 4).join('\n') + (G.lines.length > 4 ? `\ne altre ${G.lines.length - 4}` : '');
    out.push({ owner: G.owner, title: G.title, body, tag: G.tag, url: G.url, keys: G.keys, skip: G.skip });
  }
  return out;
}

async function sendAll(X, messages, state) {
  const subs = Object.entries(X.subs || {});
  // primo giro con i messaggi dell'app: si segnano come mandati, senza inviarli
  messages = messages.filter(m => { if (!m.skip) return true; (m.keys || []).forEach(k => { state.sent[k] = Date.now(); }); return false; });
  if (!messages.length) { log('nessuna notifica da mandare'); return []; }
  if (!VAPID_PRIVATE) { log(`${messages.length} notifiche pronte ma manca il secret VAPID_PRIVATE: non mandate`); state.problem = 'Manca il secret VAPID_PRIVATE: le notifiche non partono.'; return []; }
  // una chiave sbagliata non deve fermare tutto: i calendari si salvano lo stesso e il problema resta scritto
  // in push/state.json (lo mostra il pannello admin dell'app)
  try { webpush.setVapidDetails('mailto:centrale118rsm-code@users.noreply.github.com', VAPID_PUBLIC, VAPID_PRIVATE); }
  catch (e) { log('CHIAVE VAPID_PRIVATE NON VALIDA:', e.message, '- nel secret va solo la chiave privata, senza spazi ne scritte'); state.problem = 'Chiave VAPID_PRIVATE non valida (' + e.message + '): le notifiche non partono.'; return []; }
  const coords = new Set(X.coordinators || []);
  const matches = (owner, p) => { const o = String(owner || '').toUpperCase(); return o && (o === String(p).toUpperCase() || X.people.some(x => x.orig === p && x.name.toUpperCase() === o)); };
  const dead = new Set();
  let ok = 0;
  for (const m of messages) {
    const targets = subs.filter(([, s]) => m.owner === '*coord*' ? coords.has(String(s.owner || '').toUpperCase()) : matches(s.owner, m.owner));
    for (const [id, s] of targets) {
      if (dead.has(id)) continue;
      try {
        await webpush.sendNotification(s.sub, JSON.stringify({ title: m.title, body: m.body, tag: m.tag, url: m.url || X.url, alert: m.alert || undefined }), { TTL: (m.alert ? 72 : 6) * 3600, urgency: m.alert ? 'high' : 'normal' });
        ok++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) dead.add(id);
        else log('invio non riuscito', id, e.statusCode || '', e.body || e.message);
      }
    }
    if (m.key) state.sent[m.key] = Date.now();
    (m.keys || []).forEach(k => { state.sent[k] = Date.now(); });
  }
  log(`notifiche: ${messages.length} messaggi, ${ok} consegnate, ${dead.size} telefoni da togliere`);
  return [...dead];
}

// impronta di ciò che fa partire le notifiche, presa SOLO dalla memoria dell'app (nessuna lettura Firebase):
// la griglia dei turni (i mesi arrivano da ascoltatori in diretta), le ultime richieste e il documento prefs
// (note e risposte). Per le richieste si usa la stessa domanda dell'app (ultime 60): Firebase la legge una volta.
// (serverExport() non va bene: rilegge richieste e impostazioni a ogni chiamata e lancia le Automatiche)
const WATCH_INSTALL = () => {
  if (window.__mw) return;
  const W = window.__mw = { req: '', no: '', prefs: '' };
  try {
    const coll = typeof AU_COLL !== 'undefined' ? AU_COLL : 'richieste_turni';
    db.collection(coll).orderBy('timestamp', 'desc').limit(60).onSnapshot(s => { W.req = s.docs.map(d => d.id).join(','); }, () => {});
    db.collection(coll).where('headNurseApproval', 'in', ['no', 'rifiutata']).onSnapshot(s => { W.no = s.docs.map(d => d.id).sort().join(','); }, () => {});
  } catch (e) {}
  try { cfgRef('prefs').onSnapshot(d => { W.prefs = JSON.stringify(d.exists ? d.data() : {}); }, () => {}); } catch (e) {}
};
const FINGERPRINT = () => {
  const W = window.__mw || {};
  return JSON.stringify([new Date().toDateString(), typeof finalData !== 'undefined' ? finalData : null, W.req, W.no, W.prefs]);
};

async function watch(page) {
  const until = Number(process.env.WATCH_UNTIL || 0) * 1000;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rest = () => sleep(Math.max(0, until - Date.now() + 2000));   // si arriva fino all'ora del giro completo, non prima
  if (!until || until - Date.now() < 90000) return rest();
  await page.evaluate(WATCH_INSTALL);
  await sleep(10000);   // le prime risposte degli ascoltatori nuovi
  const base = await page.evaluate(FINGERPRINT);
  log(`guardo i cambi ogni minuto fino alle ${new Date(until).toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome' })}`);
  while (Date.now() + 60000 < until) {
    await sleep(60000);
    let fp;
    try { fp = await page.evaluate(FINGERPRINT); } catch (e) { log('app non leggibile, chiudo:', e.message); return; }
    if (fp === base) continue;
    // il coordinatore di solito cambia più caselle di fila: si aspetta che abbia finito (al massimo 3 minuti)
    for (let i = 0, last = fp; i < 4 && Date.now() + 45000 < until; i++) {
      await sleep(45000);
      try { fp = await page.evaluate(FINGERPRINT); } catch (e) { break; }
      if (fp === last) break; last = fp;
    }
    log('cambiato qualcosa: rifaccio il giro adesso');
    return;
  }
  return rest();
}

async function main() {
  if (!APP_URL || !VAPID_PUBLIC) throw new Error('APP_URL e VAPID_PUBLIC sono obbligatori');
  const old = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) : {};
  const app = await readApp();
  try {
    const { X } = app;
    if (!X || !X.people || X.people.length < 3) throw new Error('dati incompleti: non tocco niente');
    log(`${X.team}: ${X.people.length} persone, oggi ${X.today}`);
    writeCalendars(X);
    const state = { schedule: X.schedule, reqIds: X.requests.map(r => r.id), sent: {}, msgInit: 1 };
    const refused = X.refused ? X.refused.map(r => r.id) : old.refused;   // lettura non riuscita: resta l'elenco di prima
    if (refused) state.refused = refused;
    const limit = Date.now() - 4 * 86400000;
    Object.entries(old.sent || {}).forEach(([k, t]) => { if (t > limit) state.sent[k] = t; });
    let dead = [];
    try { dead = await sendAll(X, buildMessages(X, old), state); }
    catch (e) { log('invio delle notifiche non riuscito:', e.message); state.problem = 'Invio delle notifiche non riuscito: ' + e.message; }
    if (dead.length) await app.removeSubs(dead);
    fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
    const json = JSON.stringify(state, null, 1);
    if (!fs.existsSync(STATE_FILE) || fs.readFileSync(STATE_FILE, 'utf8') !== json) fs.writeFileSync(STATE_FILE, json);
    await watch(app.page);
  } finally { await app.close(); }
}

main().catch(e => { console.error('[motore] errore:', e); process.exit(1); });
