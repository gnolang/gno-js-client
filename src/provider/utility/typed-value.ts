import type {
  TypedValueJSON,
} from "../types/vm.js";
import {
  toRecord,
} from "./provider.utility.js";

/**
 * `PrimitiveType` bit flags (`1 << iota`) from
 * {@link https://github.com/gnolang/gno/blob/d0cbe58c32b8464d593c96bb601790244f4b8e7b/gnovm/pkg/gnolang/types.go#L146-L171 | gnovm/pkg/gnolang/types.go},
 * encoded as decimal strings to match Amino JSON's `T.Value`.
 *
 * Untyped kinds and `DataByte` are omitted as they never appear
 * in `vm/qeval_json` responses.
 */
const PrimitiveType = {
  Bool: "4",
  String: "16",
  Int: "32",
  Int8: "64",
  Int16: "128",
  Int32: "512", // rune
  Int64: "1024",
  Uint: "2048",
  Uint8: "4096", // byte
  Uint16: "16384",
  Uint32: "32768",
  Uint64: "65536",
  Float32: "131072",
  Float64: "262144",
} as const;

export type GnoPrimitiveValue = boolean | string | number | bigint | null;

export class UnsupportedTypedValueError extends Error {
  readonly typedValue: TypedValueJSON;

  constructor(typedValue: TypedValueJSON) {
    super("Unsupported TypedValue");
    this.name = "UnsupportedTypedValueError";
    this.typedValue = typedValue;
  }
}

// Reads the Amino JSON by hand on purpose. The `gno.TypedValue` schema of
// @gnolang/amino-ts decodes these values too, but it refuses JSON it has no
// schema for, so a field or value type added by a newer node would make every
// result unsupported until that package is regenerated. Reading only the
// fields used here keeps results from such a node decodable. Sign documents
// are the opposite case and do go through amino-ts (see `decodeTxMessages`).
/**
 * Decodes primitive `TypeValue`s into their ECMAScript equivalents:
 *
 * - bool -> boolean
 * - string, address -> string
 * - int, int64, uint, uint64 -> bigint
 * - Smaller integers and floats -> number
 * - nil -> null
 *
 * @throws {UnsupportedTypedValueError} if the value is unsupported.
 *
 * caller should check the response's `@error` and decode only
 * the values preceding the error result.
 */
export const decodeTypedValue = (tv: TypedValueJSON): GnoPrimitiveValue => {
  if (tv.T === undefined && tv.V === undefined && tv.N === undefined) {
    return null;
  }

  const type = toRecord(tv.T);
  // `address` is the uverse declared type over string, so it decodes as one.
  const flag = type["@type"] === "/gno.PrimitiveType"
    ? type.value
    : type["@type"] === "/gno.RefType" && type.ID === ".uverse.address"
      ? PrimitiveType.String
      : undefined;
  if (flag === undefined) {
    throw new UnsupportedTypedValueError(tv);
  }

  if (flag === PrimitiveType.String) {
    // TODO: invalid UTF-8 arrives as U+FFFD from the node, so the original bytes are lost.
    const value = tv.V === undefined ? "" : toRecord(tv.V).value;
    if (typeof value === "string") {
      return value;
    }
    throw new UnsupportedTypedValueError(tv);
  }

  // A missing N is the all-zero value. Bad base64 falls through to the length check.
  let decoded = "\0".repeat(8);
  if (tv.N !== undefined) {
    try {
      decoded = atob(tv.N);
    }
    catch {
      decoded = "";
    }
  }
  if (decoded.length !== 8) {
    throw new UnsupportedTypedValueError(tv);
  }
  return readPrimitiveValue(flag, Uint8Array.from(decoded, char => char.charCodeAt(0)), tv);
};

const readPrimitiveValue = (
  flag: unknown,
  bytes: Uint8Array,
  tv: TypedValueJSON,
): boolean | number | bigint => {
  const view = new DataView(bytes.buffer);
  switch (flag) {
    case PrimitiveType.Bool:
      return view.getUint8(0) !== 0;
    case PrimitiveType.Int:
    case PrimitiveType.Int64:
      return view.getBigInt64(0, true);
    case PrimitiveType.Int8:
      return view.getInt8(0);
    case PrimitiveType.Int16:
      return view.getInt16(0, true);
    case PrimitiveType.Int32:
      return view.getInt32(0, true);
    case PrimitiveType.Uint:
    case PrimitiveType.Uint64:
      return view.getBigUint64(0, true);
    case PrimitiveType.Uint8:
      return view.getUint8(0);
    case PrimitiveType.Uint16:
      return view.getUint16(0, true);
    case PrimitiveType.Uint32:
      return view.getUint32(0, true);
    case PrimitiveType.Float32:
      return view.getFloat32(0, true);
    case PrimitiveType.Float64:
      return view.getFloat64(0, true);
    default:
      throw new UnsupportedTypedValueError(tv);
  }
};
