'use strict';
/* Bot WhatsApp: terima pesan -> AI merapikan -> simpan -> balas.
   Semua ketergantungan (database, AI, WhatsApp) disuntikkan lewat `deps` supaya mudah diuji. */
const P = require('./portion');
const R = require('./rules');
const { MEAL_LABEL, addDays } = require('./validate');

const CONFIRM_RE = /\b(yakin|ya|iya|konfirmasi|confirm|lanjut)\b/i;
const kcal = n => Math.round(n || 0).toLocaleString('id-ID');
const itemLine = i => `${i.food_name}${i.portion ? ' ' + i.portion : ''} (${kcal(i.calories)} kkal)`;

const HELP = [
  'Cara pakai Food Log:',
  '• Catat: "sarapan roti 2 lembar", "tadi makan nasi goreng 1 piring + es teh", atau kirim foto makanan (dengan keterangan).',
  '  Kalori, protein, karbo, dan lemak terisi otomatis. Porsi tidak disebut = porsi lazim.',
  '• Tambah: "tambahin kerupuk ke makan siang tadi".',
  '• Ubah: "ubah nasi goreng jadi setengah piring".',
  '• Hapus: "hapus es teh yang tadi", "hapus makan siang tadi".',
  '• Ringkasan: ketik "rekap".',
].join('\n');

