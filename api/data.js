// GET /api/data -> everything the caller is allowed to see
//   admin / manager / partner : all sales + expenses
//   entry                     : only their own entries from the last 3 days
const L = require('./_lib');

async function dailySnapshot() {
  const { rows } = await L.db().query(
    `SELECT 1 FROM backups WHERE kind='daily' AND created_at::date = now()::date LIMIT 1`);
  if (!rows.length) {
    const { rows: c } = await L.db().query(
      '(SELECT 1 FROM sales LIMIT 1) UNION ALL (SELECT 1 FROM expenses LIMIT 1)');
    if (c.length) await L.makeSnapshot('daily');
  }
}

module.exports = L.route({
  async GET(req) {
    const u = await L.auth(req);
    let data;
    if (u.role === 'entry') {
      const [s, e] = await Promise.all([
        L.db().query(`SELECT ${L.SALE_COLS} FROM sales WHERE created_by=$1 AND created_at > now() - interval '3 days' ORDER BY date, created_at`, [u.id]),
        L.db().query(`SELECT ${L.EXP_COLS} FROM expenses WHERE created_by=$1 AND created_at > now() - interval '3 days' ORDER BY date, created_at`, [u.id]),
      ]);
      data = { sales: s.rows, expenses: e.rows };
    } else {
      data = await L.readAll();
      dailySnapshot().catch((err) => console.error('daily snapshot failed', err));
    }
    return { ok: true, ...data, user: { id: u.id, username: u.username, name: u.name, role: u.role } };
  },
});
