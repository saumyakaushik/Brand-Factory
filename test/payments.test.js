import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { validStripeSignature } from '../server/payments.js';

test('webhooks require a recent authentic signature', () => {
  const raw = Buffer.from('{"type":"checkout.session.completed"}');
  const now = Date.now();
  const t = Math.floor(now / 1000);
  const signature = createHmac('sha256', 'secret').update(t + '.').update(raw).digest('hex');
  assert.equal(validStripeSignature(raw, 't=' + t + ',v1=' + signature, 'secret', now), true);
  assert.equal(validStripeSignature(raw, 't=' + t + ',v1=' + signature, 'wrong', now), false);
  assert.equal(validStripeSignature(raw, 't=' + t + ',v1=' + signature, 'secret', now + 600000), false);
});
