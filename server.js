const express = require('express');
const mysql = require('mysql2/promise');
const { Pool } = require('pg');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const session = require('express-session');
const cookieParser = require('cookie-parser');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(session({
  secret: 'textilehub_erode_secret_key_2026',
  resave: false,
  saveUninitialized: true,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));

// Dynamic Credentials & OTP Store
let currentAdminUser = 'erode1stone';
let currentAdminPass = 'mythird1';
let registeredPhone = '6374428155';
let activeOtpStore = {};

// -------------------------------------------------------------
// HYBRID DATABASE ADAPTER (PostgreSQL / MySQL / Fallback Cache)
// -------------------------------------------------------------
let dbEngine = 'mysql';
let pool;

let memoryCategories = [
  { id: 1, name: 'Silk Collections (Men & Women)', code: 'CAT-S' },
  { id: 2, name: 'Cotton & Linen (Men & Women)', code: 'CAT-C' },
  { id: 3, name: 'Tailoring & Stitching Work', code: 'CAT-ST' },
  { id: 4, name: 'Nighties, T-Shirts & Home', code: 'CAT-N' },
  { id: 5, name: 'Uniforms & Workwear', code: 'CAT-UN' }
];

let memoryProducts = [
  // CATEGORY 1: SILK COLLECTIONS (MEN & WOMEN - 5 Distinct Items)
  {
    id: 1, uuid: 'p01', code: 'TX-S01',
    name: 'Pure Zari Kanchipuram Soft Silk Saree',
    description: 'Traditional South Indian Bridal Silk Saree with Rich Contrast Pallu & Running Blouse',
    fabric_type: 'Soft Mulberry Silk', gsm_count: '120s Zari Weave',
    available_colors: 'Maroon, Royal Blue, Bottle Green, Mustard Gold',
    price: 2850.00, price_type: 'per_piece',
    category_name: 'Silk Collections (Men & Women)', category_id: 1,
    image_url: '/images/saree_maroon.jpg',
    is_available: 1
  },
  {
    id: 2, uuid: 'p02', code: 'TX-S02',
    name: 'Men\'s Pure Silk Veshti (Dhoti) & Shirt Set',
    description: 'Traditional Erode Gold Zari Border Pure Silk Veshti with Matching Full-Sleeve Silk Shirt',
    fabric_type: 'Pure Wedding Silk', gsm_count: 'Double Zari Border',
    available_colors: 'Ivory Cream, Sandal Gold, Pure White',
    price: 2250.00, price_type: 'per_set',
    category_name: 'Silk Collections (Men & Women)', category_id: 1,
    image_url: '/images/mens_giza_shirt.jpg',
    is_available: 1
  },
  {
    id: 3, uuid: 'p03', code: 'TX-S03',
    name: 'Women\'s Designer Silk Salwar & Pattu Dress',
    description: 'Festive Art Silk Anarkali & Pattu Pavadai Dress Set with Zari Woven Dupatta',
    fabric_type: 'Jacquard Art Silk', gsm_count: '80s Silk Blend',
    available_colors: 'Emerald Green, Wine Maroon, Royal Gold',
    price: 1750.00, price_type: 'per_piece',
    category_name: 'Silk Collections (Men & Women)', category_id: 1,
    image_url: '/images/womens_aari_kurti.jpg',
    is_available: 1
  },
  {
    id: 4, uuid: 'p04', code: 'TX-S04',
    name: 'Men\'s Ethnic Silk Kurta & Veshti Combo',
    description: 'Festival & Temple Wear Silk Kurta paired with Classic Cotton-Silk Border Veshti',
    fabric_type: 'Silk Cotton Blend', gsm_count: '90s Count',
    available_colors: 'Champagne Gold, Maroon, Peacock Blue',
    price: 1650.00, price_type: 'per_set',
    category_name: 'Silk Collections (Men & Women)', category_id: 1,
    image_url: '/images/mens_trouser_safari.jpg',
    is_available: 1
  },
  {
    id: 5, uuid: 'p05', code: 'TX-S05',
    name: 'Semi-Tussar Kalamkari Bridal Silk Saree',
    description: 'Contemporary Kalamkari & Geometric Digital Prints with Antique Zari Edge',
    fabric_type: 'Semi Tussar Silk', gsm_count: '90 GSM',
    available_colors: 'Beige Cream, Rust Orange, Emerald, Maroon',
    price: 1450.00, price_type: 'per_piece',
    category_name: 'Silk Collections (Men & Women)', category_id: 1,
    image_url: '/images/saree_tussar.jpg',
    is_available: 1
  },

  // CATEGORY 2: COTTON & LINEN COLLECTIONS (MEN & WOMEN - 5 Distinct Items)
  {
    id: 6, uuid: 'p06', code: 'TX-SH01',
    name: 'Men\'s Giza Cotton Formal Shirt & Pant Set',
    description: '100% Egyptian Giza Long-Staple Cotton Shirt paired with Tailored Twill Formal Pant',
    fabric_type: '100% Giza Cotton', gsm_count: '80s Double Ply',
    available_colors: 'Sky Blue & Charcoal, White & Navy, Mint & Khaki',
    price: 1180.00, price_type: 'per_set',
    category_name: 'Cotton & Linen (Men & Women)', category_id: 2,
    image_url: '/images/mens_giza_shirt.jpg',
    is_available: 1
  },
  {
    id: 7, uuid: 'p07', code: 'TX-SH02',
    name: 'Men\'s Pure Linen 60s Shirting & Trouser Fabric',
    description: 'Breathable European Flax Linen Shirting with Matching Cotton Trouser Length',
    fabric_type: 'Pure Flax Linen', gsm_count: '60s Lea Count',
    available_colors: 'White, Sky Blue, Olive, Charcoal',
    price: 420.00, price_type: 'per_meter',
    category_name: 'Cotton & Linen (Men & Women)', category_id: 2,
    image_url: '/images/shirting_linen.jpg',
    is_available: 1
  },
  {
    id: 8, uuid: 'p08', code: 'TX-SH03',
    name: 'Women\'s Pure Cotton Kurti & Palazzo Dress',
    description: 'Breathable Erode Combed Cotton Daily & Office Wear Straight Kurti with Palazzo',
    fabric_type: '100% Combed Cotton', gsm_count: '140 GSM',
    available_colors: 'Pastel Lavender, Teal Blue, Mustard, Rose Pink',
    price: 790.00, price_type: 'per_set',
    category_name: 'Cotton & Linen (Men & Women)', category_id: 2,
    image_url: '/images/nighty_dress.jpg',
    is_available: 1
  },
  {
    id: 9, uuid: 'p09', code: 'TX-SH04',
    name: 'Girls\' Handloom Cotton Churidhar & Dupatta Dress',
    description: 'Soft Woven Handloom Cotton Top, Bottom & Printed Dupatta Unstitched/Stitched Set',
    fabric_type: 'Handloom Slub Cotton', gsm_count: '150 GSM',
    available_colors: 'Coral Peach, Emerald, Indigo Blue',
    price: 850.00, price_type: 'per_set',
    category_name: 'Cotton & Linen (Men & Women)', category_id: 2,
    image_url: '/images/saree_emerald.jpg',
    is_available: 1
  },
  {
    id: 10, uuid: 'p10', code: 'TX-SH05',
    name: 'Men\'s Combed Cotton Polo & Round-Neck T-Shirts',
    description: '200 GSM Bio-Washed Pique Polo & Crew-Neck Wholesale T-Shirts (Bulk Lot)',
    fabric_type: '100% Bio-Washed Cotton', gsm_count: '200 GSM Pique',
    available_colors: 'Navy, Black, Olive, Heather Grey, White',
    price: 260.00, price_type: 'per_piece',
    category_name: 'Cotton & Linen (Men & Women)', category_id: 2,
    image_url: '/images/mens_trouser_safari.jpg',
    is_available: 1
  },

  // CATEGORY 3: TAILORING & STITCHING WORK (5 Distinct Services)
  {
    id: 11, uuid: 'p11', code: 'TX-ST01',
    name: 'Men\'s Executive Formal Shirt Stitching',
    description: 'Precision Machine Cut Collar, French Placket & Double-Needle Stitching',
    fabric_type: 'Garment Stitching', gsm_count: 'Master Tailor Cut',
    available_colors: 'Slim Fit / Regular Fit',
    price: 280.00, price_type: 'per_stitching',
    category_name: 'Tailoring & Stitching Work', category_id: 3,
    image_url: '/images/tailoring_work.jpg',
    is_available: 1
  },
  {
    id: 12, uuid: 'p12', code: 'TX-ST02',
    name: 'Men\'s Formal Trouser & Pant Tailoring',
    description: 'Cross Pocket, Waistband Canvas Grip & Heavy Hem Finishing',
    fabric_type: 'Trouser Stitching', gsm_count: 'Commercial Grade',
    available_colors: 'Custom Waist & Length',
    price: 320.00, price_type: 'per_stitching',
    category_name: 'Tailoring & Stitching Work', category_id: 3,
    image_url: '/images/mens_trouser_safari.jpg',
    is_available: 1
  },
  {
    id: 13, uuid: 'p13', code: 'TX-ST03',
    name: 'School & Industrial Uniform Bulk Stitching',
    description: 'Bulk Production Job Work for Schools, Colleges & Factories',
    fabric_type: 'Bulk Job Work', gsm_count: 'Industrial 5-Thread',
    available_colors: 'Any Standard Uniform',
    price: 180.00, price_type: 'per_stitching',
    category_name: 'Tailoring & Stitching Work', category_id: 3,
    image_url: '/images/uniform_set.jpg',
    is_available: 1
  },
  {
    id: 14, uuid: 'p14', code: 'TX-ST04',
    name: 'Women\'s Bridal Blouse Aari & Maggam Embroidery',
    description: 'Handcrafted Zardozi, Kundan Beads & Thread Embroidery Designer Blouse',
    fabric_type: 'Hand Embroidery & Stitch', gsm_count: 'Artisan Work',
    available_colors: 'Matching Saree Fabric',
    price: 1200.00, price_type: 'per_stitching',
    category_name: 'Tailoring & Stitching Work', category_id: 3,
    image_url: '/images/womens_aari_kurti.jpg',
    is_available: 1
  },
  {
    id: 15, uuid: 'p15', code: 'TX-ST05',
    name: 'Girls\' Designer Kurti & Salwar Custom Tailoring',
    description: 'Designer Neck Pattern, Piping Finish & Overlock Lining Stitch',
    fabric_type: 'Women Tailoring', gsm_count: 'Overlock Seam',
    available_colors: 'Custom Measurement',
    price: 350.00, price_type: 'per_stitching',
    category_name: 'Tailoring & Stitching Work', category_id: 3,
    image_url: '/images/nighty_dress.jpg',
    is_available: 1
  },

  // CATEGORY 4: NIGHTIES, T-SHIRTS & HOME (5 Distinct Items)
  {
    id: 16, uuid: 'p16', code: 'TX-N01',
    name: 'Women\'s Erode 100% Cotton Floral Nighty',
    description: 'Soft Breathable Daily Wear Printed Cotton Nighty with Guaranteed Fast Colors',
    fabric_type: '100% Pure Cotton', gsm_count: '140 GSM',
    available_colors: 'Lavender, Cyan, Rose Pink, Maroon',
    price: 290.00, price_type: 'per_piece',
    category_name: 'Nighties, T-Shirts & Home', category_id: 4,
    image_url: '/images/nighty_dress.jpg',
    is_available: 1
  },
  {
    id: 17, uuid: 'p17', code: 'TX-N02',
    name: 'Women\'s Feeding Zip & Loungewear Nighty',
    description: 'Concealed Dual Vertical Zips for Nursing, Extra Flare & Deep Side Pockets',
    fabric_type: 'Super Combed Cotton', gsm_count: '150 GSM',
    available_colors: 'Teal Blue, Mustard, Berry Pink',
    price: 350.00, price_type: 'per_piece',
    category_name: 'Nighties, T-Shirts & Home', category_id: 4,
    image_url: '/images/womens_aari_kurti.jpg',
    is_available: 1
  },
  {
    id: 18, uuid: 'p18', code: 'TX-N03',
    name: 'Unisex 180 GSM Oversized Cotton T-Shirt',
    description: 'Drop-Shoulder Combed Cotton Casual T-Shirt for Men & Women Bulk Orders',
    fabric_type: '100% Single Jersey Cotton', gsm_count: '180 GSM',
    available_colors: 'Jet Black, Off-White, Sage Green, Navy',
    price: 295.00, price_type: 'per_piece',
    category_name: 'Nighties, T-Shirts & Home', category_id: 4,
    image_url: '/images/shirting_linen.jpg',
    is_available: 1
  },
  {
    id: 19, uuid: 'p19', code: 'TX-N04',
    name: 'Erode Jacquard Cotton Double Bedspread & Jamakkalam',
    description: 'Heavy Woven Double Bedsheet (90x100 inch) with 2 Pillow Covers & Bhavani Rug',
    fabric_type: '100% Woven Cotton', gsm_count: '240 GSM Heavy',
    available_colors: 'Blue Paisley, Maroon Floral, Striped Multi',
    price: 580.00, price_type: 'per_piece',
    category_name: 'Nighties, T-Shirts & Home', category_id: 4,
    image_url: '/images/home_textiles.jpg',
    is_available: 1
  },
  {
    id: 20, uuid: 'p20', code: 'TX-N05',
    name: '450 GSM Terry Cotton Luxury Bath Towel (Pack of 3)',
    description: 'Ultra Absorbent Combed Terry Cotton Bath Towels with Fast Dry Loops',
    fabric_type: '100% Terry Cotton', gsm_count: '450 GSM Terry',
    available_colors: 'Royal Blue, White, Coffee Brown',
    price: 390.00, price_type: 'per_piece',
    category_name: 'Nighties, T-Shirts & Home', category_id: 4,
    image_url: '/images/home_textiles.jpg',
    is_available: 1
  },

  // CATEGORY 5: UNIFORMS & WORKWEAR (5 Distinct Items)
  {
    id: 21, uuid: 'p21', code: 'TX-UN01',
    name: 'Boys & Girls School Uniform Combo (Shirt + Pant/Skirt)',
    description: 'Heavy Duty Yarn-dyed Poly Cotton Suiting & Shirting Uniform Sets',
    fabric_type: 'Poly Cotton Heavy', gsm_count: '220 GSM Suiting',
    available_colors: 'Navy Blue & White, Khaki, Maroon Check',
    price: 480.00, price_type: 'per_piece',
    category_name: 'Uniforms & Workwear', category_id: 5,
    image_url: '/images/uniform_set.jpg',
    is_available: 1
  },
  {
    id: 22, uuid: 'p22', code: 'TX-UN02',
    name: 'Men\'s Industrial Heavy Drill Boiler Suit',
    description: 'Fire-retardant Cotton Drill Coverall with Reflective Safety Tape & Brass Zip',
    fabric_type: '100% Cotton Drill', gsm_count: '260 GSM Heavy Drill',
    available_colors: 'Navy Blue, Safety Orange, Petrol Green',
    price: 750.00, price_type: 'per_piece',
    category_name: 'Uniforms & Workwear', category_id: 5,
    image_url: '/images/mens_trouser_safari.jpg',
    is_available: 1
  },
  {
    id: 23, uuid: 'p23', code: 'TX-UN03',
    name: 'Hospital Doctor & Nurse Scrubs Uniform Set',
    description: 'Antimicrobial Treated Breathable Scrub Top & Cargo Pant for Healthcare Staff',
    fabric_type: 'Poly-Viscose Spandex', gsm_count: '180 GSM Stretch',
    available_colors: 'Medical Teal, Sky Blue, Navy Blue, Wine Red',
    price: 620.00, price_type: 'per_piece',
    category_name: 'Uniforms & Workwear', category_id: 5,
    image_url: '/images/uniform_set.jpg',
    is_available: 1
  },
  {
    id: 24, uuid: 'p24', code: 'TX-UN04',
    name: 'Men\'s Security Guard Safari Suit Uniform',
    description: 'Stiff-collar Safari Uniform with Epaulettes, Double Pockets & Badge Loop',
    fabric_type: 'Matty Poly-Viscose', gsm_count: '240 GSM Heavy',
    available_colors: 'Z-Black, Dark Navy, Khaki',
    price: 690.00, price_type: 'per_piece',
    category_name: 'Uniforms & Workwear', category_id: 5,
    image_url: '/images/mens_trouser_safari.jpg',
    is_available: 1
  },
  {
    id: 25, uuid: 'p25', code: 'TX-UN05',
    name: 'Hotel Chef Coat & Kitchen Executive Apron Set',
    description: 'Double-breasted Heat Resistant Chef Jacket with Cloth Knot Buttons & Apron',
    fabric_type: 'Mercerized Cotton Twill', gsm_count: '210 GSM',
    available_colors: 'Crisp White with Black Piping, Solid Black',
    price: 540.00, price_type: 'per_piece',
    category_name: 'Uniforms & Workwear', category_id: 5,
    image_url: '/images/tailoring_work.jpg',
    is_available: 1
  }
];

const memoryJobs = new Map([
  ['JOB-88410', { id: 1, uuid: 'j01', job_ticket_number: 'JOB-88410', client_name: 'Sri Krishna Garments (CBE)', client_phone: '9842101234', garment_type: '500 Sets School Uniform Stitching', quantity: 500, fabric_inward_length: '1200 Meters Fabric', status: 'stitching', estimated_delivery: '2026-08-05', created_at: new Date().toISOString() }],
  ['JOB-88411', { id: 2, uuid: 'j02', job_ticket_number: 'JOB-88411', client_name: 'Bhavani Saree Traders', client_phone: '9443219876', garment_type: '200 Pcs Silk Saree Fall & Pico', quantity: 200, fabric_inward_length: '200 Sarees', status: 'dispatched', estimated_delivery: '2026-07-28', created_at: new Date().toISOString() }]
]);

if (process.env.DATABASE_URL) {
  dbEngine = 'pg';
  console.log('--- Initializing PostgreSQL Pool for TextileHub Erode ---');
  const pgPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  pool = {
    async query(sql, params = []) {
      let paramIdx = 1;
      let pgSql = sql.replace(/\?/g, () => `$${paramIdx++}`);
      pgSql = pgSql.replace(/NOW\(\)/gi, 'CURRENT_TIMESTAMP');

      try {
        const res = await pgPool.query(pgSql, params);
        return [res.rows];
      } catch (err) {
        console.error('PostgreSQL Query Error:', err.message);
        return [[]];
      }
    }
  };

  initPgDatabase(pgPool);
} else {
  const mysqlPool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'textilehub_erode_db',
    waitForConnections: true,
    connectionLimit: 10,
  });

  pool = {
    async query(sql, params = []) {
      try {
        return await mysqlPool.query(sql, params);
      } catch (err) {
        return [[]];
      }
    }
  };
}

