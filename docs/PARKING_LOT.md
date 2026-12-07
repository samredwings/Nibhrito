# Parking lot — deferred controls

## Local PIN authentication

- [x] Park the global PIN requirement for the current development phase.
- [x] Remove PIN prompts and PIN headers from active web flows and the shared API client.
- [x] Keep the PIN middleware, hashing/throttling implementation, and profile setup/verification routes available for future reactivation.
- [ ] Re-enable only after product requirements, deployment exposure, and an end-to-end unlock flow are agreed. Add production API and browser tests before mounting `localAuth` globally again.

## Scene controls

- `age` remains character profile data and does not restrict scene access.
- The scene-level consent confirmation gate has been removed from the API, web launch flow, and standalone runtime.
- `intimateModeEnabled` remains persisted scene lifecycle state and controls phase transitions and completion.
