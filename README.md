# Autocomplefy

**Autocomplefy** is a privacy-first browser extension that helps people complete web forms using profile information they choose to store locally.

Activate it on a page, let it inspect the form, review the proposed values, and submit the form yourself. Autocomplefy never submits forms on your behalf.

## Core principles

- **Local-first:** personal profile data stays in the browser.
- **No external services:** no telemetry, remote AI, or transmission of profile data.
- **Conservative matching:** when a field is ambiguous, leave it empty.
- **Respect existing input:** never overwrite a field that already contains a value.
- **Human in control:** the user reviews and submits every form.

## Planned profile fields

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

The extension must avoid fields that may refer to another person, such as "parent/guardian name", unless the user explicitly configures that field in a future version.

## Technology

- TypeScript
- Vite
- Chrome Extension Manifest V3
- Chrome Storage API
- Web Crypto API
- Vitest

Target browsers: Chrome and Microsoft Edge (Chromium).

## Project status

🚧 **Early development.** The encrypted profile model and local vault are implemented as the first milestone. Form detection, conservative field matching, and the user interface are still in progress. The extension is not ready for everyday use yet.

## Development

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
npm test
npm run build
```

## Security

Autocomplefy handles sensitive personal information. Security and correctness take priority over filling every field. The project will not store real user profile data in the repository, test fixtures, logs, or issue reports.

See [SECURITY.md](SECURITY.md) for vulnerability reporting guidance.

## License

License to be selected before the first public release.
