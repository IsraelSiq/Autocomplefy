import type { FieldMatch } from "./matcher";
import type { UserProfile } from "./profile";

export interface FillSummary {
  filled: string[];
  skipped: string[];
}

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function isEmpty(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): boolean {
  return element.value.trim() === "";
}

function selectOption(select: HTMLSelectElement, value: string): string | null {
  const target = normalize(value);
  const option = Array.from(select.options).find((item) => {
    const optionValue = normalize(item.value);
    const optionText = normalize(item.textContent ?? "");
    return optionValue === target || optionText === target;
  });
  return option?.value ?? null;
}

function assignValue(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): boolean {
  if (!isEmpty(element) || !value.trim()) return false;
  let nextValue = value;
  let prototype: object;
  if (element instanceof HTMLSelectElement) {
    const optionValue = selectOption(element, value);
    if (optionValue === null || optionValue === "") return false;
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
  return true;
}

export function fillMatchedFields(matches: FieldMatch[], profile: UserProfile): FillSummary {
  const summary: FillSummary = { filled: [], skipped: [] };
  for (const match of matches) {
    if (assignValue(match.element, profile[match.field])) summary.filled.push(match.field);
    else summary.skipped.push(match.field);
  }
  return summary;
}
