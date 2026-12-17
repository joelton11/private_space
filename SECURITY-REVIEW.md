# Security Review

## Public source files

Seeing `chat.js`, `e2ee.js`, CSS and HTML in browser DevTools is expected. Public assets do not contain room keys or server-side secrets.

The room key is exchanged through the URL fragment and stored in `sessionStorage` for the browser tab. This is necessary for client-side decryption, but it also means browser extensions, malicious scripts and compromised devices can access decrypted content.

## Findings

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟠 HIGH | server.js | 16-16, 138-138 | Plain HTTP can expose room authentication data and permit JavaScript replacement. | 9/10 |
| 2 | 🟡 MEDIUM | src/sockets/services/roomManager.js / src/sockets/chatSocket.js | roomManager.js 30 / chatSocket.js 436 | Vault PIN has only 10,000 possibilities and no brute-force attempt limit. | 9/10 |

## Applied mitigation

The server now supports direct TLS with `HTTPS_KEY_PATH` and `HTTPS_CERT_PATH`, fail-fast HTTPS-only mode with `HTTPS_REQUIRED=true`, HSTS responses, and trusted reverse-proxy HTTPS detection with `TRUST_PROXY=true`.

Direct HTTP remains available for local development. Production deployments should enable HTTPS and configure certificates.

## Remaining recommendation

Add per-vault/per-participant attempt limits, lockouts and a high-entropy vault passphrase or separate vault key derivation before exposing vault PINs over an internet-facing production service.
