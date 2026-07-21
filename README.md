# MS Balaji Stone Crusher — Sales & Expenditure App

A simple app for the stone crusher business of partners **Mahesh K** and **Sayed**.

- Enter **sales** (material, quantity, rate, customer, payment mode)
- Enter **expenditure**, recording **which partner paid** (Mahesh K / Sayed / Company Account)
- **Dashboard**: today's and this month's sales, expenses, profit, and each partner's 50% share
- **Reports**: daily report, monthly report with profit, 50:50 profit sharing,
  expenditure paid by each partner (with a settlement suggestion), sales by material,
  expenditure by category
- **Data is stored in Google Sheets** — every entry becomes a row in your own Google Sheet
- **Extra backups**:
  - Automatic **daily backup copy** of the sheet into a Google Drive folder
    ("MS Balaji Stone Crusher Backups", latest 30 kept)
  - "Backup Now" button for on-demand backups
  - Downloadable **JSON backup** (restorable) and **CSV exports** for Excel
  - A safety backup is taken automatically before any restore or delete-all

Works on mobile and desktop. Free — uses only your Google account (no server, no hosting cost).

---

## One-time setup (about 10 minutes)

You only do this once. Both partners can then use the same link.

### Step 1 — Create the Google Sheet

1. Go to [sheets.new](https://sheets.new) in your browser (logged in to your Google account).
2. Name the spreadsheet **MS Balaji Stone Crusher** (click "Untitled spreadsheet" at the top left).

### Step 2 — Add the app code

1. In the spreadsheet menu, click **Extensions → Apps Script**. A new tab opens.
2. You will see a file called `Code.gs` with a little starter code. Delete everything in it,
   and paste the full contents of [`apps-script/Code.gs`](apps-script/Code.gs) from this repository.
3. Click the **+** next to "Files" → choose **HTML** → name it exactly `Index` (capital I).
4. Delete everything in the new file and paste the full contents of
   [`apps-script/Index.html`](apps-script/Index.html).
5. Press **Ctrl+S** (or the save icon) to save the project. Name it anything, e.g. "MS Balaji App".

### Step 3 — Deploy the app

1. Click the blue **Deploy** button (top right) → **New deployment**.
2. Click the gear icon next to "Select type" → choose **Web app**.
3. Set:
   - **Execute as**: *Me*
   - **Who has access**: *Anyone with Google account* — or *Only myself* if only one login is used.
4. Click **Deploy**.
5. Google will ask for permission — click **Authorize access**, choose your account,
   click **Advanced → Go to (project name) (unsafe)** if warned (it is your own script), then **Allow**.
6. Copy the **Web app URL**. **This URL is the app** — open it on your phone or computer.

### Step 4 — Put it on your phone home screen

Open the web app URL on your phone in Chrome → tap the **⋮** menu → **Add to Home screen**.
Now it opens like a normal app.

### Step 5 — Turn on the automatic daily backup

In the app, open the **Backup** tab and tap **"Turn On Daily Auto-Backup"** once.
Every night around 9 PM, a full copy of the sheet is saved in the Drive folder
**MS Balaji Stone Crusher Backups**.

---

## Sharing with the other partner

- If deployed with **"Anyone with Google account"**: just send them the web app URL, and also
  share the Google Sheet with their email (Share button in the sheet) so their entries save.
  Simplest reliable option: share the sheet with **Editor** access.
- Alternatively both partners use a common Google account for the business.

## Updating the app later

If the code in this repository changes: paste the new code into Apps Script, save, then
**Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**.
The URL stays the same.

## Where exactly is my data?

| Copy | Where | How |
|---|---|---|
| Main data | Google Sheet ("Sales" and "Expenses" tabs) | Every save writes a row instantly |
| Extra backup | Drive folder "MS Balaji Stone Crusher Backups" | Automatic daily + "Backup Now" button |
| Manual backup | JSON / CSV files you download | Backup tab in the app |
| Offline cache | Your phone's browser | Lets you view (not edit) data without internet |
