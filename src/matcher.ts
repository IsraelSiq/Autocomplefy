import type { ProfileField, UserProfile } from "./profile";

const PROFILE_FIELDS: ProfileField[] = [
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
];

export type FormControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
export type PhonePart = "areaCode" | "localNumber";

export interface FieldMatch {
  element: FormControl;
  field: ProfileField;
  confidence: number;
  evidence: string[];
  phonePart?: PhonePart;
}

export interface BrazilianState {
  code: string;
  name: string;
}

export interface SplitPhone {
  areaCode: string;
  localNumber: string;
}

export const BRAZILIAN_STATES: Record<string, string> = {
  AC: "Acre",
  AL: "Alagoas",
  AP: "Amapá",
  AM: "Amazonas",
  BA: "Bahia",
  CE: "Ceará",
  DF: "Distrito Federal",
  ES: "Espírito Santo",
  GO: "Goiás",
  MA: "Maranhão",
  MT: "Mato Grosso",
  MS: "Mato Grosso do Sul",
  MG: "Minas Gerais",
  PA: "Pará",
  PB: "Paraíba",
  PR: "Paraná",
  PE: "Pernambuco",
  PI: "Piauí",
  RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte",
  RS: "Rio Grande do Sul",
  RO: "Rondônia",
  RR: "Roraima",
  SC: "Santa Catarina",
  SP: "São Paulo",
  SE: "Sergipe",
  TO: "Tocantins"
};

const TOKENS: Record<ProfileField, string[]> = {
  fullName: ["nome completo", "full name", "your name"],
  cpf: ["cpf", "documento cpf", "taxpayer id brazil"],
  phone: ["telefone", "celular", "whatsapp", "whats app", "phone", "mobile", "tel"],
  email: ["e-mail", "email", "correio eletronico"],
  address: ["endereco", "address", "logradouro", "rua", "street"],
  postalCode: ["cep", "codigo postal", "postal code", "zip code", "postcode"],
  city: ["cidade", "municipio", "city", "town"],
  state: ["estado", "uf", "state", "province"],
  company: ["empresa", "company", "organization", "organizacao"],
  linkedin: ["linkedin", "linked in", "perfil linkedin", "linkedin url"],
  github: ["github", "git hub", "perfil github", "github url"]
};

const AUTOCOMPLETE: Partial<Record<ProfileField, string[]>> = {
  fullName: ["name"],
  phone: ["tel", "tel-national", "tel-local"],
  email: ["email"],
  address: ["street-address", "address-line1"],
  postalCode: ["postal-code"],
  city: ["address-level2"],
  state: ["address-level1"],
  company: ["organization"]
};

const THIRD_PARTY = [
  "responsavel",
  "responsável",
  "parent",
  "guardian",
  "emergency",
  "emergencia",
  "emergência",
  "contato de emergencia",
  "contato de emergência",
  "nome da mae",
  "nome da mãe",
  "dados da mae",
  "dados da mãe",
  "nome do pai",
  "dados do pai",
  "spouse",
  "conjuge",
  "cônjuge",
  "dependente",
  "beneficiario",
  "beneficiário",
  "representante",
  "procurador",
  "contact person",
  "contact name",
  "nome do contato",
  "contato de referencia",
  "contato de referência",
  "secondary contact",
  "next of kin",
  "terceiro",
  "terceiros",
  "another person",
  "other person"
];

const AREA_CODE_TOKENS = ["ddd", "codigo de area", "cod area", "area code"];
const FULL_PHONE_WITH_DDD_PHRASES = ["com ddd", "ddd numero", "ddd e numero", "with area code"];
const LOCAL_PHONE_WITHOUT_DDD_PHRASES = ["sem ddd", "without area code"];
const GENERIC_NUMBER_TOKENS = ["numero", "number", "numero do telefone", "phone number", "local number"];
const NON_PHONE_NUMBER_TOKENS = [
  "endereco",
  "imovel",
  "casa",
  "residencia",
  "logradouro",
  "rua",
  "address",
  "street",
  "house",
  "apt",
  "apartamento",
  "complemento",
  "bloco",
  "lote",
  "documento",
  "rg",
  "cartao",
  "card"
];
const UNSUPPORTED_PHONE_AUTOCOMPLETE = ["tel-country-code", "tel-extension", "tel-local-prefix", "tel-local-suffix"];
const UNSUPPORTED_PHONE_SUBPART_TOKENS = [
  "ramal",
  "extension",
  "ext",
  "ddi",
  "codigo do pais",
  "country code",
  "prefixo",
  "prefix",
  "sufixo",
  "suffix"
];

