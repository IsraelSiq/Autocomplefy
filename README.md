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
- Popup interface to create a vault, unlock it, edit the profile, save changes, and lock it.
- Manual current-page activation using Chrome's `activeTab` and `scripting` permissions.
- Initial semantic matching based on labels, ARIA labels, placeholders, field names/IDs, autocomplete hints, and input types.
- Fills supported inputs (`text`, `email`, `tel`, and `url`), textareas, and select controls with an existing matching option.
- Dispatches bubbling `input` and `change` events after filling.
- Automated tests for profile handling, encryption, storage, conservative matching, and safe filling.

## Current limitations

This is still an early development build, not a release candidate. The matching engine intentionally favors leaving a field empty over guessing. Each activation scans the current document once; it does not watch for controls added later or advance multi-step forms. It does not split profile values across controls such as segmented phone inputs.

## Development

Requirements: Node.js 20+ and npm.

```bash
npm install
npm test
npm run build
npm run verify:build
```

`npm run verify:build` checks `dist/` for the required files, validates the manifest version, popup entry, and required permissions, and checks the content script for top-level imports. CI uploads `dist/` as the `autocomplefy-extension` artifact.

There is no installer in this repository. To try the build, enable Developer mode at `chrome://extensions`, choose **Load unpacked**, and select `dist/` or the extracted artifact directory containing `manifest.json`.

## Security

Never commit real personal data, screenshots containing personal data, passwords, or decrypted profile exports. Test fixtures must use synthetic values only.

See [SECURITY.md](SECURITY.md) for vulnerability reporting guidance.

## License

No license is specified in this repository.
