import assert from 'node:assert/strict';
import test from 'node:test';
import { createSessionToken, verifySessionToken } from './auth';

test('admin sessions require a stable secret and verify across calls', () => {
  const originalSecret = process.env.ADMIN_SESSION_SECRET;

  try {
    delete process.env.ADMIN_SESSION_SECRET;
    assert.throws(() => createSessionToken('admin@example.com'), /ADMIN_SESSION_SECRET/);
    assert.equal(verifySessionToken('payload.signature'), null);

    process.env.ADMIN_SESSION_SECRET = 'test-session-secret';
    const token = createSessionToken('admin@example.com');
    assert.equal(verifySessionToken(token)?.email, 'admin@example.com');

    process.env.ADMIN_SESSION_SECRET = 'rotated-test-session-secret';
    assert.equal(verifySessionToken(token), null);
  } finally {
    if (originalSecret === undefined) {
      delete process.env.ADMIN_SESSION_SECRET;
    } else {
      process.env.ADMIN_SESSION_SECRET = originalSecret;
    }
  }
});
