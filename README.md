# Autocomplefy

**Autocomplefy** is a privacy-first Chrome and Microsoft Edge extension that fills web forms using profile information the user chooses to keep locally.

The user activates filling manually from the extension popup, reviews the result on the page, and submits the form themselves. Autocomplefy never submits forms.

## Safety and privacy principles

- **Local-first:** the profile is encrypted before it is written to `chrome.storage.local`.
- **No external services:** no telemetry, remote AI, or transmission of profile data.
- **Conservative matching:** ambiguous fields are ignored.
- **Third-party protection:** fields that appear to request a parent, guardian, emergency contact, dependent, representative, or another person's details are excluded.
- **Respect existing input:** controls with existing values are never overwritten.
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
- Safe filling for text inputs, textareas, and select options that already exist.
- Input and change events are dispatched for compatibility with common frontend frameworks.
- Automated tests for profile handling, encryption, storage, conservative matching, and safe filling.

## Current limitations

This is still an early development build, not a release candidate. The matching engine intentionally favors leaving a field empty over guessing. Support for segmented phone inputs, dynamic controls that appear after activation, complex multi-step forms, and broader real-world form compatibility still needs dedicated implementation and testing.

The extension does not currently include an installer. Once the build and browser testing are complete, the `dist/` directory will be loaded through the browser's developer-mode extension page.

## Development

Requirements: Node.js 20+ and npm.

```bash
npm install
npm test
npm run build
```

## Security

Never commit real personal data, screenshots containing personal data, passwords, or decrypted profile exports. Test fixtures must use synthetic values only.

See [SECURITY.md](SECURITY.md) for vulnerability reporting guidance.

## License

License to be selected before the first public release.
