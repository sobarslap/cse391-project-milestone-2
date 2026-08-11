const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const dataDir = path.join(__dirname, 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(path.join(dataDir, 'app.db'));

db.pragma('journal_mode = WAL');

// ---------- SCHEMA ----------
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  company TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user', -- 'user' or 'admin'
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS workshops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  workshop_date TEXT NOT NULL,
  capacity INTEGER NOT NULL,
  price REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' -- 'active' or 'cancelled'
);

CREATE TABLE IF NOT EXISTS eoi_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  company TEXT,
  email TEXT NOT NULL,
  phone TEXT,
  workshop_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (workshop_id) REFERENCES workshops(id)
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  workshop_id INTEGER NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'Pending', -- 'Pending' or 'Paid'
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (workshop_id) REFERENCES workshops(id)
);
`);

// ---------- SEED DATA (only if empty) ----------
const workshopCount = db.prepare('SELECT COUNT(*) AS c FROM workshops').get().c;
if (workshopCount === 0) {
  const insert = db.prepare(`INSERT INTO workshops (title, description, workshop_date, capacity, price) VALUES (?, ?, ?, ?, ?)`);
  insert.run('Leadership Essentials', 'A one-day intensive on modern leadership practices.', '2026-09-14', 20, 199.00);
  insert.run('Data Analytics Bootcamp', 'Hands-on workshop covering practical data analytics.', '2026-09-21', 15, 349.00);
  insert.run('Corporate Communication Skills', 'Improve professional communication and presentation skills.', '2026-10-05', 25, 149.00);
  insert.run('Project Management Fundamentals', 'Introductory workshop on PM frameworks (Agile & Waterfall).', '2026-10-19', 20, 249.00);
}

const adminExists = db.prepare('SELECT COUNT(*) AS c FROM users WHERE role = ?').get('admin').c;
if (adminExists === 0) {
  const hash = bcrypt.hashSync('admin123', 10);
  db.prepare(`INSERT INTO users (name, email, phone, company, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)`)
    .run('Administrator', 'admin@workshops.com', '', 'HQ', hash, 'admin');
}

module.exports = db;
