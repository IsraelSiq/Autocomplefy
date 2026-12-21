export const PROFILE_FIELDS = [
  "fullName",
  "cpf",
  "phone",
  "email",
  "address",
  "postalCode",
  "city",
  "state",
  "company",
  "linkedin",
  "github"
] as const;

export type ProfileField = (typeof PROFILE_FIELDS)[number];
export type UserProfile = Record<ProfileField, string>;

export const PROFILE_FIELD_LABELS: Record<ProfileField, string> = {
  fullName: "Nome completo",
  cpf: "CPF",
  phone: "Telefone",
  email: "E-mail",
  address: "Endereço",
  postalCode: "CEP",
  city: "Cidade",
  state: "Estado",
  company: "Empresa",
  linkedin: "LinkedIn",
  github: "GitHub"
};

export function createEmptyProfile(): UserProfile {
  return Object.fromEntries(PROFILE_FIELDS.map((field) => [field, ""])) as UserProfile;
}

export function normalizeProfile(input: Partial<Record<ProfileField, unknown>>): UserProfile {
  const profile = createEmptyProfile();

  for (const field of PROFILE_FIELDS) {
    const value = input[field];
    profile[field] = typeof value === "string" ? value.trim() : "";
  }

  return profile;
}

export function hasProfileData(profile: UserProfile): boolean {
  return PROFILE_FIELDS.some((field) => profile[field].length > 0);
}
