import { describe, expect, it } from "vitest";
import { createEmptyProfile, hasProfileData, normalizeProfile } from "./profile";

describe("profile model", () => {
  it("creates a profile with every supported field", () => {
    expect(Object.keys(createEmptyProfile())).toHaveLength(11);
  });

  it("normalizes strings and ignores values with unexpected types", () => {
    const profile = normalizeProfile({ fullName: "  Ana Silva  ", cpf: 123, email: null });
    expect(profile.fullName).toBe("Ana Silva");
    expect(profile.cpf).toBe("");
    expect(profile.email).toBe("");
  });

  it("detects whether the profile contains any data", () => {
    expect(hasProfileData(createEmptyProfile())).toBe(false);
    expect(hasProfileData(normalizeProfile({ city: "Niterói" }))).toBe(true);
  });
});
