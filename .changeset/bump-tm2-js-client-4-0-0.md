---
"@gnolang/gno-js-client": major
---

Bump `@gnolang/tm2-js-client` to `^4.0.0`. Breaking changes inherited from it:

- Eight more `/std.*` node errors now reject with their tm2 class instead of a generic `GnoABCIError`: the four session errors (`SessionNotFoundError`, `SessionExpiredError`, `SessionLimitError`, `SessionNotAllowedError`), `RestrictedTransferError`, `QueryTimeoutError`, `InvalidVestingScheduleError` and `VestingLockedCoinsError`. They no longer carry `type`, and `message` is the tm2 class message (e.g. `session not found error`), so match them with `instanceof`.
- Messages of the existing `/std.*` errors follow the node's `Error()` strings, e.g. `unknown request` is now `unknown request error` and `insufficient funds` is now `insufficient funds error`.
- JSON-RPC failures reject with `RPCRequestError` or `CodeExecutionRefusedError` instead of a plain `Error`.
- Account lookups reject with `AccountNotInitializedError` or `AccountDecodeError` instead of a plain `Error`, and `getAccountSequence` rejects on a malformed account response instead of returning 0.
- `ABCIAccount.BaseAccount.public_key.value` is optional (multisig keys expose `threshold` and `pubkeys`), and custom `Provider` implementations must add `simulateTx`.

Also picked up: `estimateGas` works again (the transaction was sent base64-encoded twice), `simulateTx` is available on providers and wallets, signing rejects zero, empty or missing fees, and transactions containing U+2028 or U+2029 now verify.
