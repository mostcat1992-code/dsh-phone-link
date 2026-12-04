import {
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  createPublicKey,
  createHash,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
} from 'node:crypto'

const X25519_SPKI_PREFIX = Buffer.from('302a300506032b656e032100', 'hex')
const CONTEXT = 'dsh-phone-link/v1'

export function b64u(buf) {
  return Buffer.from(buf).toString('base64url')
}

export function unb64u(str) {
  return Buffer.from(str, 'base64url')
}

export function sha256(buf) {
  return createHash('sha256').update(buf).digest()
}

export function fingerprint(publicKeyB64u) {
  return sha256(unb64u(publicKeyB64u)).toString('hex')
}

export function generateIdentity() {
  const { publicKey, privateKey } = generateKeyPairSync('x25519')
  const raw = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)
  return {
    publicKey: b64u(raw),
    privateKeyPem: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
  }
}

function publicKeyFromRaw(rawB64u) {
  const raw = unb64u(rawB64u)
  if (raw.length !== 32) throw new Error('identityKey must be 32 bytes')
  return createPublicKey({
    key: Buffer.concat([X25519_SPKI_PREFIX, raw]),
    format: 'der',
    type: 'spki',
  })
}

export function deriveSessionKey(privateKeyPem, peerPublicKeyB64u, connectionId) {
  const privateKey = createPrivateKey(privateKeyPem)
  const publicKey = publicKeyFromRaw(peerPublicKeyB64u)
  const shared = diffieHellman({ privateKey, publicKey })
  const salt = Buffer.from(connectionId, 'utf8')
  const info = Buffer.from(CONTEXT, 'utf8')
  return Buffer.from(hkdfSync('sha256', shared, salt, info, 32))
}

export function encrypt(key, counter, plaintext, aad = '') {
  const iv = randomBytes(12)
  const tag = Buffer.alloc(16)
  const cipher = createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
  const fullAad = Buffer.from(`${aad}:${counter}`, 'utf8')
  cipher.setAAD(fullAad)
  const body = Buffer.concat([cipher.update(Buffer.from(plaintext, 'utf8')), cipher.final()])
  cipher.getAuthTag().copy(tag)
  return b64u(Buffer.concat([iv, tag, body]))
}

export function decrypt(key, counter, sealed, aad = '') {
  const packed = unb64u(sealed)
  if (packed.length < 28) throw new Error('ciphertext too short')
  const iv = packed.subarray(0, 12)
  const tag = packed.subarray(12, 28)
  const body = packed.subarray(28)
  const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
  const fullAad = Buffer.from(`${aad}:${counter}`, 'utf8')
  decipher.setAAD(fullAad)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8')
}
