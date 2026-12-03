---
"@gnolang/gno-js-client": minor
---

Add `getPackageJSON(packagePath: string, height?: number)` for `vm/qpkg_json` (`VMEndpoint.PACKAGE_JSON`), `getObjectJSON(objectId: string, height?: number)` for `vm/qobject_json` (`VMEndpoint.OBJECT_JSON`), and `getTypeJSON(typeId: string, height?: number)` for `vm/qtype_json` (`VMEndpoint.TYPE_JSON`). They return parsed `PackageJSON`, `ObjectJSON`, and `TypeJSON` envelopes respectively, without decoding values. Nodes without the endpoints reject with `UnknownRequestError`. Breaking for custom `GnoProvider` implementations: the interface now requires `getPackageJSON`, `getObjectJSON` and `getTypeJSON`. Providers extending `BaseGnoProvider` inherit them and need no change.
