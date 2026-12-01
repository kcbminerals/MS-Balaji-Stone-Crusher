// admin + manager
//   GET  /api/backup        list of stored snapshots
//   GET  /api/backup?id=N   one snapshot (the full data) for download
//   POST /api/backup        take a snapshot now
const L = require('./_lib');

module.exports = L.route({
  async GET(req) {
    await L.auth(req, ['admin', 'manager']);
    if (req.query.id) {
      const { rows } = await L.db().query('SELECT snapshot FROM backups WHERE id=$1', [Number(req.query.id)]);
      if (!rows[0]) throw L.httpError(404, 'Backup not found');
      return { ok: true, snapshot: rows[0].snapshot };
    }
    const { rows } = await L.db().query(
      `SELECT id, kind, to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI') AS created, sales_count, exp_count
       FROM backups ORDER BY id DESC LIMIT 30`);
    return { ok: true, backups: rows };
  },
  async POST(req) {
    await L.auth(req, ['admin', 'manager']);
    const counts = await L.makeSnapshot('manual');
    return { ok: true, ...counts };
  },
});
