---
"@gnolang/gno-js-client": minor
---

Build the sign document with [`@gnolang/amino-ts`](https://github.com/gnolang/amino-ts), which renders messages from the same type information as the Go code, instead of a hand-written rendering per message type.

- Fixes signing a transaction whose `MemPackage` has `type` set, as `gnokey maketx addpkg` and `gnokey maketx run` build them: the type was rendered as `{"type_url", "value": <base64>}` where the node signs `{"@type": "/gno.MemPackageType", "value": "MPUserAll"}`, so the node refused the signature ([#288](https://github.com/gnolang/gno-js-client/issues/288)). Transactions built by `deployPackage` and `executePackage` were not affected, since they leave `type` unset.
- `decodeTxMessages` now refuses a message the node could not decode, before anything is signed: an address that is not valid bech32, coins that do not parse, an unknown public key type or malformed bytes throw `invalid <type> message: ...`. These used to be signed and then rejected by the node.
- Coins are rendered as the node reads them (sorted by denomination, without leading zeros), and a type URL alias is signed as the registered URL.
- `sortCoins` uses the `std.ParseCoins` port from amino-ts. Input that `ParseCoins` rejects, such as a zero amount or a duplicate denomination, is returned unchanged.
