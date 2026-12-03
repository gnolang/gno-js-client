---
"@gnolang/gno-js-client": minor
---

Add three new provider methods for querying JSON data from the VM:

- `getPackageJSON(packagePath: string, height?: number)` queries `vm/qpkg_json` (`VMEndpoint.PACKAGE_JSON`) and returns `PackageJSON`.
- `getObjectJSON(objectId: string, height?: number)` queries `vm/qobject_json` (`VMEndpoint.OBJECT_JSON`) and returns `ObjectJSON`.
- `getTypeJSON(typeId: string, height?: number)` queries `vm/qtype_json` (`VMEndpoint.TYPE_JSON`) and returns `TypeJSON`.

All three methods return parsed JSON envelopes without decoding the underlying values. Nodes that do not support these endpoints reject the requests with `UnknownRequestError`.

**Breaking change:** Custom `GnoProvider` implementations must implement the three new methods. Providers extending `BaseGnoProvider` inherit them automatically and require no changes.
