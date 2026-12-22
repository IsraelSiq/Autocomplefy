import {
  extractLabelText,
  isControlDisabled,
  isControlReadOnly,
  isControlVisible,
  normalizeText,
  resolveBrazilianState,
  splitBrazilianPhone,
  type FieldMatch,
  type FormControl,
  type PhonePart
} from "./matcher";
import type { ProfileField, UserProfile } from "./profile";

export type SkipReason =
  | "disconnected"
  | "disabled"
  | "readonly"
  | "hidden"
  | "already-filled"
  | "empty-profile-value"
  | "invalid-phone-format"
  | "no-matching-option"
  | "unsupported-control";

export interface FilledFieldReport {
  field: ProfileField;
  identifier: string;
  phonePart?: PhonePart;
}

export interface SkippedFieldReport {
  field: ProfileField;
  identifier: string;
  reason: SkipReason;
  phonePart?: PhonePart;
}

export interface FillSummary {
  filled: FilledFieldReport[];
  skipped: SkippedFieldReport[];
}

function isEmpty(element: FormControl): boolean {
  return element.value.trim() === "";
}

function sanitizeIdentifier(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 60);
}

function getFieldIdentifier(element: FormControl, field: ProfileField): string {
  const labelText = Array.from(element.labels ?? [])
    .map((label) => extractLabelText(label))
    .join(" ");
  if (sanitizeIdentifier(labelText)) return sanitizeIdentifier(labelText);

  const ariaLabel = element.getAttribute("aria-label") ?? "";
  if (sanitizeIdentifier(ariaLabel)) return sanitizeIdentifier(ariaLabel);

  const labelledBy = (element.getAttribute("aria-labelledby") ?? "")
    .split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ");
  if (sanitizeIdentifier(labelledBy)) return sanitizeIdentifier(labelledBy);

  const name = element.getAttribute("name") ?? "";
  if (sanitizeIdentifier(name)) return sanitizeIdentifier(name);

  if (sanitizeIdentifier(element.id)) return sanitizeIdentifier(element.id);

  const placeholder = element.getAttribute("placeholder") ?? "";
  if (sanitizeIdentifier(placeholder)) return sanitizeIdentifier(placeholder);

  return field;
}

function buildSelectCandidates(value: string, field: ProfileField): Set<string> {
  const candidates = new Set<string>();
  const base = normalizeText(value);
  if (base) candidates.add(base);

  if (field === "state") {
    const state = resolveBrazilianState(value);
    if (state) {
      const code = normalizeText(state.code);
      const name = normalizeText(state.name);
      candidates.add(code);
      candidates.add(name);
      candidates.add(`${code} ${name}`);
      candidates.add(`${name} ${code}`);
    }
  }

  return candidates;
}

function selectOption(select: HTMLSelectElement, value: string, field: ProfileField): string | null {
  const candidates = buildSelectCandidates(value, field);
  if (candidates.size === 0) return null;

  const option = Array.from(select.options).find((item) => {
    if (item.disabled || item.value === "") return false;
    const optionValue = normalizeText(item.value);
    const optionText = normalizeText(item.textContent ?? "");
    return candidates.has(optionValue) || candidates.has(optionText);
  });
  return option?.value ?? null;
}

function resolveFillValue(
  match: FieldMatch,
  rawValue: string
): { ok: true; value: string } | { ok: false; reason: SkipReason } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { ok: false, reason: "empty-profile-value" };
  }

  if (match.field === "phone" && match.phonePart) {
    const split = splitBrazilianPhone(trimmed);
    if (!split) {
      return { ok: false, reason: "invalid-phone-format" };
    }
    return {
      ok: true,
      value: match.phonePart === "areaCode" ? split.areaCode : split.localNumber
    };
  }

  if (match.field === "state" && match.element instanceof HTMLInputElement && match.element.maxLength === 2) {
    const state = resolveBrazilianState(trimmed);
    if (state) {
      return { ok: true, value: state.code };
    }
  }

  return { ok: true, value: trimmed };
}

function assignValue(
  match: FieldMatch,
  rawValue: string
): { ok: true } | { ok: false; reason: SkipReason } {
  const { element } = match;

  if (!element.isConnected) return { ok: false, reason: "disconnected" };
  if (element instanceof HTMLInputElement && element.type === "hidden") return { ok: false, reason: "hidden" };
  if (element instanceof HTMLInputElement && !["text", "email", "tel", "url"].includes(element.type)) {
    return { ok: false, reason: "unsupported-control" };
  }
  if (isControlDisabled(element)) return { ok: false, reason: "disabled" };
  if (isControlReadOnly(element)) return { ok: false, reason: "readonly" };
  if (!isControlVisible(element)) return { ok: false, reason: "hidden" };
  if (!isEmpty(element)) return { ok: false, reason: "already-filled" };

  const resolved = resolveFillValue(match, rawValue);
  if (!resolved.ok) return resolved;

  let nextValue = resolved.value;
  let prototype: object;

  if (element instanceof HTMLSelectElement) {
    const optionValue = selectOption(element, nextValue, match.field);
    if (optionValue === null || optionValue === "") {
      return { ok: false, reason: "no-matching-option" };
    }
    nextValue = optionValue;
    prototype = HTMLSelectElement.prototype;
  } else {
    prototype = element instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  }

  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  if (setter) setter.call(element, nextValue);
  else element.value = nextValue;
  element.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
  return { ok: true };
}

export function fillMatchedFields(matches: FieldMatch[], profile: UserProfile): FillSummary {
  const summary: FillSummary = { filled: [], skipped: [] };

  for (const match of matches) {
    const identifier = getFieldIdentifier(match.element, match.field);
    const result = assignValue(match, profile[match.field]);
    if (result.ok) {
      summary.filled.push({
        field: match.field,
        identifier,
        ...(match.phonePart ? { phonePart: match.phonePart } : {})
      });
    } else {
      summary.skipped.push({
        field: match.field,
        identifier,
        reason: result.reason,
        ...(match.phonePart ? { phonePart: match.phonePart } : {})
      });
    }
  }

  return summary;
}
