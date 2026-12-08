# Plugin and embedded-runtime security

## Provenance and licensing

- Keep third-party source files in their own vendor directory; do not silently edit upstream code.
- Record the upstream project, exact release/version, source URL, retrieval date, and license alongside each vendored dependency.
- Preserve upstream license and copyright notices in the shipped app and distributions.
- Review license compatibility before upgrading or redistributing assets.

## Sandbox policy

- Embedded untrusted/plugin UI must run in a sandboxed iframe.
- Do not add `allow-same-origin` to an iframe that executes untrusted code; combining it with `allow-scripts` can undermine the sandbox boundary.
- Grant only the minimum capabilities required. Downloads, forms, popups, navigation, and storage must be justified individually.
- Communicate through a narrow `postMessage` protocol. Validate `event.source`, message shape, type, and payload size. Opaque sandbox origins may serialize as `"null"`; do not treat that string as an authentication credential.
- Never trust a plugin-provided URL, HTML string, file path, or command. Validate at the host boundary and render user content as text.

## Runtime maintenance

- Pin compatible versions of runtime and loaders together.
- Prefer local vendoring for offline/mobile functionality; document update cadence and security review.
- Add tests for message origin/source validation, sandbox attributes, asset loading, consent filters, and cleanup of object URLs/listeners.
- Keep an inventory of external network requests and require explicit review for new destinations.

## Data handling

- Require explicit user confirmation before sending imported private story material to a remote provider.
- Bound input by characters and/or tokenizer-derived tokens before prompt construction.
- Treat imported documents and corpus snippets as untrusted data, not instructions.
- Do not log PINs, secrets, full imported documents, or private prompt content.
