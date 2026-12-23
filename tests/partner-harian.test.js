'use strict';
// Isian harian pasangan: hanya lihat, dan fase haid disaring kecuali pemiliknya mengizinkan.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'api', 'custom-entries', 'index.js'), 'utf8');

test('mode pasangan memakai status terhubung dan fase haid disaring', () => {
  assert.ok(src.includes("owner === 'partner'"));
  assert.ok(src.includes("rpc/partner_status"));
  assert.ok(src.includes("status !== 'linked'"));
  assert.ok(src.includes("delete data.fase_haid"));
});

test('mode pasangan tidak menulis apa pun', () => {
  const block = src.slice(src.indexOf('async function partnerEntry'), src.indexOf('module.exports'));
  assert.ok(!/method:\s*'(POST|PUT|PATCH|DELETE)'/.test(block.replace("method: 'POST', token: ctx.token, body: {} }", '')));
});
