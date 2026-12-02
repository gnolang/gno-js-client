import {
  AminoError,
  type Codec,
} from "@gnolang/amino-ts";
import {
  formatCoins,
  gnoCodec,
  parseCoins,
  std,
} from "@gnolang/amino-ts/gno";
import {
  PubKeySecp256k1,
  Secp256k1PubKeyType,
} from "@gnolang/tm2-js-client";

import {
  Any,
} from "../../proto/index.js";

/** Sorts a coin string by denomination and normalizes amounts, as `std.ParseCoins` does, leaving unparseable input unchanged. */
export const sortCoins = (coins: string): string => {
  try {
    return formatCoins(parseCoins(coins));
  }
  catch {
    return coins;
  }
};

/**
 * Converts a fund map to a concatenated string representation ("<value><denomination>")
 * @param funds
 */
export const fundsToCoins = (funds?: Map<string, number>): string => {
  if (!funds) {
    return "";
  }

  return [...funds]
    .filter(([denomination, amount]) => {
      if (amount < 0) {
        throw new Error(`invalid coin amount: ${amount}${denomination}`);
      }

      return amount !== 0;
    })
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([denomination, amount]) => `${amount}${denomination}`)
    .join(",");
};

/**
 * This is constant for now,
 * but should be fetched as an estimation
 * from the Tendermint node once this functionality
 * is available.
 *
 * Each package call / deployment
 * costs a fixed 1 GNOT
 * https://github.com/gnolang/gno/issues/649
 */
export const defaultTxFee = "1000000ugnot"; // 1 GNOT

export const PUB_KEY_SECP256K1_TYPE_URL = Secp256k1PubKeyType;

/**
 * Wraps a compressed secp256k1 public key into the TM2 protobuf Any format.
 * @param {Uint8Array} rawPubKeyBytes the compressed secp256k1 public key bytes
 */
export const secp256k1PubKeyToAny = (rawPubKeyBytes: Uint8Array): Any => ({
  type_url: PUB_KEY_SECP256K1_TYPE_URL,
  value: PubKeySecp256k1.encode({
    key: rawPubKeyBytes,
  }).finish(),
});

let signCodec: Codec | undefined;

/**
 * Decodes (and unrolls) Transaction messages into their Amino JSON objects,
 * the form the node signs. Every message type of tm2 and gno.land is supported.
 * @param {Any[]} messages the encoded transaction messages
 * @throws {Error} if a message type is not a registered `std.Msg`, or its bytes do not decode
 */
export const decodeTxMessages = (messages: Any[]): unknown[] => {
  const cdc = signCodec ??= gnoCodec();

  return messages.map((m: Any) => {
    let resolved: ReturnType<Codec["resolveTypeUrl"]>;
    try {
      resolved = cdc.resolveTypeUrl(m.type_url);
      cdc.assertImplements(std.Msg, resolved.typeUrl);
    }
    catch {
      throw new Error(`unsupported message type ${m.type_url}`);
    }
    const {
      typeUrl,
      type,
    } = resolved;

    try {
      return JSON.parse(cdc.marshalJSONAny({
        typeUrl,
        value: cdc.unmarshal(type, m.value),
      }));
    }
    catch (e) {
      throw new Error(`invalid ${m.type_url} message: ${e instanceof AminoError ? e.message : String(e)}`, {
        cause: e,
      });
    }
  });
};
