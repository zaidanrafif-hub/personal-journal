'use strict';
/* Logika Food Log (dipakai API aplikasi DAN bot WhatsApp).
   Bergantung pada `store` (lihat store-supabase.js), jadi bisa diuji tanpa database. */
const { ApiError } = require('./errors');
const { MEALS, assertDate, assertMeal, assertUuid, addDays, daysBetween } = require('./validate');
const P = require('./portion');
const N = require('./nutridb');
const FC = require('./food-catalog');

const MAX_ITEMS_PER_REQUEST = 20;
const MAX_RANGE_DAYS = 62;

/* Skala kolom gizi tambahan dengan faktor porsi. */
function scaleNut(nut, f) {
  const o = {};
  for (const [k, v] of Object.entries(nut || {})) o[k] = Math.round(Number(v) * f * 100) / 100;
  return o;
}

function decorate(log) {
  const { food_items, ...rest } = log;
  const items = (food_items || log.items || []).slice().sort((a, b) =>
    ((a.sort_order || 0) - (b.sort_order || 0)) || String(a.created_at).localeCompare(String(b.created_at)));
  return { ...rest, items, totals: P.totals(items) };
}

const PHOTO_PATH_RE = /^[0-9a-f-]{36}\/\d{4}-\d{2}-\d{2}\/[A-Za-z0-9_-]{1,100}\.(jpg|png|webp)$/i;

