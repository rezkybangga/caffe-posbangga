import { createClient, type Client } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";

const globalForDb = globalThis as unknown as {
  __libsqlClient?: Client;
  __dbInitPromise?: Promise<void>;
};

export function getDatabaseMode(): {
  url: string;
  isEphemeralVercel: boolean;
  isTurso: boolean;
} {
  const envUrl =
    process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL || "";

  if (envUrl) {
    return {
      url: envUrl,
      isEphemeralVercel: false,
      isTurso: envUrl.startsWith("libsql://") || envUrl.startsWith("https://"),
    };
  }

  if (process.env.VERCEL === "1") {
    return {
      url: "file:/tmp/cafe.db",
      isEphemeralVercel: true,
      isTurso: false,
    };
  }

  const dataDir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return {
    url: `file:${path.join(dataDir, "cafe.db").replace(/\\/g, "/")}`,
    isEphemeralVercel: false,
    isTurso: false,
  };
}

export function getClient(): Client {
  if (!globalForDb.__libsqlClient) {
    const mode = getDatabaseMode();
    const authToken =
      process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN;

    globalForDb.__libsqlClient = createClient({
      url: mode.url,
      authToken: authToken || undefined,
    });
  }
  return globalForDb.__libsqlClient;
}

async function createSchema(client: Client) {
  await client.batch(
    [
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'cashier',
        phone TEXT,
        address TEXT,
        avatar TEXT,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS floors (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS cafe_tables (
        id TEXT PRIMARY KEY,
        floor_id TEXT NOT NULL,
        name TEXT NOT NULL,
        seats INTEGER NOT NULL DEFAULT 4,
        shape TEXT NOT NULL DEFAULT 'square',
        pos_x INTEGER NOT NULL DEFAULT 40,
        pos_y INTEGER NOT NULL DEFAULT 40,
        status TEXT NOT NULL DEFAULT 'available',
        service_note TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        color TEXT NOT NULL DEFAULT '#714B67',
        sort_order INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        category_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        price INTEGER NOT NULL,
        station TEXT NOT NULL DEFAULT 'bar',
        is_combo INTEGER NOT NULL DEFAULT 0,
        combo_items TEXT,
        available INTEGER NOT NULL DEFAULT 1,
        modifiers TEXT NOT NULL DEFAULT '[]',
        image_emoji TEXT NOT NULL DEFAULT '☕'
      )`,
      `CREATE TABLE IF NOT EXISTS members (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT UNIQUE NOT NULL,
        points INTEGER NOT NULL DEFAULT 0,
        total_spent INTEGER NOT NULL DEFAULT 0,
        tier TEXT NOT NULL DEFAULT 'Silver',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS promos (
        id TEXT PRIMARY KEY,
        code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        discount_type TEXT NOT NULL DEFAULT 'percent',
        discount_value INTEGER NOT NULL,
        min_order INTEGER NOT NULL DEFAULT 0,
        active INTEGER NOT NULL DEFAULT 1
      )`,
      `CREATE TABLE IF NOT EXISTS gift_cards (
        id TEXT PRIMARY KEY,
        code TEXT UNIQUE NOT NULL,
        balance INTEGER NOT NULL,
        initial_balance INTEGER NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        order_number TEXT NOT NULL,
        client_sync_id TEXT UNIQUE,
        table_id TEXT,
        order_type TEXT NOT NULL DEFAULT 'dine_in',
        source TEXT NOT NULL DEFAULT 'pos',
        status TEXT NOT NULL DEFAULT 'open',
        member_id TEXT,
        promo_code TEXT,
        happy_hour_applied INTEGER NOT NULL DEFAULT 0,
        discount_amount INTEGER NOT NULL DEFAULT 0,
        points_redeemed INTEGER NOT NULL DEFAULT 0,
        subtotal INTEGER NOT NULL DEFAULT 0,
        tax_rate REAL NOT NULL DEFAULT 10,
        tax_amount INTEGER NOT NULL DEFAULT 0,
        service_rate REAL NOT NULL DEFAULT 5,
        service_amount INTEGER NOT NULL DEFAULT 0,
        tip_amount INTEGER NOT NULL DEFAULT 0,
        total INTEGER NOT NULL DEFAULT 0,
        paid_amount INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS order_items (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        station TEXT NOT NULL DEFAULT 'bar',
        qty INTEGER NOT NULL,
        paid_qty INTEGER NOT NULL DEFAULT 0,
        unit_price INTEGER NOT NULL,
        notes TEXT,
        kds_status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        client_sync_id TEXT UNIQUE,
        amount INTEGER NOT NULL,
        tip_amount INTEGER NOT NULL DEFAULT 0,
        method TEXT NOT NULL,
        gift_card_code TEXT,
        split_label TEXT,
        cash_received INTEGER,
        change_amount INTEGER,
        created_at TEXT NOT NULL
      )`,
    ],
    "write"
  );

  // Safe migration for existing databases lacking phone/address on users
  const info = await client.execute("PRAGMA table_info(users)");
  const cols = new Set(info.rows.map((r) => String(r.name)));
  if (!cols.has("phone")) {
    await client.execute("ALTER TABLE users ADD COLUMN phone TEXT");
  }
  if (!cols.has("address")) {
    await client.execute("ALTER TABLE users ADD COLUMN address TEXT");
  }
  if (!cols.has("avatar")) {
    await client.execute("ALTER TABLE users ADD COLUMN avatar TEXT");
  }
}

async function seedInitialData(client: Client) {
  const existingUser = await client.execute(
    "SELECT id FROM users WHERE username = 'admin' LIMIT 1"
  );

  if (existingUser.rows.length > 0) {
    return;
  }

  const now = new Date().toISOString();
  const adminHash = await bcrypt.hash("qwerty", 10);
  const kasirHash = await bcrypt.hash("kasir123", 10);

  await client.batch(
    [
      // Users
      {
        sql: `INSERT OR IGNORE INTO users (id, username, name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        args: ["usr-admin", "admin", "Administrator Kafe", "admin", adminHash, now],
      },
      {
        sql: `INSERT OR IGNORE INTO users (id, username, name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        args: ["usr-kasir", "kasir", "Kasir Utama", "cashier", kasirHash, now],
      },

      // Settings
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('cafe_name', 'Kopi Nusantara POS')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('cafe_address', 'Jl. Sudirman No. 88, Jakarta Selatan')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('cafe_phone', '021-5550-8899')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('sidebar_title', 'Kopi Nusantara')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('sidebar_subtitle', 'Odoo Cafe POS')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('cafe_logo', '')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('receipt_paper_size', '80mm')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('receipt_template', 'classic')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('receipt_header', '')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('receipt_footer', 'Terima kasih telah berkunjung!')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('receipt_show_logo', 'true')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('dine_in_tax_rate', '10')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('dine_in_service_rate', '5')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('takeaway_tax_rate', '10')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('takeaway_service_rate', '0')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('happy_hour_enabled', 'true')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('happy_hour_discount', '15')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('happy_hour_start', '14:00')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('happy_hour_end', '17:00')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('loyalty_earn_per_rp', '10000')`, args: [] },
      { sql: `INSERT OR IGNORE INTO settings (key, value) VALUES ('loyalty_point_value', '500')`, args: [] },

      // Floors
      {
        sql: `INSERT OR IGNORE INTO floors (id, name, sort_order) VALUES (?, ?, ?)`,
        args: ["flr-1", "Lantai 1 - Main Hall", 1],
      },
      {
        sql: `INSERT OR IGNORE INTO floors (id, name, sort_order) VALUES (?, ?, ?)`,
        args: ["flr-2", "Lantai 2 - Rooftop", 2],
      },

      // Tables Floor 1
      { sql: `INSERT OR IGNORE INTO cafe_tables (id, floor_id, name, seats, shape, pos_x, pos_y, status, service_note) VALUES ('tbl-1', 'flr-1', 'T01', 2, 'round', 40, 40, 'available', NULL)`, args: [] },
      { sql: `INSERT OR IGNORE INTO cafe_tables (id, floor_id, name, seats, shape, pos_x, pos_y, status, service_note) VALUES ('tbl-2', 'flr-1', 'T02', 4, 'square', 210, 40, 'occupied', NULL)`, args: [] },
      { sql: `INSERT OR IGNORE INTO cafe_tables (id, floor_id, name, seats, shape, pos_x, pos_y, status, service_note) VALUES ('tbl-3', 'flr-1', 'T03', 4, 'square', 390, 40, 'available', NULL)`, args: [] },
      { sql: `INSERT OR IGNORE INTO cafe_tables (id, floor_id, name, seats, shape, pos_x, pos_y, status, service_note) VALUES ('tbl-4', 'flr-1', 'T04', 6, 'rect', 40, 210, 'needs_service', 'Pelanggan minta tisu & air')`, args: [] },
      { sql: `INSERT OR IGNORE INTO cafe_tables (id, floor_id, name, seats, shape, pos_x, pos_y, status, service_note) VALUES ('tbl-5', 'flr-1', 'T05', 2, 'round', 260, 210, 'available', NULL)`, args: [] },
      { sql: `INSERT OR IGNORE INTO cafe_tables (id, floor_id, name, seats, shape, pos_x, pos_y, status, service_note) VALUES ('tbl-6', 'flr-1', 'VIP-1', 8, 'rect', 430, 210, 'available', NULL)`, args: [] },

      // Tables Floor 2
      { sql: `INSERT OR IGNORE INTO cafe_tables (id, floor_id, name, seats, shape, pos_x, pos_y, status, service_note) VALUES ('tbl-7', 'flr-2', 'R01', 2, 'round', 50, 50, 'available', NULL)`, args: [] },
      { sql: `INSERT OR IGNORE INTO cafe_tables (id, floor_id, name, seats, shape, pos_x, pos_y, status, service_note) VALUES ('tbl-8', 'flr-2', 'R02', 4, 'square', 230, 50, 'available', NULL)`, args: [] },
      { sql: `INSERT OR IGNORE INTO cafe_tables (id, floor_id, name, seats, shape, pos_x, pos_y, status, service_note) VALUES ('tbl-9', 'flr-2', 'R03', 4, 'square', 410, 50, 'available', NULL)`, args: [] },
      { sql: `INSERT OR IGNORE INTO cafe_tables (id, floor_id, name, seats, shape, pos_x, pos_y, status, service_note) VALUES ('tbl-10', 'flr-2', 'R04', 6, 'rect', 160, 220, 'available', NULL)`, args: [] },

      // Categories
      { sql: `INSERT OR IGNORE INTO categories (id, name, color, sort_order) VALUES ('cat-coffee', 'Espresso & Coffee', '#714B67', 1)`, args: [] },
      { sql: `INSERT OR IGNORE INTO categories (id, name, color, sort_order) VALUES ('cat-noncoffee', 'Non-Coffee & Tea', '#017E84', 2)`, args: [] },
      { sql: `INSERT OR IGNORE INTO categories (id, name, color, sort_order) VALUES ('cat-pastry', 'Pastry & Snack', '#D97706', 3)`, args: [] },
      { sql: `INSERT OR IGNORE INTO categories (id, name, color, sort_order) VALUES ('cat-food', 'Main Course', '#DC2626', 4)`, args: [] },
      { sql: `INSERT OR IGNORE INTO categories (id, name, color, sort_order) VALUES ('cat-combo', 'Paket Kombo', '#2563EB', 5)`, args: [] },

      // Products - Coffee (Bar)
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-1", "cat-coffee", "Kopi Susu Gula Aren", "Espresso house blend dengan susu segar dan gula aren organik", 28000, "bar", 0, null, 1, JSON.stringify(["Less Sugar", "Normal Sugar", "Extra Shot", "Oat Milk", "Less Ice"]), "🧋"],
      },
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-2", "cat-coffee", "Caramel Macchiato", "Double espresso, steamed milk, dan saus karamel", 35000, "bar", 0, null, 1, JSON.stringify(["Hot", "Iced", "Less Sugar", "Extra Shot", "Oat Milk"]), "☕"],
      },
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-3", "cat-coffee", "Iced Americano", "Espresso Arabica Gayo dengan air dingin", 24000, "bar", 0, null, 1, JSON.stringify(["Hot", "Iced", "Extra Shot", "No Ice"]), "🥃"],
      },
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-4", "cat-coffee", "V60 Manual Brew", "Single origin Flores Bajawa seduh manual", 34000, "bar", 0, null, 1, JSON.stringify(["Hot", "Japanese Iced"]), "🫖"],
      },

      // Products - Non Coffee (Bar)
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-5", "cat-noncoffee", "Matcha Latte Uji", "Pure matcha Jepang dengan susu creamy", 34000, "bar", 0, null, 1, JSON.stringify(["Hot", "Iced", "Less Sugar", "Oat Milk"]), "🍵"],
      },
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-6", "cat-noncoffee", "Lychee Iced Tea", "Teh melati segar dengan buah leci utuh", 25000, "bar", 0, null, 1, JSON.stringify(["Less Sugar", "Less Ice", "No Ice"]), "🍹"],
      },
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-7", "cat-noncoffee", "Belgian Dark Chocolate", "Cokelat hitam Belgia hangat atau dingin", 32000, "bar", 0, null, 1, JSON.stringify(["Hot", "Iced", "Whipped Cream", "Less Sugar"]), "🍫"],
      },

      // Products - Pastry (Kitchen)
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-8", "cat-pastry", "Butter Croissant", "Croissant renyah berlapis mentega Perancis", 26000, "kitchen", 0, null, 1, JSON.stringify(["Hangatkan (Warm)", "Extra Butter", "Extra Jam"]), "🥐"],
      },
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-9", "cat-pastry", "Pain au Chocolat", "Pastry cokelat panggang hangat", 29000, "kitchen", 0, null, 1, JSON.stringify(["Hangatkan (Warm)"]), "🥖"],
      },
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-10", "cat-pastry", "Truffle French Fries", "Kentang goreng renyah dengan minyak truffle & parmesan", 35000, "kitchen", 0, null, 1, JSON.stringify(["Extra Mayo", "Extra Sambal", "No Salt"]), "🍟"],
      },

      // Products - Main Course (Kitchen)
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-11", "cat-food", "Chicken Katsu Curry Rice", "Nasi hangat dengan ayam katsu dan saus kari Jepang", 52000, "kitchen", 0, null, 1, JSON.stringify(["Pedas", "Tidak Pedas", "Extra Telur"]), "🍛"],
      },
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-12", "cat-food", "Spaghetti Aglio Olio", "Pasta dengan bawang putih, cabai kering, dan smoked beef", 48000, "kitchen", 0, null, 1, JSON.stringify(["Pedas", "Sedang", "Tidak Pedas", "Extra Keju"]), "🍝"],
      },
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-13", "cat-food", "Classic Beef Burger", "Patty sapi panggang, keju cheddar, dan roti brioche", 55000, "kitchen", 0, null, 1, JSON.stringify(["No Pickles", "Extra Cheese", "Well Done"]), "🍔"],
      },

      // Products - Paket Kombo
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-14", "cat-combo", "Kombo Pagi Produktif", "1x Kopi Susu Gula Aren + 1x Butter Croissant (Hemat Rp 9.000)", 45000, "bar", 1, "Kopi Susu Gula Aren + Butter Croissant", 1, JSON.stringify(["Less Sugar", "Extra Shot", "Hangatkan Croissant"]), "🎁"],
      },
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-15", "cat-combo", "Kombo Matcha & Snack", "1x Matcha Latte Uji + 1x Truffle French Fries (Hemat Rp 10.000)", 59000, "bar", 1, "Matcha Latte Uji + Truffle French Fries", 1, JSON.stringify(["Iced", "Hot", "Less Sugar"]), "✨"],
      },
      {
        sql: `INSERT OR IGNORE INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["prd-16", "cat-combo", "Kombo Makan Siang", "1x Chicken Katsu Curry + 1x Lychee Iced Tea (Hemat Rp 9.000)", 68000, "kitchen", 1, "Chicken Katsu Curry + Lychee Iced Tea", 1, JSON.stringify(["Pedas", "Tidak Pedas", "Less Ice"]), "🍱"],
      },

      // Members
      {
        sql: `INSERT OR IGNORE INTO members (id, name, phone, points, total_spent, tier, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: ["mem-1", "Budi Santoso", "081234567890", 45, 450000, "Gold", now],
      },
      {
        sql: `INSERT OR IGNORE INTO members (id, name, phone, points, total_spent, tier, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: ["mem-2", "Siti Rahma", "081987654321", 120, 1250000, "Platinum", now],
      },
      {
        sql: `INSERT OR IGNORE INTO members (id, name, phone, points, total_spent, tier, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: ["mem-3", "Andi Wijaya", "085611223344", 18, 180000, "Silver", now],
      },

      // Promos
      {
        sql: `INSERT OR IGNORE INTO promos (id, code, name, discount_type, discount_value, min_order, active) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: ["prm-1", "NGOPI10", "Diskon Kopi 10%", "percent", 10, 30000, 1],
      },
      {
        sql: `INSERT OR IGNORE INTO promos (id, code, name, discount_type, discount_value, min_order, active) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: ["prm-2", "HEMAT15K", "Potongan Rp 15.000 Min. 80rb", "fixed", 15000, 80000, 1],
      },
      {
        sql: `INSERT OR IGNORE INTO promos (id, code, name, discount_type, discount_value, min_order, active) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: ["prm-3", "WEEKEND20", "Promo Akhir Pekan 20%", "percent", 20, 100000, 1],
      },

      // Gift Cards
      {
        sql: `INSERT OR IGNORE INTO gift_cards (id, code, balance, initial_balance, active, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        args: ["gc-1", "GC-CAFE-100K", 100000, 100000, 1, now],
      },
      {
        sql: `INSERT OR IGNORE INTO gift_cards (id, code, balance, initial_balance, active, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        args: ["gc-2", "GC-VIP-250K", 250000, 250000, 1, now],
      },

      // Seed 1 active order on Table T02 so Floor Plan & KDS have live items immediately
      {
        sql: `INSERT OR IGNORE INTO orders (id, order_number, table_id, order_type, source, status, member_id, subtotal, tax_rate, tax_amount, service_rate, service_amount, tip_amount, total, paid_amount, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["ord-demo-open", "POS-0001", "tbl-2", "dine_in", "pos", "open", "mem-1", 108000, 10, 10800, 5, 5400, 0, 124200, 0, now, now],
      },
      {
        sql: `INSERT OR IGNORE INTO order_items (id, order_id, product_id, product_name, station, qty, paid_qty, unit_price, notes, kds_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["oi-demo-1", "ord-demo-open", "prd-1", "Kopi Susu Gula Aren", "bar", 2, 0, 28000, "Less Sugar, Extra Shot", "preparing", now],
      },
      {
        sql: `INSERT OR IGNORE INTO order_items (id, order_id, product_id, product_name, station, qty, paid_qty, unit_price, notes, kds_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["oi-demo-2", "ord-demo-open", "prd-11", "Chicken Katsu Curry Rice", "kitchen", 1, 0, 52000, "Pedas", "pending", now],
      },

      // Seed 1 completed order for Admin Analytics
      {
        sql: `INSERT OR IGNORE INTO orders (id, order_number, table_id, order_type, source, status, member_id, subtotal, tax_rate, tax_amount, service_rate, service_amount, tip_amount, total, paid_amount, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["ord-demo-paid", "POS-0000", null, "takeaway", "pos", "paid", "mem-2", 63000, 10, 6300, 0, 0, 5000, 69300, 69300, now, now],
      },
      {
        sql: `INSERT OR IGNORE INTO order_items (id, order_id, product_id, product_name, station, qty, paid_qty, unit_price, notes, kds_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["oi-demo-3", "ord-demo-paid", "prd-2", "Caramel Macchiato", "bar", 1, 1, 35000, "Iced, Oat Milk", "served", now],
      },
      {
        sql: `INSERT OR IGNORE INTO order_items (id, order_id, product_id, product_name, station, qty, paid_qty, unit_price, notes, kds_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: ["oi-demo-4", "ord-demo-paid", "prd-1", "Kopi Susu Gula Aren", "bar", 1, 1, 28000, "Normal Sugar", "served", now],
      },
      {
        sql: `INSERT OR IGNORE INTO payments (id, order_id, amount, tip_amount, method, split_label, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: ["pay-demo-1", "ord-demo-paid", 69300, 5000, "qris", "Full Payment", now],
      },
    ],
    "write"
  );

  // Safe migration for existing databases lacking phone/address on users
  const info = await client.execute("PRAGMA table_info(users)");
  const cols = new Set(info.rows.map((r) => String(r.name)));
  if (!cols.has("phone")) {
    await client.execute("ALTER TABLE users ADD COLUMN phone TEXT");
  }
  if (!cols.has("address")) {
    await client.execute("ALTER TABLE users ADD COLUMN address TEXT");
  }
  if (!cols.has("avatar")) {
    await client.execute("ALTER TABLE users ADD COLUMN avatar TEXT");
  }
}

export async function ensureDb(): Promise<Client> {
  const client = getClient();
  if (!globalForDb.__dbInitPromise) {
    globalForDb.__dbInitPromise = (async () => {
      await createSchema(client);
      await seedInitialData(client);
    })().catch((err) => {
      globalForDb.__dbInitPromise = undefined;
      throw err;
    });
  }
  await globalForDb.__dbInitPromise;
  return client;
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
