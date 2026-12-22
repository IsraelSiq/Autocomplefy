import { afterEach, describe, expect, it, vi } from "vitest";
import { createEmptyProfile, type UserProfile } from "./profile";
import { BRAZILIAN_STATES, detectProfileFields } from "./matcher";
import { fillMatchedFields } from "./filler";

function syntheticProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    ...createEmptyProfile(),
    fullName: "Maria Exemplo",
    cpf: "000.000.000-00",
    phone: "+55 (11) 90000-0000",
    email: "maria.exemplo@example.invalid",
    address: "Rua Exemplo, 100",
    postalCode: "01001-000",
    city: "São Paulo",
    state: "SP",
    company: "Empresa Exemplo",
    linkedin: "https://linkedin.example.invalid/in/maria-exemplo",
    github: "https://github.example.invalid/maria-exemplo",
    ...overrides
  };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("realistic form scenarios", () => {
  it("fills standard HTML forms using labels, autocomplete, and short tokens while preserving existing values", () => {
    document.body.innerHTML = `
      <form id="signup">
        <label for="f-name">Full name</label>
        <input id="f-name" autocomplete="name">
        <label for="f-email">E-mail</label>
        <input id="f-email" type="email" value="ja.preenchido@example.invalid">
        <label for="f-rua">Rua</label>
        <input id="f-rua" name="rua">
        <label for="f-cep">CEP</label>
        <input id="f-cep" name="cep">
        <label for="f-uf">UF de residência</label>
        <input id="f-uf" name="uf_residencia" maxlength="2">
        <label for="f-linkedin">Perfil LinkedIn</label>
        <input id="f-linkedin" type="url" name="linkedin">
        <label for="f-notes">Observações gerais</label>
        <textarea id="f-notes" name="notes"></textarea>
      </form>
    `;

    const profile = syntheticProfile({ state: "São Paulo" });
    const matches = detectProfileFields(profile);
    const summary = fillMatchedFields(matches, profile);

    expect((document.getElementById("f-name") as HTMLInputElement).value).toBe("Maria Exemplo");
    expect((document.getElementById("f-email") as HTMLInputElement).value).toBe("ja.preenchido@example.invalid");
    expect((document.getElementById("f-rua") as HTMLInputElement).value).toBe("Rua Exemplo, 100");
    expect((document.getElementById("f-cep") as HTMLInputElement).value).toBe("01001-000");
    expect((document.getElementById("f-uf") as HTMLInputElement).value).toBe("SP");
    expect((document.getElementById("f-linkedin") as HTMLInputElement).value).toBe(
      "https://linkedin.example.invalid/in/maria-exemplo"
    );
    expect((document.getElementById("f-notes") as HTMLTextAreaElement).value).toBe("");

    expect(summary.filled.map((item) => item.field)).toEqual(["fullName", "address", "postalCode", "state", "linkedin"]);
    expect(summary.skipped).toEqual([{ field: "email", identifier: "E-mail", reason: "already-filled" }]);
  });

  it("updates React-style controlled inputs via the native prototype value setter and bubbling events", () => {
    document.body.innerHTML = `
      <form id="react-form">
        <label for="r-email">E-mail</label>
        <input id="r-email" type="email" name="email">
      </form>
    `;

    const form = document.getElementById("react-form") as HTMLFormElement;
    const input = document.getElementById("r-email") as HTMLInputElement;
    const nativeDescriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;

    let trackedValue = "";
    let instanceSetterCalled = false;
    Object.defineProperty(input, "value", {
      configurable: true,
      get() {
        return nativeDescriptor.get!.call(this);
      },
      set(next: string) {
        instanceSetterCalled = true;
        trackedValue = next;
        nativeDescriptor.set!.call(this, next);
      }
    });

    const receivedEvents: string[] = [];
    let reactState = "";
    form.addEventListener("input", (event) => {
      receivedEvents.push("input");
      const target = event.target as HTMLInputElement;
      if (target.value !== trackedValue) {
        reactState = target.value;
        trackedValue = target.value;
      }
    });
    form.addEventListener("change", () => {
      receivedEvents.push("change");
    });

    const profile = syntheticProfile();
    const matches = detectProfileFields(profile);
    const summary = fillMatchedFields(matches, profile);

    expect(instanceSetterCalled).toBe(false);
    expect(reactState).toBe("maria.exemplo@example.invalid");
    expect(input.value).toBe("maria.exemplo@example.invalid");
    expect(receivedEvents).toEqual(["input", "change"]);
    expect(summary.filled).toEqual([{ field: "email", identifier: "E-mail" }]);
  });

  it("fills dynamically inserted fields on subsequent activation without overwriting previous values", () => {
    document.body.innerHTML = `
      <form id="dynamic-form">
        <label>Nome completo <input name="full_name"></label>
      </form>
    `;

    const form = document.getElementById("dynamic-form") as HTMLFormElement;
    const profile = syntheticProfile();

    const firstMatches = detectProfileFields(profile);
    const firstSummary = fillMatchedFields(firstMatches, profile);
    expect(firstSummary.filled.map((item) => item.field)).toEqual(["fullName"]);

    const nameInput = form.querySelector('input[name="full_name"]') as HTMLInputElement;
    nameInput.value = "Maria Editada Manualmente";

    const dynamicGroup = document.createElement("div");
    dynamicGroup.innerHTML = `
      <label>CEP <input name="cep"></label>
      <label>Cidade <input name="cidade"></label>
    `;
    form.appendChild(dynamicGroup);

    const secondMatches = detectProfileFields(profile);
    const secondSummary = fillMatchedFields(secondMatches, profile);

    expect(nameInput.value).toBe("Maria Editada Manualmente");
    expect((form.querySelector('input[name="cep"]') as HTMLInputElement).value).toBe("01001-000");
    expect((form.querySelector('input[name="cidade"]') as HTMLInputElement).value).toBe("São Paulo");
    expect(secondSummary.filled.map((item) => item.field)).toEqual(["postalCode", "city"]);
    expect(secondSummary.skipped).toEqual([
      { field: "fullName", identifier: "Nome completo", reason: "already-filled" }
    ]);
  });

  it("handles split phone fields (DDD + number) without confusing address number fields", () => {
    document.body.innerHTML = `
      <form>
        <label>Rua <input name="rua"></label>
        <label>Número <input name="endereco_numero"></label>
        <div class="phone-split">
          <label>DDD <input name="ddd" maxlength="2"></label>
          <label>Número <input name="numero_tel" type="tel"></label>
        </div>
      </form>
    `;

    const profile = syntheticProfile({ phone: "(11) 98765-4321" });
    const matches = detectProfileFields(profile);
    const summary = fillMatchedFields(matches, profile);

    expect((document.querySelector('input[name="rua"]') as HTMLInputElement).value).toBe("Rua Exemplo, 100");
    expect((document.querySelector('input[name="endereco_numero"]') as HTMLInputElement).value).toBe("");
    expect((document.querySelector('input[name="ddd"]') as HTMLInputElement).value).toBe("11");
    expect((document.querySelector('input[name="numero_tel"]') as HTMLInputElement).value).toBe("987654321");
    expect(summary.filled).toEqual([
      { field: "address", identifier: "Rua" },
      { field: "phone", identifier: "DDD", phonePart: "areaCode" },
      { field: "phone", identifier: "Número", phonePart: "localNumber" }
    ]);
  });

  it("does not fill a property number immediately after DDD when an explicit phone field follows", () => {
    document.body.innerHTML = `
      <form>
        <label>DDD <input name="ddd" maxlength="2"></label>
        <label>Número <input name="num"></label>
        <label>Telefone <input name="telefone"></label>
      </form>
    `;

    const profile = syntheticProfile({ phone: "(11) 98765-4321" });
    const summary = fillMatchedFields(detectProfileFields(profile), profile);

    expect((document.querySelector('input[name="ddd"]') as HTMLInputElement).value).toBe("11");
    expect((document.querySelector('input[name="num"]') as HTMLInputElement).value).toBe("");
    expect((document.querySelector('input[name="telefone"]') as HTMLInputElement).value).toBe("987654321");
    expect(summary.filled).toEqual([
      { field: "phone", identifier: "DDD", phonePart: "areaCode" },
      { field: "phone", identifier: "Telefone", phonePart: "localNumber" }
    ]);
  });

  it("handles split phone fields via autocomplete tel-area-code and tel-local and preserves single 'Telefone (com DDD)' inputs", () => {
    document.body.innerHTML = `
      <form id="split-ac">
        <label>Código de área <input autocomplete="tel-area-code" name="area_code"></label>
        <label>Telefone <input autocomplete="tel-local" name="local_phone"></label>
      </form>
    `;

    const profile = syntheticProfile({ phone: "+55 21 3344-5566" });
    const splitSummary = fillMatchedFields(detectProfileFields(profile), profile);
    expect((document.querySelector('input[name="area_code"]') as HTMLInputElement).value).toBe("21");
    expect((document.querySelector('input[name="local_phone"]') as HTMLInputElement).value).toBe("33445566");
    expect(splitSummary.filled).toEqual([
      { field: "phone", identifier: "Código de área", phonePart: "areaCode" },
      { field: "phone", identifier: "Telefone", phonePart: "localNumber" }
    ]);

    document.body.innerHTML = `
      <form id="single-phone">
        <label>Telefone (com DDD) <input name="telefone"></label>
      </form>
    `;
    const singleSummary = fillMatchedFields(detectProfileFields(profile), profile);
    expect((document.querySelector('input[name="telefone"]') as HTMLInputElement).value).toBe("+55 21 3344-5566");
    expect(singleSummary.filled).toEqual([{ field: "phone", identifier: "Telefone (com DDD)" }]);

    document.body.innerHTML = `
      <form id="ddd-and-full-phone">
        <label>DDD <input name="ddd" maxlength="2"></label>
        <label>Telefone (com DDD) <input name="tel_completo"></label>
      </form>
    `;
    const fullWithDddSummary = fillMatchedFields(detectProfileFields(profile), profile);
    expect((document.querySelector('input[name="ddd"]') as HTMLInputElement).value).toBe("21");
    expect((document.querySelector('input[name="tel_completo"]') as HTMLInputElement).value).toBe("+55 21 3344-5566");
    expect(fullWithDddSummary.filled).toEqual([
      { field: "phone", identifier: "DDD", phonePart: "areaCode" },
      { field: "phone", identifier: "Telefone (com DDD)" }
    ]);

    document.body.innerHTML = `
      <form id="local-before-ddd">
        <label>Telefone <input autocomplete="tel-local" name="local_first"></label>
        <label>DDD <input autocomplete="tel-area-code" name="ddd_second"></label>
      </form>
    `;
    const reversedSummary = fillMatchedFields(detectProfileFields(profile), profile);
    expect((document.querySelector('input[name="local_first"]') as HTMLInputElement).value).toBe("33445566");
    expect((document.querySelector('input[name="ddd_second"]') as HTMLInputElement).value).toBe("21");
    expect(reversedSummary.filled).toEqual([
      { field: "phone", identifier: "Telefone", phonePart: "localNumber" },
      { field: "phone", identifier: "DDD", phonePart: "areaCode" }
    ]);

    document.body.innerHTML = `
      <form id="without-ddd-label">
        <label>DDD <input name="ddd" maxlength="2"></label>
        <label>Telefone sem DDD <input name="telefone"></label>
      </form>
    `;
    const withoutDddSummary = fillMatchedFields(detectProfileFields(profile), profile);
    expect((document.querySelector('input[name="ddd"]') as HTMLInputElement).value).toBe("21");
    expect((document.querySelector('input[name="telefone"]') as HTMLInputElement).value).toBe("33445566");
    expect(withoutDddSummary.filled).toEqual([
      { field: "phone", identifier: "DDD", phonePart: "areaCode" },
      { field: "phone", identifier: "Telefone sem DDD", phonePart: "localNumber" }
    ]);
  });

  it("matches Brazilian UF and city selects across sigla and full name without inventing missing options", () => {
    document.body.innerHTML = `
      <form id="select-full-names">
        <label>UF <select name="uf">
          <option value="">Selecione</option>
          <option value="Rio de Janeiro">Rio de Janeiro</option>
          <option value="São Paulo">São Paulo</option>
        </select></label>
        <label>Cidade <select name="cidade">
          <option value="">Selecione</option>
          <option value="sao-paulo">Sao Paulo</option>
          <option value="campinas">Campinas</option>
        </select></label>
      </form>
    `;

    const profileByCode = syntheticProfile({ state: "SP", city: "São Paulo" });
    const fullNameSummary = fillMatchedFields(detectProfileFields(profileByCode), profileByCode);
    expect((document.querySelector('select[name="uf"]') as HTMLSelectElement).value).toBe("São Paulo");
    expect((document.querySelector('select[name="cidade"]') as HTMLSelectElement).value).toBe("sao-paulo");
    expect(fullNameSummary.filled.map((item) => item.field)).toEqual(["state", "city"]);

    document.body.innerHTML = `
      <form id="select-codes">
        <label>Estado <select name="estado">
          <option value="">Selecione</option>
          <option value="PB">PB</option>
          <option value="DF">DF</option>
        </select></label>
      </form>
    `;

    const profileByFullName = syntheticProfile({ state: "Paraíba" });
    const codeSummary = fillMatchedFields(detectProfileFields(profileByFullName), profileByFullName);
    expect((document.querySelector('select[name="estado"]') as HTMLSelectElement).value).toBe("PB");
    expect(codeSummary.filled).toEqual([{ field: "state", identifier: "Estado" }]);

    // Verify every Brazilian state code resolves against a full-name select
    const allOptions = Object.values(BRAZILIAN_STATES)
      .map((name) => `<option value="${name}">${name}</option>`)
      .join("");
    for (const [code, name] of Object.entries(BRAZILIAN_STATES)) {
      document.body.innerHTML = `<label>UF <select name="uf"><option value="">Selecione</option>${allOptions}</select></label>`;
      const stateProfile = syntheticProfile({ state: code });
      const res = fillMatchedFields(detectProfileFields(stateProfile), stateProfile);
      expect(res.filled).toEqual([{ field: "state", identifier: "UF" }]);
      expect((document.querySelector("select") as HTMLSelectElement).value).toBe(name);
    }

    // Never invent an option when the state is missing from the select
    document.body.innerHTML = `
      <label>UF <select name="uf">
        <option value="">Selecione</option>
        <option value="RJ">Rio de Janeiro</option>
        <option value="MG">Minas Gerais</option>
      </select></label>
    `;
    const missingSelect = document.querySelector("select") as HTMLSelectElement;
    const missingProfile = syntheticProfile({ state: "SP" });
    const missingSummary = fillMatchedFields(detectProfileFields(missingProfile), missingProfile);
    expect(missingSelect.value).toBe("");
    expect(missingSelect.options).toHaveLength(3);
    expect(missingSummary.filled).toEqual([]);
    expect(missingSummary.skipped).toEqual([
      { field: "state", identifier: "UF", reason: "no-matching-option" }
    ]);
  });

  it("fills only the visible step in multi-step forms and advances only when the user does", () => {
    document.body.innerHTML = `
      <form id="wizard">
        <div id="step-1">
          <label>Nome completo <input name="full_name"></label>
          <label>E-mail <input type="email" name="email"></label>
          <button type="button" id="next-step">Continuar</button>
        </div>
        <div id="step-2" hidden>
          <label>CEP <input name="cep"></label>
          <label>Cidade <input name="cidade"></label>
          <label>UF <input name="uf" maxlength="2"></label>
          <button type="submit" id="finish">Finalizar</button>
        </div>
      </form>
    `;

    const nextButton = document.getElementById("next-step") as HTMLButtonElement;
    const nextClicked = vi.fn();
    nextButton.addEventListener("click", nextClicked);

    const profile = syntheticProfile();

    // Step 1 activation
    const step1Summary = fillMatchedFields(detectProfileFields(profile), profile);
    expect(step1Summary.filled.map((item) => item.field)).toEqual(["fullName", "email"]);
    expect((document.querySelector('input[name="cep"]') as HTMLInputElement).value).toBe("");
    expect((document.querySelector('input[name="cidade"]') as HTMLInputElement).value).toBe("");
    expect((document.querySelector('input[name="uf"]') as HTMLInputElement).value).toBe("");
    expect(nextClicked).not.toHaveBeenCalled();

    // User manually advances to step 2
    (document.getElementById("step-1") as HTMLDivElement).hidden = true;
    (document.getElementById("step-2") as HTMLDivElement).hidden = false;

    const step2Summary = fillMatchedFields(detectProfileFields(profile), profile);
    expect(step2Summary.filled.map((item) => item.field)).toEqual(["postalCode", "city", "state"]);
    expect((document.querySelector('input[name="cep"]') as HTMLInputElement).value).toBe("01001-000");
    expect((document.querySelector('input[name="cidade"]') as HTMLInputElement).value).toBe("São Paulo");
    expect((document.querySelector('input[name="uf"]') as HTMLInputElement).value).toBe("SP");
  });

  it("excludes third-party sections in fieldset/legend and headings while filling the user's own section", () => {
    document.body.innerHTML = `
      <form>
        <fieldset>
          <legend>Seus dados</legend>
          <label>Nome completo <input name="user_name"></label>
          <label>Telefone <input name="user_phone"></label>
        </fieldset>
        <fieldset>
          <legend>Contato de emergência</legend>
          <label>Nome completo <input name="emergency_name"></label>
          <label>Telefone <input name="emergency_phone"></label>
        </fieldset>
        <section>
          <h3>Dados do responsável</h3>
          <label>CPF <input name="guardian_cpf"></label>
          <label>E-mail <input type="email" name="guardian_email"></label>
        </section>
      </form>
    `;

    const profile = syntheticProfile();
    const matches = detectProfileFields(profile);
    const summary = fillMatchedFields(matches, profile);

    expect((document.querySelector('input[name="user_name"]') as HTMLInputElement).value).toBe("Maria Exemplo");
    expect((document.querySelector('input[name="user_phone"]') as HTMLInputElement).value).toBe("+55 (11) 90000-0000");
    expect((document.querySelector('input[name="emergency_name"]') as HTMLInputElement).value).toBe("");
    expect((document.querySelector('input[name="emergency_phone"]') as HTMLInputElement).value).toBe("");
    expect((document.querySelector('input[name="guardian_cpf"]') as HTMLInputElement).value).toBe("");
    expect((document.querySelector('input[name="guardian_email"]') as HTMLInputElement).value).toBe("");
    expect(summary.filled.map((item) => item.field)).toEqual(["fullName", "phone"]);
  });

  it("re-checks isConnected, disabled, readOnly, visibility, and value immediately before writing", () => {
    document.body.innerHTML = `
      <form>
        <label>Nome completo <input id="i-disconnected" name="full_name"></label>
        <label>E-mail <input id="i-disabled" type="email" name="email"></label>
        <label>CPF <input id="i-readonly" name="cpf"></label>
        <label>Cidade <input id="i-hidden" name="city"></label>
        <label>Empresa <input id="i-filled" name="company"></label>
        <label>CEP <input id="i-ok" name="cep"></label>
      </form>
    `;

    const profile = syntheticProfile();
    const matches = detectProfileFields(profile);
    expect(matches).toHaveLength(6);

    // Mutate DOM state between detection and writing (race condition simulation)
    const disconnected = document.getElementById("i-disconnected") as HTMLInputElement;
    const disabled = document.getElementById("i-disabled") as HTMLInputElement;
    const readonly = document.getElementById("i-readonly") as HTMLInputElement;
    const hidden = document.getElementById("i-hidden") as HTMLInputElement;
    const filled = document.getElementById("i-filled") as HTMLInputElement;
    const ok = document.getElementById("i-ok") as HTMLInputElement;

    disconnected.remove();
    disabled.disabled = true;
    readonly.readOnly = true;
    hidden.style.display = "none";
    filled.value = "Valor Secreto Digitado";

    const summary = fillMatchedFields(matches, profile);

    expect(disconnected.value).toBe("");
    expect(disabled.value).toBe("");
    expect(readonly.value).toBe("");
    expect(hidden.value).toBe("");
    expect(filled.value).toBe("Valor Secreto Digitado");
    expect(ok.value).toBe("01001-000");

    expect(summary.filled).toEqual([{ field: "postalCode", identifier: "CEP" }]);
    expect(summary.skipped).toEqual([
      { field: "fullName", identifier: "full_name", reason: "disconnected" },
      { field: "email", identifier: "E-mail", reason: "disabled" },
      { field: "cpf", identifier: "CPF", reason: "readonly" },
      { field: "city", identifier: "Cidade", reason: "hidden" },
      { field: "company", identifier: "Empresa", reason: "already-filled" }
    ]);

    // Ensure no sensitive profile or page values leak into the summary
    const serialized = JSON.stringify(summary);
    for (const value of [...Object.values(profile), "Valor Secreto Digitado"]) {
      if (value) expect(serialized).not.toContain(value);
    }
  });

  it("never triggers form submission or clicks submit, continue, or register buttons", () => {
    document.body.innerHTML = `
      <form id="checkout">
        <label>Nome completo <input name="full_name"></label>
        <label>E-mail <input type="email" name="email"></label>
        <label>Telefone <input type="tel" name="phone"></label>
        <button type="submit" id="btn-submit">Enviar</button>
        <button type="button" id="btn-continue">Continuar</button>
        <input type="submit" id="input-register" value="Cadastrar">
      </form>
    `;

    const form = document.getElementById("checkout") as HTMLFormElement;
    const submitEventSpy = vi.fn((event: Event) => event.preventDefault());
    const nativeSubmitSpy = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => {});
    const requestSubmitSpy = vi.spyOn(HTMLFormElement.prototype, "requestSubmit").mockImplementation(() => {});
    const buttonClickSpy = vi.fn();

    form.addEventListener("submit", submitEventSpy);
    for (const id of ["btn-submit", "btn-continue", "input-register"]) {
      document.getElementById(id)!.addEventListener("click", buttonClickSpy);
    }

    const profile = syntheticProfile();
    const matches = detectProfileFields(profile);
    const summary = fillMatchedFields(matches, profile);

    expect(summary.filled.map((item) => item.field)).toEqual(["fullName", "email", "phone"]);
    expect(submitEventSpy).not.toHaveBeenCalled();
    expect(nativeSubmitSpy).not.toHaveBeenCalled();
    expect(requestSubmitSpy).not.toHaveBeenCalled();
    expect(buttonClickSpy).not.toHaveBeenCalled();
  });
});
