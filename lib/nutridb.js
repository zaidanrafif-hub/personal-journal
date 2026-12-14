'use strict';
/* Tabel gizi bawaan (tanpa AI, tanpa internet): perkiraan umum makanan dan minuman Indonesia.
   Semua angka per 100 g (atau 100 ml untuk minuman) hidangan siap santap, lalu dikalikan berat porsi.
   Ini PERKIRAAN umum (acuan: tabel komposisi pangan, label kemasan, dan porsi lazim), bukan hasil timbang.
   Masakan rumahan bisa beda jauh, jadi hasil tebakan kasar selalu ditandai "perlu dicek". */
const P = require('./portion');

/* [nama tampil, [alias...], kkal, protein, karbo, lemak, satuan bawaan, { satuan: gram/ml }] */
const T = [
  /* ---------- makanan pokok & olahan ---------- */
  ['Nasi putih', ['nasi', 'nasi putih', 'nasi hangat'], 130, 2.7, 28, 0.3, 'piring', { piring: 200, mangkuk: 160, centong: 100, porsi: 200 }],
  ['Nasi merah', ['nasi merah', 'beras merah'], 112, 2.3, 23, 0.8, 'piring', { piring: 200, mangkuk: 160, centong: 100, porsi: 200 }],
  ['Nasi goreng', ['nasi goreng', 'nasi goreng ayam', 'nasi goreng telur', 'nasi goreng seafood', 'nasi goreng kampung', 'nasi goreng spesial', 'nasgor'], 180, 4.5, 25, 7, 'piring', { piring: 250, porsi: 250, mangkuk: 200 }],
  ['Nasi uduk', ['nasi uduk', 'nasi gurih'], 170, 3, 28, 5.5, 'piring', { piring: 200, porsi: 200, bungkus: 150 }],
  ['Nasi kuning', ['nasi kuning'], 165, 3, 28, 4.5, 'piring', { piring: 200, porsi: 200, bungkus: 150 }],
  ['Nasi pecel', ['nasi pecel'], 150, 4.5, 24, 4, 'piring', { piring: 300, porsi: 300 }],
  ['Lontong', ['lontong', 'ketupat'], 105, 2.1, 23, 0.3, 'porsi', { potong: 50, buah: 100, porsi: 150, piring: 150 }],
  ['Bubur ayam', ['bubur ayam', 'bubur'], 100, 5, 14, 3, 'mangkuk', { mangkuk: 300, porsi: 300, piring: 300 }],
  ['Bubur nasi polos', ['bubur polos', 'bubur nasi', 'bubur nasi polos'], 50, 1, 10.5, 0.2, 'mangkuk', { mangkuk: 250, porsi: 250 }],
  ['Mie instan (kuah)', ['mie instan', 'mie rebus', 'mie kuah', 'mie instan rebus', 'mie instan kuah'], 450, 9, 63, 17, 'bungkus', { bungkus: 70, porsi: 70, mangkuk: 70 }],
  ['Mie instan goreng', ['mie instan goreng', 'mie goreng instan'], 471, 8.2, 64.7, 18.8, 'bungkus', { bungkus: 85, porsi: 85, piring: 85 }],
  ['Mie goreng', ['mie goreng', 'mie goreng jawa', 'mie goreng ayam', 'mie goreng telur', 'bakmie goreng', 'bakmi goreng'], 195, 5.5, 29, 6.5, 'piring', { piring: 250, porsi: 250 }],
  ['Mie ayam', ['mie ayam', 'bakmie', 'bakmi', 'mie yamin', 'mie ayam bakso'], 115, 5.5, 16, 3.5, 'mangkuk', { mangkuk: 350, porsi: 350 }],
  ['Bakso', ['bakso', 'mie bakso', 'bakso kuah'], 115, 6, 12, 4.5, 'mangkuk', { mangkuk: 300, porsi: 300 }],
  ['Soto ayam', ['soto ayam', 'soto', 'soto lamongan', 'soto kudus'], 65, 5, 4, 3.5, 'mangkuk', { mangkuk: 300, porsi: 300 }],
  ['Sop ayam', ['sop ayam', 'sup ayam', 'sayur sop', 'sop', 'sup'], 40, 4, 3, 1.5, 'mangkuk', { mangkuk: 300, porsi: 300 }],
  ['Bihun goreng', ['bihun goreng', 'bihun'], 170, 3, 30, 4, 'piring', { piring: 200, porsi: 200 }],
  ['Kwetiau goreng', ['kwetiau goreng', 'kwetiau', 'kwetiaw', 'kwetiau siram'], 190, 6, 30, 5, 'piring', { piring: 250, porsi: 250 }],
  ['Spaghetti', ['spaghetti', 'spageti', 'pasta', 'makaroni', 'spaghetti bolognese'], 160, 6, 28, 3, 'piring', { piring: 250, porsi: 250 }],
  ['Oatmeal', ['oatmeal', 'oat', 'bubur oat', 'overnight oats'], 70, 2.5, 12, 1.5, 'mangkuk', { mangkuk: 250, porsi: 250 }],
  ['Sereal', ['sereal', 'cereal', 'granola', 'cornflakes', 'corn flakes'], 380, 8, 78, 4, 'mangkuk', { mangkuk: 45, porsi: 45 }],
  ['Kentang rebus', ['kentang rebus', 'kentang kukus', 'kentang'], 87, 1.9, 20, 0.1, 'buah', { buah: 130, porsi: 150 }],
  ['Kentang goreng', ['kentang goreng', 'french fries', 'fries'], 312, 3.4, 41, 15, 'porsi', { porsi: 115, bungkus: 115 }],
  ['Ubi rebus', ['ubi rebus', 'ubi', 'ubi jalar', 'ubi kukus', 'ubi ungu'], 86, 1.6, 20, 0.1, 'buah', { buah: 150, potong: 100, porsi: 150 }],
  ['Singkong rebus', ['singkong rebus', 'singkong', 'ubi kayu'], 160, 1.4, 38, 0.3, 'potong', { potong: 100, porsi: 150 }],
  ['Jagung rebus', ['jagung rebus', 'jagung'], 96, 3.4, 21, 1.5, 'buah', { buah: 150, porsi: 150 }],
  ['Gudeg', ['gudeg'], 130, 4, 18, 5, 'porsi', { porsi: 200, piring: 200 }],
  ['Lontong sayur', ['lontong sayur'], 100, 3, 14, 4, 'mangkuk', { mangkuk: 300, porsi: 300 }],
  ['Gado-gado', ['gado gado'], 150, 6, 13, 8, 'porsi', { porsi: 250, piring: 250 }],
  ['Pecel', ['pecel', 'pecel sayur'], 140, 5, 14, 7, 'porsi', { porsi: 200, piring: 200 }],
  ['Sayur asem', ['sayur asem', 'sayur asam'], 25, 1, 5, 0.3, 'mangkuk', { mangkuk: 250, porsi: 250 }],
  ['Sayur lodeh', ['sayur lodeh', 'lodeh'], 70, 2, 6, 4.5, 'mangkuk', { mangkuk: 200, porsi: 200 }],
  ['Sayur bayam', ['sayur bayam', 'bayam', 'sayur bening', 'bayam bening'], 20, 2, 3, 0.3, 'mangkuk', { mangkuk: 150, porsi: 150 }],
  ['Tumis sayur', ['tumis sayur', 'capcay', 'cap cay', 'tumis kangkung', 'cah kangkung', 'tumis buncis', 'tumis'], 70, 2.5, 7, 3.5, 'porsi', { porsi: 150, mangkuk: 150, piring: 150 }],
  ['Lalapan', ['lalapan', 'lalap', 'timun', 'mentimun', 'selada'], 15, 1, 3, 0.2, 'porsi', { porsi: 50 }],
  ['Sambal', ['sambal', 'sambal terasi', 'sambal bawang'], 80, 2, 9, 4, 'sendok', { sendok: 15, porsi: 30 }],
  ['Kerupuk', ['kerupuk', 'krupuk', 'kerupuk udang', 'emping'], 500, 4, 55, 30, 'buah', { buah: 10, lembar: 10, porsi: 20, bungkus: 20 }],

  /* ---------- lauk ---------- */
  ['Ayam goreng', ['ayam goreng', 'ayam', 'ayam kampung goreng', 'paha ayam', 'dada ayam goreng', 'ayam goreng kalasan', 'ayam penyet'], 250, 25, 3, 15, 'potong', { potong: 100, buah: 100, porsi: 100 }],
  ['Ayam bakar', ['ayam bakar', 'ayam panggang', 'ayam bakar taliwang'], 200, 27, 2, 9, 'potong', { potong: 100, buah: 100, porsi: 100 }],
  ['Ayam geprek', ['ayam geprek'], 270, 19, 14, 16, 'porsi', { porsi: 150, potong: 150 }],
  ['Ayam crispy', ['ayam crispy', 'ayam tepung', 'ayam goreng tepung', 'fried chicken', 'ayam kfc', 'kfc'], 290, 20, 10, 18, 'potong', { potong: 110, buah: 110, porsi: 110 }],
  ['Ayam rebus', ['ayam rebus', 'ayam kukus', 'dada ayam', 'dada ayam rebus', 'ayam suwir'], 165, 31, 0, 3.6, 'potong', { potong: 100, porsi: 100 }],
  ['Sate ayam', ['sate ayam', 'sate', 'sate madura', 'sate taichan'], 200, 18, 8, 11, 'tusuk', { tusuk: 30, buah: 30, porsi: 300 }],
  ['Rendang', ['rendang', 'rendang sapi', 'rendang daging'], 230, 22, 4, 14, 'potong', { potong: 50, porsi: 100 }],
  ['Daging sapi', ['daging sapi', 'daging', 'semur daging', 'empal'], 250, 26, 0, 15, 'potong', { potong: 50, porsi: 100 }],
  ['Ikan goreng', ['ikan goreng', 'ikan', 'ikan nila goreng', 'ikan mas goreng', 'ikan kembung goreng', 'ikan patin goreng'], 200, 22, 3, 11, 'potong', { potong: 80, ekor: 120, porsi: 100 }],
  ['Lele goreng', ['lele goreng', 'lele'], 220, 20, 4, 14, 'ekor', { ekor: 120, potong: 80, porsi: 120 }],
  ['Ikan bakar', ['ikan bakar', 'ikan panggang', 'ikan pepes', 'pepes ikan'], 150, 25, 0, 5, 'ekor', { ekor: 150, potong: 100, porsi: 150 }],
  ['Udang goreng', ['udang goreng', 'udang', 'udang tepung'], 150, 20, 5, 6, 'porsi', { porsi: 100 }],
  ['Telur ceplok', ['telur ceplok', 'telur mata sapi', 'telur goreng'], 196, 13.6, 0.8, 15, 'butir', { butir: 46, buah: 46 }],
  ['Telur dadar', ['telur dadar', 'dadar', 'omelet', 'omelette', 'telur orak arik'], 190, 12, 1.5, 15, 'butir', { butir: 60, buah: 60, porsi: 60, potong: 30 }],
  ['Telur rebus', ['telur rebus', 'telur', 'telur ayam', 'telur ayam rebus'], 155, 13, 1.1, 11, 'butir', { butir: 50, buah: 50 }],
  ['Tempe goreng', ['tempe goreng', 'tempe'], 330, 19, 12, 25, 'potong', { potong: 25, buah: 25, porsi: 75 }],
  ['Tempe rebus', ['tempe rebus', 'tempe kukus', 'tempe bacem', 'tempe bakar'], 200, 20, 9, 11, 'potong', { potong: 30, buah: 30, porsi: 90 }],
  ['Tempe mendoan', ['tempe mendoan', 'mendoan'], 250, 12, 17, 15, 'lembar', { lembar: 50, potong: 50, buah: 50 }],
  ['Tahu goreng', ['tahu goreng', 'tahu', 'tahu isi', 'tahu bulat', 'tahu crispy'], 270, 17, 10, 20, 'buah', { buah: 35, potong: 35, porsi: 105 }],
  ['Tahu rebus', ['tahu rebus', 'tahu kukus', 'tahu putih', 'tofu'], 76, 8, 2, 5, 'potong', { potong: 60, buah: 60, porsi: 120 }],
  ['Perkedel', ['perkedel', 'perkedel kentang', 'bergedel', 'begedel'], 200, 4, 22, 11, 'buah', { buah: 50, porsi: 100 }],
  ['Bakwan', ['bakwan', 'bala bala', 'gorengan', 'ote ote', 'weci', 'combro', 'misro'], 240, 4, 26, 13, 'buah', { buah: 55, potong: 55, porsi: 110 }],
  ['Pisang goreng', ['pisang goreng', 'gorengan pisang', 'pisang goreng tepung', 'pisang molen'], 220, 1.7, 33, 9, 'buah', { buah: 70, potong: 70, porsi: 140 }],
  ['Risol', ['risol', 'risoles', 'lumpia goreng', 'lumpia'], 200, 6, 22, 10, 'buah', { buah: 60, potong: 60, porsi: 120 }],

  /* ---------- roti, jajanan, camilan ---------- */
  ['Roti tawar', ['roti tawar', 'roti', 'roti putih', 'roti gandum', 'roti tawar gandum'], 265, 9, 49, 3.2, 'lembar', { lembar: 28, iris: 28, potong: 28, buah: 28 }],
  ['Roti bakar', ['roti bakar', 'roti panggang', 'roti bakar cokelat', 'roti bakar keju'], 330, 7, 46, 13, 'porsi', { porsi: 120, lembar: 60, potong: 60, iris: 60 }],
  ['Roti manis', ['roti manis', 'roti isi', 'roti cokelat', 'roti keju', 'roti sobek', 'bun'], 300, 8, 50, 8, 'buah', { buah: 60, potong: 60 }],
  ['Donat', ['donat', 'donut'], 400, 5, 48, 21, 'buah', { buah: 60 }],
  ['Martabak manis', ['martabak manis', 'martabak', 'terang bulan', 'martabak cokelat keju'], 330, 6, 45, 14, 'potong', { potong: 70, porsi: 140 }],
  ['Martabak telur', ['martabak telur', 'martabak asin'], 230, 9, 18, 14, 'potong', { potong: 100, porsi: 200 }],
  ['Batagor', ['batagor'], 220, 9, 20, 11, 'porsi', { porsi: 150, piring: 150 }],
  ['Siomay', ['siomay', 'somay', 'dimsum', 'dim sum'], 150, 10, 14, 5, 'porsi', { porsi: 180, piring: 180, buah: 25 }],
  ['Pempek', ['pempek', 'empek empek', 'pempek kapal selam', 'pempek lenjer'], 180, 9, 26, 4, 'buah', { buah: 100, potong: 100, porsi: 150, piring: 150 }],
  ['Cilok', ['cilok'], 160, 4, 32, 1, 'porsi', { porsi: 100, butir: 15, buah: 15 }],
  ['Kue basah', ['kue basah', 'jajan pasar', 'kue tradisional', 'lemper', 'klepon', 'nagasari', 'kue lapis', 'onde onde', 'dadar gulung', 'getuk', 'kue cubit', 'kue lumpur'], 200, 3, 36, 5, 'buah', { buah: 50, potong: 50 }],
  ['Cokelat', ['cokelat', 'cokelat batang', 'chocolate', 'silverqueen'], 535, 7, 60, 30, 'porsi', { porsi: 40, bungkus: 40, potong: 10, buah: 10 }],
  ['Keripik / snack kemasan', ['keripik', 'kripik', 'chiki', 'ciki', 'chitato', 'lays', 'snack', 'snack kemasan', 'makanan ringan', 'keripik kentang'], 530, 6, 52, 33, 'bungkus', { bungkus: 30, porsi: 30, sachet: 30 }],
  ['Biskuit', ['biskuit', 'biscuit', 'biskuat', 'wafer', 'crackers'], 450, 6, 70, 16, 'porsi', { porsi: 30, bungkus: 30, buah: 8 }],
  ['Es krim', ['es krim', 'ice cream', 'eskrim', 'es cream'], 200, 3.5, 24, 11, 'gelas', { gelas: 100, porsi: 100, buah: 70 }],
  ['Keju', ['keju', 'keju slice', 'keju cheddar'], 310, 18, 5, 24, 'lembar', { lembar: 20, potong: 20, iris: 20, buah: 20 }],
  ['Yogurt', ['yogurt', 'yoghurt', 'yogurt plain'], 61, 3.5, 4.7, 3.3, 'gelas', { gelas: 150, botol: 100 }],
  ['Yakult', ['yakult'], 77, 1.2, 18, 0, 'botol', { botol: 65 }],

  /* ---------- minuman (per 100 ml) ---------- */
  ['Air putih', ['air putih', 'air mineral', 'air es', 'teh tawar'], 0, 0, 0, 0, 'gelas', { gelas: 250, botol: 600, cangkir: 200 }],
  ['Teh manis', ['teh manis', 'es teh manis', 'es teh', 'teh'], 30, 0, 7.5, 0, 'gelas', { gelas: 250, cangkir: 200 }],
  ['Teh kemasan', ['teh botol', 'teh kemasan', 'teh pucuk', 'frestea', 'teh kotak', 'ultra teh'], 36, 0, 9, 0, 'botol', { botol: 350, kotak: 250, kaleng: 330, gelas: 250 }],
  ['Kopi hitam', ['kopi hitam', 'kopi tawar', 'americano', 'espresso', 'kopi tanpa gula'], 2, 0.1, 0, 0, 'gelas', { gelas: 200, cangkir: 150 }],
  ['Kopi manis', ['kopi manis', 'kopi gula', 'kopi tubruk', 'kopi', 'es kopi'], 30, 0.1, 7.5, 0, 'gelas', { gelas: 200, cangkir: 150 }],
  ['Kopi susu', ['kopi susu', 'es kopi susu', 'kopi gula aren', 'es kopi gula aren', 'latte', 'es latte', 'cappuccino', 'kapucino', 'flat white', 'kopi kekinian'], 60, 1.7, 9, 2, 'gelas', { gelas: 300, cangkir: 200, botol: 250 }],
  ['Kopi sachet', ['kopi sachet', 'kopi instan', 'kopi 3in1', 'good day', 'white coffee', 'luwak white coffee', 'kapal api', 'nescafe', 'indocafe', 'kopi mix'], 430, 3, 70, 15, 'sachet', { sachet: 20, bungkus: 20, gelas: 20 }],
  ['Susu', ['susu', 'susu sapi', 'susu uht', 'susu full cream', 'susu putih', 'susu segar', 'susu cair'], 61, 3.2, 4.8, 3.3, 'gelas', { gelas: 200, kotak: 200, botol: 250 }],
  ['Susu cokelat', ['susu cokelat', 'susu rasa cokelat', 'ultra milk cokelat', 'milo', 'ovaltine'], 75, 3, 11, 2, 'gelas', { gelas: 200, kotak: 200, botol: 250 }],
  ['Susu kental manis', ['susu kental manis', 'skm', 'kental manis'], 320, 8, 55, 8, 'sendok', { sendok: 20, porsi: 20 }],
  ['Jus jeruk', ['jus jeruk', 'es jeruk', 'jeruk peras', 'orange juice', 'es jeruk peras'], 45, 0.7, 10, 0.2, 'gelas', { gelas: 250, botol: 250 }],
  ['Jus alpukat', ['jus alpukat', 'es alpukat'], 110, 1.5, 12, 7, 'gelas', { gelas: 250 }],
  ['Jus buah', ['jus', 'jus buah', 'jus mangga', 'jus apel', 'jus melon', 'jus semangka', 'jus jambu', 'es jus', 'smoothie'], 60, 0.5, 14, 0.2, 'gelas', { gelas: 250 }],
  ['Minuman soda', ['minuman soda', 'minuman bersoda', 'soda', 'cola', 'coca cola', 'cocacola', 'coke', 'pepsi', 'sprite', 'fanta', '7up'], 42, 0, 10.6, 0, 'kaleng', { kaleng: 330, botol: 390, gelas: 250 }],
  ['Minuman isotonik', ['pocari', 'pocari sweat', 'isotonik', 'minuman isotonik', 'mizone', 'gatorade', 'minuman olahraga'], 26, 0, 6.3, 0, 'botol', { botol: 500, kaleng: 330, gelas: 250 }],
  ['Boba / milk tea', ['boba', 'bubble tea', 'milk tea', 'es teh susu', 'thai tea', 'brown sugar boba', 'minuman boba'], 75, 1, 15, 1.5, 'gelas', { gelas: 450 }],
  ['Es kelapa muda', ['es kelapa muda', 'kelapa muda', 'es degan', 'degan', 'es kelapa'], 35, 0.5, 8, 0.2, 'gelas', { gelas: 250, buah: 300 }],
  ['Air kelapa', ['air kelapa'], 19, 0.7, 3.7, 0.2, 'gelas', { gelas: 250, buah: 300 }],
  ['Es sirup', ['es sirup', 'sirup', 'es marjan'], 35, 0, 9, 0, 'gelas', { gelas: 250 }],
  ['Es cendol', ['es cendol', 'cendol', 'es dawet', 'dawet'], 110, 1, 20, 3, 'gelas', { gelas: 250, mangkuk: 250 }],
  ['Es campur', ['es campur', 'es buah', 'es teler'], 110, 1, 22, 2, 'mangkuk', { mangkuk: 300, gelas: 300 }],
  ['Wedang jahe', ['wedang jahe', 'wedang', 'bandrek', 'bajigur'], 25, 0, 6, 0, 'gelas', { gelas: 200, cangkir: 200 }],

  /* ---------- buah ---------- */
  ['Pisang', ['pisang', 'pisang ambon', 'pisang kepok', 'pisang raja', 'pisang cavendish'], 89, 1.1, 23, 0.3, 'buah', { buah: 90 }],
  ['Apel', ['apel'], 52, 0.3, 14, 0.2, 'buah', { buah: 150 }],
  ['Jeruk', ['jeruk', 'jeruk mandarin', 'jeruk santang', 'jeruk manis', 'jeruk medan'], 47, 0.9, 12, 0.1, 'buah', { buah: 130 }],
  ['Semangka', ['semangka'], 30, 0.6, 7.6, 0.2, 'potong', { potong: 150, iris: 150, porsi: 150 }],
  ['Melon', ['melon'], 34, 0.8, 8, 0.2, 'potong', { potong: 150, iris: 150, porsi: 150 }],
  ['Mangga', ['mangga'], 60, 0.8, 15, 0.4, 'buah', { buah: 150, potong: 100, porsi: 150 }],
  ['Pepaya', ['pepaya'], 43, 0.5, 11, 0.3, 'potong', { potong: 150, iris: 150, porsi: 150 }],
  ['Anggur', ['anggur'], 69, 0.7, 18, 0.2, 'porsi', { porsi: 100, genggam: 80 }],
  ['Alpukat', ['alpukat', 'avocado'], 160, 2, 9, 15, 'buah', { buah: 150 }],
  ['Nanas', ['nanas'], 50, 0.5, 13, 0.1, 'potong', { potong: 80, iris: 80, porsi: 150 }],
  ['Jambu biji', ['jambu biji', 'jambu'], 68, 2.6, 14, 1, 'buah', { buah: 150 }],
  ['Salak', ['salak'], 77, 0.4, 20, 0, 'buah', { buah: 50 }],
  ['Pir', ['pir'], 57, 0.4, 15, 0.1, 'buah', { buah: 150 }],
  ['Stroberi', ['stroberi', 'strawberry'], 32, 0.7, 7.7, 0.3, 'porsi', { porsi: 100, genggam: 100 }],

  /* ---------- makanan cepat saji ---------- */
  ['Burger', ['burger', 'hamburger', 'cheeseburger', 'beef burger', 'chicken burger'], 260, 12, 25, 12, 'buah', { buah: 150 }],
  ['Pizza', ['pizza'], 270, 11, 33, 10, 'potong', { potong: 105, iris: 105, buah: 105 }],
  ['Sosis', ['sosis', 'sosis goreng', 'sosis ayam', 'sosis sapi'], 260, 12, 5, 21, 'buah', { buah: 40, tusuk: 40, potong: 40 }],
  ['Nugget', ['nugget', 'chicken nugget', 'nugget ayam'], 290, 14, 18, 18, 'porsi', { porsi: 100, buah: 18, potong: 18 }],
  ['Kebab', ['kebab', 'kebab turki'], 215, 11, 22, 9, 'buah', { buah: 200, porsi: 200 }],
];

