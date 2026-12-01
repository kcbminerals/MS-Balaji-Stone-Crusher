// POST /api/expenses (admin, manager, entry) · DELETE ?id= (admin, manager)
const L = require('./_lib');

module.exports = L.route({
  async POST(req) {
    const u = await L.auth(req, ['admin', 'manager', 'entry']);
    const e = L.cleanExpense(L.body(req));
    await L.insertExpense(L.db(), e, u.id);
    return { ok: true, id: e.id };
  },
  async DELETE(req) {
    await L.auth(req, ['admin', 'manager']);
    await L.db().query('DELETE FROM expenses WHERE id=$1', [L.str(req.query.id, 40)]);
    return { ok: true };
  },
});
