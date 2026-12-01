// POST /api/password { oldPassword, newPassword } — any logged-in user changes their own password
const L = require('./_lib');

module.exports = L.route({
  async POST(req) {
    const me = await L.auth(req);
    const b = L.body(req);
    const { rows } = await L.db().query('SELECT pass_hash FROM users WHERE id=$1', [me.id]);
    if (!L.verifyPassword(String(b.oldPassword || ''), rows[0].pass_hash)) throw L.httpError(400, 'Current password is wrong');
    if (String(b.newPassword || '').length < 6) throw L.httpError(400, 'New password must be at least 6 characters');
    await L.db().query('UPDATE users SET pass_hash=$2 WHERE id=$1', [me.id, L.hashPassword(String(b.newPassword))]);
    return { ok: true };
  },
});