/* ---------- pencocokan nama ---------- */
const SYN = { mi: 'mie', indomie: 'mie instan', supermi: 'mie instan', sarimi: 'mie instan', sedaap: 'mie instan', instant: 'instan', telor: 'telur', coklat: 'cokelat', yoghurt: 'yogurt', digoreng: 'goreng', direbus: 'rebus', dibakar: 'bakar', dikukus: 'kukus', fried: 'goreng', iced: 'es', ice: 'es', tempeh: 'tempe' };
const DROP = new Set(['yang', 'dan', 'sama', 'pakai', 'dengan', 'nya', 'aja', 'saja', 'dong', 'sih', 'tadi', 'enak', 'kecil', 'besar', 'sedang', 'jumbo', 'ya', 'nih']);

function words(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
}
function tokenSet(s) {
  const out = [];
  for (const w of words(s)) {
    if (DROP.has(w)) continue;
    const r = SYN[w] || w;
    for (const x of r.split(' ')) if (x && !out.includes(x)) out.push(x);
  }
  return out;
}

function lev1(a, b) { // apakah selisih ≤ 1 huruf (salah ketik ringan)
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
const sameTok = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && lev1(a, b));

function build(rows) {
  const INDEX = [];
  rows.forEach((row, idx) => {
    const [name, aliases, kcal, p, c, f, unit, units, x] = row;
    const food = { name, kcal, p, c, f, unit, units, x: x || {} };
    for (const al of aliases) { const tok = tokenSet(al); if (tok.length) INDEX.push({ food, tok, idx }); }
  });

  /** Cari makanan terdekat. Alias dengan kata terbanyak yang seluruhnya ada di nama menang; seri: kata pertama sama, lalu paling sedikit kata sisa. */
  function findFood(query) {
    const q = tokenSet(query);
    if (!q.length) return null;
    let best = null;
    for (const e of INDEX) {
      if (!e.tok.every(t => q.some(x => sameTok(t, x)))) continue;
      const cand = { e, size: e.tok.length, head: sameTok(e.tok[0], q[0]) ? 1 : 0, extra: q.length - e.tok.length };
      if (!best || cand.size > best.size || (cand.size === best.size && (cand.head > best.head || (cand.head === best.head && (cand.extra < best.extra || (cand.extra === best.extra && cand.e.idx < best.e.idx)))))) best = cand;
    }
    if (!best) return null;
    return { food: best.e.food, confidence: best.extra === 0 ? 'exact' : 'close' };
  }

  /**
   * Perkirakan gizi satu makanan + porsi. Mengembalikan null jika namanya tidak dikenal.
   *   { calories, protein, carbs, fat, matched, confidence, grams, portion, qty, unit, portion_assumed, review }
   * `review` = true bila tebakan kasar (nama hanya mirip, atau satuan porsi tidak cocok dengan makanannya).
   */
  function lookup(name, portionText) {
    const hit = findFood(name);
    if (!hit) return null;
    const { food, confidence } = hit;
    const g = toGrams(food, P.clean(portionText, 60));
    const k = g.grams / 100;
    const nutrients = {};
    for (const [key, v] of Object.entries(food.x)) nutrients[key] = Math.round(Number(v) * k * 100) / 100;
    return {
      nutrients,
      calories: Math.round(food.kcal * k),
      protein: r1(food.p * k), carbs: r1(food.c * k), fat: r1(food.f * k),
      matched: food.name, confidence, grams: Math.round(g.grams),
      portion: portionText && !g.defaulted ? P.clean(portionText, 60) : P.formatPortion(g.qty, g.unit),
      qty: g.qty, unit: g.unit,
      portion_assumed: g.assumed,
      review: confidence !== 'exact' || !g.unitKnown,
    };
  }
  return { findFood, lookup };
}

