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

## API network exposure

- The API defaults to loopback (`127.0.0.1`) and is intended to remain private on a single device.
- The server refuses a non-loopback bind unless `NIBHRITO_REQUIRE_LOCAL_PIN=true` is set.
- Before enabling LAN access, configure the profile PIN and set both `NIBHRITO_API_HOST=0.0.0.0` and `NIBHRITO_REQUIRE_LOCAL_PIN=true`.
- Protected API requests must carry `X-Local-PIN`. The web client keeps it in memory only; a page reload requires re-authentication. Never persist it in localStorage.
- Five incorrect PIN attempts from one client address within the attempt window trigger a 60-second in-process lockout. A successful verification clears that address's failed-attempt state. This is a single-instance local-use safeguard, not distributed rate limiting.
- A non-loopback API bind requires `NIBHRITO_REQUIRE_LOCAL_PIN=true` **and** an already-configured profile PIN. Start on loopback first, configure the PIN, then restart with LAN access enabled.
- The development bypass `NIBHRITO_ALLOW_UNAUTHENTICATED_DEV=true` must never be used on an exposed listener.