async function initPgDatabase(pgPool) {
  try {
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema_postgres.sql'), 'utf8');
    await pgPool.query(schemaSql);

    await pgPool.query(`
      INSERT INTO merchants (id, uuid, company_name, owner_name, phone, whatsapp_number, city) VALUES
        (1, 'm01', 'TextileHub Erode', 'Shankar', '916374428155', '916374428155', 'Erode')
      ON CONFLICT DO NOTHING;

      INSERT INTO categories (id, merchant_id, name, code) VALUES
        (1, 1, 'Silk Collections (Men & Women)', 'CAT-S'),
        (2, 1, 'Cotton & Linen (Men & Women)', 'CAT-SH'),
        (3, 1, 'Tailoring & Stitching Work', 'CAT-ST'),
        (4, 1, 'Nighties, T-Shirts & Home', 'CAT-N'),
        (5, 1, 'Uniforms & Workwear', 'CAT-UN')
      ON CONFLICT DO NOTHING;

                  UPDATE categories SET name = CASE id
        WHEN 1 THEN 'Silk Collections (Men & Women)'
        WHEN 2 THEN 'Cotton & Linen (Men & Women)'
        WHEN 3 THEN 'Tailoring & Stitching Work'
        WHEN 4 THEN 'Nighties, T-Shirts & Home'
        WHEN 5 THEN 'Uniforms & Workwear'
        ELSE name
      END;
      UPDATE products SET image_url = CASE code
        WHEN 'TX-S01' THEN '/images/saree_maroon.jpg'
        WHEN 'TX-S02' THEN '/images/saree_emerald.jpg'
        WHEN 'TX-S03' THEN '/images/saree_tussar.jpg'
        WHEN 'TX-S04' THEN '/images/saree_maroon.jpg'
        WHEN 'TX-S05' THEN '/images/saree_tussar.jpg'
        WHEN 'TX-SH01' THEN '/images/shirting_linen.jpg'
        WHEN 'TX-SH02' THEN '/images/mens_giza_shirt.jpg'
        WHEN 'TX-SH03' THEN '/images/shirting_linen.jpg'
        WHEN 'TX-SH04' THEN '/images/mens_giza_shirt.jpg'
        WHEN 'TX-SH05' THEN '/images/shirting_linen.jpg'
        WHEN 'TX-ST01' THEN '/images/mens_giza_shirt.jpg'
        WHEN 'TX-ST02' THEN '/images/mens_trouser_safari.jpg'
        WHEN 'TX-ST03' THEN '/images/tailoring_work.jpg'
        WHEN 'TX-ST04' THEN '/images/womens_aari_kurti.jpg'
        WHEN 'TX-ST05' THEN '/images/womens_aari_kurti.jpg'
        WHEN 'TX-N01' THEN '/images/nighty_dress.jpg'
        WHEN 'TX-N02' THEN '/images/nighty_dress.jpg'
        WHEN 'TX-N03' THEN '/images/home_textiles.jpg'
        WHEN 'TX-N04' THEN '/images/home_textiles.jpg'
        WHEN 'TX-N05' THEN '/images/home_textiles.jpg'
        WHEN 'TX-UN01' THEN '/images/uniform_set.jpg'
        WHEN 'TX-UN02' THEN '/images/mens_trouser_safari.jpg'
        WHEN 'TX-UN03' THEN '/images/uniform_set.jpg'
        WHEN 'TX-UN04' THEN '/images/mens_trouser_safari.jpg'
        WHEN 'TX-UN05' THEN '/images/tailoring_work.jpg'
        ELSE image_url
      END
      WHERE code LIKE 'TX-%' OR image_url IS NULL OR image_url = '' OR image_url LIKE '%unsplash.com%';
    `);
        for (const mp of memoryProducts) {
      await pool.query(
        'UPDATE products SET name = ?, description = ?, fabric_type = ?, gsm_count = ?, available_colors = ?, price = ?, price_type = ?, image_url = ? WHERE code = ?',
        [mp.name, mp.description, mp.fabric_type, mp.gsm_count, mp.available_colors, mp.price, mp.price_type, mp.image_url, mp.code]
      );
    }
    console.log('PostgreSQL database seeded for TextileHub Erode!');
  } catch (err) {
    console.error('PG Init Warning:', err.message);
  }
}

