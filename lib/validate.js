'use strict';
const { ApiError } = require('./errors');

const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
const MEAL_LABEL = { breakfast: 'Sarapan', lunch: 'Makan siang', dinner: 'Makan malam', snack: 'Camilan' };
const SOURCES = ['whatsapp', 'manual', 'app'];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = v => typeof v === 'string' && UUID_RE.test(v);

function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function daysBetween(from, to) {
  const a = Date.parse(from + 'T00:00:00Z'), b = Date.parse(to + 'T00:00:00Z');
  return Math.round((b - a) / 86400000);
}

const assertUuid = (v, label = 'id') => { if (!isUuid(v)) throw new ApiError(400, `${label} tidak valid.`); return v; };
const assertDate = (v, label = 'tanggal') => { if (!isValidDate(v)) throw new ApiError(400, `${label} harus berformat YYYY-MM-DD.`); return v; };
const assertMeal = v => { if (!MEALS.includes(v)) throw new ApiError(400, 'meal_type harus breakfast, lunch, dinner, atau snack.'); return v; };

module.exports = { MEALS, MEAL_LABEL, SOURCES, isUuid, isValidDate, addDays, daysBetween, assertUuid, assertDate, assertMeal };
