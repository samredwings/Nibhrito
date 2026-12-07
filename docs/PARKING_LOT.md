# Parking lot — deferred authentication

## Local PIN authentication

- [x] Park the global PIN requirement for the current development phase.
- [x] Remove PIN prompts and PIN headers from active web flows and the shared API client.
- [x] Keep the PIN middleware, hashing/throttling implementation, and profile setup/verification routes available for future reactivation.
- [ ] Re-enable only after product requirements, deployment exposure, and an end-to-end unlock flow are agreed. Add production API and browser tests before mounting `localAuth` globally again.

## Adult-content safeguards retained

The following controls are intentionally **not disabled** by this change:

- `age >= 18` / adult-cast eligibility: required before adult scene access.
- `adultConfirmation`: explicit confirmation that a character is fictional and 18 or older.
- `consentConfirmed`: affirmative confirmation before an intimate scene starts.
- `intimateModeEnabled`: persisted scene lifecycle state used to guard phase transitions and completion; it is not a login gate.

These checks remain enforced in the UI and API. Revisit their UX or product wording separately, but do not remove server-side age eligibility or explicit consent enforcement for adult scenes.