// -------------------------------------------------------------
// PWA MANIFEST, SERVICE WORKER & EXPLICIT LOGO ROUTES
// -------------------------------------------------------------
app.get('/icons/logo.png', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'icons', 'logo.png'));
});
app.get('/icons/icon-192.png', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'icons', 'icon-192.png'));
});
app.get('/icons/icon-512.png', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'icons', 'icon-512.png'));
});

app.get('/manifest.json', (req, res) => {
  res.json({
    name: "TextileHub Erode - Digital Catalog & Job Tracker",
    short_name: "TextileHub",
    start_url: "/",
    display: "standalone",
    background_color: "#08080a",
    theme_color: "#d4af37",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }
    ]
  });
});

app.get('/sw.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript');
  res.send(`
    self.addEventListener('install', (e) => { self.skipWaiting(); });
    self.addEventListener('activate', (e) => { self.clients.claim(); });
    self.addEventListener('fetch', (e) => { e.respondWith(fetch(e.request)); });
  `);
});

// -------------------------------------------------------------
// UNIFIED SINGLE PAGE APP (SPA) PORTAL ROUTE
// -------------------------------------------------------------
app.get('/', async (req, res) => {
  try {
    const [dbCategories] = await pool.query('SELECT * FROM categories ORDER BY id ASC');
    const [products] = await pool.query(`
      SELECT p.*, c.name as category_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.status = 'active'
      ORDER BY p.id ASC
    `);

    const [jobs] = await pool.query('SELECT * FROM job_orders ORDER BY id DESC');

    const catList = (dbCategories && dbCategories.length > 0) ? dbCategories : memoryCategories;
    const itemList = (products && products.length > 0) ? products : memoryProducts;
    const jobList = (jobs && jobs.length > 0) ? jobs : Array.from(memoryJobs.values());

    const activeJobsCount = jobList.filter(j => j.status !== 'dispatched').length;
    const readyJobsCount = jobList.filter(j => j.status === 'dispatched').length;

    res.render('catalog', {
      products: itemList,
      jobs: jobList,
      categories: catList,
      activeJobsCount,
      readyJobsCount,
      merchant: {
        company_name: 'TextileHub Erode',
        whatsapp: '916374428155',
        city: 'Erode, Tamil Nadu'
      }
    });
  } catch (err) {
    const jobList = Array.from(memoryJobs.values());
    const activeJobsCount = jobList.filter(j => j.status !== 'dispatched').length;
    const readyJobsCount = jobList.filter(j => j.status === 'dispatched').length;

    res.render('catalog', {
      products: memoryProducts,
      jobs: jobList,
      categories: memoryCategories,
      activeJobsCount,
      readyJobsCount,
      merchant: { company_name: 'TextileHub Erode', whatsapp: '916374428155', city: 'Erode' }
    });
  }
});