const r1 = n => Math.round(n * 10) / 10;

/** Ubah porsi ("2 butir", "setengah piring", "200 gram", kosong) menjadi gram. */
function toGrams(food, portionText) {
  const dflt = food.units[food.unit];
  const p = portionText ? P.parsePortion(portionText) : null;
  if (!p || !p.qty) return { grams: dflt, qty: 1, unit: food.unit, assumed: true, unitKnown: !portionText };
  const qty = p.qty;
  let unit = p.unit;
  if (!unit) return { grams: qty * dflt, qty, unit: food.unit, assumed: false, unitKnown: true, defaulted: true };
  if (unit === 'gram') return { grams: qty, qty, unit, assumed: false, unitKnown: true };
  if (unit === 'kg') return { grams: qty * 1000, qty, unit, assumed: false, unitKnown: true };
  if (unit === 'ml') return { grams: qty, qty, unit, assumed: false, unitKnown: true };
  if (unit === 'liter') return { grams: qty * 1000, qty, unit, assumed: false, unitKnown: true };
  if (food.units[unit]) return { grams: qty * food.units[unit], qty, unit, assumed: false, unitKnown: true };
  if (unit === 'porsi') return { grams: qty * dflt, qty, unit, assumed: false, unitKnown: true };
  // Satuan tidak cocok dengan makanannya (mis. "2 gelas nasi goreng"): jangan dikalikan, pakai satu porsi lazim dan tandai perlu dicek.
  return { grams: dflt, qty: 1, unit: food.unit, assumed: false, unitKnown: false };
}

/**
 * Perkirakan gizi satu makanan + porsi. Mengembalikan null jika namanya tidak dikenal.
 *   { calories, protein, carbs, fat, matched, confidence, grams,
 *     portion, qty, unit, portion_assumed, review }
 * `review` = true bila tebakan kasar (nama hanya mirip, atau satuan porsi tidak cocok dengan makanannya).
 */

// Tabel aktif: bawaan dari kode, atau dari database (food_catalog) setelah useRows dipanggil.
let CUR = build(T);
const findFood = q => CUR.findFood(q);
const lookup = (name, portionText) => CUR.lookup(name, portionText);

/* Ganti tabel aktif dengan daftar dari database. Terlalu sedikit baris = pakai tabel bawaan. */
function useRows(rows) {
  const pakai = Array.isArray(rows) && rows.length >= 10 ? rows : T;
  CUR = build(pakai);
  return pakai.length;
}

/* Daftar mentah untuk dimuat ke database (impor admin): [nama, alias[], kkal, protein, karbo, lemak, satuan, {satuan: gram}] */
module.exports = { lookup, findFood, toGrams, tokenSet, useRows, TABLE_SIZE: T.length, RAW: T };
