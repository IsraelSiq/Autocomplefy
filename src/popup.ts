import { PROFILE_FIELDS, PROFILE_FIELD_LABELS, createEmptyProfile, hasProfileData } from "./profile";
import { profileVault } from "./storage";
import type { FilledFieldReport, SkipReason, SkippedFieldReport } from "./filler";
import "./styles.css";

function getRoot(): HTMLElement {
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("Popup root element was not found.");
  return root;
}

let profile = createEmptyProfile();
let configured = false;
let unlockedPassphrase = "";

const SKIP_REASON_LABELS: Record<SkipReason, string> = {
  disconnected: "campo removido da página",
  disabled: "campo desativado",
  readonly: "campo somente leitura",
  hidden: "campo oculto",
  "already-filled": "já tinha conteúdo",
  "empty-profile-value": "sem valor no perfil",
  "invalid-phone-format": "telefone do perfil em formato não reconhecido",
  "no-matching-option": "sem opção correspondente",
  "unsupported-control": "tipo de campo não suportado"
};

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function renderShell(): { panel: HTMLElement; status: HTMLElement } {
  getRoot().replaceChildren();
  const shell = element("main", "shell");
  const header = element("header", "header");
  const brand = element("div", "brand");
  const mark = element("span", "brand-mark");
  mark.textContent = "A";
  const heading = element("div");
  const title = element("h1");
  title.textContent = "Autocomplefy";
  const subtitle = element("p", "subtitle");
  subtitle.textContent = "Seus dados, sob seu controle.";
  heading.append(title, subtitle);
  brand.append(mark, heading);
  header.append(brand);
  const status = element("p", "status");
  status.setAttribute("role", "status");
  const panel = element("section", "panel");
  shell.append(header, status, panel);
  getRoot().append(shell);
  return { panel, status };
}

function showMessage(target: HTMLElement, message: string, kind: "error" | "success" | "info" = "info"): void {
  target.textContent = message;
  target.dataset.kind = kind;
}

function describeReportField(report: FilledFieldReport | SkippedFieldReport): string {
  const fieldLabel = PROFILE_FIELD_LABELS[report.field];
  const phonePart = report.phonePart === "areaCode" ? " — DDD" : report.phonePart === "localNumber" ? " — número" : "";
  return `${fieldLabel}${phonePart}`;
}

function appendReportList(
  container: HTMLElement,
  title: string,
  entries: Array<FilledFieldReport | SkippedFieldReport>,
  skipped: boolean
): void {
  if (entries.length === 0) return;
  const heading = element("h3");
  heading.textContent = title;
  const list = element("ul");
  for (const entry of entries) {
    const item = element("li");
    const name = element("strong");
    name.textContent = describeReportField(entry);
    item.append(name);
    if (skipped && "reason" in entry) {
      const reason = element("span");
      reason.textContent = SKIP_REASON_LABELS[entry.reason] ?? "não pôde ser preenchido com segurança";
      item.append(reason);
    }
    list.append(item);
  }
  container.append(heading, list);
}

function renderFillReport(
  container: HTMLElement,
  filled: FilledFieldReport[],
  skipped: SkippedFieldReport[]
): void {
  container.replaceChildren();
  if (filled.length === 0 && skipped.length === 0) {
    container.hidden = true;
    return;
  }

  container.hidden = false;
  appendReportList(container, "Campos preenchidos", filled, false);
  appendReportList(container, "Campos ignorados", skipped, true);
  const note = element("p", "report-note");
  note.textContent = "A lista mostra apenas nomes de campos e motivos, nunca valores do perfil ou da página.";
  container.append(note);
}

