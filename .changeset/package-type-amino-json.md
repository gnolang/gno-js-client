---
"@gnolang/gno-js-client": patch
---

Sign `MemPackage.type` (and `info`) as amino JSON, so `deployPackage`, `executePackage` and `signTransaction` produce a signature the node accepts when the package type is set (`MPUserAll`, `MPUserProd`).
