import {
  AminoError,
  type AminoType,
  type Codec,
  type Infer,
} from "@gnolang/amino-ts";
import {
  chain,
  type CoinValue,
  gnoCodec,
} from "@gnolang/amino-ts/gno";

import type {
  Any,
} from "../../proto/index.js";

const STORAGE_DEPOSIT_EVENT_TYPE_URL = "/tm.StorageDepositEvent";
const STORAGE_UNLOCK_EVENT_TYPE_URL = "/tm.StorageUnlockEvent";

export type {
  CoinValue,
};

/** A decoded `/tm.StorageDepositEvent`. */
export interface StorageDepositEvent {
  bytesDelta: bigint
  feeDelta: CoinValue
  pkgPath: string
}

/** A decoded `/tm.StorageUnlockEvent`. `bytesDelta` is negative. */
export interface StorageUnlockEvent {
  bytesDelta: bigint
  feeRefund: CoinValue
  pkgPath: string
  refundWithheld: boolean
}

export interface StorageEvents {
  deposits: StorageDepositEvent[]
  unlocks: StorageUnlockEvent[]
  bytesDelta: bigint
  coinsDelta: CoinValue[]
}

let storageCodec: Codec | undefined;

const decodeEvent = <T extends AminoType>(type: T, ev: Any): Infer<T> => {
  try {
    return (storageCodec ??= gnoCodec()).unmarshal(type, ev.value);
  }
  catch (e) {
    throw new Error(`invalid ${ev.type_url} event: ${e instanceof AminoError ? e.message : String(e)}`, {
      cause: e,
    });
  }
};

const addCoin = (totals: Map<string, bigint>, coin: CoinValue, amount: bigint): void => {
  // A zero coin is encoded as "", which decodes to { denom: "", amount: 0n }.
  if (amount === 0n) {
    return;
  }

  totals.set(coin.denom, (totals.get(coin.denom) ?? 0n) + amount);
};

/**
 * Decodes `/tm.StorageDepositEvent` and `/tm.StorageUnlockEvent` entries from
 * ABCI events (such as `(await provider.simulateTx(tx)).response_base?.events`)
 * and aggregates net bytes and coin deltas. Withheld refunds are not subtracted
 * from `coinsDelta`, matching `gnokey`. Only the binary `Any` events returned
 * by `simulateTx` are supported, not the amino JSON events of a delivered tx.
 * @param {Any[] | null | undefined} events the ABCI events to inspect
 * @throws {Error} if a storage event's amino bytes fail to decode, or an event
 * is amino JSON (has `@type` and no `type_url`)
 */
export const parseStorageEvents = (events?: Any[] | null): StorageEvents => {
  const deposits: StorageDepositEvent[] = [];
  const unlocks: StorageUnlockEvent[] = [];
  const coinsByDenom = new Map<string, bigint>();
  let bytesDelta = 0n;

  for (const ev of events ?? []) {
    // A delivered tx's amino JSON events would otherwise yield all-zero totals.
    if (ev.type_url === undefined && "@type" in ev) {
      throw new Error("parseStorageEvents expects binary Any events from simulateTx, got amino JSON");
    }
    if (ev.type_url === STORAGE_DEPOSIT_EVENT_TYPE_URL) {
      const decoded = decodeEvent(chain.StorageDepositEvent, ev);
      deposits.push(decoded);
      bytesDelta += decoded.bytesDelta;
      addCoin(coinsByDenom, decoded.feeDelta, decoded.feeDelta.amount);
    }
    else if (ev.type_url === STORAGE_UNLOCK_EVENT_TYPE_URL) {
      const decoded = decodeEvent(chain.StorageUnlockEvent, ev);
      unlocks.push(decoded);
      bytesDelta += decoded.bytesDelta;
      if (!decoded.refundWithheld) {
        addCoin(coinsByDenom, decoded.feeRefund, -decoded.feeRefund.amount);
      }
    }
  }

  const coinsDelta: CoinValue[] = [...coinsByDenom.entries()]
    .filter(([, amount]) => amount !== 0n)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([denom, amount]) => ({
      denom,
      amount,
    }));

  return {
    deposits,
    unlocks,
    bytesDelta,
    coinsDelta,
  };
};
