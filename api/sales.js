// POST /api/sales (admin, manager, entry) · PATCH (admin, manager) · DELETE ?id= (admin, manager)
const L = require('./_lib');

module.exports = L.route({
  async POST(req) {
    const u = await L.auth(req, ['admin', 'manager', 'entry']);
    const s = L.cleanSale(L.body(req));
    await L.insertSale(L.db(), s, u.id);
    return { ok: true, id: s.id };
  },
  async PATCH(req) {
    await L.auth(req, ['admin', 'manager']);
    const b = L.body(req);
    if (b.date !== undefined) {               // full edit of an entry
      const s = L.cleanSale(b);
      const r = await L.db().query(
        `UPDATE sales SET date=$2, material=$3, qty=$4, unit=$5, rate=$6, amount=$7, customer=$8, payment=$9, notes=$10 WHERE id=$1`,
        [s.id, s.date, s.material, s.qty, s.unit, s.rate, s.amount, s.customer, s.payment, s.notes]);
      if (!r.rowCount) throw L.httpError(404, 'That entry no longer exists');
      return { ok: true };
    }
    await L.db().query('UPDATE sales SET payment=$2 WHERE id=$1', [L.str(b.id, 40), L.str(b.payment, 40)]);
    return { ok: true };
  },
  async DELETE(req) {
    await L.auth(req, ['admin', 'manager']);
    await L.db().query('DELETE FROM sales WHERE id=$1', [L.str(req.query.id, 40)]);
    return { ok: true };
  },
});
