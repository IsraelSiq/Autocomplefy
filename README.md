# Autocomplefy

**Autocomplefy** is a privacy-first Chrome and Microsoft Edge extension that fills web forms using profile information the user chooses to keep locally.

The user activates filling manually from the extension popup, reviews the result on the page, and submits the form themselves. Autocomplefy never submits forms.

## Safety and privacy principles

- **Local-first:** the profile is encrypted before it is written to `chrome.storage.local`.
- **No external services:** the extension uses no telemetry or remote AI and does not send profile data to an external service. When you activate filling, the extension passes the profile to its content script in the current tab to fill matching fields.
- **Conservative matching:** ambiguous fields and hidden, disabled, read-only, or inert controls are skipped.
- **Third-party protection:** fields that appear to request a parent, guardian, emergency contact, dependent, representative, or another person's details are excluded.
- **Respect existing input:** controls with non-whitespace values are never overwritten.
- **Human in control:** the extension only fills fields after an explicit click. It never clicks submit, register, continue, or other page actions.
- **No plaintext persistence:** the passphrase is held only in popup memory while it is open; profile values are stored encrypted.

## Profile fields

- Full name
- CPF
- Phone
- Email
- Address
- ZIP code (CEP)
- City
- State
- Company
- LinkedIn
- GitHub

## Current implementation

- Encrypted profile vault using AES-256-GCM and PBKDF2-SHA-256.
- Popup interface to create a vault, unlock it, edit the profile, save changes, lock it, review filled/skipped field feedback, and clear the vault after confirmation.
- Manual current-page activation using Chrome's `activeTab` and `scripting` permissions.
- Semantic matching based on labels, ARIA labels, placeholders, field names/IDs, autocomplete hints, and input types. Section headings, fieldset legends, and group labels help identify and skip fields that ask for someone else's details.
- Fills supported inputs (`text`, `email`, `tel`, and `url`), textareas, and select controls with an existing matching option.
- For Brazilian states, matches existing select options by UF abbreviation or full state name, using the option's value or text.
- Splits Brazilian phone numbers into the area code (DDD) and local number when matching separate controls for those parts.
- Dispatches bubbling `input` and `change` events after filling.
- Automated tests for profile handling, encryption, storage, conservative matching, and safe filling.

## Current limitations

This is still an early development build, not a release candidate. The matching engine intentionally favors leaving a field empty over guessing. Each activation scans the current document once; it does not watch for controls added later or advance multi-step forms. Separate phone fields for country codes (DDI), extensions, local prefixes, and local suffixes are not supported.

## Development

Requirements: Node.js 20+ and npm.

```bash
npm install
npm test
npm run build
npm run verify:build
npm run package
```

`npm run verify:build` checks `dist/` for the required files, validates the manifest version, popup entry, required permissions, and MV3 icons, and checks the content script for top-level imports. `npm run package` builds the extension and writes `autocomplefy-extension.zip`; the zip is only a transport package, not a signed installer. CI also uploads `dist/` as the `autocomplefy-extension` artifact.

### Install in Chrome

1. Run `npm install`.
2. Run `npm run package` (or download and extract the CI artifact).
3. Extract `autocomplefy-extension.zip`.
4. Open `chrome://extensions` and enable **Developer mode**.
5. Choose **Load unpacked** and select the extracted directory containing `manifest.json` (or this repository's `dist/` directory after a local build).

There is intentionally no `.exe` or `.crx` installer here: Chrome blocks unsigned install packages, while an unpacked development directory can be inspected and loaded directly.

## Encryption and threat model

At rest, the profile is encrypted with a key derived from the user's passphrase using PBKDF2-SHA-256 with 310,000 iterations and a fresh random salt. Encryption uses AES-GCM with a 256-bit key and a fresh random IV. There is no hardcoded key, no server-side key escrow, and no plaintext profile persistence; data is written only to `chrome.storage.local`.

This protects the stored profile against casual inspection or copying of browser storage. It does not protect data while the popup is unlocked, nor against a compromised browser or operating system, malicious extensions with broad access, phishing pages, or someone observing the screen. See [SECURITY.md](SECURITY.md) for the complete threat model.

## Security

Never commit real personal data, screenshots containing personal data, passwords, or decrypted profile exports. Test fixtures must use synthetic values only.

See [SECURITY.md](SECURITY.md) for vulnerability reporting guidance.

## License

No license is specified in this repository.
