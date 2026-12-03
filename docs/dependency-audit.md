# Dependency audit

Vitest was added as the required test runner. Firebase remains on the existing 13.4.0 line; no forced audit upgrade was applied because that could introduce breaking Firebase changes.

The registry-backed audit reports four high-severity findings, all in the production Firebase/Firestore dependency chain:

- `@grpc/grpc-js` `<=1.13.5`, pulled through `@firebase/firestore`, with unauthorized-certificate handling risk (`GHSA-m9gg-hp2v-232j`, CVSS 7.4).
- `@firebase/firestore`, `@firebase/firestore-compat`, and `firebase` are reported through that transitive dependency.

The registry reports only `firebase@9.14.0` as an automated fix, which would be a major downgrade and is not a safe remediation for this app. `npm view firebase version` confirms `13.4.0` is the current published version, so no non-breaking upgrade is available. Firebase remains at `13.4.0`; do not run `npm audit fix --force`. Revisit this when Firebase publishes a compatible remediation and test Auth/Firestore behavior before upgrading.
