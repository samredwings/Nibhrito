# Parking lot — deferred controls

## Local PIN authentication

The earlier PIN parking decision is historical and was superseded on 2026-12-08.

- [x] Re-enable the global web PIN setup/unlock gate when API PIN enforcement is configured.
- [x] Attach the in-memory PIN to shared API requests, paginated reads, streaming chat, and provider settings.
- [x] Verify PINs against the stored scrypt hash instead of trusting a non-empty header.
- [x] Throttle repeated incorrect PIN attempts per client address (five failures, then a 60-second lockout).
- [x] Refuse non-loopback API startup unless PIN enforcement is enabled and a profile PIN already exists.
- [ ] Multi-user accounts, distributed rate limiting, password recovery, and remote identity federation remain out of scope.

## Character Studio age and roleplay-consent controls

- Age eligibility, adult-content preference, consent-style, hard-limit, and soft-boundary controls are removed from the active character creation and prompt-generation flow.
- The former controls are deferred here for a future, separately scoped product decision; character age remains ordinary profile/story data and is not validated as an eligibility gate.
- External-provider data-sharing confirmation is separate from roleplay consent and remains active in the chat composer.

## Scene controls

- Age eligibility checks are disabled; character age remains profile/story data only.
- Scene consent and likeness/participant confirmation gates are disabled in the API, web launch flow, and standalone runtime.
- `intimateModeEnabled` remains persisted scene lifecycle state and controls phase transitions and completion; it is not an eligibility or consent gate.

## API access control

- Loopback remains the default (`127.0.0.1`) and does not require PIN enforcement.
- Before enabling LAN access, start on loopback, configure a local profile PIN, then restart with `NIBHRITO_API_HOST=0.0.0.0` and `NIBHRITO_REQUIRE_LOCAL_PIN=true`.
- Configure `NIBHRITO_CORS_ORIGINS` for the exact trusted web app origins. Do not use the development auth bypass on any exposed listener.
