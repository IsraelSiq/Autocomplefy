// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { decryptProfile, encryptProfile } from "./crypto";

beforeAll(() => {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Web Crypto API is required to run these tests.");
  }
});

describe("profile encryption", () => {
  it("encrypts and decrypts data without storing plaintext in the envelope", async () => {
    const secret = JSON.stringify({ fullName: "Pessoa de Teste" });
    const envelope = await encryptProfile(secret, "uma-senha-forte-de-teste");
    expect(JSON.stringify(envelope)).not.toContain("Pessoa de Teste");
    await expect(decryptProfile(envelope, "uma-senha-forte-de-teste")).resolves.toBe(secret);
  });

  it("rejects an incorrect passphrase", async () => {
    const envelope = await encryptProfile("dados", "uma-senha-forte-de-teste");
    await expect(decryptProfile(envelope, "outra-senha-incorreta")).rejects.toThrow("Não foi possível desbloquear");
  });

  it("requires a passphrase of at least 12 characters", async () => {
    await expect(encryptProfile("dados", "curta")).rejects.toThrow("12 caracteres");
  });
});