export function normalizeText(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const STATE_BY_NORMALIZED_NAME = new Map<string, BrazilianState>(
  Object.entries(BRAZILIAN_STATES).map(([code, name]) => [normalizeText(name), { code, name }])
);

export function resolveBrazilianState(value: string): BrazilianState | null {
  const normalized = normalizeText(value);
  if (!normalized) return null;

  const upper = normalized.toUpperCase();
  if (upper in BRAZILIAN_STATES) {
    return { code: upper, name: BRAZILIAN_STATES[upper] };
  }

  return STATE_BY_NORMALIZED_NAME.get(normalized) ?? null;
}

export function splitBrazilianPhone(rawPhone: string): SplitPhone | null {
  const digits = rawPhone.replace(/\D/g, "");
  let national = digits;

  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) {
    national = digits.slice(2);
  }

  if (national.length !== 10 && national.length !== 11) {
    return null;
  }

  return {
    areaCode: national.slice(0, 2),
    localNumber: national.slice(2)
  };
}

function hasTokenBoundary(normalizedText: string, normalizedToken: string): boolean {
  if (!normalizedText || !normalizedToken) return false;
  const escaped = normalizedToken.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`).test(normalizedText);
}

function getElementTextByIds(ids: string | null): string {
  if (!ids) return "";
  return ids
    .split(/\s+/)
    .map((labelId) => document.getElementById(labelId)?.textContent ?? "")
    .join(" ");
}

export function extractLabelText(label: HTMLLabelElement): string {
  const parts: string[] = [];
  for (const node of Array.from(label.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent ?? "");
    } else if (node instanceof HTMLElement && !node.matches("input, textarea, select, button")) {
      parts.push(node.textContent ?? "");
    }
  }
  return parts.join(" ");
}

function fieldText(element: FormControl): string {
  const id = element.id;
  const labels = Array.from(element.labels ?? []).map((label) => extractLabelText(label));
  const aria = element.getAttribute("aria-label") ?? "";
  const labelledBy = getElementTextByIds(element.getAttribute("aria-labelledby"));
  const placeholder = element.getAttribute("placeholder") ?? "";
  const name = element.getAttribute("name") ?? "";
  const autocomplete = element.getAttribute("autocomplete") ?? "";
  const title = element.getAttribute("title") ?? "";
  return [labels.join(" "), aria, labelledBy, placeholder, name, id, autocomplete, title].join(" ");
}

function directHeadingText(container: HTMLElement): string {
  const parts: string[] = [];
  for (const child of Array.from(container.children)) {
    if (child.matches("h1, h2, h3, h4, h5, h6, [role='heading']")) {
      parts.push(child.textContent ?? "");
    } else if (child.tagName === "HEADER") {
      const heading = child.querySelector("h1, h2, h3, h4, h5, h6, [role='heading']");
      if (heading?.textContent) parts.push(heading.textContent);
    }
  }
  return parts.join(" ");
}

function nearestPrecedingHeading(node: HTMLElement): string {
  let prev = node.previousElementSibling;
  while (prev) {
    if (prev.matches("h1, h2, h3, h4, h5, h6, [role='heading']")) {
      return prev.textContent ?? "";
    }
    prev = prev.previousElementSibling;
  }
  return "";
}

function sectionContextText(element: HTMLElement): string {
  const parts: string[] = [];
  let current: HTMLElement | null = element;
  let foundHeading = false;

  while (current && current !== document.body && current !== document.documentElement) {
    if (!foundHeading) {
      const preceding = nearestPrecedingHeading(current);
      if (preceding.trim()) {
        parts.push(preceding);
        foundHeading = true;
      }
    }

    const parent: HTMLElement | null = current.parentElement;
    if (!parent || parent === document.body || parent === document.documentElement) break;

    if (parent.tagName === "FIELDSET") {
      const legend = parent.querySelector(":scope > legend");
      if (legend?.textContent?.trim()) {
        parts.push(legend.textContent);
        foundHeading = true;
      }
      const aria = parent.getAttribute("aria-label") ?? "";
      const labelledBy = getElementTextByIds(parent.getAttribute("aria-labelledby"));
      if (aria.trim()) {
        parts.push(aria);
        foundHeading = true;
      }
      if (labelledBy.trim()) {
        parts.push(labelledBy);
        foundHeading = true;
      }
    } else if (parent.matches("section, article, [role='group'], [role='region']")) {
      const aria = parent.getAttribute("aria-label") ?? "";
      const labelledBy = getElementTextByIds(parent.getAttribute("aria-labelledby"));
      if (aria.trim()) {
        parts.push(aria);
        foundHeading = true;
      }
      if (labelledBy.trim()) {
        parts.push(labelledBy);
        foundHeading = true;
      }
      const heading = directHeadingText(parent);
      if (heading.trim()) {
        parts.push(heading);
        foundHeading = true;
      }
    }

    current = parent;
  }

  return parts.join(" ");
}

export function isControlVisible(element: HTMLElement): boolean {
  if (element instanceof HTMLInputElement && element.type === "hidden") return false;
  if (element.getAttribute("aria-hidden") === "true") return false;
  if (element.closest("[hidden], [aria-hidden='true']")) return false;

  let ancestor: HTMLElement | null = element;
  while (ancestor) {
    const style = window.getComputedStyle(ancestor);
    if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") {
      return false;
    }
    ancestor = ancestor.parentElement;
  }
  return true;
}

export function isControlDisabled(element: FormControl): boolean {
  return (
    element.disabled ||
    element.matches(":disabled") ||
    element.getAttribute("aria-disabled") === "true" ||
    Boolean(element.closest("[aria-disabled='true'], [inert]"))
  );
}

export function isControlReadOnly(element: FormControl): boolean {
  return !(element instanceof HTMLSelectElement) && (element.readOnly || element.hasAttribute("readonly"));
}

function isThirdPartyText(text: string): boolean {
  const normalized = normalizeText(text);
  if (!normalized) return false;
  return THIRD_PARTY.some((term) => {
    const normalizedTerm = normalizeText(term);
    return normalizedTerm.length <= 3
      ? hasTokenBoundary(normalized, normalizedTerm)
      : normalized.includes(normalizedTerm);
  });
}

function isExcluded(element: FormControl, text: string): boolean {
  if (element instanceof HTMLInputElement && !["text", "email", "tel", "url"].includes(element.type)) return true;
  if (isControlDisabled(element) || isControlReadOnly(element)) return true;
  if (!isControlVisible(element)) return true;

  if (isThirdPartyText(text)) return true;
  if (isThirdPartyText(sectionContextText(element))) return true;
  return false;
}

function detectAreaCode(element: FormControl, text: string): { score: number; evidence: string[] } | null {
  const normalized = normalizeText(text);
  const autocomplete = (element.getAttribute("autocomplete") ?? "").toLowerCase().trim().split(/\s+/);

  if (autocomplete.includes("tel-area-code")) {
    return { score: 0.85, evidence: ["autocomplete", "phone-area-code"] };
  }

  if (
    FULL_PHONE_WITH_DDD_PHRASES.some((phrase) => normalized.includes(phrase)) ||
    LOCAL_PHONE_WITHOUT_DDD_PHRASES.some((phrase) => normalized.includes(phrase))
  ) {
    return null;
  }

  const hasAreaToken = AREA_CODE_TOKENS.some((token) => hasTokenBoundary(normalized, token));
  if (!hasAreaToken) return null;

  const phoneTokens = TOKENS.phone.map(normalizeText);
  const hasPhoneWord = phoneTokens.some((token) => hasTokenBoundary(normalized, token));
  if (hasPhoneWord) {
    const attrText = normalizeText(`${element.getAttribute("name") ?? ""} ${element.id}`);
    const attrHasAreaToken = AREA_CODE_TOKENS.some((token) => hasTokenBoundary(attrText, token));
    const smallMaxLength = element instanceof HTMLInputElement && element.maxLength > 0 && element.maxLength <= 4;
    if (!attrHasAreaToken && !smallMaxLength) {
      return null;
    }
  }

  const evidence = ["phone-area-code"];
  let score = 0.8;
  if (element instanceof HTMLInputElement && element.type === "tel") {
    score = Math.min(score + 0.1, 1);
    evidence.push("input-type");
  }
  return { score, evidence };
}

function isFullPhoneWithDddText(text: string): boolean {
  const normalized = normalizeText(text);
  if (LOCAL_PHONE_WITHOUT_DDD_PHRASES.some((phrase) => normalized.includes(phrase))) {
    return false;
  }
  return FULL_PHONE_WITH_DDD_PHRASES.some((phrase) => normalized.includes(phrase));
}

function isLocalPhoneAutocomplete(element: FormControl): boolean {
  const autocomplete = (element.getAttribute("autocomplete") ?? "").toLowerCase().trim().split(/\s+/);
  return autocomplete.includes("tel-local");
}

function isUnsupportedPhoneSubpart(element: FormControl, text: string): boolean {
  const autocomplete = (element.getAttribute("autocomplete") ?? "").toLowerCase().trim().split(/\s+/);
  if (UNSUPPORTED_PHONE_AUTOCOMPLETE.some((token) => autocomplete.includes(token))) {
    return true;
  }
  const normalized = normalizeText(text);
  return UNSUPPORTED_PHONE_SUBPART_TOKENS.some((token) => hasTokenBoundary(normalized, token));
}

function sharePhoneGroup(areaCodeElement: FormControl, candidate: FormControl): boolean {
  if (areaCodeElement.form !== candidate.form) return false;
  const areaFieldset = areaCodeElement.closest("fieldset");
  const candidateFieldset = candidate.closest("fieldset");
  if (areaFieldset !== candidateFieldset) return false;
  const areaSection = areaCodeElement.closest("section");
  const candidateSection = candidate.closest("section");
  if (areaSection !== candidateSection) return false;
  return true;
}

function isGenericPhoneNumberCandidate(element: FormControl, text: string): boolean {
  if (element instanceof HTMLSelectElement) return false;
  if (isUnsupportedPhoneSubpart(element, text)) return false;
  const normalized = normalizeText(text);
  if (!normalized) return false;
  if (NON_PHONE_NUMBER_TOKENS.some((token) => hasTokenBoundary(normalized, token))) return false;
  return GENERIC_NUMBER_TOKENS.some((token) => hasTokenBoundary(normalized, token));
}

function hasExplicitPhoneLaterInGroup(
  controls: FormControl[],
  startIndex: number,
  areaCodeElement: FormControl
): boolean {
  for (let i = startIndex; i < controls.length; i += 1) {
    const candidate = controls[i];
    if (!sharePhoneGroup(areaCodeElement, candidate)) continue;
    const text = fieldText(candidate);
    if (isExcluded(candidate, text)) continue;
    if (scoreField(candidate, "phone", text).score >= 0.72) return true;
  }
  return false;
}

function scoreField(element: FormControl, field: ProfileField, text: string): { score: number; evidence: string[] } {
  if (field === "phone" && isUnsupportedPhoneSubpart(element, text)) {
    return { score: 0, evidence: [] };
  }
  const normalized = normalizeText(text);
  const autocompleteTokens = (element.getAttribute("autocomplete") ?? "").toLowerCase().trim().split(/\s+/);
  const evidence: string[] = [];
  let score = 0;

  if ((AUTOCOMPLETE[field] ?? []).some((token) => autocompleteTokens.includes(token))) {
    score += 0.72;
    evidence.push("autocomplete");
  }

  const tokens = TOKENS[field].map(normalizeText);
  const exact = tokens.find((token) => normalized === token);
  const contained = tokens.find((token) =>
    token.length > 3 ? normalized.includes(token) : hasTokenBoundary(normalized, token)
  );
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
  if (field === "cpf" && hasTokenBoundary(normalized, "cpf")) {
    score = Math.max(score, 0.72);
    evidence.push("cpf-token");
  }
  if (field === "postalCode" && hasTokenBoundary(normalized, "cep")) {
    score = Math.max(score, 0.72);
    evidence.push("cep-token");
  }
  if (field === "fullName" && /\bname\b/.test(normalized) && !/user name|username/.test(normalized)) {
    score += 0.12;
  }

  return { score: Math.min(score, 1), evidence };
}

export function detectProfileFields(profile: UserProfile, scope: ParentNode = document): FieldMatch[] {
  const controls = Array.from(scope.querySelectorAll<FormControl>("input, textarea, select"));
  const matches: FieldMatch[] = [];
  const used = new Set<ProfileField>();
  const hasPhoneData = profile.phone.trim().length > 0;
  let areaCodeMatch: FieldMatch | null = null;
  let areaCodeControlIndex = -1;
  let hasPhoneLocal = false;
  let hasFullPhone = false;

  for (let index = 0; index < controls.length; index += 1) {
    const control = controls[index];
    const text = fieldText(control);
    if (isExcluded(control, text)) continue;
    if (control instanceof HTMLInputElement && control.type === "search") continue;

    if (hasPhoneData && !areaCodeMatch && !hasFullPhone) {
      const areaCode = detectAreaCode(control, text);
      if (areaCode) {
        areaCodeMatch = {
          element: control,
          field: "phone",
          confidence: areaCode.score,
          evidence: areaCode.evidence,
          phonePart: "areaCode"
        };
        areaCodeControlIndex = index;
        matches.push(areaCodeMatch);
        continue;
      }
    }

    const ranked = PROFILE_FIELDS
      .filter((field) => profile[field].trim().length > 0 && !used.has(field))
      .map((field) => ({ field, ...scoreField(control, field, text) }))
      .sort((a, b) => b.score - a.score);

    const best = ranked[0];
    const second = ranked[1];
    if (best && best.score >= 0.72 && (!second || best.score - second.score >= 0.18)) {
      if (best.field === "phone") {
        const requestsFullPhone = isFullPhoneWithDddText(text) && !isLocalPhoneAutocomplete(control);
        const isLocal = !requestsFullPhone && (
          Boolean(areaCodeMatch && sharePhoneGroup(areaCodeMatch.element, control)) || isLocalPhoneAutocomplete(control)
        );
        const match: FieldMatch = {
          element: control,
          field: "phone",
          confidence: best.score,
          evidence: isLocal ? [...best.evidence, "phone-local-number"] : best.evidence,
          ...(isLocal ? { phonePart: "localNumber" as const } : {})
        };
        matches.push(match);
        used.add("phone");
        if (isLocal) hasPhoneLocal = true;
        else hasFullPhone = true;
      } else {
        matches.push({ element: control, field: best.field, confidence: best.score, evidence: best.evidence });
        used.add(best.field);
      }
      continue;
    }

    if (
      hasPhoneData &&
      areaCodeMatch &&
      !hasPhoneLocal &&
      !used.has("phone") &&
      index === areaCodeControlIndex + 1 &&
      sharePhoneGroup(areaCodeMatch.element, control) &&
      isGenericPhoneNumberCandidate(control, text) &&
      !hasExplicitPhoneLaterInGroup(controls, index + 1, areaCodeMatch.element)
    ) {
      matches.push({
        element: control,
        field: "phone",
        confidence: 0.78,
        evidence: ["paired-with-area-code", "phone-local-number"],
        phonePart: "localNumber"
      });
      used.add("phone");
      hasPhoneLocal = true;
    }
  }

  return matches;
}
