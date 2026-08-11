# Corporate Workshops — Milestone 2

A Node.js/Express web app implementing **user management (register/login)** plus
the following project features, built on top of the EOI form and workshop
listing as the two required "minimum 2 features":

## Features implemented

1. **User Registration & Login** (session-based auth, bcrypt-hashed passwords)
2. **Expression of Interest (EOI) form** — name, company, email, phone, workshop
   of interest + simulated automated acknowledgment (logged to server console,
   shown on-screen success page)
3. **Workshop listing page** — dates, seats remaining (live-calculated), price
4. **Mandatory login before booking** (booking routes are behind `requireLogin`)
5. **Booking flow** — select workshop → confirm attendee details → payment step
6. **Capacity limit per workshop** — booking blocked once full
7. **Payment status tracking** (Pending / Paid) stored per booking, simulated gateway
8. **Confirmation page** showing workshop name, date, payment status
9. **Admin dashboard** — view all bookings + EOIs, filter by workshop/payment status
10. **Admin CRUD** — create / edit / cancel workshop listings
11. Responsive, corporate-styled UI (plain CSS, no framework dependency)

## Tech stack

- Node.js + Express
- EJS templates (server-rendered, no build step needed)
- SQLite (via `better-sqlite3`) — zero-config, file-based DB at `data/app.db`
- `bcryptjs` for password hashing
- `express-session` + `connect-flash` for auth + flash messages

## Running it

```bash
npm install
npm start
```

Then open **http://localhost:3000**

### Demo accounts
- Admin: `admin@workshops.com` / `admin123`
- Or register your own account via the Sign Up page.

## Project structure

```
server.js          Express app + all routes
db.js               SQLite schema + seed data
views/              EJS templates (pages + _header/_footer partials)
public/css/         Stylesheet
data/app.db         SQLite database (auto-created on first run)
```

## Notes for the assessor

- Payment is simulated (no real gateway integration), per the assignment brief.
- Acknowledgment/confirmation "emails" are simulated by logging to the server
  console (see terminal output) and shown directly on the confirmation pages —
  swapping in a real provider (e.g. Nodemailer + SMTP) would only require
  replacing the two `console.log(...)` calls in `server.js`.
- Capacity enforcement is done server-side at booking time (re-checks seat
  count so two users can't overbook the same last seat).