function createBot({ deps }) {
  const { tz = 'Asia/Jakarta', now = () => new Date() } = deps;

  async function say(to, body) {
    try { await deps.wa.sendText(to, body); } catch (e) { console.error('[wabot] gagal kirim balasan:', e && e.message); }
    return { reply: body };
  }

  const reviewNote = items => (items.some(i => i.needs_review) ? "\nAda angka yang masih perkiraan kasar (ditandai 'perlu dicek' di aplikasi)." : '');

  async function onUnknownNumber(msg, text) {
    // Nomor asing hanya boleh mencoba beberapa kali per jam, supaya kode tautan 6 digit tidak bisa ditebak.
    if ((await deps.attemptsLastHour(msg.from)) > 8) return { skipped: 'rate-limited' };
    const m = text.match(/^\s*daftar\s+(\d{6})\s*$/i);
    if (!m) return say(msg.from, "Nomor ini belum tertaut ke akun Personal Journey. Buka aplikasi > Akun > Tautkan WhatsApp, lalu kirim pesan 'daftar KODE' ke sini.");
    const acct = await deps.findAccountByCode(m[1]);
    if (!acct) return say(msg.from, 'Kode tidak ditemukan atau sudah kedaluwarsa. Buat kode baru di aplikasi (Akun > Tautkan WhatsApp).');
    try { await deps.linkNumber(acct.user_id, msg.from); } catch (e) {
      return say(msg.from, 'Nomor ini sudah dipakai akun lain, jadi belum bisa ditautkan.');
    }
    const nm = acct.display_name ? ` ${acct.display_name}` : '';
    return say(msg.from, `Tertaut! Halo${nm}. Sekarang kirim makananmu, contoh: "sarapan roti 2 lembar" atau kirim foto makanan. Ketik "bantuan" untuk melihat perintah lain.`);
  }

  async function summaryText(svc, date, target, label) {
    const { logs, totals } = await svc.dayTotals(date);
    if (!logs.length) return `Belum ada catatan ${label}.`;
    const lines = logs.map(l => `${MEAL_LABEL[l.meal_type]}: ${l.items.map(i => i.food_name).join(', ')} (${kcal(l.totals.calories)} kkal)`);
    return `Rekap ${label}: ${kcal(totals.calories)} / ${kcal(target)} kkal (P ${totals.protein ?? 0} g, K ${totals.carbs ?? 0} g, L ${totals.fat ?? 0} g)\n` + lines.join('\n');
  }

  async function handle(msg) {
    await require('./food-catalog').ensure();
    if (!(await deps.claim(msg.id, msg.from))) return { skipped: 'duplicate' };
    const text = P.clean(msg.text, 1000);
    const acct = await deps.findAccountByNumber(msg.from);
    if (!acct) return onUnknownNumber(msg, text);

    if (msg.type !== 'text' && msg.type !== 'image') return say(msg.from, 'Aku baru bisa membaca teks dan foto ya.');
    if (msg.type === 'text' && !text) return { skipped: 'empty' };
    if (/^\s*daftar\b/i.test(text)) return say(msg.from, 'Nomor ini sudah tertaut ke akunmu.');
    if (/^\s*(bantuan|help|menu|\?)\s*$/i.test(text)) return say(msg.from, HELP);

    const t = P.nowInTz(tz, now());
    const svc = deps.makeService(acct.user_id);
    const target = acct.daily_kcal_target || 2000;

    if (msg.type === 'text' && /^\s*(rekap|ringkasan|total)\b/i.test(text)) return say(msg.from, await summaryText(svc, t.date, target, 'hari ini'));

    // Tanpa AI, pesan dibaca dengan aturan sederhana (lib/rules.js) dan angka gizi dari tabel bawaan.
    const aiOn = !!deps.ai.configured();
    if (!aiOn && msg.type === 'image' && !text) {
      return say(msg.from, 'Foto saja belum bisa kukenali karena AI belum aktif. Kirim fotonya dengan keterangan, contoh: "makan siang nasi goreng 1 piring", atau cukup ketik makanannya.');
    }

    // Konteks untuk memahami "yang tadi": catatan kemarin dan hari ini.
    const recent = await svc.list({ from: addDays(t.date, -1), to: t.date });
    const context = recent.map(l => ({ date: l.date, meal_type: l.meal_type, items: l.items }));

    let image = null, photoPath = null;
    if (msg.type === 'image') {
      let media = null;
      try { media = await deps.wa.downloadMedia(msg.imageId); } catch (e) { if (aiOn) return say(msg.from, 'Fotonya gagal kuambil. Coba kirim ulang ya.'); }
      if (media && !/^image\/(jpeg|png|webp)$/.test(media.mimeType)) {
        if (aiOn) return say(msg.from, 'Format fotonya belum didukung. Kirim sebagai JPG, PNG, atau WebP ya.');
        media = null;
      }
      if (media) {
        image = { data: media.buffer.toString('base64'), mimeType: media.mimeType };
        try { photoPath = await deps.savePhoto(acct.user_id, t.date, msg.id, media.buffer, media.mimeType); } catch (e) { console.error('[wabot] foto tidak tersimpan:', e && e.message); }
      }
    }

    let it, byRules = !aiOn;
    if (aiOn) {
      try { it = await deps.ai.interpret({ text, image, context, now: t, tz, mode: 'chat' }); }
      catch (e) {
        if (!text) return say(msg.from, 'Maaf, AI-nya sedang bermasalah. Coba kirim lagi sebentar lagi ya.');
        byRules = true; // AI error tapi ada teks: tetap dibaca dengan aturan sederhana
      }
    }
    if (byRules) it = R.interpret({ text, now: t, tz });
    if (image && it.items.length && ['unknown', 'help', 'show_summary'].includes(it.action)) it.action = 'log';

    const date = it.date || t.date;
    const when = date === t.date ? 'hari ini' : date;

    try {
      switch (it.action) {
        case 'log':
        case 'add_item': {
          if (!it.items.length) return say(msg.from, it.action === 'add_item' ? 'Mau tambah makanan apa? Contoh: "tambah kerupuk".' : 'Aku belum menangkap makanannya. Coba tulis, misalnya "makan nasi goreng 1 piring".');
          let meal = it.meal_type;
          if (!meal && it.action === 'add_item') {
            const latest = recent.filter(l => l.date === date).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0];
            meal = latest ? latest.meal_type : null;
          }
          const { log, added } = await svc.addToMeal({ date, meal_type: meal || P.mealFromHour(t.hour), items: it.items, source: 'whatsapp', photo_url: photoPath });
          const dayTot = (await svc.dayTotals(log.date)).totals;
          const rows = it.items.map(P.normalizeItem).filter(Boolean);
          const shown = (added && added.length ? added : rows);
          const unknown = shown.filter(i => !(Number(i.calories) > 0) && i.needs_review).map(i => i.food_name);
          const est = byRules ? '\nAngka gizinya perkiraan dari tabel makanan umum, bisa dikoreksi di aplikasi.' : '';
          const miss = unknown.length ? `\nBelum ada angka untuk: ${unknown.join(', ')}. Isi kkal-nya di aplikasi ya.` : '';
          return say(msg.from, `Dicatat ya (${MEAL_LABEL[log.meal_type]}): ${shown.map(itemLine).join(', ')}.${reviewNote(shown)}${est}${miss}\nTotal ${when}: ${kcal(dayTot.calories)} kkal.\nMau tambah / ubah? Ketik 'tambah kerupuk' atau 'ubah jadi setengah piring'.`);
        }
        case 'remove_item': {
          const found = await svc.findItem({ date, mealType: it.meal_type, query: it.target_item });
          if (!found) return say(msg.from, it.target_item ? `Aku nggak nemu "${it.target_item}" di catatan kemarin atau hari ini.` : 'Belum ada catatan yang bisa dihapus.');
          const res = await svc.removeItem(found.log.id, { itemId: found.item.id });
          const dayTot = (await svc.dayTotals(found.log.date)).totals;
          return say(msg.from, `Oke, ${found.item.food_name} dihapus dari ${MEAL_LABEL[found.log.meal_type].toLowerCase()}${res.log_deleted ? ' (catatan waktu makan itu kosong, jadi ikut dihapus)' : ''}.\nTotal ${found.log.date === t.date ? 'hari ini' : found.log.date}: ${kcal(dayTot.calories)} kkal.`);
        }
        case 'edit_item': {
          const patch = {};
          if (it.new_portion) patch.portion = it.new_portion;
          if (it.new_name) patch.food_name = it.new_name;
          if (it.new_calories !== null && it.new_calories !== undefined) patch.calories = it.new_calories;
          if (!Object.keys(patch).length) return say(msg.from, 'Mau diubah jadi apa? Contoh: "ubah nasi goreng jadi setengah piring".');
          const found = await svc.findItem({ date, mealType: it.meal_type, query: it.target_item });
          if (!found) return say(msg.from, it.target_item ? `Aku nggak nemu "${it.target_item}" di catatan kemarin atau hari ini.` : 'Belum ada catatan yang bisa diubah.');
          const log = await svc.updateItem(found.log.id, found.item.id, patch);
          const upd = log.items.find(i => i.id === found.item.id) || found.item;
          const dayTot = (await svc.dayTotals(log.date)).totals;
          return say(msg.from, `Sip, ${itemLine(upd)}.${reviewNote([upd])}\nTotal ${log.date === t.date ? 'hari ini' : log.date}: ${kcal(dayTot.calories)} kkal.`);
        }
        case 'delete_log': {
          if (!it.meal_type) return say(msg.from, 'Waktu makan yang mana? Contoh: "hapus makan siang tadi".');
          const logs = (await svc.list({ from: date, to: date })).filter(l => l.meal_type === it.meal_type);
          if (!logs.length) return say(msg.from, `Belum ada catatan ${MEAL_LABEL[it.meal_type].toLowerCase()} untuk ${when}.`);
          for (const l of logs) await svc.deleteLog(l.id);
          const dayTot = (await svc.dayTotals(date)).totals;
          return say(msg.from, `${MEAL_LABEL[it.meal_type]} ${when} dihapus. Total ${when}: ${kcal(dayTot.calories)} kkal.`);
        }
        case 'delete_day': {
          if (!(it.confirmed || CONFIRM_RE.test(text))) return say(msg.from, `Ini menghapus SEMUA catatan ${when}. Kalau yakin, balas: "hapus semua ${when}, yakin".`);
          const r = await svc.deleteDay(date);
          return say(msg.from, r.deleted ? `Semua catatan ${when} dihapus.` : `Tidak ada catatan ${when} untuk dihapus.`);
        }
        case 'show_summary':
          return say(msg.from, await summaryText(svc, date, target, when));
        case 'help':
          return say(msg.from, HELP);
        default:
          return say(msg.from, 'Aku belum paham maksudnya. Ketik "bantuan" untuk melihat contoh perintah.');
      }
    } catch (e) {
      console.error('[wabot] gagal memproses:', e && e.message);
      return say(msg.from, 'Maaf, ada kendala saat menyimpan. Coba lagi sebentar lagi ya.');
    }
  }

  return { handle, HELP };
}

