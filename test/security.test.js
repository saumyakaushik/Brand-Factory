import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, createSession, sessionUser, endSession } from '../server/security.js';
import { openDatabase } from '../server/database.js';

test('password hashes verify without storing plaintext', () => {
  const hash = hashPassword('a long password');
  assert.notEqual(hash, 'a long password');
  assert.equal(verifyPassword('a long password', hash), true);
  assert.equal(verifyPassword('another password', hash), false);
});
test('sessions can be revoked', async () => {
  const db = openDatabase(':memory:');
  try {
    const id = Number(db.prepare("INSERT INTO users (email,name,password) VALUES ('a@example.com','A','unused')").run().lastInsertRowid);
    const token = await createSession(db, id);
    const req = { headers: { cookie: 'bf_session=' + token } };
    assert.equal((await sessionUser(db, req)).id, id);
    await endSession(db, req);
    assert.equal(await sessionUser(db, req), null);
  } finally { db.close(); }
});
