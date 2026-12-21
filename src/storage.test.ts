// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createEmptyProfile } from "./profile";
import { ProfileVault, type KeyValueStorage } from "./storage";

class MemoryStorage implements KeyValueStorage {
  private values = new Map<string, unknown>();
  async get(key: string): Promise<unknown> { return this.values.get(key); }
  async set(key: string, value: unknown): Promise<void> { this.values.set(key, value); }
  async remove(key: string): Promise<void> { this.values.delete(key); }
  snapshot(): unknown { return [...this.values.values()][0]; }
}

describe("profile vault", () => {
  it("stores an encrypted profile and restores it after unlocking", async () => {
    const storage = new MemoryStorage();
    const vault = new ProfileVault(storage);
    const profile = { ...createEmptyProfile(), fullName: "Pessoa Sintética", email: "teste@example.invalid" };

    await vault.save(profile, "senha-de-teste-com-mais-de-12");
    expect(await vault.isConfigured()).toBe(true);
    expect(JSON.stringify(storage.snapshot())).not.toContain("Pessoa Sintética");
    await expect(vault.unlock("senha-de-teste-com-mais-de-12")).resolves.toEqual(profile);
  });

  it("returns null when no profile has been saved", async () => {
    const vault = new ProfileVault(new MemoryStorage());
    await expect(vault.unlock("senha-de-teste-com-mais-de-12")).resolves.toBeNull();
  });

  it("removes the encrypted profile when cleared", async () => {
    const storage = new MemoryStorage();
    const vault = new ProfileVault(storage);
    await vault.save(createEmptyProfile(), "senha-de-teste-com-mais-de-12");
    await vault.clear();
    expect(await vault.isConfigured()).toBe(false);
  });
});
