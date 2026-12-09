'use strict';
/* Daftar makanan bawaan (dibuat dari lib/nutridb.js). Dipakai tombol Muat daftar bawaan di admin. */
window.FOOD_SEED = [
 {
  "name": "Nasi putih",
  "aliases": [
   "nasi",
   "nasi putih",
   "nasi hangat"
  ],
  "unit_default": "piring",
  "units": {
   "piring": 200,
   "mangkuk": 160,
   "centong": 100,
   "porsi": 200
  },
  "nutrients": {
   "kcal": 130,
   "protein": 2.7,
   "carbs": 28,
   "fat": 0.3
  },
  "active": true,
  "sort_order": 10
 },
 {
  "name": "Nasi merah",
  "aliases": [
   "nasi merah",
   "beras merah"
  ],
  "unit_default": "piring",
  "units": {
   "piring": 200,
   "mangkuk": 160,
   "centong": 100,
   "porsi": 200
  },
  "nutrients": {
   "kcal": 112,
   "protein": 2.3,
   "carbs": 23,
   "fat": 0.8
  },
  "active": true,
  "sort_order": 20
 },
 {
  "name": "Nasi goreng",
  "aliases": [
   "nasi goreng",
   "nasi goreng ayam",
   "nasi goreng telur",
   "nasi goreng seafood",
   "nasi goreng kampung",
   "nasi goreng spesial",
   "nasgor"
  ],
  "unit_default": "piring",
  "units": {
   "piring": 250,
   "porsi": 250,
   "mangkuk": 200
  },
  "nutrients": {
   "kcal": 180,
   "protein": 4.5,
   "carbs": 25,
   "fat": 7
  },
  "active": true,
  "sort_order": 30
 },
 {
  "name": "Nasi uduk",
  "aliases": [
   "nasi uduk",
   "nasi gurih"
  ],
  "unit_default": "piring",
  "units": {
   "piring": 200,
   "porsi": 200,
   "bungkus": 150
  },
  "nutrients": {
   "kcal": 170,
   "protein": 3,
   "carbs": 28,
   "fat": 5.5
  },
  "active": true,
  "sort_order": 40
 },
 {
  "name": "Nasi kuning",
  "aliases": [
   "nasi kuning"
  ],
  "unit_default": "piring",
  "units": {
   "piring": 200,
   "porsi": 200,
   "bungkus": 150
  },
  "nutrients": {
   "kcal": 165,
   "protein": 3,
   "carbs": 28,
   "fat": 4.5
  },
  "active": true,
  "sort_order": 50
 },
 {
  "name": "Nasi pecel",
  "aliases": [
   "nasi pecel"
  ],
  "unit_default": "piring",
  "units": {
   "piring": 300,
   "porsi": 300
  },
  "nutrients": {
   "kcal": 150,
   "protein": 4.5,
   "carbs": 24,
   "fat": 4
  },
  "active": true,
  "sort_order": 60
 },
 {
  "name": "Lontong",
  "aliases": [
   "lontong",
   "ketupat"
  ],
  "unit_default": "porsi",
  "units": {
   "potong": 50,
   "buah": 100,
   "porsi": 150,
   "piring": 150
  },
  "nutrients": {
   "kcal": 105,
   "protein": 2.1,
   "carbs": 23,
   "fat": 0.3
  },
  "active": true,
  "sort_order": 70
 },
 {
  "name": "Bubur ayam",
  "aliases": [
   "bubur ayam",
   "bubur"
  ],
  "unit_default": "mangkuk",
  "units": {
   "mangkuk": 300,
   "porsi": 300,
   "piring": 300
  },
  "nutrients": {
   "kcal": 100,
   "protein": 5,
   "carbs": 14,
   "fat": 3
  },
  "active": true,
  "sort_order": 80
 },
 {
  "name": "Bubur nasi polos",
  "aliases": [
   "bubur polos",
   "bubur nasi",
   "bubur nasi polos"
  ],
  "unit_default": "mangkuk",
  "units": {
   "mangkuk": 250,
   "porsi": 250
  },
  "nutrients": {
   "kcal": 50,
   "protein": 1,
   "carbs": 10.5,
   "fat": 0.2
  },
  "active": true,
  "sort_order": 90
 },
 {
  "name": "Mie instan (kuah)",
  "aliases": [
   "mie instan",
   "mie rebus",
   "mie kuah",
   "mie instan rebus",
   "mie instan kuah"
  ],
  "unit_default": "bungkus",
  "units": {
   "bungkus": 70,
   "porsi": 70,
   "mangkuk": 70
  },
  "nutrients": {
   "kcal": 450,
   "protein": 9,
   "carbs": 63,
   "fat": 17
  },
  "active": true,
  "sort_order": 100
 },
 {
  "name": "Mie instan goreng",
  "aliases": [
   "mie instan goreng",
   "mie goreng instan"
  ],
  "unit_default": "bungkus",
  "units": {
   "bungkus": 85,
   "porsi": 85,
   "piring": 85
  },
  "nutrients": {
   "kcal": 471,
   "protein": 8.2,
   "carbs": 64.7,
   "fat": 18.8
  },
  "active": true,
  "sort_order": 110
 },
 {
  "name": "Mie goreng",
  "aliases": [
   "mie goreng",
   "mie goreng jawa",
   "mie goreng ayam",
   "mie goreng telur",
   "bakmie goreng",
   "bakmi goreng"
  ],
  "unit_default": "piring",
  "units": {
   "piring": 250,
   "porsi": 250
  },
  "nutrients": {
   "kcal": 195,
   "protein": 5.5,
   "carbs": 29,
   "fat": 6.5
  },
  "active": true,
  "sort_order": 120
 },
 {
  "name": "Mie ayam",
  "aliases": [
   "mie ayam",
   "bakmie",
   "bakmi",
   "mie yamin",
   "mie ayam bakso"
  ],
  "unit_default": "mangkuk",
  "units": {
   "mangkuk": 350,
   "porsi": 350
  },
  "nutrients": {
   "kcal": 115,
   "protein": 5.5,
   "carbs": 16,
   "fat": 3.5
  },
  "active": true,
  "sort_order": 130
 },
 {
  "name": "Bakso",
  "aliases": [
   "bakso",
   "mie bakso",
   "bakso kuah"
  ],
  "unit_default": "mangkuk",
  "units": {
   "mangkuk": 300,
   "porsi": 300
  },
  "nutrients": {
   "kcal": 115,
   "protein": 6,
   "carbs": 12,
   "fat": 4.5
  },
  "active": true,
  "sort_order": 140
 },
 {
  "name": "Soto ayam",
  "aliases": [
   "soto ayam",
   "soto",
   "soto lamongan",
   "soto kudus"
  ],
  "unit_default": "mangkuk",
  "units": {
   "mangkuk": 300,
   "porsi": 300
  },
  "nutrients": {
   "kcal": 65,
   "protein": 5,
   "carbs": 4,
   "fat": 3.5
  },
  "active": true,
  "sort_order": 150
 },
 {
  "name": "Sop ayam",
  "aliases": [
   "sop ayam",
   "sup ayam",
   "sayur sop",
   "sop",
   "sup"
  ],
  "unit_default": "mangkuk",
  "units": {
   "mangkuk": 300,
   "porsi": 300
  },
  "nutrients": {
   "kcal": 40,
   "protein": 4,
   "carbs": 3,
   "fat": 1.5
  },
  "active": true,
  "sort_order": 160
 },
 {
  "name": "Bihun goreng",
  "aliases": [
   "bihun goreng",
   "bihun"
  ],
  "unit_default": "piring",
  "units": {
   "piring": 200,
   "porsi": 200
  },
  "nutrients": {
   "kcal": 170,
   "protein": 3,
   "carbs": 30,
   "fat": 4
  },
  "active": true,
  "sort_order": 170
 },
 {
  "name": "Kwetiau goreng",
  "aliases": [
   "kwetiau goreng",
   "kwetiau",
   "kwetiaw",
   "kwetiau siram"
  ],
  "unit_default": "piring",
  "units": {
   "piring": 250,
   "porsi": 250
  },
  "nutrients": {
   "kcal": 190,
   "protein": 6,
   "carbs": 30,
   "fat": 5
  },
  "active": true,
  "sort_order": 180
 },
 {
  "name": "Spaghetti",
  "aliases": [
   "spaghetti",
   "spageti",
   "pasta",
   "makaroni",
   "spaghetti bolognese"
  ],
  "unit_default": "piring",
  "units": {
   "piring": 250,
   "porsi": 250
  },
  "nutrients": {
   "kcal": 160,
   "protein": 6,
   "carbs": 28,
   "fat": 3
  },
  "active": true,
  "sort_order": 190
 },
 {
  "name": "Oatmeal",
  "aliases": [
   "oatmeal",
   "oat",
   "bubur oat",
   "overnight oats"
  ],
  "unit_default": "mangkuk",
  "units": {
   "mangkuk": 250,
   "porsi": 250
  },
  "nutrients": {
   "kcal": 70,
   "protein": 2.5,
   "carbs": 12,
   "fat": 1.5
  },
  "active": true,
  "sort_order": 200
 },
 {
  "name": "Sereal",
  "aliases": [
   "sereal",
   "cereal",
   "granola",
   "cornflakes",
   "corn flakes"
  ],
  "unit_default": "mangkuk",
  "units": {
   "mangkuk": 45,
   "porsi": 45
  },
  "nutrients": {
   "kcal": 380,
   "protein": 8,
   "carbs": 78,
   "fat": 4
  },
  "active": true,
  "sort_order": 210
 },
 {
  "name": "Kentang rebus",
  "aliases": [
   "kentang rebus",
   "kentang kukus",
   "kentang"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 130,
   "porsi": 150
  },
  "nutrients": {
   "kcal": 87,
   "protein": 1.9,
   "carbs": 20,
   "fat": 0.1
  },
  "active": true,
  "sort_order": 220
 },
 {
  "name": "Kentang goreng",
  "aliases": [
   "kentang goreng",
   "french fries",
   "fries"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 115,
   "bungkus": 115
  },
  "nutrients": {
   "kcal": 312,
   "protein": 3.4,
   "carbs": 41,
   "fat": 15
  },
  "active": true,
  "sort_order": 230
 },
 {
  "name": "Ubi rebus",
  "aliases": [
   "ubi rebus",
   "ubi",
   "ubi jalar",
   "ubi kukus",
   "ubi ungu"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 150,
   "potong": 100,
   "porsi": 150
  },
  "nutrients": {
   "kcal": 86,
   "protein": 1.6,
   "carbs": 20,
   "fat": 0.1
  },
  "active": true,
  "sort_order": 240
 },
 {
  "name": "Singkong rebus",
  "aliases": [
   "singkong rebus",
   "singkong",
   "ubi kayu"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 100,
   "porsi": 150
  },
  "nutrients": {
   "kcal": 160,
   "protein": 1.4,
   "carbs": 38,
   "fat": 0.3
  },
  "active": true,
  "sort_order": 250
 },
 {
  "name": "Jagung rebus",
  "aliases": [
   "jagung rebus",
   "jagung"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 150,
   "porsi": 150
  },
  "nutrients": {
   "kcal": 96,
   "protein": 3.4,
   "carbs": 21,
   "fat": 1.5
  },
  "active": true,
  "sort_order": 260
 },
 {
  "name": "Gudeg",
  "aliases": [
   "gudeg"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 200,
   "piring": 200
  },
  "nutrients": {
   "kcal": 130,
   "protein": 4,
   "carbs": 18,
   "fat": 5
  },
  "active": true,
  "sort_order": 270
 },
 {
  "name": "Lontong sayur",
  "aliases": [
   "lontong sayur"
  ],
  "unit_default": "mangkuk",
  "units": {
   "mangkuk": 300,
   "porsi": 300
  },
  "nutrients": {
   "kcal": 100,
   "protein": 3,
   "carbs": 14,
   "fat": 4
  },
  "active": true,
  "sort_order": 280
 },
 {
  "name": "Gado-gado",
  "aliases": [
   "gado gado"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 250,
   "piring": 250
  },
  "nutrients": {
   "kcal": 150,
   "protein": 6,
   "carbs": 13,
   "fat": 8
  },
  "active": true,
  "sort_order": 290
 },
 {
  "name": "Pecel",
  "aliases": [
   "pecel",
   "pecel sayur"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 200,
   "piring": 200
  },
  "nutrients": {
   "kcal": 140,
   "protein": 5,
   "carbs": 14,
   "fat": 7
  },
  "active": true,
  "sort_order": 300
 },
 {
  "name": "Sayur asem",
  "aliases": [
   "sayur asem",
   "sayur asam"
  ],
  "unit_default": "mangkuk",
  "units": {
   "mangkuk": 250,
   "porsi": 250
  },
  "nutrients": {
   "kcal": 25,
   "protein": 1,
   "carbs": 5,
   "fat": 0.3
  },
  "active": true,
  "sort_order": 310
 },
 {
  "name": "Sayur lodeh",
  "aliases": [
   "sayur lodeh",
   "lodeh"
  ],
  "unit_default": "mangkuk",
  "units": {
   "mangkuk": 200,
   "porsi": 200
  },
  "nutrients": {
   "kcal": 70,
   "protein": 2,
   "carbs": 6,
   "fat": 4.5
  },
  "active": true,
  "sort_order": 320
 },
 {
  "name": "Sayur bayam",
  "aliases": [
   "sayur bayam",
   "bayam",
   "sayur bening",
   "bayam bening"
  ],
  "unit_default": "mangkuk",
  "units": {
   "mangkuk": 150,
   "porsi": 150
  },
  "nutrients": {
   "kcal": 20,
   "protein": 2,
   "carbs": 3,
   "fat": 0.3
  },
  "active": true,
  "sort_order": 330
 },
 {
  "name": "Tumis sayur",
  "aliases": [
   "tumis sayur",
   "capcay",
   "cap cay",
   "tumis kangkung",
   "cah kangkung",
   "tumis buncis",
   "tumis"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 150,
   "mangkuk": 150,
   "piring": 150
  },
  "nutrients": {
   "kcal": 70,
   "protein": 2.5,
   "carbs": 7,
   "fat": 3.5
  },
  "active": true,
  "sort_order": 340
 },
 {
  "name": "Lalapan",
  "aliases": [
   "lalapan",
   "lalap",
   "timun",
   "mentimun",
   "selada"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 50
  },
  "nutrients": {
   "kcal": 15,
   "protein": 1,
   "carbs": 3,
   "fat": 0.2
  },
  "active": true,
  "sort_order": 350
 },
 {
  "name": "Sambal",
  "aliases": [
   "sambal",
   "sambal terasi",
   "sambal bawang"
  ],
  "unit_default": "sendok",
  "units": {
   "sendok": 15,
   "porsi": 30
  },
  "nutrients": {
   "kcal": 80,
   "protein": 2,
   "carbs": 9,
   "fat": 4
  },
  "active": true,
  "sort_order": 360
 },
 {
  "name": "Kerupuk",
  "aliases": [
   "kerupuk",
   "krupuk",
   "kerupuk udang",
   "emping"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 10,
   "lembar": 10,
   "porsi": 20,
   "bungkus": 20
  },
  "nutrients": {
   "kcal": 500,
   "protein": 4,
   "carbs": 55,
   "fat": 30
  },
  "active": true,
  "sort_order": 370
 },
 {
  "name": "Ayam goreng",
  "aliases": [
   "ayam goreng",
   "ayam",
   "ayam kampung goreng",
   "paha ayam",
   "dada ayam goreng",
   "ayam goreng kalasan",
   "ayam penyet"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 100,
   "buah": 100,
   "porsi": 100
  },
  "nutrients": {
   "kcal": 250,
   "protein": 25,
   "carbs": 3,
   "fat": 15
  },
  "active": true,
  "sort_order": 380
 },
 {
  "name": "Ayam bakar",
  "aliases": [
   "ayam bakar",
   "ayam panggang",
   "ayam bakar taliwang"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 100,
   "buah": 100,
   "porsi": 100
  },
  "nutrients": {
   "kcal": 200,
   "protein": 27,
   "carbs": 2,
   "fat": 9
  },
  "active": true,
  "sort_order": 390
 },
 {
  "name": "Ayam geprek",
  "aliases": [
   "ayam geprek"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 150,
   "potong": 150
  },
  "nutrients": {
   "kcal": 270,
   "protein": 19,
   "carbs": 14,
   "fat": 16
  },
  "active": true,
  "sort_order": 400
 },
 {
  "name": "Ayam crispy",
  "aliases": [
   "ayam crispy",
   "ayam tepung",
   "ayam goreng tepung",
   "fried chicken",
   "ayam kfc",
   "kfc"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 110,
   "buah": 110,
   "porsi": 110
  },
  "nutrients": {
   "kcal": 290,
   "protein": 20,
   "carbs": 10,
   "fat": 18
  },
  "active": true,
  "sort_order": 410
 },
 {
  "name": "Ayam rebus",
  "aliases": [
   "ayam rebus",
   "ayam kukus",
   "dada ayam",
   "dada ayam rebus",
   "ayam suwir"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 100,
   "porsi": 100
  },
  "nutrients": {
   "kcal": 165,
   "protein": 31,
   "carbs": 0,
   "fat": 3.6
  },
  "active": true,
  "sort_order": 420
 },
 {
  "name": "Sate ayam",
  "aliases": [
   "sate ayam",
   "sate",
   "sate madura",
   "sate taichan"
  ],
  "unit_default": "tusuk",
  "units": {
   "tusuk": 30,
   "buah": 30,
   "porsi": 300
  },
  "nutrients": {
   "kcal": 200,
   "protein": 18,
   "carbs": 8,
   "fat": 11
  },
  "active": true,
  "sort_order": 430
 },
 {
  "name": "Rendang",
  "aliases": [
   "rendang",
   "rendang sapi",
   "rendang daging"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 50,
   "porsi": 100
  },
  "nutrients": {
   "kcal": 230,
   "protein": 22,
   "carbs": 4,
   "fat": 14
  },
  "active": true,
  "sort_order": 440
 },
 {
  "name": "Daging sapi",
  "aliases": [
   "daging sapi",
   "daging",
   "semur daging",
   "empal"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 50,
   "porsi": 100
  },
  "nutrients": {
   "kcal": 250,
   "protein": 26,
   "carbs": 0,
   "fat": 15
  },
  "active": true,
  "sort_order": 450
 },
 {
  "name": "Ikan goreng",
  "aliases": [
   "ikan goreng",
   "ikan",
   "ikan nila goreng",
   "ikan mas goreng",
   "ikan kembung goreng",
   "ikan patin goreng"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 80,
   "ekor": 120,
   "porsi": 100
  },
  "nutrients": {
   "kcal": 200,
   "protein": 22,
   "carbs": 3,
   "fat": 11
  },
  "active": true,
  "sort_order": 460
 },
 {
  "name": "Lele goreng",
  "aliases": [
   "lele goreng",
   "lele"
  ],
  "unit_default": "ekor",
  "units": {
   "ekor": 120,
   "potong": 80,
   "porsi": 120
  },
  "nutrients": {
   "kcal": 220,
   "protein": 20,
   "carbs": 4,
   "fat": 14
  },
  "active": true,
  "sort_order": 470
 },
 {
  "name": "Ikan bakar",
  "aliases": [
   "ikan bakar",
   "ikan panggang",
   "ikan pepes",
   "pepes ikan"
  ],
  "unit_default": "ekor",
  "units": {
   "ekor": 150,
   "potong": 100,
   "porsi": 150
  },
  "nutrients": {
   "kcal": 150,
   "protein": 25,
   "carbs": 0,
   "fat": 5
  },
  "active": true,
  "sort_order": 480
 },
 {
  "name": "Udang goreng",
  "aliases": [
   "udang goreng",
   "udang",
   "udang tepung"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 100
  },
  "nutrients": {
   "kcal": 150,
   "protein": 20,
   "carbs": 5,
   "fat": 6
  },
  "active": true,
  "sort_order": 490
 },
 {
  "name": "Telur ceplok",
  "aliases": [
   "telur ceplok",
   "telur mata sapi",
   "telur goreng"
  ],
  "unit_default": "butir",
  "units": {
   "butir": 46,
   "buah": 46
  },
  "nutrients": {
   "kcal": 196,
   "protein": 13.6,
   "carbs": 0.8,
   "fat": 15
  },
  "active": true,
  "sort_order": 500
 },
 {
  "name": "Telur dadar",
  "aliases": [
   "telur dadar",
   "dadar",
   "omelet",
   "omelette",
   "telur orak arik"
  ],
  "unit_default": "butir",
  "units": {
   "butir": 60,
   "buah": 60,
   "porsi": 60,
   "potong": 30
  },
  "nutrients": {
   "kcal": 190,
   "protein": 12,
   "carbs": 1.5,
   "fat": 15
  },
  "active": true,
  "sort_order": 510
 },
 {
  "name": "Telur rebus",
  "aliases": [
   "telur rebus",
   "telur",
   "telur ayam",
   "telur ayam rebus"
  ],
  "unit_default": "butir",
  "units": {
   "butir": 50,
   "buah": 50
  },
  "nutrients": {
   "kcal": 155,
   "protein": 13,
   "carbs": 1.1,
   "fat": 11
  },
  "active": true,
  "sort_order": 520
 },
 {
  "name": "Tempe goreng",
  "aliases": [
   "tempe goreng",
   "tempe"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 25,
   "buah": 25,
   "porsi": 75
  },
  "nutrients": {
   "kcal": 330,
   "protein": 19,
   "carbs": 12,
   "fat": 25
  },
  "active": true,
  "sort_order": 530
 },
 {
  "name": "Tempe rebus",
  "aliases": [
   "tempe rebus",
   "tempe kukus",
   "tempe bacem",
   "tempe bakar"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 30,
   "buah": 30,
   "porsi": 90
  },
  "nutrients": {
   "kcal": 200,
   "protein": 20,
   "carbs": 9,
   "fat": 11
  },
  "active": true,
  "sort_order": 540
 },
 {
  "name": "Tempe mendoan",
  "aliases": [
   "tempe mendoan",
   "mendoan"
  ],
  "unit_default": "lembar",
  "units": {
   "lembar": 50,
   "potong": 50,
   "buah": 50
  },
  "nutrients": {
   "kcal": 250,
   "protein": 12,
   "carbs": 17,
   "fat": 15
  },
  "active": true,
  "sort_order": 550
 },
 {
  "name": "Tahu goreng",
  "aliases": [
   "tahu goreng",
   "tahu",
   "tahu isi",
   "tahu bulat",
   "tahu crispy"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 35,
   "potong": 35,
   "porsi": 105
  },
  "nutrients": {
   "kcal": 270,
   "protein": 17,
   "carbs": 10,
   "fat": 20
  },
  "active": true,
  "sort_order": 560
 },
 {
  "name": "Tahu rebus",
  "aliases": [
   "tahu rebus",
   "tahu kukus",
   "tahu putih",
   "tofu"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 60,
   "buah": 60,
   "porsi": 120
  },
  "nutrients": {
   "kcal": 76,
   "protein": 8,
   "carbs": 2,
   "fat": 5
  },
  "active": true,
  "sort_order": 570
 },
 {
  "name": "Perkedel",
  "aliases": [
   "perkedel",
   "perkedel kentang",
   "bergedel",
   "begedel"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 50,
   "porsi": 100
  },
  "nutrients": {
   "kcal": 200,
   "protein": 4,
   "carbs": 22,
   "fat": 11
  },
  "active": true,
  "sort_order": 580
 },
 {
  "name": "Bakwan",
  "aliases": [
   "bakwan",
   "bala bala",
   "gorengan",
   "ote ote",
   "weci",
   "combro",
   "misro"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 55,
   "potong": 55,
   "porsi": 110
  },
  "nutrients": {
   "kcal": 240,
   "protein": 4,
   "carbs": 26,
   "fat": 13
  },
  "active": true,
  "sort_order": 590
 },
 {
  "name": "Pisang goreng",
  "aliases": [
   "pisang goreng",
   "gorengan pisang",
   "pisang goreng tepung",
   "pisang molen"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 70,
   "potong": 70,
   "porsi": 140
  },
  "nutrients": {
   "kcal": 220,
   "protein": 1.7,
   "carbs": 33,
   "fat": 9
  },
  "active": true,
  "sort_order": 600
 },
 {
  "name": "Risol",
  "aliases": [
   "risol",
   "risoles",
   "lumpia goreng",
   "lumpia"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 60,
   "potong": 60,
   "porsi": 120
  },
  "nutrients": {
   "kcal": 200,
   "protein": 6,
   "carbs": 22,
   "fat": 10
  },
  "active": true,
  "sort_order": 610
 },
 {
  "name": "Roti tawar",
  "aliases": [
   "roti tawar",
   "roti",
   "roti putih",
   "roti gandum",
   "roti tawar gandum"
  ],
  "unit_default": "lembar",
  "units": {
   "lembar": 28,
   "iris": 28,
   "potong": 28,
   "buah": 28
  },
  "nutrients": {
   "kcal": 265,
   "protein": 9,
   "carbs": 49,
   "fat": 3.2
  },
  "active": true,
  "sort_order": 620
 },
 {
  "name": "Roti bakar",
  "aliases": [
   "roti bakar",
   "roti panggang",
   "roti bakar cokelat",
   "roti bakar keju"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 120,
   "lembar": 60,
   "potong": 60,
   "iris": 60
  },
  "nutrients": {
   "kcal": 330,
   "protein": 7,
   "carbs": 46,
   "fat": 13
  },
  "active": true,
  "sort_order": 630
 },
 {
  "name": "Roti manis",
  "aliases": [
   "roti manis",
   "roti isi",
   "roti cokelat",
   "roti keju",
   "roti sobek",
   "bun"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 60,
   "potong": 60
  },
  "nutrients": {
   "kcal": 300,
   "protein": 8,
   "carbs": 50,
   "fat": 8
  },
  "active": true,
  "sort_order": 640
 },
 {
  "name": "Donat",
  "aliases": [
   "donat",
   "donut"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 60
  },
  "nutrients": {
   "kcal": 400,
   "protein": 5,
   "carbs": 48,
   "fat": 21
  },
  "active": true,
  "sort_order": 650
 },
 {
  "name": "Martabak manis",
  "aliases": [
   "martabak manis",
   "martabak",
   "terang bulan",
   "martabak cokelat keju"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 70,
   "porsi": 140
  },
  "nutrients": {
   "kcal": 330,
   "protein": 6,
   "carbs": 45,
   "fat": 14
  },
  "active": true,
  "sort_order": 660
 },
 {
  "name": "Martabak telur",
  "aliases": [
   "martabak telur",
   "martabak asin"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 100,
   "porsi": 200
  },
  "nutrients": {
   "kcal": 230,
   "protein": 9,
   "carbs": 18,
   "fat": 14
  },
  "active": true,
  "sort_order": 670
 },
 {
  "name": "Batagor",
  "aliases": [
   "batagor"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 150,
   "piring": 150
  },
  "nutrients": {
   "kcal": 220,
   "protein": 9,
   "carbs": 20,
   "fat": 11
  },
  "active": true,
  "sort_order": 680
 },
 {
  "name": "Siomay",
  "aliases": [
   "siomay",
   "somay",
   "dimsum",
   "dim sum"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 180,
   "piring": 180,
   "buah": 25
  },
  "nutrients": {
   "kcal": 150,
   "protein": 10,
   "carbs": 14,
   "fat": 5
  },
  "active": true,
  "sort_order": 690
 },
 {
  "name": "Pempek",
  "aliases": [
   "pempek",
   "empek empek",
   "pempek kapal selam",
   "pempek lenjer"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 100,
   "potong": 100,
   "porsi": 150,
   "piring": 150
  },
  "nutrients": {
   "kcal": 180,
   "protein": 9,
   "carbs": 26,
   "fat": 4
  },
  "active": true,
  "sort_order": 700
 },
 {
  "name": "Cilok",
  "aliases": [
   "cilok"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 100,
   "butir": 15,
   "buah": 15
  },
  "nutrients": {
   "kcal": 160,
   "protein": 4,
   "carbs": 32,
   "fat": 1
  },
  "active": true,
  "sort_order": 710
 },
 {
  "name": "Kue basah",
  "aliases": [
   "kue basah",
   "jajan pasar",
   "kue tradisional",
   "lemper",
   "klepon",
   "nagasari",
   "kue lapis",
   "onde onde",
   "dadar gulung",
   "getuk",
   "kue cubit",
   "kue lumpur"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 50,
   "potong": 50
  },
  "nutrients": {
   "kcal": 200,
   "protein": 3,
   "carbs": 36,
   "fat": 5
  },
  "active": true,
  "sort_order": 720
 },
 {
  "name": "Cokelat",
  "aliases": [
   "cokelat",
   "cokelat batang",
   "chocolate",
   "silverqueen"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 40,
   "bungkus": 40,
   "potong": 10,
   "buah": 10
  },
  "nutrients": {
   "kcal": 535,
   "protein": 7,
   "carbs": 60,
   "fat": 30
  },
  "active": true,
  "sort_order": 730
 },
 {
  "name": "Keripik / snack kemasan",
  "aliases": [
   "keripik",
   "kripik",
   "chiki",
   "ciki",
   "chitato",
   "lays",
   "snack",
   "snack kemasan",
   "makanan ringan",
   "keripik kentang"
  ],
  "unit_default": "bungkus",
  "units": {
   "bungkus": 30,
   "porsi": 30,
   "sachet": 30
  },
  "nutrients": {
   "kcal": 530,
   "protein": 6,
   "carbs": 52,
   "fat": 33
  },
  "active": true,
  "sort_order": 740
 },
 {
  "name": "Biskuit",
  "aliases": [
   "biskuit",
   "biscuit",
   "biskuat",
   "wafer",
   "crackers"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 30,
   "bungkus": 30,
   "buah": 8
  },
  "nutrients": {
   "kcal": 450,
   "protein": 6,
   "carbs": 70,
   "fat": 16
  },
  "active": true,
  "sort_order": 750
 },
 {
  "name": "Es krim",
  "aliases": [
   "es krim",
   "ice cream",
   "eskrim",
   "es cream"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 100,
   "porsi": 100,
   "buah": 70
  },
  "nutrients": {
   "kcal": 200,
   "protein": 3.5,
   "carbs": 24,
   "fat": 11
  },
  "active": true,
  "sort_order": 760
 },
 {
  "name": "Keju",
  "aliases": [
   "keju",
   "keju slice",
   "keju cheddar"
  ],
  "unit_default": "lembar",
  "units": {
   "lembar": 20,
   "potong": 20,
   "iris": 20,
   "buah": 20
  },
  "nutrients": {
   "kcal": 310,
   "protein": 18,
   "carbs": 5,
   "fat": 24
  },
  "active": true,
  "sort_order": 770
 },
 {
  "name": "Yogurt",
  "aliases": [
   "yogurt",
   "yoghurt",
   "yogurt plain"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 150,
   "botol": 100
  },
  "nutrients": {
   "kcal": 61,
   "protein": 3.5,
   "carbs": 4.7,
   "fat": 3.3
  },
  "active": true,
  "sort_order": 780
 },
 {
  "name": "Yakult",
  "aliases": [
   "yakult"
  ],
  "unit_default": "botol",
  "units": {
   "botol": 65
  },
  "nutrients": {
   "kcal": 77,
   "protein": 1.2,
   "carbs": 18,
   "fat": 0
  },
  "active": true,
  "sort_order": 790
 },
 {
  "name": "Air putih",
  "aliases": [
   "air putih",
   "air mineral",
   "air es",
   "teh tawar"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 250,
   "botol": 600,
   "cangkir": 200
  },
  "nutrients": {
   "kcal": 0,
   "protein": 0,
   "carbs": 0,
   "fat": 0
  },
  "active": true,
  "sort_order": 800
 },
 {
  "name": "Teh manis",
  "aliases": [
   "teh manis",
   "es teh manis",
   "es teh",
   "teh"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 250,
   "cangkir": 200
  },
  "nutrients": {
   "kcal": 30,
   "protein": 0,
   "carbs": 7.5,
   "fat": 0
  },
  "active": true,
  "sort_order": 810
 },
 {
  "name": "Teh kemasan",
  "aliases": [
   "teh botol",
   "teh kemasan",
   "teh pucuk",
   "frestea",
   "teh kotak",
   "ultra teh"
  ],
  "unit_default": "botol",
  "units": {
   "botol": 350,
   "kotak": 250,
   "kaleng": 330,
   "gelas": 250
  },
  "nutrients": {
   "kcal": 36,
   "protein": 0,
   "carbs": 9,
   "fat": 0
  },
  "active": true,
  "sort_order": 820
 },
 {
  "name": "Kopi hitam",
  "aliases": [
   "kopi hitam",
   "kopi tawar",
   "americano",
   "espresso",
   "kopi tanpa gula"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 200,
   "cangkir": 150
  },
  "nutrients": {
   "kcal": 2,
   "protein": 0.1,
   "carbs": 0,
   "fat": 0
  },
  "active": true,
  "sort_order": 830
 },
 {
  "name": "Kopi manis",
  "aliases": [
   "kopi manis",
   "kopi gula",
   "kopi tubruk",
   "kopi",
   "es kopi"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 200,
   "cangkir": 150
  },
  "nutrients": {
   "kcal": 30,
   "protein": 0.1,
   "carbs": 7.5,
   "fat": 0
  },
  "active": true,
  "sort_order": 840
 },
 {
  "name": "Kopi susu",
  "aliases": [
   "kopi susu",
   "es kopi susu",
   "kopi gula aren",
   "es kopi gula aren",
   "latte",
   "es latte",
   "cappuccino",
   "kapucino",
   "flat white",
   "kopi kekinian"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 300,
   "cangkir": 200,
   "botol": 250
  },
  "nutrients": {
   "kcal": 60,
   "protein": 1.7,
   "carbs": 9,
   "fat": 2
  },
  "active": true,
  "sort_order": 850
 },
 {
  "name": "Kopi sachet",
  "aliases": [
   "kopi sachet",
   "kopi instan",
   "kopi 3in1",
   "good day",
   "white coffee",
   "luwak white coffee",
   "kapal api",
   "nescafe",
   "indocafe",
   "kopi mix"
  ],
  "unit_default": "sachet",
  "units": {
   "sachet": 20,
   "bungkus": 20,
   "gelas": 20
  },
  "nutrients": {
   "kcal": 430,
   "protein": 3,
   "carbs": 70,
   "fat": 15
  },
  "active": true,
  "sort_order": 860
 },
 {
  "name": "Susu",
  "aliases": [
   "susu",
   "susu sapi",
   "susu uht",
   "susu full cream",
   "susu putih",
   "susu segar",
   "susu cair"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 200,
   "kotak": 200,
   "botol": 250
  },
  "nutrients": {
   "kcal": 61,
   "protein": 3.2,
   "carbs": 4.8,
   "fat": 3.3
  },
  "active": true,
  "sort_order": 870
 },
 {
  "name": "Susu cokelat",
  "aliases": [
   "susu cokelat",
   "susu rasa cokelat",
   "ultra milk cokelat",
   "milo",
   "ovaltine"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 200,
   "kotak": 200,
   "botol": 250
  },
  "nutrients": {
   "kcal": 75,
   "protein": 3,
   "carbs": 11,
   "fat": 2
  },
  "active": true,
  "sort_order": 880
 },
 {
  "name": "Susu kental manis",
  "aliases": [
   "susu kental manis",
   "skm",
   "kental manis"
  ],
  "unit_default": "sendok",
  "units": {
   "sendok": 20,
   "porsi": 20
  },
  "nutrients": {
   "kcal": 320,
   "protein": 8,
   "carbs": 55,
   "fat": 8
  },
  "active": true,
  "sort_order": 890
 },
 {
  "name": "Jus jeruk",
  "aliases": [
   "jus jeruk",
   "es jeruk",
   "jeruk peras",
   "orange juice",
   "es jeruk peras"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 250,
   "botol": 250
  },
  "nutrients": {
   "kcal": 45,
   "protein": 0.7,
   "carbs": 10,
   "fat": 0.2
  },
  "active": true,
  "sort_order": 900
 },
 {
  "name": "Jus alpukat",
  "aliases": [
   "jus alpukat",
   "es alpukat"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 250
  },
  "nutrients": {
   "kcal": 110,
   "protein": 1.5,
   "carbs": 12,
   "fat": 7
  },
  "active": true,
  "sort_order": 910
 },
 {
  "name": "Jus buah",
  "aliases": [
   "jus",
   "jus buah",
   "jus mangga",
   "jus apel",
   "jus melon",
   "jus semangka",
   "jus jambu",
   "es jus",
   "smoothie"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 250
  },
  "nutrients": {
   "kcal": 60,
   "protein": 0.5,
   "carbs": 14,
   "fat": 0.2
  },
  "active": true,
  "sort_order": 920
 },
 {
  "name": "Minuman soda",
  "aliases": [
   "minuman soda",
   "minuman bersoda",
   "soda",
   "cola",
   "coca cola",
   "cocacola",
   "coke",
   "pepsi",
   "sprite",
   "fanta",
   "7up"
  ],
  "unit_default": "kaleng",
  "units": {
   "kaleng": 330,
   "botol": 390,
   "gelas": 250
  },
  "nutrients": {
   "kcal": 42,
   "protein": 0,
   "carbs": 10.6,
   "fat": 0
  },
  "active": true,
  "sort_order": 930
 },
 {
  "name": "Minuman isotonik",
  "aliases": [
   "pocari",
   "pocari sweat",
   "isotonik",
   "minuman isotonik",
   "mizone",
   "gatorade",
   "minuman olahraga"
  ],
  "unit_default": "botol",
  "units": {
   "botol": 500,
   "kaleng": 330,
   "gelas": 250
  },
  "nutrients": {
   "kcal": 26,
   "protein": 0,
   "carbs": 6.3,
   "fat": 0
  },
  "active": true,
  "sort_order": 940
 },
 {
  "name": "Boba / milk tea",
  "aliases": [
   "boba",
   "bubble tea",
   "milk tea",
   "es teh susu",
   "thai tea",
   "brown sugar boba",
   "minuman boba"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 450
  },
  "nutrients": {
   "kcal": 75,
   "protein": 1,
   "carbs": 15,
   "fat": 1.5
  },
  "active": true,
  "sort_order": 950
 },
 {
  "name": "Es kelapa muda",
  "aliases": [
   "es kelapa muda",
   "kelapa muda",
   "es degan",
   "degan",
   "es kelapa"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 250,
   "buah": 300
  },
  "nutrients": {
   "kcal": 35,
   "protein": 0.5,
   "carbs": 8,
   "fat": 0.2
  },
  "active": true,
  "sort_order": 960
 },
 {
  "name": "Air kelapa",
  "aliases": [
   "air kelapa"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 250,
   "buah": 300
  },
  "nutrients": {
   "kcal": 19,
   "protein": 0.7,
   "carbs": 3.7,
   "fat": 0.2
  },
  "active": true,
  "sort_order": 970
 },
 {
  "name": "Es sirup",
  "aliases": [
   "es sirup",
   "sirup",
   "es marjan"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 250
  },
  "nutrients": {
   "kcal": 35,
   "protein": 0,
   "carbs": 9,
   "fat": 0
  },
  "active": true,
  "sort_order": 980
 },
 {
  "name": "Es cendol",
  "aliases": [
   "es cendol",
   "cendol",
   "es dawet",
   "dawet"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 250,
   "mangkuk": 250
  },
  "nutrients": {
   "kcal": 110,
   "protein": 1,
   "carbs": 20,
   "fat": 3
  },
  "active": true,
  "sort_order": 990
 },
 {
  "name": "Es campur",
  "aliases": [
   "es campur",
   "es buah",
   "es teler"
  ],
  "unit_default": "mangkuk",
  "units": {
   "mangkuk": 300,
   "gelas": 300
  },
  "nutrients": {
   "kcal": 110,
   "protein": 1,
   "carbs": 22,
   "fat": 2
  },
  "active": true,
  "sort_order": 1000
 },
 {
  "name": "Wedang jahe",
  "aliases": [
   "wedang jahe",
   "wedang",
   "bandrek",
   "bajigur"
  ],
  "unit_default": "gelas",
  "units": {
   "gelas": 200,
   "cangkir": 200
  },
  "nutrients": {
   "kcal": 25,
   "protein": 0,
   "carbs": 6,
   "fat": 0
  },
  "active": true,
  "sort_order": 1010
 },
 {
  "name": "Pisang",
  "aliases": [
   "pisang",
   "pisang ambon",
   "pisang kepok",
   "pisang raja",
   "pisang cavendish"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 90
  },
  "nutrients": {
   "kcal": 89,
   "protein": 1.1,
   "carbs": 23,
   "fat": 0.3
  },
  "active": true,
  "sort_order": 1020
 },
 {
  "name": "Apel",
  "aliases": [
   "apel"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 150
  },
  "nutrients": {
   "kcal": 52,
   "protein": 0.3,
   "carbs": 14,
   "fat": 0.2
  },
  "active": true,
  "sort_order": 1030
 },
 {
  "name": "Jeruk",
  "aliases": [
   "jeruk",
   "jeruk mandarin",
   "jeruk santang",
   "jeruk manis",
   "jeruk medan"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 130
  },
  "nutrients": {
   "kcal": 47,
   "protein": 0.9,
   "carbs": 12,
   "fat": 0.1
  },
  "active": true,
  "sort_order": 1040
 },
 {
  "name": "Semangka",
  "aliases": [
   "semangka"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 150,
   "iris": 150,
   "porsi": 150
  },
  "nutrients": {
   "kcal": 30,
   "protein": 0.6,
   "carbs": 7.6,
   "fat": 0.2
  },
  "active": true,
  "sort_order": 1050
 },
 {
  "name": "Melon",
  "aliases": [
   "melon"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 150,
   "iris": 150,
   "porsi": 150
  },
  "nutrients": {
   "kcal": 34,
   "protein": 0.8,
   "carbs": 8,
   "fat": 0.2
  },
  "active": true,
  "sort_order": 1060
 },
 {
  "name": "Mangga",
  "aliases": [
   "mangga"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 150,
   "potong": 100,
   "porsi": 150
  },
  "nutrients": {
   "kcal": 60,
   "protein": 0.8,
   "carbs": 15,
   "fat": 0.4
  },
  "active": true,
  "sort_order": 1070
 },
 {
  "name": "Pepaya",
  "aliases": [
   "pepaya"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 150,
   "iris": 150,
   "porsi": 150
  },
  "nutrients": {
   "kcal": 43,
   "protein": 0.5,
   "carbs": 11,
   "fat": 0.3
  },
  "active": true,
  "sort_order": 1080
 },
 {
  "name": "Anggur",
  "aliases": [
   "anggur"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 100,
   "genggam": 80
  },
  "nutrients": {
   "kcal": 69,
   "protein": 0.7,
   "carbs": 18,
   "fat": 0.2
  },
  "active": true,
  "sort_order": 1090
 },
 {
  "name": "Alpukat",
  "aliases": [
   "alpukat",
   "avocado"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 150
  },
  "nutrients": {
   "kcal": 160,
   "protein": 2,
   "carbs": 9,
   "fat": 15
  },
  "active": true,
  "sort_order": 1100
 },
 {
  "name": "Nanas",
  "aliases": [
   "nanas"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 80,
   "iris": 80,
   "porsi": 150
  },
  "nutrients": {
   "kcal": 50,
   "protein": 0.5,
   "carbs": 13,
   "fat": 0.1
  },
  "active": true,
  "sort_order": 1110
 },
 {
  "name": "Jambu biji",
  "aliases": [
   "jambu biji",
   "jambu"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 150
  },
  "nutrients": {
   "kcal": 68,
   "protein": 2.6,
   "carbs": 14,
   "fat": 1
  },
  "active": true,
  "sort_order": 1120
 },
 {
  "name": "Salak",
  "aliases": [
   "salak"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 50
  },
  "nutrients": {
   "kcal": 77,
   "protein": 0.4,
   "carbs": 20,
   "fat": 0
  },
  "active": true,
  "sort_order": 1130
 },
 {
  "name": "Pir",
  "aliases": [
   "pir"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 150
  },
  "nutrients": {
   "kcal": 57,
   "protein": 0.4,
   "carbs": 15,
   "fat": 0.1
  },
  "active": true,
  "sort_order": 1140
 },
 {
  "name": "Stroberi",
  "aliases": [
   "stroberi",
   "strawberry"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 100,
   "genggam": 100
  },
  "nutrients": {
   "kcal": 32,
   "protein": 0.7,
   "carbs": 7.7,
   "fat": 0.3
  },
  "active": true,
  "sort_order": 1150
 },
 {
  "name": "Burger",
  "aliases": [
   "burger",
   "hamburger",
   "cheeseburger",
   "beef burger",
   "chicken burger"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 150
  },
  "nutrients": {
   "kcal": 260,
   "protein": 12,
   "carbs": 25,
   "fat": 12
  },
  "active": true,
  "sort_order": 1160
 },
 {
  "name": "Pizza",
  "aliases": [
   "pizza"
  ],
  "unit_default": "potong",
  "units": {
   "potong": 105,
   "iris": 105,
   "buah": 105
  },
  "nutrients": {
   "kcal": 270,
   "protein": 11,
   "carbs": 33,
   "fat": 10
  },
  "active": true,
  "sort_order": 1170
 },
 {
  "name": "Sosis",
  "aliases": [
   "sosis",
   "sosis goreng",
   "sosis ayam",
   "sosis sapi"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 40,
   "tusuk": 40,
   "potong": 40
  },
  "nutrients": {
   "kcal": 260,
   "protein": 12,
   "carbs": 5,
   "fat": 21
  },
  "active": true,
  "sort_order": 1180
 },
 {
  "name": "Nugget",
  "aliases": [
   "nugget",
   "chicken nugget",
   "nugget ayam"
  ],
  "unit_default": "porsi",
  "units": {
   "porsi": 100,
   "buah": 18,
   "potong": 18
  },
  "nutrients": {
   "kcal": 290,
   "protein": 14,
   "carbs": 18,
   "fat": 18
  },
  "active": true,
  "sort_order": 1190
 },
 {
  "name": "Kebab",
  "aliases": [
   "kebab",
   "kebab turki"
  ],
  "unit_default": "buah",
  "units": {
   "buah": 200,
   "porsi": 200
  },
  "nutrients": {
   "kcal": 215,
   "protein": 11,
   "carbs": 22,
   "fat": 9
  },
  "active": true,
  "sort_order": 1200
 }
];