/* ---------- ketergantungan bawaan (Supabase + Gemini + WhatsApp) ---------- */
function createDefaultBot() {
  const supa = require('./supa');
  const ai = require('./ai');
  const wa = require('./whatsapp');
  const { makeStore } = require('./store-supabase');
  const { createService } = require('./foodlog');
  const tz = process.env.APP_TZ || 'Asia/Jakarta';
  const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

  const deps = {
    tz, wa, ai,
    now: () => new Date(),
    makeService: userId => createService({ store: makeStore({ userId, service: true }), ai, tz }),

    async claim(messageId, from) {
      const r = await supa.rest('/rest/v1/wa_messages?on_conflict=message_id', { method: 'POST', service: true, prefer: 'resolution=ignore-duplicates,return=representation', body: { message_id: messageId, wa_number: from } });
      if (!r.ok) throw new Error('claim gagal ' + r.status);
      return Array.isArray(r.json) && r.json.length > 0;
    },
    async attemptsLastHour(num) {
      const iso = encodeURIComponent(new Date(Date.now() - 3600 * 1000).toISOString());
      const r = await supa.rest(`/rest/v1/wa_messages?wa_number=eq.${encodeURIComponent(num)}&created_at=gt.${iso}&select=message_id&limit=20`, { service: true });
      return r.ok && Array.isArray(r.json) ? r.json.length : 0;
    },
    async findAccountByNumber(num) {
      if (!/^\d{8,15}$/.test(num)) return null;
      const r = await supa.rest(`/rest/v1/hub_accounts?wa_number=eq.${num}&select=user_id,display_name,daily_kcal_target`, { service: true });
      return r.ok && r.json && r.json[0] ? r.json[0] : null;
    },
    async findAccountByCode(code) {
      if (!/^\d{6}$/.test(code)) return null;
      const iso = encodeURIComponent(new Date().toISOString());
      const r = await supa.rest(`/rest/v1/hub_accounts?wa_link_code=eq.${code}&wa_link_expires=gt.${iso}&select=user_id,display_name`, { service: true });
      return r.ok && r.json && r.json[0] ? r.json[0] : null;
    },
    async linkNumber(userId, num) {
      const r = await supa.rest(`/rest/v1/hub_accounts?user_id=eq.${userId}`, { method: 'PATCH', service: true, prefer: 'return=minimal', body: { wa_number: num, wa_link_code: null, wa_link_expires: null } });
      if (!r.ok) throw new Error('link gagal ' + r.status);
    },
    async savePhoto(userId, date, msgId, buffer, mime) {
      if (!supa.hasService()) return null;
      const safe = String(msgId).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80);
      return supa.uploadPhoto(`${userId}/${date}/${safe}.${EXT[mime] || 'jpg'}`, buffer, mime);
    },
  };
  return createBot({ deps });
}

module.exports = { createBot, createDefaultBot, HELP };
