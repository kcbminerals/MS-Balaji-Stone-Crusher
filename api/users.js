// Admin only — create and manage logins.
//   GET    /api/users                      list
//   POST   /api/users {name,username,password,role}
//   PATCH  /api/users {id, password?, role?, active?}
//   DELETE /api/users?id=
const L = require('./_lib');
const ROLES = ['admin', 'manager', 'partner', 'entry'];

async function otherActiveAdmins(exceptId) {
  const { rows } = await L.db().query(
    `SELECT COUNT(*)::int AS n FROM users WHERE role='admin' AND active AND id<>$1`, [exceptId]);
  return rows[0].n;
}

module.exports = L.route({
  async GET(req) {
    await L.auth(req, ['admin']);
    const { rows } = await L.db().query(
      `SELECT id, username, name, role, active, to_char(created_at,'YYYY-MM-DD') AS created FROM users ORDER BY id`);
    return { ok: true, users: rows };
  },
  async POST(req) {
    await L.auth(req, ['admin']);
    const b = L.body(req);
    const name = L.str(b.name, 80), username = L.str(b.username, 30).toLowerCase(), role = L.str(b.role, 20);
    const password = String(b.password || '');
    if (!name) throw L.httpError(400, 'Enter the person\'s name');
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw L.httpError(400, 'Username: 3–30 letters/numbers (a-z, 0-9, . _ -)');
    if (!ROLES.includes(role)) throw L.httpError(400, 'Pick a role');
    if (password.length < 6) throw L.httpError(400, 'Password must be at least 6 characters');
    try {
      const { rows } = await L.db().query(
        `INSERT INTO users (username,name,role,pass_hash) VALUES ($1,$2,$3,$4) RETURNING id,username,name,role,active`,
        [username, name, role, L.hashPassword(password)]);
      return { ok: true, user: rows[0] };
    } catch (e) {
      if (e.code === '23505') throw L.httpError(409, 'That username is already taken');
      throw e;
    }
  },
  async PATCH(req) {
    const me = await L.auth(req, ['admin']);
    const b = L.body(req);
    const id = Number(b.id);
    const { rows } = await L.db().query('SELECT id, role, active FROM users WHERE id=$1', [id]);
    const t = rows[0];
    if (!t) throw L.httpError(404, 'User not found');
    const sets = [], vals = [id];
    const add = (col, v) => { vals.push(v); sets.push(`${col}=$${vals.length}`); };
    if (b.password !== undefined) {
      if (String(b.password).length < 6) throw L.httpError(400, 'Password must be at least 6 characters');
      add('pass_hash', L.hashPassword(String(b.password)));
    }
    if (b.role !== undefined) {
      if (!ROLES.includes(b.role)) throw L.httpError(400, 'Bad role');
      if (t.role === 'admin' && b.role !== 'admin' && (await otherActiveAdmins(id)) === 0) {
        throw L.httpError(400, 'There must always be at least one active admin');
      }
      add('role', b.role);
    }
    if (b.active !== undefined) {
      if (!b.active && t.role === 'admin' && (id === me.id || (await otherActiveAdmins(id)) === 0)) {
        throw L.httpError(400, 'There must always be at least one active admin');
      }
      add('active', !!b.active);
    }
    if (!sets.length) throw L.httpError(400, 'Nothing to change');
    await L.db().query(`UPDATE users SET ${sets.join(', ')} WHERE id=$1`, vals);
    return { ok: true };
  },
  async DELETE(req) {
    const me = await L.auth(req, ['admin']);
    const id = Number(req.query.id);
    if (id === me.id) throw L.httpError(400, 'You cannot remove your own login');
    const { rows } = await L.db().query('SELECT role FROM users WHERE id=$1', [id]);
    if (!rows[0]) throw L.httpError(404, 'User not found');
    if (rows[0].role === 'admin' && (await otherActiveAdmins(id)) === 0) {
      throw L.httpError(400, 'There must always be at least one active admin');
    }
    await L.db().query('DELETE FROM users WHERE id=$1', [id]);
    return { ok: true };
  },
});
