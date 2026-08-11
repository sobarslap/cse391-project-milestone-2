const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const bcrypt = require('bcryptjs');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: 'milestone2-secret-key-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 4 } // 4 hours
}));
app.use(flash());

// Make user + flash messages available in every view
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  res.locals.success = req.flash('success');
  res.locals.error = req.flash('error');
  next();
});

// ---------- AUTH MIDDLEWARE ----------
function requireLogin(req, res, next) {
  if (!req.session.user) {
    req.flash('error', 'Please log in to continue.');
    return res.redirect('/login');
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user || req.session.user.role !== 'admin') {
    req.flash('error', 'Admin access required.');
    return res.redirect('/login');
  }
  next();
}

// ================= HOME =================
app.get('/', (req, res) => {
  res.render('home');
});

// ================= USER MANAGEMENT: REGISTER =================
app.get('/register', (req, res) => {
  res.render('register', { form: {} });
});

app.post('/register', (req, res) => {
  const { name, email, phone, company, password, confirm_password } = req.body;

  if (!name || !email || !password) {
    req.flash('error', 'Name, email and password are required.');
    return res.render('register', { form: req.body });
  }
  if (password.length < 6) {
    req.flash('error', 'Password must be at least 6 characters.');
    return res.render('register', { form: req.body });
  }
  if (password !== confirm_password) {
    req.flash('error', 'Passwords do not match.');
    return res.render('register', { form: req.body });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase().trim());
  if (existing) {
    req.flash('error', 'An account with that email already exists.');
    return res.render('register', { form: req.body });
  }

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare(
    'INSERT INTO users (name, email, phone, company, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(name.trim(), email.toLowerCase().trim(), phone || '', company || '', hash, 'user');

  const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(info.lastInsertRowid);
  req.session.user = user;
  req.flash('success', `Welcome, ${user.name}! Your account has been created.`);
  res.redirect('/workshops');
});

// ================= USER MANAGEMENT: LOGIN =================
app.get('/login', (req, res) => {
  res.render('login', { form: {} });
});

app.post('/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get((email || '').toLowerCase().trim());

  if (!user || !bcrypt.compareSync(password || '', user.password_hash)) {
    req.flash('error', 'Invalid email or password.');
    return res.render('login', { form: req.body });
  }

  req.session.user = { id: user.id, name: user.name, email: user.email, role: user.role };
  req.flash('success', `Welcome back, ${user.name}!`);
  res.redirect(user.role === 'admin' ? '/admin/dashboard' : '/workshops');
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

// ================= FEATURE 1: EOI FORM =================
app.get('/eoi', (req, res) => {
  const workshops = db.prepare('SELECT * FROM workshops WHERE status = ? ORDER BY workshop_date').all('active');
  res.render('eoi', { workshops, form: {} });
});

app.post('/eoi', (req, res) => {
  const { name, company, email, phone, workshop_id } = req.body;

  if (!name || !email || !workshop_id) {
    req.flash('error', 'Name, email and workshop of interest are required.');
    const workshops = db.prepare('SELECT * FROM workshops WHERE status = ? ORDER BY workshop_date').all('active');
    return res.render('eoi', { workshops, form: req.body });
  }

  db.prepare(
    'INSERT INTO eoi_submissions (name, company, email, phone, workshop_id) VALUES (?, ?, ?, ?, ?)'
  ).run(name.trim(), company || '', email.trim(), phone || '', workshop_id);

  const workshop = db.prepare('SELECT * FROM workshops WHERE id = ?').get(workshop_id);

  // Simulated automated acknowledgment (in production this would send a real email)
  console.log(`[ACK EMAIL SIMULATED] To: ${email} — Thank you for your interest in "${workshop.title}". We will contact you shortly.`);

  res.render('eoi-success', { name, workshop });
});

// ================= FEATURE 2: WORKSHOP LISTING =================
app.get('/workshops', (req, res) => {
  const workshops = db.prepare(`
    SELECT w.*,
      (w.capacity - COALESCE((SELECT COUNT(*) FROM bookings b WHERE b.workshop_id = w.id), 0)) AS seats_remaining
    FROM workshops w
    WHERE w.status = 'active'
    ORDER BY w.workshop_date
  `).all();
  res.render('workshops', { workshops });
});

// ================= BOOKING FLOW (bonus, ties listing + login together) =================
app.get('/book/:workshopId', requireLogin, (req, res) => {
  const workshop = db.prepare('SELECT * FROM workshops WHERE id = ?').get(req.params.workshopId);
  if (!workshop) {
    req.flash('error', 'Workshop not found.');
    return res.redirect('/workshops');
  }
  const bookedCount = db.prepare('SELECT COUNT(*) AS c FROM bookings WHERE workshop_id = ?').get(workshop.id).c;
  const seatsRemaining = workshop.capacity - bookedCount;
  res.render('book', { workshop, seatsRemaining });
});

app.post('/book/:workshopId', requireLogin, (req, res) => {
  const workshop = db.prepare('SELECT * FROM workshops WHERE id = ?').get(req.params.workshopId);
  if (!workshop) {
    req.flash('error', 'Workshop not found.');
    return res.redirect('/workshops');
  }

  const bookedCount = db.prepare('SELECT COUNT(*) AS c FROM bookings WHERE workshop_id = ?').get(workshop.id).c;
  if (bookedCount >= workshop.capacity) {
    req.flash('error', 'Sorry, this workshop is now full.');
    return res.redirect('/workshops');
  }

  const info = db.prepare(
    'INSERT INTO bookings (user_id, workshop_id, payment_status) VALUES (?, ?, ?)'
  ).run(req.session.user.id, workshop.id, 'Pending');

  res.redirect(`/booking/${info.lastInsertRowid}/pay`);
});

app.get('/booking/:bookingId/pay', requireLogin, (req, res) => {
  const booking = db.prepare(`
    SELECT b.*, w.title, w.workshop_date, w.price FROM bookings b
    JOIN workshops w ON w.id = b.workshop_id
    WHERE b.id = ? AND b.user_id = ?
  `).get(req.params.bookingId, req.session.user.id);

  if (!booking) return res.redirect('/workshops');
  res.render('pay', { booking });
});

app.post('/booking/:bookingId/pay', requireLogin, (req, res) => {
  db.prepare('UPDATE bookings SET payment_status = ? WHERE id = ? AND user_id = ?')
    .run('Paid', req.params.bookingId, req.session.user.id);
  res.redirect(`/booking/${req.params.bookingId}/confirmation`);
});

app.get('/booking/:bookingId/confirmation', requireLogin, (req, res) => {
  const booking = db.prepare(`
    SELECT b.*, w.title, w.workshop_date, w.price FROM bookings b
    JOIN workshops w ON w.id = b.workshop_id
    WHERE b.id = ? AND b.user_id = ?
  `).get(req.params.bookingId, req.session.user.id);

  if (!booking) return res.redirect('/workshops');

  console.log(`[CONFIRMATION EMAIL SIMULATED] To: ${req.session.user.email} — Booking confirmed for "${booking.title}" on ${booking.workshop_date}. Payment status: ${booking.payment_status}.`);

  res.render('confirmation', { booking });
});

// ================= ADMIN DASHBOARD =================
app.get('/admin/dashboard', requireAdmin, (req, res) => {
  const { workshop_id, status } = req.query;

  let query = `
    SELECT b.id, u.name AS user_name, u.email, w.title, w.workshop_date, b.payment_status, w.id AS workshop_id
    FROM bookings b
    JOIN users u ON u.id = b.user_id
    JOIN workshops w ON w.id = b.workshop_id
    WHERE 1=1
  `;
  const params = [];
  if (workshop_id) { query += ' AND w.id = ?'; params.push(workshop_id); }
  if (status) { query += ' AND b.payment_status = ?'; params.push(status); }
  query += ' ORDER BY b.created_at DESC';

  const bookings = db.prepare(query).all(...params);
  const workshops = db.prepare('SELECT * FROM workshops ORDER BY workshop_date').all();
  const eois = db.prepare(`
    SELECT e.*, w.title AS workshop_title FROM eoi_submissions e
    LEFT JOIN workshops w ON w.id = e.workshop_id
    ORDER BY e.created_at DESC
  `).all();

  res.render('admin-dashboard', { bookings, workshops, eois, filters: { workshop_id, status } });
});

app.get('/admin/workshops/new', requireAdmin, (req, res) => {
  res.render('admin-workshop-form', { workshop: null });
});

app.post('/admin/workshops/new', requireAdmin, (req, res) => {
  const { title, description, workshop_date, capacity, price } = req.body;
  db.prepare('INSERT INTO workshops (title, description, workshop_date, capacity, price) VALUES (?, ?, ?, ?, ?)')
    .run(title, description, workshop_date, capacity, price);
  req.flash('success', 'Workshop created.');
  res.redirect('/admin/dashboard');
});

app.get('/admin/workshops/:id/edit', requireAdmin, (req, res) => {
  const workshop = db.prepare('SELECT * FROM workshops WHERE id = ?').get(req.params.id);
  if (!workshop) return res.redirect('/admin/dashboard');
  res.render('admin-workshop-form', { workshop });
});

app.post('/admin/workshops/:id/edit', requireAdmin, (req, res) => {
  const { title, description, workshop_date, capacity, price } = req.body;
  db.prepare('UPDATE workshops SET title=?, description=?, workshop_date=?, capacity=?, price=? WHERE id=?')
    .run(title, description, workshop_date, capacity, price, req.params.id);
  req.flash('success', 'Workshop updated.');
  res.redirect('/admin/dashboard');
});

app.post('/admin/workshops/:id/cancel', requireAdmin, (req, res) => {
  db.prepare('UPDATE workshops SET status = ? WHERE id = ?').run('cancelled', req.params.id);
  req.flash('success', 'Workshop cancelled.');
  res.redirect('/admin/dashboard');
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
