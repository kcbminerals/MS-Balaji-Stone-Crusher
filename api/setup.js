// GET  /api/setup  -> { needsSetup }   (true until the first admin exists)
// POST /api/setup  -> creates the FIRST admin account (refused once any user exists)
const L = require('./_lib');

module.exports = L.route({
  async GET() {
    const { rows } = await L.db().query('SELECT COUNT(*)::int AS n FROM users');
    return { ok: true, needsSetup: rows[0].n === 0 };
  },
  async POST(req) {
    const b = L.body(req);
    const name = L.str(b.name, 80), username = L.str(b.username, 30).toLowerCase(), password = String(b.password || '');
    if (!name) throw L.httpError(400, 'Enter your name');
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw L.httpError(400, 'Username: 3–30 letters/numbers (a-z, 0-9, . _ -)');
    if (password.length < 6) throw L.httpError(400, 'Password must be at least 6 characters');
    const client = await L.db().connect();
    try {
      await client.query('BEGIN');
      await client.query('LOCK TABLE users IN EXCLUSIVE MODE');
      const { rows: c } = await client.query('SELECT COUNT(*)::int AS n FROM users');
      if (c[0].n > 0) throw L.httpError(403, 'Setup is already done — please log in');
      const { rows } = await client.query(
        `INSERT INTO users (username,name,role,pass_hash) VALUES ($1,$2,'admin',$3) RETURNING id,username,name,role`,
        [username, name, L.hashPassword(password)]);
      await client.query('COMMIT');
      return { ok: true, token: L.signToken(rows[0]), user: rows[0] };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  },
});
