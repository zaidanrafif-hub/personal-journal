'use strict';
/* Validasi tanggal untuk rapor harian yang dipilih dari kalender.
   Hanya tanggal yang valid dan tidak lewat dari hari ini (zona Jakarta). */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validDay(date, today) {
  if (typeof date !== 'string' || !DATE_RE.test(date)) return false;
  const d = new Date(date + 'T00:00:00Z');
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) return false;
  return typeof today === 'string' && date <= today;
}

module.exports = { validDay };
