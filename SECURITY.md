# Security Policy

## Reporting a vulnerability

Please do not disclose personal information, real CPF numbers, passwords, or other sensitive data in issues.

For a suspected security vulnerability, contact the repository maintainer privately through GitHub. Include a description of the affected component, impact, and safe reproduction steps.

## Threat model

Autocomplefy is designed to reduce exposure of personal profile data while keeping form filling explicitly user-controlled.

### Protected assets

- Profile values entered in the popup, including name, CPF, phone, email, address, and profile URLs.
- The vault passphrase while it is needed to encrypt, save, or unlock the profile.
- The integrity of the encrypted profile while it is stored in the browser.

### Encryption and key derivation

- The user chooses a passphrase of at least 12 characters.
- A fresh 128-bit random salt is generated for every encrypted save.
- The encryption key is derived locally with PBKDF2-SHA-256 using 310,000 iterations.
- The profile JSON is encrypted with AES-GCM using a 256-bit derived key and a fresh 96-bit random IV.
- AES-GCM authentication causes decryption to fail if the ciphertext, salt, IV, or encrypted envelope is tampered with.
- The derived key is never persisted. The passphrase is held only in popup memory while the unlocked popup needs it, and there is no hardcoded key or server-side recovery key.
- Only the encrypted envelope is written, and only to `chrome.storage.local`. The extension has no telemetry, remote service, or network endpoint for profile data.

### In scope

- Casual inspection or copying of browser storage should reveal only the encrypted envelope.
- Offline modification of the encrypted envelope should be detected through AES-GCM authentication failure.
- A wrong passphrase should not reveal whether individual profile fields are present or correct.
- Popup feedback may identify field names and skip reasons, but must never display profile values or values already present in the page.

### Out of scope

Autocomplefy cannot protect against:

- A compromised browser, operating system, or device.
- Malicious extensions or pages with sufficient browser-level access.
- Data visible on screen while the popup or a filled form is open.
- Phishing or malicious websites receiving data after the user reviews and submits a form.
- Browser sync or backup behavior controlled by Chrome or the operating system outside this extension's storage boundary.
- Loss of access caused by a forgotten passphrase; there is intentionally no recovery mechanism.

## Security principles

- Personal profile data must remain local to the browser.
- Never commit real profile data, credentials, encryption keys, or secrets.
- Do not log personal field values.
- Never submit forms automatically.
- Prefer leaving uncertain fields empty over guessing.