function createService({ store, ai = null, tz = 'Asia/Jakarta', now = () => new Date(), userId = null }) {
  const aiOn = () => !!(ai && ai.configured && ai.configured());

  /* Zat gizi tambahan (serat, natrium, dst.) yang belum ada di tabel: minta AI hanya untuk kolom itu.
     Kalori dan makro dari tabel tetap dipakai. Kalau AI tidak tersedia, kolomnya dibiarkan kosong. */
  async function withExtras(base, name, portion) {
    const keys = FC.extraKeys();
    if (!base || !keys.length || !aiOn()) return base;
    const have = base.nutrients || {};
    if (keys.every(x => x.key in have)) return base;
    try {
      const e = await ai.estimateNutrition({ food_name: name, portion });
      if (e && e.nutrients && typeof e.nutrients === 'object') return { ...base, nutrients: { ...e.nutrients, ...have } };
    } catch (err) { /* tidak menebak: kolom tetap kosong */ }
    return base;
  }

  /** Perkiraan gizi: tabel bawaan dulu (cepat, tanpa AI); AI hanya untuk makanan yang tidak dikenal atau cuma mirip. */
  async function estimate(name, portion, opts = {}) {
    return withExtras(await estimateBase(name, portion, opts), name, portion);
  }
  async function estimateBase(name, portion, { strict = false } = {}) {
    const hit = N.lookup(name, portion);
    const trusted = hit && hit.confidence === 'exact' && !hit.review;
    if (trusted || (hit && !strict && !aiOn())) return { ...hit, needs_review: hit.review };
    if (aiOn()) {
      try {
        const e = await ai.estimateNutrition({ food_name: name, portion });
        if (e && Number.isFinite(e.calories)) return e;
      } catch (err) { /* jatuh ke tebakan tabel, kalau ada */ }
    }
    // strict (mengubah item yang sudah ada): tebakan kasar tidak boleh menimpa angka lama
    return hit && !strict ? { ...hit, needs_review: true } : null;
  }

  async function fillMissing(rows) {
    for (const r of rows) {
      if (r.missing_calories) {
        r.needs_review = true;
        const e = await estimate(r.food_name, r.portion);
        if (!e || !Number.isFinite(e.calories)) continue;
        r.calories = Math.round(e.calories);
        if (e.nutrients && !Object.keys(r.nutrients || {}).length) r.nutrients = e.nutrients;
        if (r.protein === null) r.protein = e.protein ?? null;
        if (r.carbs === null) r.carbs = e.carbs ?? null;
        if (r.fat === null) r.fat = e.fat ?? null;
        // Porsi tidak disebut (atau hanya angka): isi dengan porsi yang dipakai menghitung, supaya terlihat dan bisa diubah.
        if (e.portion && (!r.portion || /^\d+(\.\d+)?$/.test(r.portion))) { r.portion = e.portion; r.qty = e.qty ?? r.qty; r.unit = e.unit ?? r.unit; }
        r.needs_review = e.needs_review === true;
        r.missing_calories = false;
      } else if (r.protein === null || r.carbs === null || r.fat === null) {
        // Kalori sudah diisi, makro kosong: isi sebanding dengan kalori dari tabel (bila makanannya dikenal).
        const hit = N.lookup(r.food_name, r.portion);
        if (hit && hit.calories > 0 && r.calories > 0) {
          const f = r.calories / hit.calories;
          if (hit.nutrients && !Object.keys(r.nutrients || {}).length) r.nutrients = scaleNut(hit.nutrients, f);
          if (r.protein === null) r.protein = Math.round(hit.protein * f * 10) / 10;
          if (r.carbs === null) r.carbs = Math.round(hit.carbs * f * 10) / 10;
          if (r.fat === null) r.fat = Math.round(hit.fat * f * 10) / 10;
        }
      }
    }
    // Item yang kalori dan makronya sudah ada tetap perlu zat gizi tambahannya.
    for (const r of rows) {
      const x = await withExtras({ nutrients: r.nutrients }, r.food_name, r.portion);
      if (x && x.nutrients) r.nutrients = x.nutrients;
    }
  }

  function prepareItems(rawItems) {
    if (!Array.isArray(rawItems) || !rawItems.length) throw new ApiError(400, 'Tidak ada item makanan.');
    if (rawItems.length > MAX_ITEMS_PER_REQUEST) throw new ApiError(400, `Maksimal ${MAX_ITEMS_PER_REQUEST} item per permintaan.`);
    const rows = rawItems.map(P.normalizeItem).filter(Boolean);
    if (!rows.length) throw new ApiError(400, 'Setiap item butuh nama makanan.');
    return rows;
  }

  async function list({ from, to, ownerId } = {}) {
    if (from) assertDate(from, 'from');
    if (to) assertDate(to, 'to');
    if (from && to) {
      const span = daysBetween(from, to);
      if (span < 0) throw new ApiError(400, 'Rentang tanggal terbalik.');
      if (span > MAX_RANGE_DAYS) throw new ApiError(400, `Rentang maksimal ${MAX_RANGE_DAYS} hari.`);
    }
    const logs = await store.findLogs({ from, to, ownerId });
    return logs.map(decorate);
  }

  async function getLog(id) {
    assertUuid(id);
    const log = await store.getLog(id);
    if (!log) throw new ApiError(404, 'Catatan tidak ditemukan.');
    return decorate(log);
  }

  /** 1 food_logs = 1 waktu makan (per tanggal). Kalau sudah ada, item ditambahkan ke log yang sama. */
  async function addToMeal({ date, meal_type, items, source = 'app', photo_url = null, notes = null, needs_review = false }) {
    const t = P.nowInTz(tz, now());
    date = date || t.date;
    meal_type = meal_type || P.mealFromHour(t.hour);
    assertDate(date); assertMeal(meal_type);
    const rows = prepareItems(items);
    await fillMissing(rows);

    const existing = await store.findLogs({ date, mealType: meal_type });
    let log = existing[0];
    const anyReview = needs_review || rows.some(r => r.needs_review);
    if (!log) {
      log = await store.insertLog({ date, meal_type, photo_url, notes: P.clean(notes, 500) || null, source, needs_review: anyReview });
      log.food_items = [];
    } else {
      const patch = {};
      if (photo_url && !log.photo_url) patch.photo_url = photo_url;
      if (anyReview && !log.needs_review) patch.needs_review = true;
      if (Object.keys(patch).length) await store.updateLog(log.id, patch);
    }
    const base = (log.food_items || []).length;
    const added = await store.insertItems(log.id, rows.map((r, i) => P.toDbItem(r, base + i)));
    const fresh = await store.getLog(log.id);
    return { log: decorate(fresh), added };
  }

  async function addItems(logId, rawItems) {
    assertUuid(logId, 'id');
    const log = await store.getLog(logId);
    if (!log) throw new ApiError(404, 'Catatan tidak ditemukan.');
    const rows = prepareItems(rawItems);
    await fillMissing(rows);
    const base = (log.food_items || []).length;
    const added = await store.insertItems(logId, rows.map((r, i) => P.toDbItem(r, base + i)));
    if (rows.some(r => r.needs_review) && !log.needs_review) await store.updateLog(logId, { needs_review: true });
    return { log: decorate(await store.getLog(logId)), added };
  }

  /** Hapus 1 item saja. Kalau itu item terakhir, log kosongnya ikut dihapus. */
  async function removeItem(logId, { itemId, name } = {}) {
    assertUuid(logId, 'id');
    const log = await store.getLog(logId);
    if (!log) throw new ApiError(404, 'Catatan tidak ditemukan.');
    const items = log.food_items || [];
    let target = null;
    if (itemId) { assertUuid(itemId, 'item_id'); target = items.find(i => i.id === itemId); }
    else if (name) {
      target = items.map(i => ({ i, s: P.scoreName(name, i.food_name) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s)[0];
      target = target && target.i;
    } else throw new ApiError(400, 'Sebutkan item_id atau food_name.');
    if (!target) throw new ApiError(404, 'Item tidak ditemukan di catatan ini.');
    if (items.length === 1) {
      await store.deleteLog(logId);
      return { log: null, log_deleted: true, removed: target };
    }
    await store.deleteItem(logId, target.id);
    return { log: decorate(await store.getLog(logId)), log_deleted: false, removed: target };
  }

  /** Ubah sebagian field satu item. Ubah porsi => kalori & makro ikut menyesuaikan (kecuali kalori ikut diisi manual). */
  async function buildItemPatch(existing, patch) {
    const upd = {};
    if (patch.food_name !== undefined) {
      const n = P.clean(patch.food_name, 120);
      if (!n) throw new ApiError(400, 'Nama makanan tidak boleh kosong.');
      upd.food_name = n;
    }
    if (patch.notes !== undefined) upd.notes = P.clean(patch.notes, 200) || null;
    if (patch.nutrients !== undefined) upd.nutrients = P.cleanNutrients(patch.nutrients);
    for (const [k, max] of [['calories', 20000], ['protein', 2000], ['carbs', 2000], ['fat', 2000]]) {
      if (patch[k] === undefined) continue;
      const v = P.num(patch[k], 0, max);
      if (v === null && patch[k] !== null && patch[k] !== '') throw new ApiError(400, `${k} harus berupa angka.`);
      upd[k] = v === null ? (k === 'calories' ? 0 : null) : (k === 'calories' ? Math.round(v) : Math.round(v * 10) / 10);
    }
    if (patch.portion !== undefined) {
      const text = P.clean(patch.portion, 60);
      if (!text) { upd.portion = null; upd.qty = null; upd.unit = null; }
      else {
        const sc = P.scaleForPortion(existing, text);
        const manual = patch.calories !== undefined;
        if (sc) {
          upd.portion = sc.portion; upd.qty = sc.qty; upd.unit = sc.unit;
          if (!manual && existing.nutrients) upd.nutrients = scaleNut(existing.nutrients, sc.factor);
          if (!manual) { upd.calories = sc.calories; if (patch.protein === undefined) upd.protein = sc.protein; if (patch.carbs === undefined) upd.carbs = sc.carbs; if (patch.fat === undefined) upd.fat = sc.fat; }
        } else {
          const p = P.parsePortion(text);
          upd.portion = text; upd.qty = p ? p.qty : null; upd.unit = p ? p.unit : null;
          if (!manual) {
            upd.needs_review = true;
            const e = await estimate(upd.food_name || existing.food_name, text, { strict: true });
            if (e && Number.isFinite(e.calories)) {
              upd.calories = Math.round(e.calories); upd.protein = e.protein ?? null; upd.carbs = e.carbs ?? null; upd.fat = e.fat ?? null;
              if (e.nutrients) upd.nutrients = e.nutrients;
              upd.needs_review = e.needs_review === true;
            }
          }
        }
      }
    }
    if (patch.needs_review !== undefined) upd.needs_review = patch.needs_review === true;
    // Hitung ulang dengan AI (tombol di editor item). Angka kalori dan makro diganti dari perkiraan baru.
    if (patch.reestimate === true && patch.calories === undefined) {
      const name = upd.food_name || existing.food_name;
      const text = upd.portion !== undefined ? upd.portion : (existing.portion || '');
      const e = await estimate(name, text || null, { strict: true });
      if (!e || !Number.isFinite(e.calories)) throw new ApiError(502, 'Perkiraan AI belum tersedia. Coba lagi nanti.');
      upd.calories = Math.round(e.calories);
      upd.protein = e.protein ?? null; upd.carbs = e.carbs ?? null; upd.fat = e.fat ?? null;
      if (e.nutrients) upd.nutrients = e.nutrients;
      upd.needs_review = e.needs_review === true;
    }

    return upd;
  }

  async function updateItem(logId, itemId, patch) {
    assertUuid(logId, 'id'); assertUuid(itemId, 'item id');
    const log = await store.getLog(logId);
    if (!log) throw new ApiError(404, 'Catatan tidak ditemukan.');
    const existing = (log.food_items || []).find(i => i.id === itemId);
    if (!existing) throw new ApiError(404, 'Item tidak ditemukan di catatan ini.');
    const upd = await buildItemPatch(existing, patch || {});
    if (Object.keys(upd).length) await store.updateItem(logId, itemId, upd);
    return decorate(await store.getLog(logId));
  }

  /** PUT /api/food-log/:id — ubah field log; `items` berisi perubahan parsial (dengan id) atau item baru (tanpa id). Tidak menghapus apa pun. */
  async function updateLog(id, body = {}) {
    assertUuid(id, 'id');
    const log = await store.getLog(id);
    if (!log) throw new ApiError(404, 'Catatan tidak ditemukan.');
    const patch = {};
    if (body.date !== undefined) patch.date = assertDate(body.date);
    if (body.meal_type !== undefined) patch.meal_type = assertMeal(body.meal_type);
    if (body.notes !== undefined) patch.notes = P.clean(body.notes, 500) || null;
    if (body.photo_url !== undefined) {
      // Foto hanya boleh dilepas, atau menunjuk ke berkas milik sendiri (path dibuat server saat unggah).
      if (body.photo_url === null || body.photo_url === '') patch.photo_url = null;
      else if (userId && typeof body.photo_url === 'string' && PHOTO_PATH_RE.test(body.photo_url) && body.photo_url.startsWith(userId + '/')) patch.photo_url = body.photo_url;
      else throw new ApiError(400, 'photo_url tidak valid.');
    }
    if (body.needs_review !== undefined) patch.needs_review = body.needs_review === true;
    if (Object.keys(patch).length) await store.updateLog(id, patch);

    if (body.items !== undefined) {
      if (!Array.isArray(body.items) || body.items.length > MAX_ITEMS_PER_REQUEST) throw new ApiError(400, 'items tidak valid.');
      const fresh = [];
      for (const it of body.items) {
        if (it && it.id) {
          const existing = (log.food_items || []).find(x => x.id === it.id);
          if (!existing) throw new ApiError(404, 'Item tidak ditemukan di catatan ini.');
          const upd = await buildItemPatch(existing, it);
          if (Object.keys(upd).length) await store.updateItem(id, existing.id, upd);
        } else fresh.push(it);
      }
      if (fresh.length) {
        const rows = prepareItems(fresh);
        await fillMissing(rows);
        const base = (log.food_items || []).length;
        await store.insertItems(id, rows.map((r, i) => P.toDbItem(r, base + i)));
      }
    }
    return decorate(await store.getLog(id));
  }

  async function deleteLog(id) {
    assertUuid(id, 'id');
    const n = await store.deleteLog(id);
    if (!n) throw new ApiError(404, 'Catatan tidak ditemukan.');
    return { deleted: n };
  }

  async function deleteDay(date) {
    assertDate(date);
    return { deleted: await store.deleteLogsByDate(date) };
  }

  /** Cari item yang dimaksud pengguna (dipakai bot WhatsApp). Tanpa kata kunci = item terbaru. */
  async function findItem({ date, mealType, query, lookbackDays = 1 }) {
    const from = addDays(date, -lookbackDays);
    const logs = await list({ from, to: date });
    const cands = [];
    for (const l of logs) {
      if (mealType && l.meal_type !== mealType) continue;
      for (const it of l.items) cands.push({ log: l, item: it });
    }
    if (!cands.length) return null;
    const recent = (a, b) => b.log.date.localeCompare(a.log.date) || String(b.item.created_at).localeCompare(String(a.item.created_at));
    if (!query) return cands.sort(recent)[0];
    const scored = cands.map(c => ({ ...c, score: P.scoreName(query, c.item.food_name) })).filter(c => c.score > 0);
    return scored.sort((a, b) => b.score - a.score || recent(a, b))[0] || null;
  }

  async function dayTotals(date) {
    const logs = await list({ from: date, to: date });
    const items = logs.flatMap(l => l.items);
    return { logs, totals: P.totals(items) };
  }

  return { list, getLog, addToMeal, addItems, removeItem, updateItem, updateLog, deleteLog, deleteDay, findItem, dayTotals, MEALS };
}

module.exports = { createService, decorate };
