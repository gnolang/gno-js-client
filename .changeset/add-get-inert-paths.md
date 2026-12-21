---
"@gnolang/gno-js-client": minor
---

Add `getInertPaths(prefix, height?)` to `GnoProvider` and `BaseGnoProvider` for querying the `vm/qinertpaths` endpoint (`VMEndpoint.INERT_PATHS`), which lists packages awaiting approval.

**Breaking change:** Custom `GnoProvider` implementations must implement `getInertPaths`. Providers extending `BaseGnoProvider` inherit it automatically and require no changes.
