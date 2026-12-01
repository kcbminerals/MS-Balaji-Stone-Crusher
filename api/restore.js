// POST /api/restore { sales, expenses } (admin, manager)
// Replaces ALL data with the given lists. A safety snapshot is stored first.
// (Send empty lists to wipe everything — used by "Delete all data".)
const L = require('./_lib');

module.exports = L.route({
  async POST(req) {
    const u = await L.auth(req, ['admin', 'manager']);
    const b = L.body(req);
    if (!Array.isArray(b.sales) || !Array.isArray(b.expenses)) throw L.httpError(400, 'Invalid backup data');
    if (b.sales.length + b.expenses.length > 100000) throw L.httpError(400, 'Too many rows');
    const sales = b.sales.map(L.cleanSale), expenses = b.expenses.map(L.cleanExpense);
    const client = await L.db().connect();
    try {
      await client.query('BEGIN');
      await L.makeSnapshot('pre-restore', client);
      await client.query('DELETE FROM sales');
      await client.query('DELETE FROM expenses');
      for (const s of sales) await L.insertSale(client, s, u.id);
      for (const e of expenses) await L.insertExpense(client, e, u.id);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
    return { ok: true, sales: sales.length, expenses: expenses.length };
  },
});
