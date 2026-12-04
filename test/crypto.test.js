import test from 'node:test'
import assert from 'node:assert/strict'
import { decrypt, deriveSessionKey, encrypt, fingerprint, generateIdentity } from '../lib/crypto.js'

test('identity keys are X25519 base64url and have stable fingerprints', () => {
  const a = generateIdentity()
  const b = generateIdentity()
  assert.equal(a.publicKey.length, 43)
  assert.match(a.publicKey, /^[A-Za-z0-9_-]+$/)
  assert.notEqual(a.publicKey, b.publicKey)
  assert.equal(fingerprint(a.publicKey), fingerprint(a.publicKey))
  assert.notEqual(fingerprint(a.publicKey), fingerprint(b.publicKey))
})

test('both sides derive the same session key', () => {
  const a = generateIdentity()
  const b = generateIdentity()
  const keyA = deriveSessionKey(a.privateKeyPem, b.publicKey, 'conn-1')
  const keyB = deriveSessionKey(b.privateKeyPem, a.publicKey, 'conn-1')
  assert.deepEqual(keyA, keyB)
  assert.equal(keyA.length, 32)
})

test('envelope encryption round-trips and binds counter and connection', () => {
  const key = Buffer.alloc(32, 7)
  const sealed = encrypt(key, 1, '{"type":"prompt"}', 'conn-1')
  assert.equal(decrypt(key, 1, sealed, 'conn-1'), '{"type":"prompt"}')
  assert.throws(() => decrypt(key, 2, sealed, 'conn-1'))
  assert.throws(() => decrypt(key, 1, sealed, 'conn-2'))
})

test('each encryption uses a fresh IV', () => {
  const key = Buffer.alloc(32, 3)
  assert.notEqual(encrypt(key, 1, 'hello', 'c'), encrypt(key, 1, 'hello', 'c'))
})
