import { afterEach, describe, expect, it } from "vitest";
import { createEmptyProfile } from "./profile";
import { detectProfileFields } from "./matcher";
import { fillMatchedFields } from "./filler";

afterEach(() => { document.body.replaceChildren(); });

describe("conservative field matching", () => {
  it("matches Portuguese and English labels", () => {
    document.body.innerHTML = `
      <label>Nome completo <input name="candidate_name"></label>
      <label>Email <input type="email" name="contact_email"></label>
      <label>CPF <input name="cpf"></label>
    `;
    const profile = { ...createEmptyProfile(), fullName: "Pessoa Teste", email: "pessoa@example.invalid", cpf: "12345678900" };
    const matches = detectProfileFields(profile);
    expect(matches.map((match) => match.field)).toEqual(["fullName", "email", "cpf"]);
  });

  it("does not match third-party or ambiguous fields", () => {
    document.body.innerHTML = `
      <label>Nome do responsável <input name="guardian_name"></label>
      <label>Nome <input name="name"></label>\n      <label>Nome do contato <input name="contact_name"></label>
    `;
    const profile = { ...createEmptyProfile(), fullName: "Pessoa Teste" };
    expect(detectProfileFields(profile)).toHaveLength(0);
  });


  it("ignores hidden, disabled, and non-text controls", () => {
    document.body.innerHTML = `
      <label>Nome completo <input name="visible_name" style="display:none"></label>
      <fieldset disabled><label>Nome completo <input name="disabled_name"></label></fieldset>
      <label>CPF <input type="number" name="cpf"></label>
      <label>Nome completo <input type="text" name="readonly_name" readonly></label>
    `;
    const profile = { ...createEmptyProfile(), fullName: "Pessoa Teste", cpf: "12345678900" };
    expect(detectProfileFields(profile)).toHaveLength(0);
  });

  it("fills only empty controls and never submits the form", () => {
    document.body.innerHTML = `
      <form><label>Nome completo <input name="name"></label>
      <label>E-mail <input name="email" value="already@filled.invalid"></label>
      <button type="submit">Enviar</button></form>
    `;
    const profile = { ...createEmptyProfile(), fullName: "Pessoa Teste", email: "pessoa@example.invalid" };
    const matches = detectProfileFields(profile);
    const summary = fillMatchedFields(matches, profile);
    expect((document.querySelector('input[name="name"]') as HTMLInputElement).value).toBe("Pessoa Teste");
    expect((document.querySelector('input[name="email"]') as HTMLInputElement).value).toBe("already@filled.invalid");
    expect(summary.filled).toEqual(["fullName"]);
    expect(summary.skipped).toEqual(["email"]);
  });


  it("dispatches bubbling input and change events after filling", () => {
    document.body.innerHTML = '<label>E-mail <input type="email" name="email"></label>';
    const input = document.querySelector("input") as HTMLInputElement;
    let inputEvents = 0;
    let changeEvents = 0;
    input.addEventListener("input", () => { inputEvents += 1; });
    input.addEventListener("change", () => { changeEvents += 1; });
    const profile = { ...createEmptyProfile(), email: "pessoa@example.invalid" };
    const matches = detectProfileFields(profile);
    fillMatchedFields(matches, profile);
    expect(inputEvents).toBe(1);
    expect(changeEvents).toBe(1);
  });

  it("supports native select options without inventing an option", () => {
    document.body.innerHTML = '<label>Estado <select name="state"><option value="">Selecione</option><option value="RJ">Rio de Janeiro</option></select></label>';
    const profile = { ...createEmptyProfile(), state: "RJ" };
    const matches = detectProfileFields(profile);
    expect(fillMatchedFields(matches, profile).filled).toEqual(["state"]);
    expect((document.querySelector("select") as HTMLSelectElement).value).toBe("RJ");
  });
});
