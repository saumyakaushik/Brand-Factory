import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}
export function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const expected = Buffer.from(hash, 'hex');
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
const digest = token => createHash('sha256').update(token).digest('hex');
export async function createSession(db, userId) {
  const token = randomBytes(32).toString('hex');
  await db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(token), userId, Date.now() + 7 * 86400000);
  return token;
}
export async function sessionUser(db, req) {
  const token = /(?:^|;\s*)bf_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
  if (!token) return null;
  return (await db.prepare('SELECT u.id, u.name, u.email, u.role FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>?').get(digest(token), Date.now())) || null;
}
export async function endSession(db, req) {
  const token = /(?:^|;\s*)bf_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
  if (token) await db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token));
}
export function sessionCookie(token, secure = false) {
  return 'bf_session=' + token + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + (token ? 604800 : 0) + (secure ? '; Secure' : '');
}
