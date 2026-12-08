'use strict';
/* Penyimpanan tiruan di memori dengan antarmuka yang sama seperti lib/store-supabase.js (hanya untuk pengujian). */
const crypto = require('crypto');
const { ApiError } = require('../lib/errors');

function createFakeStore(userId = '11111111-1111-4111-8111-111111111111') {
  const logs = new Map(), items = new Map();
  let tick = 0;
  const stamp = () => new Date(Date.UTC(2026, 11, 7, 0, 0, tick++)).toISOString();
  const view = l => ({ ...l, food_items: [...items.values()].filter(i => i.log_id === l.id).map(i => ({ ...i })) });
  return {
    userId, logs, items,
    async findLogs({ from, to, date, mealType } = {}) {
      return [...logs.values()].filter(l => l.user_id === userId
        && (!date || l.date === date) && (!from || l.date >= from) && (!to || l.date <= to) && (!mealType || l.meal_type === mealType))
        .sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at)).map(view);
    },
    async getLog(id) { const l = logs.get(id); return l && l.user_id === userId ? view(l) : null; },
    async insertLog(row) {
      if ([...logs.values()].some(l => l.user_id === userId && l.date === row.date && l.meal_type === row.meal_type)) throw new ApiError(409, 'duplikat');
      const l = { id: crypto.randomUUID(), user_id: userId, created_at: stamp(), updated_at: stamp(), ...row };
      logs.set(l.id, l); return { ...l };
    },
    async updateLog(id, patch) { const l = logs.get(id); if (!l || l.user_id !== userId) return null; Object.assign(l, patch, { updated_at: stamp() }); return { ...l }; },
    async deleteLog(id) {
      const l = logs.get(id); if (!l || l.user_id !== userId) return 0;
      logs.delete(id); for (const [k, i] of items) if (i.log_id === id) items.delete(k); return 1;
    },
    async deleteLogsByDate(date) {
      let n = 0; for (const l of [...logs.values()]) if (l.user_id === userId && l.date === date) { await this.deleteLog(l.id); n++; } return n;
    },
    async insertItems(logId, rows) {
      return rows.map(r => { const i = { id: crypto.randomUUID(), log_id: logId, created_at: stamp(), updated_at: stamp(), ...r }; items.set(i.id, i); return { ...i }; });
    },
    async updateItem(logId, itemId, patch) { const i = items.get(itemId); if (!i || i.log_id !== logId) return null; Object.assign(i, patch, { updated_at: stamp() }); return { ...i }; },
    async deleteItem(logId, itemId) { const i = items.get(itemId); if (!i || i.log_id !== logId) return 0; items.delete(itemId); return 1; },
  };
}

module.exports = { createFakeStore };
