---
"@gnolang/gno-js-client": minor
---

Add `parseStorageEvents` to decode `/tm.StorageDepositEvent` and `/tm.StorageUnlockEvent` entries from ABCI events (for example, `parseStorageEvents((await wallet.simulateTx(tx)).response_base?.events)`).

- Returns decoded `deposits` and `unlocks` along with aggregated `bytesDelta` (`bigint`) and per-denomination `coinsDelta` (`CoinValue[]`, sorted by denomination with zero totals dropped and negative amounts representing net refunds).
- Omits refunds where `refundWithheld` is `true` from `coinsDelta`, matching `gnokey` (`GetStorageInfo`).
- Exports the `StorageEvents`, `StorageDepositEvent`, `StorageUnlockEvent` and `CoinValue` (`{ denom: string, amount: bigint }`) types.
