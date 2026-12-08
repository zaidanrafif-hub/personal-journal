'use strict';
/* Logika Food Log (dipakai API aplikasi DAN bot WhatsApp).
   Bergantung pada `store` (lihat store-supabase.js), jadi bisa diuji tanpa database. */
const { ApiError } = require('./errors');
const { MEALS, assertDate, assertMeal, assertUuid, addDays, daysBetween } = require('./validate');
const P = require('./portion');

const MAX_ITEMS_PER_REQUEST = 20;
const MAX_RANGE_DAYS = 62;

function decorate(log) {
  const { food_items, ...rest } = log;
  const items = (food_items || log.items || []).slice().sort((a, b) =>
    ((a.sort_order || 0) - (b.sort_order || 0)) || String(a.created_at).localeCompare(String(b.created_at)));
  return { ...rest, items, totals: P.totals(items) };
}

const PHOTO_PATH_RE = /^[0-9a-f-]{36}\/\d{4}-\d{2}-\d{2}\/[A-Za-z0-9_-]{1,100}\.(jpg|png|webp)$/i;

function createService({ store, ai = null, tz = 'Asia/Jakarta', now = () => new Date(), userId = null }) {
  const aiOn = () => !!(ai && ai.configured && ai.configured());

  async function fillMissing(rows) {
    for (const r of rows) {
      if (!r.missing_calories) continue;
      r.needs_review = true;
      if (!aiOn()) continue;
      try {
        const e = await ai.estimateNutrition({ food_name: r.food_name, portion: r.portion });
        if (e && Number.isFinite(e.calories)) {
          r.calories = Math.round(e.calories);
          if (r.protein === null) r.protein = e.protein ?? null;
          if (r.carbs === null) r.carbs = e.carbs ?? null;
          if (r.fat === null) r.fat = e.fat ?? null;
          r.needs_review = e.needs_review === true;
        }
      } catch (err) { /* tetap ditandai "perlu dicek" */ }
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
          if (!manual) { upd.calories = sc.calories; if (patch.protein === undefined) upd.protein = sc.protein; if (patch.carbs === undefined) upd.carbs = sc.carbs; if (patch.fat === undefined) upd.fat = sc.fat; }
        } else {
          const p = P.parsePortion(text);
          upd.portion = text; upd.qty = p ? p.qty : null; upd.unit = p ? p.unit : null;
          if (!manual) {
            upd.needs_review = true;
            if (aiOn()) {
              try {
                const e = await ai.estimateNutrition({ food_name: upd.food_name || existing.food_name, portion: text });
                if (e && Number.isFinite(e.calories)) { upd.calories = Math.round(e.calories); upd.protein = e.protein ?? null; upd.carbs = e.carbs ?? null; upd.fat = e.fat ?? null; }
              } catch (err) { /* biarkan angka lama + flag perlu dicek */ }
            }
          }
        }
      }
    }
    if (patch.needs_review !== undefined) upd.needs_review = patch.needs_review === true;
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