function blockedTabMessage(url: string | undefined): string | null {
  if (!url) return "Não foi possível identificar a aba atual. Abra uma página comum da web e tente novamente.";
  if (!/^https?:/i.test(url)) {
    return "O Chrome bloqueia extensões em páginas internas, abas chrome:// e outros esquemas protegidos. Abra uma página comum da web e tente novamente.";
  }

  try {
    const { hostname } = new URL(url);
    if (hostname === "chromewebstore.google.com" || hostname === "chrome.google.com") {
      return "A Chrome Web Store não permite preenchimento por extensões. Abra uma página comum da web e tente novamente.";
    }
  } catch {
    return "Não foi possível identificar o endereço da aba atual. Abra uma página comum da web e tente novamente.";
  }
  return null;
}

function renderPasswordScreen(): void {
  const { panel, status } = renderShell();
  const heading = element("h2");
  heading.textContent = configured ? "Desbloquear seu perfil" : "Criar seu cofre";
  const copy = element("p", "help");
  copy.textContent = configured
    ? "Digite sua senha para acessar os dados criptografados neste navegador."
    : "Escolha uma senha com pelo menos 12 caracteres. Ela não será enviada nem armazenada.";
  const form = element("form", "form");
  const passwordLabel = element("label");
  passwordLabel.textContent = "Senha do cofre";
  const password = element("input");
  password.type = "password";
  password.autocomplete = configured ? "current-password" : "new-password";
  password.minLength = 12;
  password.required = true;
  passwordLabel.append(password);
  const confirmLabel = element("label");
  confirmLabel.textContent = "Confirmar senha";
  const confirm = element("input");
  confirm.type = "password";
  confirm.autocomplete = "new-password";
  confirm.minLength = 12;
  confirm.required = !configured;
  confirmLabel.append(confirm);
  if (configured) confirmLabel.hidden = true;
  const submit = element("button", "primary");
  submit.type = "submit";
  submit.textContent = configured ? "Desbloquear" : "Criar cofre";
  form.append(passwordLabel, confirmLabel, submit);
  panel.append(heading, copy, form);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submit.disabled = true;
    showMessage(status, configured ? "Desbloqueando..." : "Criptografando perfil...");
    try {
      if (configured) {
        const unlocked = await profileVault.unlock(password.value);
        if (!unlocked) throw new Error("Cofre não encontrado.");
        profile = unlocked;
        unlockedPassphrase = password.value;
      } else {
        if (password.value !== confirm.value) throw new Error("As senhas não conferem.");
        await profileVault.save(profile, password.value);
        unlockedPassphrase = password.value;
        configured = true;
      }
      renderProfileScreen();
    } catch (error) {
      showMessage(status, error instanceof Error ? error.message : "Não foi possível acessar o cofre.", "error");
      submit.disabled = false;
    }
  });
  password.focus();
}

