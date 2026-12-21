import type { ProfileField, UserProfile } from "./profile";

const PROFILE_FIELDS: ProfileField[] = ["fullName", "cpf", "phone", "email", "address", "postalCode", "city", "state", "company", "linkedin", "github"];

export interface FieldMatch {
  element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  field: ProfileField;
  confidence: number;
  evidence: string[];
}

const TOKENS: Record<ProfileField, string[]> = {
  fullName: ["nome completo", "full name", "your name"],
  cpf: ["cpf", "documento cpf", "taxpayer id brazil"],
  phone: ["telefone", "celular", "whatsapp", "phone", "mobile", "tel"],
  email: ["e-mail", "email", "correio eletronico"],
  address: ["endereco", "address", "logradouro", "rua", "street"],
  postalCode: ["cep", "codigo postal", "postal code", "zip code", "postcode"],
  city: ["cidade", "municipio", "city", "town"],
  state: ["estado", "uf", "state", "province"],
  company: ["empresa", "company", "organization", "organizacao"],
  linkedin: ["linkedin", "perfil linkedin", "linkedin url"],
  github: ["github", "perfil github", "github url"]
};

const AUTOCOMPLETE: Partial<Record<ProfileField, string[]>> = {
  fullName: ["name"], phone: ["tel", "tel-national", "tel-local"],
  email: ["email"], address: ["street-address", "address-line1"],
  postalCode: ["postal-code"], city: ["address-level2"],
  state: ["address-level1"], company: ["organization"]
};

const THIRD_PARTY = [
  "responsavel", "responsável", "parent", "guardian", "emergency", "contato de emergencia",
  "nome da mae", "nome da mãe", "nome do pai", "spouse", "conjuge", "cônjuge",
  "dependente", "beneficiario", "beneficiário", "representante", "procurador",
  "contact person", "contact name", "nome do contato", "contato de referencia", "contato de referência", "secondary contact"
];

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function fieldText(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): string {
  const id = element.id;
  const labels = Array.from(element.labels ?? []).map((label) => label.textContent ?? "");
  const aria = element.getAttribute("aria-label") ?? "";
  const labelledBy = (element.getAttribute("aria-labelledby") ?? "").split(/\s+/)
    .map((labelId) => document.getElementById(labelId)?.textContent ?? "").join(" ");
  const placeholder = element.getAttribute("placeholder") ?? "";
  const name = element.getAttribute("name") ?? "";
  const autocomplete = element.getAttribute("autocomplete") ?? "";
  const title = element.getAttribute("title") ?? "";
  return [labels.join(" "), aria, labelledBy, placeholder, name, id, autocomplete, title].join(" ");
}

function isExcluded(element: HTMLElement, text: string): boolean {
  if (element instanceof HTMLInputElement && !["text", "email", "tel", "url"].includes(element.type)) return true;
  if (element.matches(":disabled") || element.hasAttribute("readonly")) return true;
  if (element.getAttribute("aria-hidden") === "true" || element.getAttribute("aria-disabled") === "true") return true;
  if (element.closest("[hidden], [aria-hidden='true'], [aria-disabled='true'], [inert]")) return true;

  let ancestor: HTMLElement | null = element;
  while (ancestor) {
    const style = window.getComputedStyle(ancestor);
    if (style.display === "none" || style.visibility === "hidden") return true;
    ancestor = ancestor.parentElement;
  }

  const normalized = normalize(text);
  return THIRD_PARTY.some((term) => normalized.includes(normalize(term)));
}

function scoreField(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, field: ProfileField, text: string): { score: number; evidence: string[] } {
  const normalized = normalize(text);
  const autocomplete = normalize(element.getAttribute("autocomplete") ?? "");
  const evidence: string[] = [];
  let score = 0;

  if ((AUTOCOMPLETE[field] ?? []).some((token) => autocomplete.split(" ").includes(token))) {
    score += 0.72;
    evidence.push("autocomplete");
  }

  const tokens = TOKENS[field].map(normalize);
  const exact = tokens.find((token) => normalized === token);
  const contained = tokens.find((token) => token.length > 3 && normalized.includes(token));
  if (exact) {
    score += 0.72;
    evidence.push("exact-label");
  } else if (contained) {
    score += 0.72;
    evidence.push("label-or-attribute");
  }

  if (field === "email" && element instanceof HTMLInputElement && element.type === "email") {
    score += 0.3;
    evidence.push("input-type");
  }
  if (field === "phone" && element instanceof HTMLInputElement && element.type === "tel") {
    score += 0.25;
    evidence.push("input-type");
  }
  if (field === "cpf" && normalized.split(" ").includes("cpf")) { score = Math.max(score, 0.72); evidence.push("cpf-token"); }
  if (field === "postalCode" && normalized.split(" ").includes("cep")) { score = Math.max(score, 0.72); evidence.push("cep-token"); }
  if (field === "fullName" && /\bname\b/.test(normalized) && !/user name|username/.test(normalized)) score += 0.12;

  return { score: Math.min(score, 1), evidence };
}

export function detectProfileFields(profile: UserProfile, scope: ParentNode = document): FieldMatch[] {
  const controls = Array.from(scope.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    "input, textarea, select"
  ));
  const matches: FieldMatch[] = [];
  const used = new Set<ProfileField>();

  for (const control of controls) {
    const text = fieldText(control);
    if (isExcluded(control, text)) continue;
    if (control instanceof HTMLInputElement && control.type === "search") continue;

    const ranked = PROFILE_FIELDS
      .filter((field) => profile[field].trim().length > 0 && !used.has(field))
      .map((field) => ({ field, ...scoreField(control, field, text) }))
      .sort((a, b) => b.score - a.score);

    const best = ranked[0];
    const second = ranked[1];
    if (!best || best.score < 0.72 || (second && best.score - second.score < 0.18)) continue;

    matches.push({ element: control, field: best.field, confidence: best.score, evidence: best.evidence });
    used.add(best.field);
  }

  return matches;
}
