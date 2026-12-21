import { PROFILE_FIELDS, PROFILE_FIELD_LABELS, createEmptyProfile, hasProfileData } from "./profile";
import { profileVault } from "./storage";
import "./styles.css";

function getRoot(): HTMLElement {
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("Popup root element was not found.");
  return root;
}

let profile = createEmptyProfile();
let configured = false;
let unlockedPassphrase = "";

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
  fill.addEventListener("click", async () => {
    fill.disabled = true;
    showMessage(status, "Analisando os campos da página...");
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id || !tab.url || !/^https?:/.test(tab.url)) {
        throw new Error("Abra uma página comum da web antes de usar o preenchimento.");
      }
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
      const result = await chrome.tabs.sendMessage(tab.id, { type: "AUTOCOMPLEFY_FILL", profile });
      if (!result?.ok) throw new Error(result?.error ?? "Não foi possível preencher esta página.");
      const filled = Array.isArray(result.filled) ? result.filled.length : 0;
      const detected = Number(result.detected) || 0;
      showMessage(status, filled
        ? `${filled} campo(s) preenchido(s). Revise os dados antes de enviar o formulário.`
        : detected
          ? "Os campos identificados já tinham conteúdo ou não puderam ser preenchidos com segurança."
          : "Nenhum campo confiável foi identificado. Nada foi alterado.", filled ? "success" : "info");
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
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    save.disabled = true;
    showMessage(status, "Salvando com criptografia...");
    try {
      if (!unlockedPassphrase) throw new Error("Cofre bloqueado. Desbloqueie novamente para salvar.");
      await profileVault.save(profile, unlockedPassphrase);
      showMessage(status, "Perfil salvo e criptografado.", "success");
    } catch (error) {
      showMessage(status, error instanceof Error ? error.message : "Falha ao salvar o perfil.", "error");
    } finally {
      save.disabled = false;
    }
  });
  panel.append(heading, copy, form, fill, lock);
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
