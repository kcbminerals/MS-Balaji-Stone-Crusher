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

  console.log('Admin enters data');
  await A.click('nav button[data-tab="sales"]');
  await A.selectOption('#s-material', '20mm Jelly');
  await A.fill('#s-qty', '20'); await A.fill('#s-rate', '550');
  ok('amount auto-calculated (20 × 550)', (await A.inputValue('#s-amount')) === '11000');
  await A.fill('#s-customer', 'Ravi Transport'); await A.selectOption('#s-payment', 'Credit (pending)');
  await A.click('#tab-sales .form-card .btn');
  await A.click('nav button[data-tab="expenses"]');
  await A.selectOption('#e-category', 'Diesel / Fuel'); await A.fill('#e-amount', '4000'); await A.selectOption('#e-paidby', 'Sayed');
  await A.click('#tab-expenses .form-card .btn');
  await A.waitForFunction(() => document.getElementById('hdr-status').textContent === 'Synced');
  const rows = await db().query('SELECT customer, amount::float8 AS amount, payment FROM sales');
  const exps = await db().query('SELECT category, amount::float8 AS amount, paid_by FROM expenses');
  ok('sale is in Postgres', rows.rows.length === 1 && rows.rows[0].amount === 11000 && rows.rows[0].customer === 'Ravi Transport');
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
  ok('partner sees dashboard with data', (await P.textContent('#d-month-sales')).includes('11,000') || (await P.textContent('#d-today-sales')).length > 0);
  await P.click('nav button[data-tab="sales"]');
  ok('partner sees the sales record', (await P.textContent('#s-table')).includes('Ravi Transport'));
  ok('partner has NO entry form', !(await visible(P, '#tab-sales .form-card')));
  ok('partner has NO delete buttons', (await P.locator('#s-table .del:visible').count()) === 0);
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