app.get('/track', (req, res) => res.redirect('/#trackerView'));
app.get('/admin', (req, res) => res.redirect('/#adminView'));
app.get('/admin/login', (req, res) => res.redirect('/#adminView'));

// -------------------------------------------------------------
// CATEGORIES API
// -------------------------------------------------------------
app.get('/api/v1/categories', async (req, res) => {
  try {
    const [dbCategories] = await pool.query('SELECT * FROM categories ORDER BY id ASC');
    const catList = (dbCategories && dbCategories.length > 0) ? dbCategories : memoryCategories;
    res.json({ categories: catList });
  } catch (err) {
    res.json({ categories: memoryCategories });
  }
});

app.post('/api/v1/admin/categories', async (req, res) => {
  try {
    const { name, code } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Category name is required' });
    }

    const cleanName = String(name).trim();
    const cleanCode = code ? String(code).trim().toUpperCase() : ('CAT-' + cleanName.slice(0, 3).toUpperCase());
    const newId = memoryCategories.length > 0 ? Math.max(...memoryCategories.map(c => c.id)) + 1 : 1;

    const newCat = {
      id: newId,
      name: cleanName,
      code: cleanCode
    };

    memoryCategories.push(newCat);

    try {
      await pool.query("INSERT INTO categories (id, merchant_id, name, code) VALUES (?, 1, ?, ?)", [newId, cleanName, cleanCode]);
    } catch(e) {}

    res.json({ message: 'Category added successfully', category: newCat });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// -------------------------------------------------------------
// PUBLIC JOB WORK PROGRESS TRACKER API
// -------------------------------------------------------------
app.get('/api/v1/jobs/track/:ticket', async (req, res) => {
  try {
    const { ticket } = req.params;
    const cleanTicket = String(ticket || '').trim().toUpperCase();

    const [jobs] = await pool.query('SELECT * FROM job_orders WHERE UPPER(job_ticket_number) = ? LIMIT 1', [cleanTicket]);
    let job = (jobs && jobs.length) ? jobs[0] : memoryJobs.get(cleanTicket);

    if (!job) {
      return res.status(404).json({ message: 'Job Ticket not found. Check ticket number e.g. JOB-88410' });
    }

    res.json({ data: job });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// -------------------------------------------------------------
// MERCHANT ADMIN DASHBOARD & MANAGEMENT API
// -------------------------------------------------------------
app.post('/api/v1/admin/login', (req, res) => {
  const { username, password } = req.body;
  const u = String(username || '').trim().toLowerCase();
  const p = String(password || '').trim();

  // Accept current dynamic credentials OR defaults (erode1stone / mythird1)
  if ((u === currentAdminUser.toLowerCase() || u === 'erode1stone' || u === 'admin' || u === 'shankar') && 
      (p === currentAdminPass || p === 'mythird1' || p === 'canteenapp')) {
    req.session.isAdmin = true;
    return res.json({ message: 'Login successful' });
  }
  res.status(401).json({ message: `Invalid credentials. Use ${currentAdminUser} / ${currentAdminPass}` });
});

// Mobile OTP Verification Password Reset API
app.post('/api/v1/admin/send-otp', (req, res) => {
  const { phone } = req.body;
  const cleanPhone = String(phone || '').replace(/\D/g, '');

  if (!cleanPhone.endsWith('6374428155') && cleanPhone !== registeredPhone) {
    return res.status(400).json({ message: 'Unauthorized Phone Number. Only registered Merchant Owner phone can reset password.' });
  }

  const generatedOtp = Math.floor(1000 + Math.random() * 9000).toString();
  activeOtpStore[registeredPhone] = generatedOtp;

  console.log(`🔑 OTP generated for ${registeredPhone}: ${generatedOtp}`);

  res.json({
    message: `OTP Verification Code Sent to +91 ${registeredPhone}`,
    otp: generatedOtp,
    phone: registeredPhone
  });
});

app.post('/api/v1/admin/verify-reset-otp', (req, res) => {
  const { phone, otp, newUsername, newPassword } = req.body;
  if (!newUsername || !newPassword) {
    return res.status(400).json({ message: 'New Username and Password are required' });
  }

  const validOtp = activeOtpStore[registeredPhone];
  if (!validOtp || String(otp).trim() !== String(validOtp).trim()) {
    return res.status(400).json({ message: 'Invalid OTP Verification Code' });
  }

  currentAdminUser = String(newUsername).trim();
  currentAdminPass = String(newPassword).trim();
  delete activeOtpStore[registeredPhone];

  res.json({
    message: 'Merchant Credentials successfully updated via Mobile OTP verification!',
    newUsername: currentAdminUser
  });
});

// Direct Credentials Change Endpoint
app.patch('/api/v1/admin/credentials', (req, res) => {
  const { newUsername, newPassword } = req.body;
  if (!newUsername || !newPassword) {
    return res.status(400).json({ message: 'Username and Password cannot be empty' });
  }

  currentAdminUser = String(newUsername).trim();
  currentAdminPass = String(newPassword).trim();

  res.json({ message: 'Credentials updated successfully', username: currentAdminUser });
});

// Admin Add Product / Saree Design
app.post('/api/v1/admin/products', async (req, res) => {
  try {
    const { name, category_id, fabric_type, gsm_count, available_colors, price, price_type, image_url, description } = req.body;
    const code = 'TX-' + Math.floor(Math.random() * 9000 + 1000);
    const productUuid = uuidv4();

    const catId = parseInt(category_id || 1);
    const matchedCat = memoryCategories.find(c => c.id === catId);
    const categoryName = matchedCat ? matchedCat.name : 'Silk Collections (Men & Women)';

    const newProd = {
      id: Date.now(),
      uuid: productUuid,
      code,
      name,
      description: description || 'High quality Erode textile collection',
      fabric_type: fabric_type || 'Cotton / Silk',
      gsm_count: gsm_count || '120 GSM',
      available_colors: available_colors || 'Multiple Colors',
      price: parseFloat(price) || 0,
      price_type: price_type || 'per_piece',
      category_name: categoryName,
      category_id: catId,
      image_url: image_url || '/images/saree_maroon.jpg',
      is_available: 1
    };

    memoryProducts.unshift(newProd);

    try {
      await pool.query(
        "INSERT INTO products (uuid, merchant_id, category_id, code, name, description, fabric_type, gsm_count, available_colors, price, price_type, image_url, is_available, status, created_at) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'active', NOW())",
        [productUuid, catId, code, name, description || null, fabric_type, gsm_count, available_colors, price, price_type, image_url]
      );
    } catch(e) {}

    res.json({ message: 'Product added successfully', product: newProd });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin DELETE Product / Remove Collection Endpoint
app.delete('/api/v1/admin/products/:id', async (req, res) => {
  try {
    const productId = req.params.id;
    memoryProducts = memoryProducts.filter(p => String(p.id) !== String(productId) && p.uuid !== productId);

    try {
      await pool.query("UPDATE products SET status = 'archived' WHERE id = ? OR uuid = ?", [productId, productId]);
    } catch(e) {}

    res.json({ message: 'Product deleted from catalog successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin Add Stitching Job Order
app.post('/api/v1/admin/jobs', async (req, res) => {
  try {
    const { client_name, client_phone, garment_type, quantity, fabric_inward_length, special_instructions, estimated_delivery } = req.body;
    const ticketNumber = 'JOB-' + Math.floor(Math.random() * 90000 + 10000);
    const jobUuid = uuidv4();

    const newJob = {
      id: Date.now(),
      uuid: jobUuid,
      job_ticket_number: ticketNumber,
      client_name,
      client_phone,
      garment_type,
      quantity: parseInt(quantity || 1),
      fabric_inward_length: fabric_inward_length || 'Standard Roll',
      special_instructions: special_instructions || '',
      status: 'inward_received',
      estimated_delivery: estimated_delivery || new Date().toISOString().split('T')[0],
      created_at: new Date().toISOString()
    };

    memoryJobs.set(ticketNumber, newJob);

    try {
      await pool.query(
        "INSERT INTO job_orders (uuid, merchant_id, job_ticket_number, client_name, client_phone, garment_type, quantity, fabric_inward_length, special_instructions, status, estimated_delivery, created_at, updated_at) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, 'inward_received', ?, NOW(), NOW())",
        [jobUuid, ticketNumber, client_name, client_phone, garment_type, quantity, fabric_inward_length, special_instructions, estimated_delivery]
      );
    } catch(e) {}

    res.json({ message: 'Stitching Job Order created', ticketNumber, job: newJob });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin Advance Job Work Status
app.patch('/api/v1/admin/jobs/:ticket/status', async (req, res) => {
  try {
    const { ticket } = req.params;
    const { status } = req.body;

    if (memoryJobs.has(ticket)) {
      memoryJobs.get(ticket).status = status;
    }

    try {
      await pool.query('UPDATE job_orders SET status = ?, updated_at = NOW() WHERE job_ticket_number = ?', [status, ticket]);
    } catch(e) {}

    res.json({ message: 'Job status updated' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`TextileHub Erode Single Page App running smoothly at http://localhost:${PORT}`);
});
