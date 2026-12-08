---
"@gnolang/gno-js-client": minor
---

Add `getPackageMeta(packagePath, height?)` to `GnoProvider` and `BaseGnoProvider` for querying the `vm/qpkgmeta_json` endpoint (`VMEndpoint.PACKAGE_META`), along with the `PackageMeta` and `PackageMetaStatus` types.

**Breaking change:** Custom `GnoProvider` implementations must implement `getPackageMeta`. Providers extending `BaseGnoProvider` inherit it automatically and require no changes.
