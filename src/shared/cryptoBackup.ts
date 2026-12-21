const MAGIC = new Uint8Array([0x50, 0x52, 0x49, 0x56, 0x41, 0x31]); // PRIVA1

async function deriveAesKey(passphrase: string, salt: Uint8Array, usage: KeyUsage[]): Promise<CryptoKey> {
  const enc = new TextEncoder().encode(passphrase);
  const baseKey = await crypto.subtle.importKey('raw', enc, 'PBKDF2', false, ['deriveKey']);
  const saltCopy = new Uint8Array(salt.byteLength);
  saltCopy.set(salt);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltCopy, iterations: 120_000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage
  );
}

export async function encryptPrivaPayload(plainBytes: Uint8Array, passphrase: string): Promise<Uint8Array> {
  if (!passphrase) throw new Error('Passphrase is required.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, ['encrypt']);
  const copy = new Uint8Array(plainBytes.byteLength);
  copy.set(plainBytes);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, copy));
  const out = new Uint8Array(MAGIC.length + salt.length + iv.length + cipher.length);
  out.set(MAGIC, 0);
  out.set(salt, MAGIC.length);
  out.set(iv, MAGIC.length + salt.length);
  out.set(cipher, MAGIC.length + salt.length + iv.length);
  return out;
}

export async function decryptPrivaPayload(packed: Uint8Array, passphrase: string): Promise<Uint8Array> {
  if (!passphrase) throw new Error('Passphrase is required.');
  const headerLen = MAGIC.length + 16 + 12;
  if (packed.length <= headerLen) {
    throw new Error('Invalid PRIVA encrypted file.');
  }
  for (let i = 0; i < MAGIC.length; i++) {
    if (packed[i] !== MAGIC[i]) {
      throw new Error('File is not a PRIVA encrypted container.');
    }
  }
  const salt = packed.slice(MAGIC.length, MAGIC.length + 16);
  const iv = packed.slice(MAGIC.length + 16, headerLen);
  const cipher = packed.slice(headerLen);
  const key = await deriveAesKey(passphrase, salt, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
  return new Uint8Array(plain);
}
