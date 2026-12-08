# Parking lot — deferred controls

## Local PIN authentication

- [x] Park the global PIN requirement for the current development phase.
- [x] Remove PIN prompts and PIN headers from active web flows and the shared API client.
- [x] Keep the PIN middleware, hashing/throttling implementation, and profile setup/verification routes available for future reactivation.
- [ ] Re-enable only after product requirements, deployment exposure, and an end-to-end unlock flow are agreed. Add production API and browser tests before mounting `localAuth` globally again.

## Scene controls

- Age eligibility checks are disabled; character age remains profile/story data only.
- Scene consent and likeness/participant confirmation gates are disabled in the API, web launch flow, and standalone runtime.
- `intimateModeEnabled` remains persisted scene lifecycle state and controls phase transitions and completion; it is not an eligibility or consent gate.

## API access control

- PIN authentication remains parked and is not mounted on API routes.
- The API binds to `127.0.0.1` by default. Set `NIBHRITO_API_HOST=0.0.0.0` only for a trusted LAN setup; requests then have no account/PIN authentication.
- Revisit network authentication before exposing the API beyond a private device or trusted network.
