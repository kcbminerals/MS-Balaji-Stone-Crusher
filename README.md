# MS Balaji Stone Crusher — Sales & Expenditure App

A business app for the stone crusher partnership of **Mahesh K** and **Sayed**.
A single web page, a small API (Vercel), and a **Postgres database** that stores everything.

## Features

- **Dashboard** — today's and this month's sales, expenses, profit, each partner's 50%
  share, month-vs-month change, and a 6-month sales vs expenses chart
- **Fast entry** — the form remembers your last material, unit, rate and payment mode;
  picking a material fills in its last rate; recent customers are one-tap chips;
  "Today / Yesterday" date buttons; Enter key saves; the cursor jumps back to Quantity
- **Sales entry** — material, quantity, rate (amount auto-calculates), customer/lorry,
  payment mode (Cash / UPI / Bank / Credit)
- **Expenditure entry** — category, amount, and **which partner paid**
- **Reports** — daily and monthly (profit, 50:50 split, day-by-day chart, partner
  settlement, sales by material, expenses by category) with Print / save PDF
- **Fix mistakes** — managers can **edit** any sale or expense (✎), not just delete it
- **Search** — find entries by customer, material, category, person or date, with the
  matching total
- **Customer report** — each customer's statement and **credit (pending) tracking**
  with "Mark paid"; a **Credit pending** card on Home shows who owes how much
- **Share on WhatsApp** — one tap sends the daily report, monthly report (with partner
  shares) or a customer's statement as a ready-to-send message
- **Real logins** — username + password, roles enforced **on the server**:

  | Role | Can do |
  |---|---|
  | **Admin** | Everything, plus creates and manages everyone's logins |
  | **Manager** | Full access to all data — entries, edit, delete, reports, backups |
  | **Partner** | View all details and reports — cannot add, edit or delete |
  | **User** | Only enter new sales/expenses (sees just their own recent entries) |

- **Backups** — a snapshot is stored inside the database every day (and before any
  restore/delete); download any of them as JSON. Plus CSV exports.
- **Optional Google Sheet copy** of all data (see the end)
- **Installable app** — add it to the home screen; it opens like a normal app, **even with
  no internet**, with long-press shortcuts for *Add sale*, *Add expense* and *Reports*
- **Works offline** — entries are kept on the phone and upload when internet returns;
  the app also refreshes by itself whenever you come back to it (or tap the status pill)
- Light & dark themes, phone-app navigation

## How it fits together

```
 phone / computer  ──►  index.html (the app)
                         │  login + entries
                         ▼
                  api/*.js  (Vercel serverless functions: passwords, roles, validation)
                         │
                         ▼
                     Postgres  (sales · expenses · users · backups)
```

Nobody ever talks to the database directly — only the API does, and it checks the
person's role on every request.

---

## Setup (once, about 10 minutes)

### 1. Put the app on Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and sign in with GitHub.
2. **Import** the repository **MS-Balaji-Stone-Crusher** → **Deploy**
   (no settings to change). The first deploy will not work yet — that is expected,
   the database comes next.

### 2. Add the Postgres database

1. In your Vercel project open the **Storage** tab → **Create Database** →
   choose **Neon (Postgres)** → accept the free plan → **Connect to the project**.
2. This automatically adds the `DATABASE_URL` setting to the project. The app creates
   its own tables the first time it runs — nothing to set up by hand.

(Any other Postgres works too — Supabase, Railway, your own server: just set
`DATABASE_URL` to its connection string.)

### 3. Add the login secret

1. Project → **Settings → Environment Variables** → add:
   - **Name:** `AUTH_SECRET`
   - **Value:** a long random text of 32+ characters (mash the keyboard, or use a
     password generator). Keep it private and **don't change it later** — changing it
     logs everyone out.
2. **Deployments** tab → the latest deployment → **⋯ → Redeploy**.

### 4. Create your admin login

Open your app link (like `ms-balaji-stone-crusher.vercel.app`). The very first screen
says **"Welcome — set up your app"**: enter your name, a username and a password.
That becomes the **admin**.

### 5. Add the partners and staff

Log in → **Settings** tab → **Users & roles** → fill name, username, password, role →
**Create login** → **Send on WhatsApp** (the message has the app link, username and
password; they can change the password under Settings → Change my password).

Typical set: **Mahesh K** and **Sayed** as *Partner* (view only) or *Manager*,
the site supervisor as *Manager*, clerks as *User*.

**Install on each phone:** Android/Chrome — open the link → Settings tab → **Install app**
(or ⋮ menu → *Install app*). iPhone — open it in Safari → Share button → **Add to Home
Screen**. After that it has its own icon, opens full-screen and works offline.

You can reset a password, disable (instantly logs the person out) or remove any login
at any time from the same screen.

---

## Running it on your own computer

```bash
npm install
DATABASE_URL=postgres://user:pass@localhost:5432/dbname AUTH_SECRET=some-long-random-text npm run dev
# open http://localhost:3000
```

Tests (need a Postgres you can freely write to — they reset these tables):

```bash
DATABASE_URL=... AUTH_SECRET=test-secret-test-secret npm test               # API, all roles
DATABASE_URL=... AUTH_SECRET=test-secret-test-secret node test/browser.test.js   # full browser run
```

## Database tables

`users` (logins, hashed passwords, roles) · `sales` · `expenses` · `backups`
(JSON snapshots). Passwords are stored as salted scrypt hashes, never in plain text;
login sessions are signed tokens that last 30 days and are re-checked against the
`users` table on every request.

## Optional: Google Sheet copy

To also mirror all data into a Google Sheet for viewing/printing (a web page cannot write
into a Sheet directly, so a small bridge is needed):

1. [sheets.new](https://sheets.new) → name it **MS Balaji Stone Crusher**.
2. **Extensions → Apps Script** → replace the starter code with
   [`sheets-mirror/Code.gs`](sheets-mirror/Code.gs) → save.
3. **Deploy → New deployment** → gear → **Web app** → Execute as *Me* · access
   ***Anyone*** → Deploy → authorize → copy the URL ending in `/exec`.
4. App → Settings → **Google Sheet copy** → paste the URL → **Save & test**
   (manager/admin devices only).

After each save the sheet's "Sales" and "Expenses" tabs are rewritten to match.
Postgres stays the main store; keep the bridge URL private.
