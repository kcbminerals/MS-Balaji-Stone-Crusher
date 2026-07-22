# MS Balaji Stone Crusher — Sales & Expenditure App

A polished business app for the stone crusher partnership of **Mahesh K** and **Sayed**.
The app is a single static page; **GitHub itself stores the data** (every save is a
version-controlled commit in a private repository), with automatic daily backups and an
optional live copy in a Google Sheet.

## Features

- **Dashboard** — today's and this month's sales, expenses, profit, each partner's 50%
  share, month-vs-month change indicators, and a 6-month sales vs expenses chart
- **Sales entry** — material, quantity, rate (amount auto-calculates), customer/lorry,
  payment mode (Cash / UPI / Bank / Credit)
- **Expenditure entry** — category, amount, and **which partner paid**
  (Mahesh K / Sayed / Company Account)
- **Reports** — daily report; monthly report with profit, 50:50 profit split, a
  day-by-day chart, partner spending settlement suggestion, sales by material and
  expenses by category; **Print / save PDF** buttons
- **Customer report** — every customer's total business, entry-by-entry statement, and
  **credit (pending) tracking** with one-tap "Mark paid" and a total-outstanding figure
- **User roles** — Manager (full access), Partner (view everything, edit nothing —
  enforced by GitHub via a read-only token), Data entry (entry screens only)
- **Light & dark themes**, phone-app style navigation
- **Works offline** — entries save on the device instantly and sync automatically

## Where the data lives

| Copy | Where | How |
|---|---|---|
| Main store | Private GitHub repository (`data/db.json`) | Every save is a commit — full history kept forever |
| Daily backup | `backups/` folder in the data repository | Dated snapshot written automatically once a day |
| Manual backup | "Backup now" button + JSON / CSV downloads | Backup tab in the app |
| Google Sheet copy *(optional)* | Your Google Sheet ("Sales" / "Expenses" tabs) | Live mirror after every save |
| Device copy | The phone/computer's browser storage | Instant saves + offline viewing |

---

## Setup

### Step 1 — Put the app online (choose either, once)

**Option A — GitHub Pages (free):** open this repository on github.com →
**Settings → Pages → Source → GitHub Actions**. The included workflow then publishes the
app at **https://kcbminerals.github.io/MS-Balaji-Stone-Crusher/** on every update
(if needed, re-run "Deploy app to GitHub Pages" from the Actions tab once).

**Option B — Vercel (free):** go to [vercel.com/new](https://vercel.com/new), sign in
with GitHub, and **Import** this repository. No configuration needed — Vercel gives you
a link like `ms-balaji-stone-crusher.vercel.app` and republishes automatically on every
update.

On a phone, open the link in Chrome → menu → **Add to Home screen** so it opens like a
normal app. The app page itself contains **no business data**.

### Step 2 — Create the private data repository (once, ~2 minutes)

1. Go to [github.com/new](https://github.com/new).
2. Name: **ms-balaji-data** · Visibility: **Private** · tick "Add a README file" → Create.

Your business data will live only in this private repository — nobody but you can see it.

### Step 3 — Create an access token (once, ~3 minutes)

1. On github.com: your profile photo → **Settings → Developer settings →
   Personal access tokens → Fine-grained tokens → Generate new token**.
2. Name: `ms-balaji-app` · Expiration: choose **Custom** and set it far in the future
   (or the maximum offered).
3. **Repository access**: "Only select repositories" → choose **ms-balaji-data** only.
4. **Permissions → Repository permissions → Contents → Read and write.**
5. Generate, and **copy the token** (starts with `github_pat_`).

### Step 4 — Connect your own (admin) device

Open the app → **Backup** tab → enter `kcbminerals/ms-balaji-data`, paste your token,
role **Manager** → **Connect**. Every entry now saves to GitHub with a daily snapshot
backup. Everyone else gets a simple login link instead (next step).

### Step 4b — Create simple logins for everyone else (~1 minute per person)

Nobody else ever touches a token — they get a **login link + password**:

1. On your admin device: app → **Backup** tab → **User logins** card.
2. Enter their name, choose their role, set a password for them. The token box can
   stay **empty** — the app reuses your key. (For strict view-only that GitHub itself
   enforces, create a read-only token for them per Step 3 and paste it here.)
3. Tap **Create login link** → **Share on WhatsApp** — nothing to copy.
4. Tell them the password separately. They open the link, type it once — logged in.

The link contains their access key **encrypted with their password** (AES-256); only
the right password unlocks it. If a link + password ever leaks, just delete that
person's token on GitHub — their login stops working immediately.

> Tokens are stored on each person's device only. If a phone is lost, delete that
> person's token in GitHub settings and send a fresh login link.

### Step 5 — Google Sheet copy (optional, ~5 minutes)

If you also want all data mirrored live into a Google Sheet (nice for viewing and
printing): a web page cannot write into a Google Sheet directly — Google requires a
small bridge inside the sheet:

1. Go to [sheets.new](https://sheets.new) and name the sheet **MS Balaji Stone Crusher**.
2. **Extensions → Apps Script** → replace the starter code with
   [`sheets-mirror/Code.gs`](sheets-mirror/Code.gs) → save.
3. **Deploy → New deployment** → gear → **Web app** → Execute as: *Me* · Who has access:
   ***Anyone*** → Deploy → authorize → copy the URL (ends with `/exec`).
4. In the app: **Backup** tab → "Google Sheet copy" → paste the URL → **Save & test**.

After every save the sheet's "Sales" and "Expenses" tabs are rewritten to match the app.
Keep the bridge URL private. GitHub remains the main store — if the sheet is ever edited
by hand, the next save overwrites it.

---

## User IDs & roles (admin control)

The **admin** is whoever owns the GitHub account — only they can create or revoke
access. To give someone access, create a fine-grained token for them (Part 3 above)
and choose their role when connecting the app on their device:

| Role | Token to create for them | What they can do |
|---|---|---|
| **Manager** | Contents: **Read and write** | Everything — entries, reports, backups, delete, mark credit paid |
| **Partner — view only** | Contents: **Read-only** | See dashboard, records, all reports; cannot add, edit or delete — GitHub itself rejects any change from a read-only token |
| **Data entry** | Contents: **Read and write** | Only the Sales and Expenses entry screens |

Give each person access with a **login link** (Step 4b above): name + role + their
token + a password → send the link. They open it and type the password — that's their
whole login.

To remove someone's access at any time: GitHub → Settings → Developer settings →
Fine-grained tokens → delete their token. Their app stops syncing immediately.

> Honest note: with an empty token box, everyone shares the admin's key and ALL
> restrictions are app-screen only — simplest, fine when you trust everyone. Paste a
> per-person **read-only** token to make view-only enforced by GitHub itself, and use
> per-person tokens when you want to cut off one person without affecting others.
