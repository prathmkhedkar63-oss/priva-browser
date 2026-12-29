/**
 * AES-256-GCM local vault encryption helper using WebCrypto SubtleCrypto.
 * Falls back cleanly if SubtleCrypto is unavailable in non-secure test contexts.
 */
const KEY_STORAGE_KEY = 'priva.vault.key.v1';

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function getOrCreateVaultKey(): Promise<CryptoKey | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  let rawB64 = localStorage.getItem(KEY_STORAGE_KEY);
  if (!rawB64) {
    const raw = crypto.getRandomValues(new Uint8Array(32));
    rawB64 = toBase64(raw);
    localStorage.setItem(KEY_STORAGE_KEY, rawB64);
  }
  const keyBytes = fromBase64(rawB64);
  return crypto.subtle.importKey('raw', keyBytes as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptVaultData<T>(items: T[]): Promise<string> {
  const json = JSON.stringify(items);
  const key = await getOrCreateVaultKey().catch(() => null);
  if (!key) return json;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(json);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded));
  return JSON.stringify({ v: 2, iv: toBase64(iv), data: toBase64(cipher) });
}

export async function decryptVaultData<T>(raw: string | null): Promise<T[]> {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed as T[];
    }
    if (parsed && typeof parsed === 'object' && (parsed as { v?: number }).v === 2) {
      const rec = parsed as { iv: string; data: string };
      const key = await getOrCreateVaultKey();
      if (!key) return [];
      const iv = fromBase64(rec.iv);
      const cipher = fromBase64(rec.data);
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, cipher as BufferSource);
      return JSON.parse(new TextDecoder().decode(plain)) as T[];
    }
    return [];
  } catch {
    return [];
  }
}
