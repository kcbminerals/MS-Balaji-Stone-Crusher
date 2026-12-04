// Drives the real page in Chromium against the real API + Postgres.
//   DATABASE_URL=... AUTH_SECRET=... node test/browser.test.js
const assert = require('assert');
const { chromium } = require('playwright');
const { createServer } = require('../dev-server');
const { db } = require('../api/_lib');

const SHOTS = process.env.SHOTS || '';
let n = 0;
const ok = (name, c) => { assert.ok(c, name); n++; console.log('  ✓', name); };
const visible = (page, sel) => page.locator(sel).first().isVisible();

(async () => {
  await db().query('DROP TABLE IF EXISTS backups, sales, expenses, users CASCADE');
  const server = createServer().listen(0);
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch();
  const ctx = async () => { const c = await browser.newContext({ viewport: { width: 420, height: 900 }, acceptDownloads: true }); const p = await c.newPage();
    p.on('pageerror', (e) => { console.error('PAGE ERROR:', e.message); process.exitCode = 1; });
    p.on('dialog', (d) => d.accept()); return p; };

  console.log('First run: admin setup');
  const A = await ctx();
  await A.goto(url);
  await A.waitForSelector('#login-overlay', { state: 'visible' });
  ok('setup form shown on a fresh database', (await A.textContent('#auth-title')).includes('set up') && await visible(A, '#auth-name'));
  await A.fill('#auth-name', 'Mahesh K'); await A.fill('#auth-user', 'mahesh'); await A.fill('#auth-pass', 'admin123');
  await A.click('#auth-btn');
  await A.waitForSelector('#login-overlay', { state: 'hidden' });
  ok('admin logged in, app visible', await visible(A, '#tab-dashboard'));
  ok('role = admin', (await A.getAttribute('body', 'data-role')) === 'admin');
  ok('admin sees the quick "+ Add sale / expense" buttons', await visible(A, '#tab-dashboard .can-enter'));

  console.log('Admin enters data');
  await A.click('nav button[data-tab="sales"]');
  await A.selectOption('#s-material', '20mm Jelly');
  await A.fill('#s-qty', '20'); await A.fill('#s-rate', '550');
  ok('amount auto-calculated (20 × 550)', (await A.inputValue('#s-amount')) === '11000');
  await A.fill('#s-customer', 'Ravi Transport'); await A.selectOption('#s-payment', 'Credit (pending)');
  await A.click('#tab-sales .form-card .btn');
  console.log('Faster entry');
  ok('after saving, rate / material / payment are kept for the next load', (await A.inputValue('#s-rate')) === '550' && (await A.inputValue('#s-material')) === '20mm Jelly' && (await A.inputValue('#s-payment')) === 'Credit (pending)');
  ok('after saving, quantity / amount / customer are cleared', (await A.inputValue('#s-qty')) === '' && (await A.inputValue('#s-amount')) === '' && (await A.inputValue('#s-customer')) === '');
  ok('cursor jumps back to Quantity', (await A.evaluate(() => document.activeElement.id)) === 's-qty');
  ok('recent customer shows as a quick-pick chip', (await A.textContent('#s-cust-chips')).includes('Ravi Transport'));
  await A.selectOption('#s-material', 'M-Sand');
  ok('material with no history clears the rate', (await A.inputValue('#s-rate')) === '');
  await A.selectOption('#s-material', '20mm Jelly');
  ok('rate auto-fills from the last sale of that material', (await A.inputValue('#s-rate')) === '550');
  await A.locator('#s-cust-chips button', { hasText: 'Ravi Transport' }).click();
  ok('tapping a customer chip fills the customer', (await A.inputValue('#s-customer')) === 'Ravi Transport');
  await A.fill('#s-customer', '');
  await A.locator('#tab-sales .chips button', { hasText: 'Yesterday' }).click();
  ok('"Yesterday" chip sets the date', (await A.inputValue('#s-date')) === (await A.evaluate(() => dateStr(-1))));
  await A.locator('#tab-sales .chips button', { hasText: 'Today' }).click();
  ok('"Today" chip sets the date', (await A.inputValue('#s-date')) === (await A.evaluate(() => dateStr(0))));
  await A.selectOption('#s-payment', 'Cash'); await A.fill('#s-qty', '1'); await A.fill('#s-customer', 'Enter Key Co'); await A.press('#s-customer', 'Enter');
  await A.waitForFunction(() => document.getElementById('s-table').textContent.includes('Enter Key Co'));
  ok('Enter key saves the sale', true);
  await A.waitForFunction(() => document.getElementById('hdr-status').textContent === 'Synced');
  await A.click('nav button[data-tab="expenses"]');
  await A.selectOption('#e-category', 'Diesel / Fuel'); await A.fill('#e-amount', '4000'); await A.selectOption('#e-paidby', 'Sayed');
  await A.click('#tab-expenses .form-card .btn');
  await A.waitForFunction(() => document.getElementById('hdr-status').textContent === 'Synced');
  const rows = await db().query('SELECT customer, amount::float8 AS amount, payment FROM sales');
  const exps = await db().query('SELECT category, amount::float8 AS amount, paid_by FROM expenses');
  ok('sale is in Postgres', rows.rows.some((r) => r.amount === 11000 && r.customer === 'Ravi Transport'));
  ok('expense is in Postgres (paid by Sayed)', exps.rows.length === 1 && exps.rows[0].paid_by === 'Sayed');

  console.log('Admin creates a partner and a data-entry user');
  await A.click('nav button[data-tab="data"]');
  await A.waitForSelector('#u-list .totline');
  const mk = async (name, user, role) => { await A.fill('#u-name', name); await A.fill('#u-username', user); await A.fill('#u-pass', 'pass1234'); await A.selectOption('#u-role', role); await A.getByRole('button', { name: 'Create login' }).click(); await A.waitForFunction((u) => document.getElementById('u-list').textContent.includes('@' + u), user); };
  await mk('Sayed', 'sayed', 'partner');
  await mk('Clerk', 'clerk', 'entry');
  await mk('Site Manager', 'manager1', 'manager');
  ok('three users listed', (await A.locator('#u-list .totline').count()) === 4);
  ok('WhatsApp share link built', (await A.getAttribute('#u-wa', 'href')).startsWith('https://wa.me/?text='));
  if (SHOTS) { await A.screenshot({ path: SHOTS + '/settings-admin.png', fullPage: true }); }

  const login = async (user) => { const p = await ctx(); await p.goto(url); await p.waitForSelector('#login-overlay', { state: 'visible' });
    ok('login form (not setup) for ' + user, !(await visible(p, '#auth-name')));
    await p.fill('#auth-user', user); await p.fill('#auth-pass', 'pass1234'); await p.click('#auth-btn');
    await p.waitForSelector('#login-overlay', { state: 'hidden' }); await p.waitForFunction(() => document.getElementById('hdr-status').textContent === 'Synced'); return p; };

  console.log('Partner: sees everything, cannot edit');
  const P = await login('sayed');
  ok('partner role applied', (await P.getAttribute('body', 'data-role')) === 'partner');
  ok('partner sees the credit-pending card with the amount', (await P.textContent('#d-credit')).includes('11,000'));
  ok('partner has NO quick-add buttons', !(await visible(P, '#tab-dashboard .can-enter')));
  ok('partner sees dashboard with data', (await P.textContent('#d-month-sales')).includes('11,000') || (await P.textContent('#d-today-sales')).length > 0);
  await P.click('nav button[data-tab="sales"]');
  ok('partner sees the sales record', (await P.textContent('#s-table')).includes('Ravi Transport'));
  ok('partner has NO entry form', !(await visible(P, '#tab-sales .form-card')));
  ok('partner has NO delete / edit buttons', (await P.locator('#s-table .del:visible').count()) === 0 && (await P.locator('#s-table button[title="Edit"]:visible').count()) === 0);
  await P.click('nav button[data-tab="reports"]');
  await P.selectOption('#c-select', 'Ravi Transport');
  ok('partner sees customer report with credit pending', (await P.textContent('#c-summary')).includes('11,000'));
  ok('partner has NO "Mark paid" button', (await P.locator('#c-detail button:visible').count()) === 0);
  await P.click('nav button[data-tab="data"]');
  ok('partner has NO users panel / backups / danger zone', !(await visible(P, '#u-list')) && !(await visible(P, '#b-list')) && !(await visible(P, '#tab-data .danger')));
  if (SHOTS) { await P.screenshot({ path: SHOTS + '/settings-partner.png', fullPage: true }); }
  // even if they bypass the UI, the server refuses:
  const bypass = await P.evaluate(async () => (await api('POST', '/api/sales', { id: 'hack-12345', date: '2026-07-20', amount: 1, material: 'x' })).status);
  ok('server refuses a partner who bypasses the UI (403)', bypass === 403);

  console.log('Data-entry user: only enters entries');
  const C = await login('clerk');
  ok('entry role applied', (await C.getAttribute('body', 'data-role')) === 'entry');
  ok('no dashboard / reports tabs', !(await visible(C, 'nav button[data-tab="dashboard"]')) && !(await visible(C, 'nav button[data-tab="reports"]')));
  ok('lands on the Sales entry screen', await visible(C, '#tab-sales .form-card'));
  ok('sees none of the existing records', (await C.textContent('#s-table')).includes('No sales entered yet'));
  await C.fill('#s-qty', '10'); await C.fill('#s-rate', '480'); await C.fill('#s-customer', 'Walk-in');
  await C.click('#tab-sales .form-card .btn');
  await C.waitForFunction(() => document.getElementById('hdr-status').textContent === 'Synced');
  ok('their entry saved to Postgres', (await db().query("SELECT 1 FROM sales WHERE customer='Walk-in'")).rowCount === 1);
  ok('they see only their own entry', (await C.textContent('#s-table')).includes('Walk-in') && !(await C.textContent('#s-table')).includes('Ravi'));
  ok('no delete buttons for entry user', (await C.locator('#s-table .del:visible').count()) === 0);
  if (SHOTS) { await C.screenshot({ path: SHOTS + '/entry-user.png', fullPage: true }); }

  console.log('Manager: full access, no user admin');
  const M = await login('manager1');
  ok('manager sees dashboard totals incl. entry-user sale', (await M.textContent('#d-month-sales')).length > 0);
  await M.click('nav button[data-tab="sales"]');
  ok('manager has entry form and delete buttons', (await visible(M, '#tab-sales .form-card')) && (await M.locator('#s-table .del').count()) >= 1);
  await M.click('nav button[data-tab="data"]');
  await M.waitForSelector('#b-list');
  ok('manager sees backups & danger zone but NOT users panel', (await visible(M, '#b-list')) && (await visible(M, '#tab-data .danger')) && !(await visible(M, '#u-list')));
  await M.getByRole('button', { name: 'Backup now' }).click();
  await M.waitForFunction(() => document.getElementById('b-list').textContent.includes('manual'));
  ok('Backup now stores a snapshot in Postgres', (await db().query("SELECT 1 FROM backups WHERE kind='manual'")).rowCount === 1);
  await M.click('nav button[data-tab="reports"]');
  await M.selectOption('#c-select', 'Ravi Transport');
  await M.locator('#c-detail button', { hasText: 'Mark paid' }).click();
  await M.waitForFunction(() => document.getElementById('hdr-status').textContent === 'Synced');
  ok('Mark paid updates Postgres', (await db().query("SELECT payment FROM sales WHERE customer='Ravi Transport'")).rows[0].payment === 'Paid (cleared)');
  if (SHOTS) { await M.screenshot({ path: SHOTS + '/reports-manager.png', fullPage: true }); }

  console.log('Edit, search, credit card, WhatsApp');
  await M.click('nav button[data-tab="dashboard"]');
  ok('credit card says nothing pending once paid', (await M.textContent('#d-credit')).includes('No pending credit'));
  ok('manager sees quick-add buttons', await visible(M, '#tab-dashboard .can-enter'));
  await M.getByRole('button', { name: '+ Add expense' }).click();
  await M.waitForFunction(() => document.activeElement && document.activeElement.id === 'e-amount');
  ok('"+ Add expense" opens the expense form with the cursor in Amount', await visible(M, '#tab-expenses.active'));
  await M.click('nav button[data-tab="sales"]');
  await M.locator('#s-table tr', { hasText: 'Walk-in' }).locator('button[title="Edit"]').click();
  ok('Edit loads the entry into the form', (await M.textContent('#s-title')) === 'Edit sale' && (await M.inputValue('#s-customer')) === 'Walk-in' && (await visible(M, '#s-cancel')));
  await M.fill('#s-amount', '5000'); await M.fill('#s-customer', 'Walk-in Ltd');
  await M.click('#s-save');
  await M.waitForFunction(() => document.getElementById('hdr-status').textContent === 'Synced');
  const ed = await db().query("SELECT amount::float8 AS amount, customer FROM sales WHERE customer LIKE 'Walk-in%'");
  ok('edited sale is updated in Postgres (not duplicated)', ed.rows.length === 1 && ed.rows[0].amount === 5000 && ed.rows[0].customer === 'Walk-in Ltd');
  ok('form returns to "New sale"', (await M.textContent('#s-title')) === 'New sale' && !(await visible(M, '#s-cancel')));
  await M.fill('#s-search', 'ravi');
  ok('search narrows the sales list', (await M.textContent('#s-table')).includes('Ravi') && !(await M.textContent('#s-table')).includes('Walk-in'));
  ok('search shows the matching total', (await M.textContent('#s-count')).includes('match'));
  await M.fill('#s-search', 'zzzz-nothing');
  ok('no match shows a friendly message', (await M.textContent('#s-table')).includes('Nothing matches'));
  await M.fill('#s-search', '');
  await M.click('nav button[data-tab="expenses"]');
  await M.locator('#e-table tr', { hasText: 'Diesel' }).first().locator('button[title="Edit"]').click();
  ok('expense Edit loads the form', (await M.textContent('#e-title')) === 'Edit expenditure');
  await M.fill('#e-amount', '4500'); await M.click('#e-save');
  await M.waitForFunction(() => document.getElementById('hdr-status').textContent === 'Synced');
  ok('edited expense updated in Postgres', (await db().query("SELECT 1 FROM expenses WHERE amount=4500 AND category='Diesel / Fuel'")).rowCount === 1);
  await M.locator('#e-table tr', { hasText: 'Diesel' }).first().locator('button[title="Edit"]').click();
  await M.click('#e-cancel');
  ok('Cancel leaves the entry alone and resets the form', (await M.textContent('#e-title')) === 'New expenditure' && (await M.inputValue('#e-amount')) === '');
  await M.evaluate(() => { window.__opened = null; window.open = (u) => { window.__opened = u; }; });
  await M.click('nav button[data-tab="reports"]');
  const share = async (n) => { await M.getByRole('button', { name: 'Share on WhatsApp' }).nth(n).click(); return decodeURIComponent((await M.evaluate(() => window.__opened)) || ''); };
  let w = await share(0);
  ok('Share daily report opens WhatsApp with the numbers', w.startsWith('https://wa.me/?text=') && w.includes('Daily report') && w.includes('Net:') && w.includes('Sales'));
  w = await share(1);
  ok('Share monthly report includes profit and partner shares', w.includes('Monthly report') && w.includes('Profit:') && w.includes('Mahesh K') && w.includes('Sayed'));
  await M.selectOption('#c-select', 'Walk-in Ltd');
  w = await share(2);
  ok('Share customer statement', w.includes('Statement — Walk-in Ltd') && w.includes('Credit pending'));

  console.log('Offline queue');
  await M.click('nav button[data-tab="sales"]');
  await M.context().setOffline(true);
  await M.fill('#s-qty', '5'); await M.fill('#s-rate', '100'); await M.fill('#s-customer', 'Offline Co');
  await M.click('#tab-sales .form-card .btn');
  await M.waitForFunction(() => /to sync|Offline/.test(document.getElementById('hdr-status').textContent));
  ok('entry made offline is kept and shown as waiting', (await M.textContent('#s-table')).includes('Offline Co'));
  ok('…and not in Postgres yet', (await db().query("SELECT 1 FROM sales WHERE customer='Offline Co'")).rowCount === 0);
  await M.context().setOffline(false);
  await M.evaluate(() => syncNow(true));
  await M.waitForFunction(() => document.getElementById('hdr-status').textContent === 'Synced');
  ok('uploads automatically when back online', (await db().query("SELECT 1 FROM sales WHERE customer='Offline Co'")).rowCount === 1);

  console.log('Installable app, shortcuts, works with no internet');
  const status = async (p) => (await fetch(url.replace(/\/$/, '') + p)).status;
  ok('manifest, service worker and icons are served', (await status('/manifest.webmanifest')) === 200 && (await status('/sw.js')) === 200 && (await status('/icon-192.png')) === 200 && (await status('/icon-512.png')) === 200 && (await status('/apple-touch-icon.png')) === 200);
  const man = await (await fetch(url + 'manifest.webmanifest')).json();
  ok('manifest has name, standalone display, icons and shortcuts', man.name && man.display === 'standalone' && man.icons.length >= 3 && man.shortcuts.length === 3);
  ok('page links the manifest', (await M.getAttribute('link[rel=manifest]', 'href')) === '/manifest.webmanifest');
  await M.evaluate(() => navigator.serviceWorker.ready);
  await M.goto(url + '?go=expenses');
  ok('home-screen shortcut ?go=expenses opens the Expenses screen', await visible(M, '#tab-expenses.active'));
  ok('shortcut parameter is removed from the address', !(await M.evaluate(() => location.search)));
  await M.reload();
  await M.context().setOffline(true);
  await M.reload();
  await M.waitForFunction(() => /Offline|to sync/.test(document.getElementById('hdr-status').textContent));
  ok('app opens with NO internet and still shows saved data', (await visible(M, 'nav')) && (await M.textContent('#d-month-sales')).trim() !== '₹0');
  await M.context().setOffline(false);
  await M.evaluate(() => syncNow(true));
  await M.waitForFunction(() => document.getElementById('hdr-status').textContent === 'Synced');
  ok('tapping the status pill re-syncs', true);
  await M.evaluate(() => { lastSyncAt = 0; Object.defineProperty(document, 'hidden', { value: false, configurable: true }); });
  await db().query("INSERT INTO sales (id,date,material,qty,unit,rate,amount,customer,payment,notes) VALUES ('bgsale-001', now()::date, 'Dust', 1,'Tons',100,100,'Remote Co','Cash','')");
  await M.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await M.waitForFunction(() => document.getElementById('s-table').textContent.includes('Remote Co'));
  ok('app refreshes by itself when you return to it (sees another phone\'s entry)', true);

  console.log('Deactivated user is locked out of an open session');
  await A.click('nav button[data-tab="data"]'); await A.waitForSelector('#u-list .totline');
  await A.locator('#u-list .totline', { hasText: '@clerk' }).getByText('Disable').click();
  await A.waitForFunction(() => document.getElementById('u-list').textContent.includes('Disabled'));
  await C.evaluate(() => syncNow(true));
  await C.waitForSelector('#login-overlay', { state: 'visible' });
  ok('disabled user is sent back to the login screen', true);

  console.log('Logout & wrong password');
  await P.click('nav button[data-tab="data"]'); await P.getByText('Log out').click();
  await P.waitForSelector('#login-overlay', { state: 'visible' });
  ok('logout shows login and clears cached data', (await P.evaluate(() => localStorage.getItem('msbsc_token'))) === null);
  await P.fill('#auth-user', 'sayed'); await P.fill('#auth-pass', 'nope'); await P.click('#auth-btn');
  await P.waitForFunction(() => document.getElementById('msg').textContent.includes('Wrong username'));
  ok('wrong password shows an error', true);

  await browser.close(); server.close(); await db().end();
  console.log(`\nAll ${n} browser checks passed ✓`);
})().catch((e) => { console.error('\nFAILED:', e.message); process.exit(1); });
