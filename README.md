# MS Balaji Stone Crusher — Sales & Expenditure App

A polished business app for the stone crusher partnership of **Mahesh K** and **Sayed**,
hosted free on GitHub Pages, with data stored in Google Sheets and multiple layers of backup.

## The app

Once GitHub Pages is enabled (see below), the app is live at:

**https://kcbminerals.github.io/MS-Balaji-Stone-Crusher/**

Open it on any phone or computer. On a phone, use Chrome's menu → **Add to Home screen**
so it opens like a normal app.

### Features

- **Dashboard** — today's and this month's sales, expenses, profit, each partner's 50%
  share, month-vs-month change indicators, and a 6-month sales vs expenses chart
- **Sales entry** — material, quantity, rate (amount auto-calculates), customer/lorry,
  payment mode (Cash / UPI / Bank / Credit)
- **Expenditure entry** — category, amount, and **which partner paid**
  (Mahesh K / Sayed / Company Account)
- **Reports** — daily report; monthly report with profit, 50:50 profit split, a
  day-by-day chart, partner spending settlement suggestion, sales by material and
  expenses by category; **Print / save PDF** buttons
- **Light & dark themes**, phone-app style navigation
- **Works offline** — entries save on the device and sync automatically when
  internet returns

### Where the data lives

| Copy | Where | How |
|---|---|---|
| Main store | Google Sheet ("Sales" / "Expenses" tabs) | Every entry syncs to a row |
| Extra backup | Drive folder "MS Balaji Stone Crusher Backups" | Nightly auto-backup + "Backup now" button (latest 30 kept) |
| Manual backup | JSON / CSV files you download | Backup tab in the app |
| Device copy | The phone/computer's browser storage | Instant saves + offline viewing |

---

## Setup

### Step 1 — Turn on the app website (once)

The repository includes a workflow that publishes the app automatically. If the link
above doesn't work yet: open the repository's **Settings → Pages → Source →
GitHub Actions**, then go to the **Actions** tab and re-run the
"Deploy app to GitHub Pages" workflow.

> The app page is public, but it contains **no business data** — data stays in your
> Google Sheet and on your devices.

### Step 2 — Connect Google Sheets (once, about 5–10 minutes)

1. Go to [sheets.new](https://sheets.new) (logged in to your Google account) and name
   the spreadsheet **MS Balaji Stone Crusher**.
2. In the sheet's menu: **Extensions → Apps Script**. Delete the starter code in
   `Code.gs` and paste the full contents of [`apps-script/Code.gs`](apps-script/Code.gs).
3. (Optional) Also add an HTML file named exactly `Index` and paste
   [`apps-script/Index.html`](apps-script/Index.html) — this gives you a built-in
   fallback app served by Google itself at the same URL.
4. Save (Ctrl+S), then click **Deploy → New deployment** → gear icon → **Web app**:
   - **Execute as**: *Me*
   - **Who has access**: ***Anyone*** ← must be "Anyone" for the app to connect
5. Click **Deploy**, authorize the permissions when asked
   (Advanced → Go to project → Allow), and **copy the Web app URL** (ends with `/exec`).
6. Open the app → **Backup** tab → paste the URL → **Connect**.
7. Tap **Turn on daily auto-backup** once.

Keep the Web app URL private — anyone who has it can read and write the sheet's data.
Each partner pastes the same URL once on their own phone; after that both see the
same live data.

### Updating the app later

Any change pushed to this repository's default branch republishes the site
automatically via GitHub Actions. If `apps-script/Code.gs` changes, paste the new
version into Apps Script and use **Deploy → Manage deployments → Edit →
New version → Deploy** (the URL stays the same).
