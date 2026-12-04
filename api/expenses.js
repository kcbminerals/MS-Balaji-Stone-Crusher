// POST /api/expenses (admin, manager, entry) · PATCH full edit (admin, manager) · DELETE ?id= (admin, manager)
const L = require('./_lib');

module.exports = L.route({
  async POST(req) {
    const u = await L.auth(req, ['admin', 'manager', 'entry']);
    const e = L.cleanExpense(L.body(req));
    await L.insertExpense(L.db(), e, u.id);
    return { ok: true, id: e.id };
  },
  async PATCH(req) {
    await L.auth(req, ['admin', 'manager']);
    const e = L.cleanExpense(L.body(req));
    const r = await L.db().query(
      `UPDATE expenses SET date=$2, category=$3, amount=$4, paid_by=$5, notes=$6 WHERE id=$1`,
      [e.id, e.date, e.category, e.amount, e.paidBy, e.notes]);
    if (!r.rowCount) throw L.httpError(404, 'That entry no longer exists');
    return { ok: true };
  },
  async DELETE(req) {
    await L.auth(req, ['admin', 'manager']);
    await L.db().query('DELETE FROM expenses WHERE id=$1', [L.str(req.query.id, 40)]);
    return { ok: true };
  },
});
