const PBKDF2_ITERATIONS = 310_000;
const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const KEY_LENGTH = 256;
const ENVELOPE_VERSION = 1;

export interface EncryptedEnvelope {
  version: number;
  kdf: "PBKDF2-SHA-256";
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

function asBufferSource(bytes: Uint8Array): BufferSource {
  // Web Crypto accepts ArrayBuffer-backed views. Copy to avoid SharedArrayBuffer typing ambiguity.
  return Uint8Array.from(bytes).buffer;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    asBufferSource(new TextEncoder().encode(passphrase)),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: asBufferSource(salt), iterations },
    material,
    { name: "AES-GCM", length: KEY_LENGTH },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptProfile(plaintext: string, passphrase: string): Promise<EncryptedEnvelope> {
  if (passphrase.length < 12) {
    throw new Error("A senha deve ter pelo menos 12 caracteres.");
  }

  const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const key = await deriveKey(passphrase, salt, PBKDF2_ITERATIONS);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: asBufferSource(iv) },
    key,
    asBufferSource(new TextEncoder().encode(plaintext))
  );

  return {
    version: ENVELOPE_VERSION,
    kdf: "PBKDF2-SHA-256",
    iterations: PBKDF2_ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext))
  };
}

export async function decryptProfile(envelope: EncryptedEnvelope, passphrase: string): Promise<string> {
  if (envelope.version !== ENVELOPE_VERSION || envelope.kdf !== "PBKDF2-SHA-256") {
    throw new Error("Formato de cofre incompatível ou não suportado.");
  }
  if (!Number.isInteger(envelope.iterations) || envelope.iterations < 100_000 || envelope.iterations > 2_000_000) {
    throw new Error("Parâmetros de derivação inválidos.");
  }

  const salt = fromBase64(envelope.salt);
  const iv = fromBase64(envelope.iv);
  if (salt.length !== SALT_LENGTH || iv.length !== IV_LENGTH) {
    throw new Error("Cofre criptografado inválido.");
  }

  const key = await deriveKey(passphrase, salt, envelope.iterations);
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: asBufferSource(iv) },
      key,
      asBufferSource(fromBase64(envelope.ciphertext))
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new Error("Não foi possível desbloquear o cofre. Verifique sua senha.");
  }
}
