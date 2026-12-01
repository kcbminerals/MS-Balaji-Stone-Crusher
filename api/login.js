// POST /api/login { username, password } -> { token, user }
const L = require('./_lib');

// Best-effort brute-force guard (per server instance): 8 wrong tries -> 15 min lock.
const fails = new Map();
const MAX = 8, LOCK_MS = 15 * 60 * 1000;

module.exports = L.route({
  async POST(req) {
    const b = L.body(req);
    const username = L.str(b.username, 30).toLowerCase();
    const password = String(b.password || '');
    const rec = fails.get(username);
    if (rec && rec.count >= MAX && Date.now() < rec.until) {
      throw L.httpError(429, 'Too many wrong attempts — try again in a few minutes');
    }
    const { rows } = await L.db().query(
      'SELECT id, username, name, role, active, pass_hash FROM users WHERE username=$1', [username]);
    const u = rows[0];
    // verify even when the user is missing so response time doesn't reveal usernames
    const ok = u ? L.verifyPassword(password, u.pass_hash) : (L.verifyPassword(password, 'scrypt$00$00'), false);
    if (!ok || !u.active) {
      const r = rec && Date.now() < rec.until ? rec : { count: 0, until: Date.now() + LOCK_MS };
      r.count++; r.until = Date.now() + LOCK_MS;
      fails.set(username, r);
      throw L.httpError(401, 'Wrong username or password');
    }
    fails.delete(username);
    const user = { id: u.id, username: u.username, name: u.name, role: u.role };
    return { ok: true, token: L.signToken(user), user };
  },
});
