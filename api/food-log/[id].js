'use strict';
/* GET    /api/food-log/:id   satu catatan (waktu makan) beserta item-nya
   PUT    /api/food-log/:id   ubah sebagian field: tanggal, waktu makan, catatan, foto,
                              dan `items` (item dengan id = ubah field yang disebut saja; tanpa id = tambah item baru).
                              Tidak ada item atau catatan lain yang ikut terhapus.
   DELETE /api/food-log/:id   hapus satu waktu makan utuh */
const { handler, allow, bodyOf, send } = require('../../lib/http');
const { session } = require('../../lib/api-common');
const { attachPhotoUrls } = require('../../lib/supa');

module.exports = handler(async (req, res) => {
  allow(req, ['GET', 'PUT', 'DELETE']);
  const { svc } = await session(req);
  const id = req.query && req.query.id;

  if (req.method === 'GET') {
    const log = await svc.getLog(id);
    await attachPhotoUrls([log]);
    return send(res, 200, { log });
  }
  if (req.method === 'PUT') {
    const log = await svc.updateLog(id, bodyOf(req));
    await attachPhotoUrls([log]);
    return send(res, 200, { log });
  }
  return send(res, 200, await svc.deleteLog(id));
});