function renderProfileScreen(): void {
  const { panel, status } = renderShell();
  const heading = element("h2");
  heading.textContent = "Meu perfil";
  const copy = element("p", "help");
  copy.textContent = "Preencha apenas os dados que deseja reutilizar. Tudo fica criptografado neste navegador.";
  const form = element("form", "form profile-form");
  const grid = element("div", "field-grid");
  let fillAction: HTMLButtonElement | null = null;
  let vaultMutationInProgress = false;

  for (const field of PROFILE_FIELDS) {
    const label = element("label", "field");
    label.textContent = PROFILE_FIELD_LABELS[field];
    const input = element("input");
    input.name = field;
    input.type = field === "email" ? "email" : "text";
    input.autocomplete = "off";
    input.value = profile[field];
    input.maxLength = field === "address" ? 240 : 160;
    input.addEventListener("input", () => {
      profile[field] = input.value;
      if (fillAction) fillAction.disabled = !hasProfileData(profile);
    });
    label.append(input);
    grid.append(label);
  }

  const save = element("button", "primary");
  save.type = "submit";
  save.textContent = "Salvar perfil criptografado";
  const note = element("p", "privacy-note");
  note.textContent = "O Autocomplefy nunca envia formulários. Você sempre revisa e confirma os dados no próprio site.";
  form.append(grid, save, note);

  const fill = element("button", "primary");
  fill.type = "button";
  fillAction = fill;
  fill.textContent = "Preencher página atual";
  fill.disabled = !hasProfileData(profile);

  const results = element("section", "fill-results");
  results.hidden = true;
  results.setAttribute("aria-live", "polite");

  fill.addEventListener("click", async () => {
    fill.disabled = true;
    results.replaceChildren();
    results.hidden = true;
    showMessage(status, "Analisando os campos da página...");
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const blockedMessage = blockedTabMessage(tab?.url);
      if (!tab?.id || blockedMessage) {
        throw new Error(blockedMessage ?? "Não foi possível identificar a aba atual.");
      }
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
      const result = await chrome.tabs.sendMessage(tab.id, { type: "AUTOCOMPLEFY_FILL", profile });
      if (!result?.ok) throw new Error(result?.error ?? "Não foi possível preencher esta página.");

      const filled = Array.isArray(result.filled) ? result.filled as FilledFieldReport[] : [];
      const skipped = Array.isArray(result.skipped) ? result.skipped as SkippedFieldReport[] : [];
      const detected = Number(result.detected) || 0;
      renderFillReport(results, filled, skipped);
      showMessage(status, filled.length
        ? `${filled.length} campo(s) preenchido(s). Revise os dados antes de enviar o formulário.`
        : detected
          ? "Os campos identificados já tinham conteúdo ou não puderam ser preenchidos com segurança."
          : "Nenhum campo confiável foi identificado. Nada foi alterado.", filled.length ? "success" : "info");
    } catch (error) {
      showMessage(status, error instanceof Error ? error.message : "Falha ao analisar esta página.", "error");
    } finally {
      fill.disabled = !hasProfileData(profile);
    }
  });

  const lock = element("button", "secondary");
  lock.type = "button";
  lock.textContent = "Bloquear cofre";
  lock.addEventListener("click", () => {
    profile = createEmptyProfile();
    unlockedPassphrase = "";
    renderPasswordScreen();
  });

  const clear = element("button", "secondary danger");
  clear.type = "button";
  clear.textContent = "Apagar cofre";
  clear.addEventListener("click", async () => {
    if (vaultMutationInProgress) return;
    const confirmed = window.confirm(
      "Apagar permanentemente o cofre criptografado deste navegador? Esta ação não pode ser desfeita."
    );
    if (!confirmed) return;

    vaultMutationInProgress = true;
    clear.disabled = true;
    save.disabled = true;
    showMessage(status, "Apagando cofre local...");
    try {
      await profileVault.clear();
      configured = false;
      profile = createEmptyProfile();
      unlockedPassphrase = "";
      renderPasswordScreen();
    } catch {
      vaultMutationInProgress = false;
      clear.disabled = false;
      save.disabled = false;
      showMessage(status, "Não foi possível apagar o cofre local.", "error");
    }
  });

  const actions = element("div", "vault-actions");
  actions.append(lock, clear);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (vaultMutationInProgress) return;

    vaultMutationInProgress = true;
    save.disabled = true;
    clear.disabled = true;
    showMessage(status, "Salvando com criptografia...");
    try {
      if (!unlockedPassphrase) throw new Error("Cofre bloqueado. Desbloqueie novamente para salvar.");
      await profileVault.save(profile, unlockedPassphrase);
      showMessage(status, "Perfil salvo e criptografado.", "success");
    } catch (error) {
      showMessage(status, error instanceof Error ? error.message : "Falha ao salvar o perfil.", "error");
    } finally {
      vaultMutationInProgress = false;
      save.disabled = false;
      clear.disabled = false;
    }
  });
  panel.append(heading, copy, form, fill, results, actions);
}

async function start(): Promise<void> {
  try {
    configured = await profileVault.isConfigured();
    renderPasswordScreen();
  } catch {
    const { status } = renderShell();
    showMessage(status, "Não foi possível acessar o armazenamento local.", "error");
  }
}

void start();
