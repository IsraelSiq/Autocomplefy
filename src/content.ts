import { detectProfileFields } from "./matcher";
import { fillMatchedFields } from "./filler";
import type { UserProfile } from "./profile";

declare global {
  interface Window {
    __autocomplefyListenerInstalled?: boolean;
  }
}

if (!window.__autocomplefyListenerInstalled) {
  window.__autocomplefyListenerInstalled = true;

  chrome.runtime.onMessage.addListener((message: { type?: string; profile?: UserProfile }, _sender, sendResponse) => {
    if (message?.type !== "AUTOCOMPLEFY_FILL" || !message.profile) return false;

    try {
      const matches = detectProfileFields(message.profile);
      const result = fillMatchedFields(matches, message.profile);
      sendResponse({
        ok: true,
        filled: result.filled,
        skipped: result.skipped,
        detected: matches.length
      });
    } catch {
      sendResponse({ ok: false, error: "Não foi possível analisar os campos desta página." });
    }
    return false;
  });
}
