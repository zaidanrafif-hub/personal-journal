'use strict';
const { handler, allow, bodyOf, send, authenticate } = require('../../lib/http');
const { parseDailyPlan } = require('../../lib/upgrade-planner');

module.exports = handler(async (req,res) => {
  allow(req,['POST']);
  const ctx = await authenticate(req);
  const body = bodyOf(req);
  if (body.action !== 'parse_daily_plan') return send(res,400,{error:'Aksi tidak dikenal.'});
  const result = await parseDailyPlan(ctx,body);
  return send(res,200,result);
});
