// Logika server Mode Pengembang (dipakai netlify/functions/devmode.mjs).
// Data disimpan di satu blob "state": { petugas, pass: { salt, hash }, updatedAt }.
// - GET  : siapa saja boleh membaca daftar petugas (dipakai untuk pilihan nama di form).
// - POST : draft / plan tanpa password; login / save / password / reset wajib password.
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const DEFAULT_HASH = '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918'; // SHA-256 password awal
const KEY = 'state';
const ROLES = ['SCHOWING', 'PLR', 'MAS', 'PAP'];
const MAX_BODY = 200_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// Tulis tanpa password dibatasi ke tanggal yang wajar agar penyimpanan tidak bisa dipenuhi sembarangan.
const dateOk = d => DATE.test(d || '') && Math.abs(Date.parse(d) - Date.now()) < 400 * 86400_000;
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sameHex = (a, b) => {
  const x = Buffer.from(String(a), 'hex'), y = Buffer.from(String(b), 'hex');
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
};

async function readState(store) {
  const state = await store.get(KEY, { type: 'json', consistency: 'strong' });
  return state && typeof state === 'object' ? state : {};
}
function checkPassword(state, password) {
  if (typeof password !== 'string' || !password) return false;
  if (state.pass?.salt && state.pass?.hash) {
    return sameHex(scryptSync(password, Buffer.from(state.pass.salt, 'hex'), 32).toString('hex'), state.pass.hash);
  }
  return sameHex(createHash('sha256').update(password).digest('hex'), DEFAULT_HASH);
}
function cleanList(list) {
  if (!Array.isArray(list) || list.length > 1000) return null;
  const out = [];
  for (const p of list) {
    if (!p || typeof p !== 'object') return null;
    const name = String(p.name ?? '').trim().slice(0, 80), nipp = String(p.nipp ?? '').trim().slice(0, 30);
    if (!name) continue;
    out.push({ role: ROLES.includes(p.role) ? p.role : 'SCHOWING', name, nipp });
  }
  return out;
}
const publicView = state => ({ petugas: Array.isArray(state.petugas) ? state.petugas : null, updatedAt: state.updatedAt || null, resetAt: state.resetAt || null, customPassword: !!state.pass });

// Draf isian per tanggal (autosave). Butir tanpa tanggal (KA Nataru tambahan) disimpan di "draft/umum".
// Nilai null = dihapus / centang dilepas, tetap dicatat agar perangkat lain ikut menghapus.
const ITEM = /^(rec\|[RL]\|[RL]\d{1,6}[A-Z]{0,3}|sel\|[RLK]\|[RL]?\d{1,6}[A-Z]{0,3}|duty\|[A-Za-z]{1,20}|nat\|[RL]\d{1,6}[A-Z]{0,3})$/;
function cleanChanges(changes) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) return null;
  const entries = Object.entries(changes);
  if (entries.length > 1000) return null;
  for (const [k, v] of entries) if (!ITEM.test(k) || JSON.stringify(v ?? null).length > 1000) return null;
  return entries.map(([k, v]) => [k, v ?? null]);
}
// Gabung per butir; tulis bersyarat (etag) supaya HP dan PC yang menyimpan bersamaan tidak saling menimpa.
async function mergeDraft(store, key, entries) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const found = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
    const items = { ...(found?.data?.items || {}) };
    if (!entries.length) return items;
    for (const [k, v] of entries) items[k] = v;
    const res = await store.setJSON(key, { items, updatedAt: new Date().toISOString() }, found ? { onlyIfMatch: found.etag } : { onlyIfNew: true });
    if (res?.modified) return items;
    await sleep(40 + Math.random() * 120);
  }
  return null;
}

export async function handle(req, store) {
  if (req.method === 'GET') {
    const date = new URL(req.url).searchParams.get('date');
    const view = publicView(await readState(store));
    if (DATE.test(date || '')) view.plan = await store.get(`plan/${date}`, { type: 'json', consistency: 'strong' });
    return json(view);
  }
  if (req.method !== 'POST') return json({ error: 'Metode tidak didukung.' }, 405);

  const text = await req.text();
  if (text.length > MAX_BODY) return json({ error: 'Data terlalu besar.' }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return json({ error: 'Format data salah.' }, 400); }

  // Tanpa password: isian form (draf autosave) dan rencana jalur per tanggal.
  if (body?.action === 'plan') {
    // Rencana jalur per tanggal (teks tempelan). Teks kosong = hapus rencana tanggal itu.
    if (!dateOk(body.date)) return json({ error: 'Tanggal tidak valid.' }, 400);
    const planText = String(body.text ?? '').slice(0, 20_000);
    if (!planText.trim()) { await store.delete(`plan/${body.date}`); return json({ ok: true, plan: null }); }
    const plan = { text: planText, updatedAt: new Date().toISOString() };
    await store.setJSON(`plan/${body.date}`, plan);
    return json({ ok: true, plan });
  }
  if (body?.action === 'draft') {
    // Autosave: kirim perubahan (boleh kosong), terima isi draf terbaru.
    if (!dateOk(body.date)) return json({ error: 'Tanggal tidak valid.' }, 400);
    const entries = cleanChanges(body.changes ?? {});
    if (!entries) return json({ error: 'Data draf tidak valid.' }, 400);
    const [dated, common] = await Promise.all([
      mergeDraft(store, `draft/${body.date}`, entries.filter(([k]) => !k.startsWith('nat|'))),
      mergeDraft(store, 'draft/umum', entries.filter(([k]) => k.startsWith('nat|')))
    ]);
    if (!dated || !common) return json({ error: 'Server sibuk, coba lagi.' }, 503);
    return json({ ok: true, items: { ...dated, ...common } });
  }

  // Dengan password: daftar petugas, ganti password, reset.
  const state = await readState(store);
  if (!checkPassword(state, body?.password)) {
    await sleep(800); // memperlambat tebakan password
    return json({ error: 'Password salah.' }, 401);
  }
  const now = new Date().toISOString();
  switch (body.action) {
    case 'login':
      return json({ ok: true, ...publicView(state) });
    case 'save': {
      const petugas = cleanList(body.petugas);
      if (!petugas) return json({ error: 'Daftar petugas tidak valid.' }, 400);
      const next = { ...state, petugas, updatedAt: now };
      await store.setJSON(KEY, next);
      return json({ ok: true, ...publicView(next) });
    }
    case 'password': {
      const pw = body.newPassword;
      if (typeof pw !== 'string' || pw.length < 4 || pw.length > 100) return json({ error: 'Password baru 4–100 karakter.' }, 400);
      const salt = randomBytes(16);
      const next = { ...state, pass: { salt: salt.toString('hex'), hash: scryptSync(pw, salt, 32).toString('hex') }, updatedAt: now };
      await store.setJSON(KEY, next);
      return json({ ok: true, ...publicView(next) });
    }
    case 'reset':
      // Kembali ke awal: daftar petugas bawaan (petugas.js) dan password awal.
      // resetAt memberi tahu semua PC agar membuang salinan lokal lamanya.
      await store.setJSON(KEY, { resetAt: now, updatedAt: now });
      return json({ ok: true, ...publicView({ resetAt: now, updatedAt: now }) });
    default:
      return json({ error: 'Aksi tidak dikenal.' }, 400);
  }
}
