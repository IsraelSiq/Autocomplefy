import { afterEach, describe, expect, it } from "vitest";
import { createEmptyProfile } from "./profile";
import {
  BRAZILIAN_STATES,
  detectProfileFields,
  resolveBrazilianState,
  splitBrazilianPhone
} from "./matcher";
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

  it("matches short tokens (uf, tel, rua) with word boundaries without false positives", () => {
    document.body.innerHTML = `
      <label>UF de residência <input name="uf_residencia"></label>
      <label>Tel. comercial <input name="tel_comercial"></label>
      <label>Rua / Avenida <input name="rua_principal"></label>
      <label>Hotel favorito <input name="hotel"></label>
      <label>Sufixo do código <input name="sufixo"></label>
      <label>Mensuração <input name="mensuracao"></label>
    `;
    const profile = {
      ...createEmptyProfile(),
      state: "SP",
      phone: "(11) 90000-0000",
      address: "Rua Exemplo, 100"
    };
    const matches = detectProfileFields(profile);
    expect(matches.map((match) => match.field)).toEqual(["state", "phone", "address"]);
  });

  it("does not match third-party or ambiguous fields", () => {
    document.body.innerHTML = `
      <label>Nome do responsável <input name="guardian_name"></label>
      <label>Nome <input name="name"></label>
      <label>Nome do contato <input name="contact_name"></label>
    `;
    const profile = { ...createEmptyProfile(), fullName: "Pessoa Teste" };
    expect(detectProfileFields(profile)).toHaveLength(0);
  });

  it("excludes fields inside third-party fieldsets and ancestor headings", () => {
    document.body.innerHTML = `
      <fieldset>
        <legend>Contato de emergência</legend>
        <label>Telefone <input name="emergency_phone"></label>
        <label>Nome completo <input name="emergency_name"></label>
      </fieldset>
      <section>
        <h3>Dados do responsável</h3>
        <label>E-mail <input type="email" name="guardian_email"></label>
      </section>
    `;
    const profile = {
      ...createEmptyProfile(),
      fullName: "Pessoa Teste",
      phone: "(11) 90000-0000",
      email: "pessoa@example.invalid"
    };
    expect(detectProfileFields(profile)).toHaveLength(0);
  });

  it("does not leak an earlier third-party heading into a subsequent named fieldset", () => {
    document.body.innerHTML = `
      <form>
        <h3>Contato de emergência</h3>
        <fieldset>
          <label>Telefone <input name="emergency_phone"></label>
        </fieldset>
        <fieldset>
          <legend>Seus dados</legend>
          <label>Telefone <input name="personal_phone"></label>
        </fieldset>
      </form>
    `;
    const profile = { ...createEmptyProfile(), phone: "(11) 90000-0000" };
    const matches = detectProfileFields(profile);
    expect(matches).toHaveLength(1);
    expect(matches[0].element.getAttribute("name")).toBe("personal_phone");
  });

  it("excludes fields in a neutrally named fieldset nested inside a third-party section", () => {
    document.body.innerHTML = `
      <section>
        <h3>Contato de emergência</h3>
        <fieldset>
          <legend>Telefone</legend>
          <label>Telefone <input name="nested_emergency_phone"></label>
        </fieldset>
      </section>
    `;
    const profile = { ...createEmptyProfile(), phone: "(11) 90000-0000" };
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

  it("ignores unsupported phone subparts such as extension, country code, prefix, and suffix", () => {
    document.body.innerHTML = `
      <form>
        <label>Tel. ramal <input autocomplete="tel-extension" name="tel_ramal"></label>
        <label>DDI <input autocomplete="tel-country-code" name="tel_ddi"></label>
        <label>Prefixo <input autocomplete="tel-local-prefix" name="tel_prefix"></label>
        <label>Sufixo <input autocomplete="tel-local-suffix" name="tel_suffix"></label>
      </form>
    `;
    const profile = { ...createEmptyProfile(), phone: "+55 (11) 98765-4321" };
    expect(detectProfileFields(profile)).toHaveLength(0);
  });

  it("fills only empty controls, returns detailed reports without values, and never submits the form", () => {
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
    expect(summary.filled).toEqual([{ field: "fullName", identifier: "Nome completo" }]);
    expect(summary.skipped).toEqual([{ field: "email", identifier: "E-mail", reason: "already-filled" }]);
    const serialized = JSON.stringify(summary);
    expect(serialized).not.toContain("Pessoa Teste");
    expect(serialized).not.toContain("pessoa@example.invalid");
    expect(serialized).not.toContain("already@filled.invalid");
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
    expect(fillMatchedFields(matches, profile).filled).toEqual([{ field: "state", identifier: "Estado" }]);
    expect((document.querySelector("select") as HTMLSelectElement).value).toBe("RJ");
  });

  it("resolves all 27 Brazilian states by code and full name", () => {
    expect(Object.keys(BRAZILIAN_STATES)).toHaveLength(27);
    for (const [code, name] of Object.entries(BRAZILIAN_STATES)) {
      expect(resolveBrazilianState(code)).toEqual({ code, name });
      expect(resolveBrazilianState(code.toLowerCase())).toEqual({ code, name });
      expect(resolveBrazilianState(name)).toEqual({ code, name });
      expect(resolveBrazilianState(name.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))).toEqual({ code, name });
    }
    expect(resolveBrazilianState("XX")).toBeNull();
  });

  it("splits Brazilian phone numbers with and without country code", () => {
    expect(splitBrazilianPhone("(11) 98765-4321")).toEqual({ areaCode: "11", localNumber: "987654321" });
    expect(splitBrazilianPhone("+55 (21) 3344-5566")).toEqual({ areaCode: "21", localNumber: "33445566" });
    expect(splitBrazilianPhone("5531999998888")).toEqual({ areaCode: "31", localNumber: "999998888" });
    expect(splitBrazilianPhone("98765-4321")).toBeNull();
  });
});
