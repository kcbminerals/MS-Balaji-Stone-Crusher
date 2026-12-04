// End-to-end API test against a REAL Postgres. Run:
//   DATABASE_URL=postgres://msb:msb@127.0.0.1:5432/msbtest AUTH_SECRET=test-secret-test-secret node test/api.test.js
const assert = require('assert');
const { createServer } = require('../dev-server');
const { db } = require('../api/_lib');

let base, passed = 0;
async function call(method, path, token, body) {
  const r = await fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, ...(await r.json()) };
}
function ok(name, cond, extra) { assert.ok(cond, name + (extra ? ' :: ' + JSON.stringify(extra) : '')); passed++; console.log('  ✓', name); }

(async () => {
  const pool = db();
  await pool.query('DROP TABLE IF EXISTS backups, sales, expenses, users CASCADE');
  const server = createServer().listen(0);
  base = 'http://127.0.0.1:' + server.address().port;

  console.log('Setup & login');
  let r = await call('GET', '/api/setup');
  ok('fresh database needs setup', r.needsSetup === true);
  r = await call('POST', '/api/setup', null, { name: 'Owner', username: 'Admin', password: 'admin123' });
  ok('first admin created', r.ok && r.user.role === 'admin' && r.user.username === 'admin', r);
  const admin = r.token;
  r = await call('POST', '/api/setup', null, { name: 'X', username: 'evil', password: 'password1' });
  ok('setup refused once an admin exists', r.status === 403);
  r = await call('POST', '/api/login', null, { username: 'admin', password: 'wrong' });
  ok('wrong password rejected', r.status === 401);
  r = await call('POST', '/api/login', null, { username: 'ADMIN', password: 'admin123' });
  ok('login works (case-insensitive username)', r.ok && !!r.token);
  r = await call('GET', '/api/data');
  ok('data without token → 401', r.status === 401);
  r = await call('GET', '/api/data', 'garbage.token');
  ok('forged token → 401', r.status === 401);

  console.log('Admin creates users');
  const mk = async (name, username, role) => (await call('POST', '/api/users', admin, { name, username, role, password: 'pass1234' }));
  ok('create manager', (await mk('Mgr', 'mgr', 'manager')).ok);
  ok('create partner', (await mk('Sayed', 'sayed', 'partner')).ok);
  ok('create entry user', (await mk('Clerk', 'clerk', 'entry')).ok);
  ok('duplicate username → 409', (await mk('Dup', 'mgr', 'entry')).status === 409);
  const tok = async (u) => (await call('POST', '/api/login', null, { username: u, password: 'pass1234' })).token;
  const [mgr, partner, clerk] = [await tok('mgr'), await tok('sayed'), await tok('clerk')];
  ok('all three can log in', mgr && partner && clerk);
  ok('manager cannot manage users', (await call('GET', '/api/users', mgr)).status === 403);
  ok('partner cannot manage users', (await call('GET', '/api/users', partner)).status === 403);

  console.log('Writing data per role');
  const sale = (id, extra) => ({ id, date: '2026-07-20', material: 'M-Sand', qty: 20, unit: 'Tons', rate: 550, amount: 11000, customer: 'Ravi Transport', payment: 'Credit (pending)', notes: '', ...extra });
  const exp = (id) => ({ id, date: '2026-07-20', category: 'Diesel / Fuel', amount: 5000, paidBy: 'Mahesh K', notes: 'x' });
  ok('manager adds sale', (await call('POST', '/api/sales', mgr, sale('sale-0001'))).ok);
  ok('manager adds expense', (await call('POST', '/api/expenses', mgr, exp('exp-0001'))).ok);
  ok('entry user adds sale', (await call('POST', '/api/sales', clerk, sale('sale-0002', { customer: 'Walk-in', payment: 'Cash' }))).ok);
  ok('entry user adds expense', (await call('POST', '/api/expenses', clerk, exp('exp-0002'))).ok);
  ok('partner cannot add sale', (await call('POST', '/api/sales', partner, sale('sale-0003'))).status === 403);
  ok('partner cannot add expense', (await call('POST', '/api/expenses', partner, exp('exp-0003'))).status === 403);
  r = await call('POST', '/api/sales', mgr, sale('sale-0001'));
  ok('retrying same id is harmless (idempotent)', r.ok);
  ok('amount must be positive', (await call('POST', '/api/sales', mgr, sale('sale-0009', { amount: 0 }))).status === 400);
  ok('bad date rejected', (await call('POST', '/api/sales', mgr, sale('sale-0008', { date: 'nope' }))).status === 400);

  console.log('Reading data per role');
  r = await call('GET', '/api/data', mgr);
  ok('manager sees all (2 sales, 2 expenses)', r.sales.length === 2 && r.expenses.length === 2, [r.sales.length, r.expenses.length]);
  ok('numbers/dates come back typed', r.sales[0].amount === 11000 && r.sales[0].date === '2026-07-20' && typeof r.sales[0].qty === 'number');
  ok('expense paidBy mapped', r.expenses[0].paidBy === 'Mahesh K');
  r = await call('GET', '/api/data', partner);
  ok('partner sees everything', r.sales.length === 2 && r.expenses.length === 2);
  r = await call('GET', '/api/data', clerk);
  ok('entry user sees ONLY own entries', r.sales.length === 1 && r.sales[0].id === 'sale-0002' && r.expenses.length === 1, r);

  console.log('Edit / delete permissions');
  ok('partner cannot delete', (await call('DELETE', '/api/sales?id=sale-0001', partner)).status === 403);
  ok('entry cannot delete', (await call('DELETE', '/api/sales?id=sale-0002', clerk)).status === 403);
  ok('entry cannot mark paid', (await call('PATCH', '/api/sales', clerk, { id: 'sale-0001', payment: 'Paid (cleared)' })).status === 403);
  ok('manager marks credit as paid', (await call('PATCH', '/api/sales', mgr, { id: 'sale-0001', payment: 'Paid (cleared)' })).ok);
  r = await call('GET', '/api/data', mgr);
  ok('payment updated in Postgres', r.sales.find((s) => s.id === 'sale-0001').payment === 'Paid (cleared)');
  ok('manager edits a sale (full update)', (await call('PATCH', '/api/sales', mgr, sale('sale-0001', { qty: 25, amount: 13750, customer: 'Ravi Transport Ltd', payment: 'Paid (cleared)' }))).ok);
  r = await call('GET', '/api/data', mgr);
  ok('edited sale stored in Postgres', r.sales.find((x) => x.id === 'sale-0001').amount === 13750 && r.sales.find((x) => x.id === 'sale-0001').customer === 'Ravi Transport Ltd');
  ok('manager edits an expense', (await call('PATCH', '/api/expenses', mgr, { ...exp('exp-0001'), amount: 5500, paidBy: 'Sayed' })).ok);
  r = await call('GET', '/api/data', mgr);
  ok('edited expense stored', r.expenses.find((x) => x.id === 'exp-0001').amount === 5500 && r.expenses.find((x) => x.id === 'exp-0001').paidBy === 'Sayed');
  ok('editing a missing entry → 404', (await call('PATCH', '/api/sales', mgr, sale('sale-nope1'))).status === 404);
  ok('entry user cannot edit a sale', (await call('PATCH', '/api/sales', clerk, sale('sale-0001'))).status === 403);
  ok('partner cannot edit an expense', (await call('PATCH', '/api/expenses', partner, exp('exp-0001'))).status === 403);
  ok('manager deletes expense', (await call('DELETE', '/api/expenses?id=exp-0002', mgr)).ok);

  console.log('Backups & restore');
  ok('partner cannot see backups', (await call('GET', '/api/backup', partner)).status === 403);
  r = await call('POST', '/api/backup', mgr);
  ok('manager takes backup', r.ok && r.sales === 2, r);
  r = await call('GET', '/api/backup', mgr);
  ok('backup list shows snapshots (daily + manual)', r.backups.length >= 2, r);
  const snap = await call('GET', '/api/backup?id=' + r.backups[0].id, mgr);
  ok('snapshot downloadable', Array.isArray(snap.snapshot.sales));
  r = await call('POST', '/api/restore', partner, { sales: [], expenses: [] });
  ok('partner cannot restore', r.status === 403);
  r = await call('POST', '/api/restore', mgr, { sales: [sale('sale-1111'), sale('sale-2222')], expenses: [] });
  ok('manager restores replacement data', r.ok && r.sales === 2, r);
  r = await call('GET', '/api/data', mgr);
  ok('data replaced', r.sales.map((s) => s.id).sort().join() === 'sale-1111,sale-2222' && r.expenses.length === 0);
  r = await call('POST', '/api/restore', mgr, { sales: [{ id: 'sale-bad1', date: 'x', amount: 5 }], expenses: [] });
  ok('invalid restore rejected and rolled back', r.status === 400 && (await call('GET', '/api/data', mgr)).sales.length === 2);
  const pre = await pool.query("SELECT 1 FROM backups WHERE kind='pre-restore'");
  ok('safety snapshot taken before restore', pre.rowCount >= 1);

  console.log('User management safeguards');
  r = await call('GET', '/api/users', admin);
  const id = (u) => r.users.find((x) => x.username === u).id;
  ok('admin lists users', r.users.length === 4);
  ok('admin resets a password', (await call('PATCH', '/api/users', admin, { id: id('sayed'), password: 'newpass99' })).ok);
  ok('old password stops working', (await call('POST', '/api/login', null, { username: 'sayed', password: 'pass1234' })).status === 401);
  ok('new password works', (await call('POST', '/api/login', null, { username: 'sayed', password: 'newpass99' })).ok);
  ok('admin deactivates a user', (await call('PATCH', '/api/users', admin, { id: id('clerk'), active: false })).ok);
  ok('deactivated user cannot log in', (await call('POST', '/api/login', null, { username: 'clerk', password: 'pass1234' })).status === 401);
  ok('…and their existing session dies at once', (await call('GET', '/api/data', clerk)).status === 401);
  ok('cannot delete yourself', (await call('DELETE', '/api/users?id=' + id('admin'), admin)).status === 400);
  ok('cannot demote the last admin', (await call('PATCH', '/api/users', admin, { id: id('admin'), role: 'manager' })).status === 400);
  ok('admin removes a user', (await call('DELETE', '/api/users?id=' + id('clerk'), admin)).ok);
  r = await call('POST', '/api/password', mgr, { oldPassword: 'pass1234', newPassword: 'mynew555' });
  ok('user changes own password', r.ok);
  ok('wrong current password refused', (await call('POST', '/api/password', mgr, { oldPassword: 'zzz', newPassword: 'another1' })).status === 400);

  console.log('Brute-force guard');
  for (let i = 0; i < 8; i++) await call('POST', '/api/login', null, { username: 'mgr', password: 'bad' + i });
  ok('account locks after repeated wrong passwords', (await call('POST', '/api/login', null, { username: 'mgr', password: 'mynew555' })).status === 429);

  server.close(); await pool.end();
  console.log(`\nAll ${passed} checks passed ✓`);
})().catch((e) => { console.error('\nFAILED:', e.message); process.exit(1); });
