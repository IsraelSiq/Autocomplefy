import { decryptProfile, encryptProfile, type EncryptedEnvelope } from "./crypto";
import { normalizeProfile, type UserProfile } from "./profile";

const STORAGE_KEY = "autocomplefy.encrypted-profile";

export interface KeyValueStorage {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
}

export class ChromeLocalStorage implements KeyValueStorage {
  async get(key: string): Promise<unknown> {
    const result = await chrome.storage.local.get(key);
    return result[key];
  }

  async set(key: string, value: unknown): Promise<void> {
    await chrome.storage.local.set({ [key]: value });
  }

  async remove(key: string): Promise<void> {
    await chrome.storage.local.remove(key);
  }
}

function isEnvelope(value: unknown): value is EncryptedEnvelope {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<EncryptedEnvelope>;
  return candidate.version === 1
    && candidate.kdf === "PBKDF2-SHA-256"
    && typeof candidate.iterations === "number"
    && typeof candidate.salt === "string"
    && typeof candidate.iv === "string"
    && typeof candidate.ciphertext === "string";
}

export class ProfileVault {
  constructor(private readonly storage: KeyValueStorage) {}

  async isConfigured(): Promise<boolean> {
    return isEnvelope(await this.storage.get(STORAGE_KEY));
  }

  async save(profile: UserProfile, passphrase: string): Promise<void> {
    const envelope = await encryptProfile(JSON.stringify(normalizeProfile(profile)), passphrase);
    await this.storage.set(STORAGE_KEY, envelope);
  }

  async unlock(passphrase: string): Promise<UserProfile | null> {
    const stored = await this.storage.get(STORAGE_KEY);
    if (stored === undefined || stored === null) return null;
    if (!isEnvelope(stored)) throw new Error("Dados do cofre inválidos.");

    const plaintext = await decryptProfile(stored, passphrase);
    const parsed: unknown = JSON.parse(plaintext);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("O conteúdo do cofre não contém um perfil válido.");
    }
    return normalizeProfile(parsed as Record<string, unknown>);
  }

  async clear(): Promise<void> {
    await this.storage.remove(STORAGE_KEY);
  }
}

export const profileVault = new ProfileVault(new ChromeLocalStorage());
