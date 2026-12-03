import {
  readFileSync,
} from "node:fs";

import {
  describe,
  expect,
  test,
} from "vitest";

import {
  Any,
  parseStorageEvents,
} from "../index.js";

interface StorageEventVector {
  name: string
  type_url: string
  value: string
}

const vectors: StorageEventVector[] = JSON.parse(
  readFileSync(new URL("./testdata/storage-events.json", import.meta.url), "utf8"),
);

const eventByName = (name: string): Any => {
  const vector = vectors.find(v => v.name === name);
  if (!vector) {
    throw new Error(`missing storage event vector: ${name}`);
  }

  return {
    type_url: vector.type_url,
    value: Uint8Array.from(Buffer.from(vector.value, "base64")),
  };
};

describe("parseStorageEvents", () => {
  test("decodes a single deposit event", () => {
    expect(parseStorageEvents([eventByName("deposit")])).toStrictEqual({
      deposits: [
        {
          bytesDelta: 1024n,
          feeDelta: {
            denom: "ugnot",
            amount: 102400n,
          },
          pkgPath: "gno.land/r/demo/a",
        },
      ],
      unlocks: [],
      bytesDelta: 1024n,
      coinsDelta: [
        {
          denom: "ugnot",
          amount: 102400n,
        },
      ],
    });
  });

  test("decodes a single unlock event with negative net bytes and refund", () => {
    expect(parseStorageEvents([eventByName("unlock")])).toStrictEqual({
      deposits: [],
      unlocks: [
        {
          bytesDelta: -512n,
          feeRefund: {
            denom: "ugnot",
            amount: 51200n,
          },
          pkgPath: "gno.land/r/demo/a",
          refundWithheld: false,
        },
      ],
      bytesDelta: -512n,
      coinsDelta: [
        {
          denom: "ugnot",
          amount: -51200n,
        },
      ],
    });
  });

  test("aggregates deposit and unlock in one transaction", () => {
    const result = parseStorageEvents([eventByName("deposit"), eventByName("unlock")]);

    expect(result.deposits).toHaveLength(1);
    expect(result.unlocks).toHaveLength(1);
    expect(result.bytesDelta).toBe(512n);
    expect(result.coinsDelta).toStrictEqual([
      {
        denom: "ugnot",
        amount: 51200n,
      },
    ]);
  });

  test("does not subtract a withheld refund from coinsDelta while counting bytesDelta", () => {
    const result = parseStorageEvents([eventByName("deposit"), eventByName("unlock/withheld")]);

    expect(result.unlocks).toStrictEqual([
      {
        bytesDelta: -256n,
        feeRefund: {
          denom: "ugnot",
          amount: 25600n,
        },
        pkgPath: "gno.land/r/demo/a",
        refundWithheld: true,
      },
    ]);
    expect(result.bytesDelta).toBe(768n);
    expect(result.coinsDelta).toStrictEqual([
      {
        denom: "ugnot",
        amount: 102400n,
      },
    ]);
  });

  test("sorts multiple denominations in coinsDelta", () => {
    const result = parseStorageEvents([eventByName("deposit"), eventByName("deposit/non-ugnot")]);

    expect(result.bytesDelta).toBe(1124n);
    expect(result.coinsDelta).toStrictEqual([
      {
        denom: "foo",
        amount: 500n,
      },
      {
        denom: "ugnot",
        amount: 102400n,
      },
    ]);
  });

  test("counts the bytes of a zero fee deposit but adds no coin", () => {
    const result = parseStorageEvents([eventByName("deposit/zero-fee"), eventByName("deposit")]);

    expect(result.deposits[0].feeDelta).toStrictEqual({
      denom: "",
      amount: 0n,
    });
    expect(result.bytesDelta).toBe(1034n);
    expect(result.coinsDelta).toStrictEqual([
      {
        denom: "ugnot",
        amount: 102400n,
      },
    ]);
  });

  test("drops denominations that net to zero", () => {
    const result = parseStorageEvents([eventByName("deposit"), eventByName("unlock/equal-refund")]);

    expect(result.bytesDelta).toBe(0n);
    expect(result.coinsDelta).toStrictEqual([]);
  });

  test("rejects amino JSON events from a delivered transaction", () => {
    const jsonEvent = {
      "@type": "/tm.StorageDepositEvent",
      bytes_delta: "1024",
    } as unknown as Any;

    expect(() => parseStorageEvents([jsonEvent])).toThrow(/amino JSON/);
  });

  test("ignores events with other type URLs", () => {
    const other: Any = {
      type_url: "/tm.GnoEvent",
      value: new Uint8Array([1, 2, 3]),
    };

    const result = parseStorageEvents([
      other,
      eventByName("deposit"),
      {
        type_url: "/bank.TransferEvent",
        value: new Uint8Array(),
      },
    ]);

    expect(result.deposits).toHaveLength(1);
    expect(result.unlocks).toHaveLength(0);
    expect(result.bytesDelta).toBe(1024n);
    expect(result.coinsDelta).toStrictEqual([
      {
        denom: "ugnot",
        amount: 102400n,
      },
    ]);
  });

  test.each([
    {
      name: "empty array",
      input: [] as Any[],
    },
    {
      name: "undefined",
      input: undefined,
    },
    {
      name: "null",
      input: null,
    },
  ])("returns empty totals for $name", ({
    input,
  }) => {
    expect(parseStorageEvents(input)).toStrictEqual({
      deposits: [],
      unlocks: [],
      bytesDelta: 0n,
      coinsDelta: [],
    });
  });

  test.each(["/tm.StorageDepositEvent", "/tm.StorageUnlockEvent"])("throws on corrupted bytes for %s", (typeUrl) => {
    const malformed: Any = {
      type_url: typeUrl,
      value: new Uint8Array([0xff, 0xff, 0xff]),
    };

    let thrown: unknown;
    try {
      parseStorageEvents([malformed]);
    }
    catch (e) {
      thrown = e;
    }

    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toContain(typeUrl);
    expect((thrown as Error).cause).toBeDefined();
  });

  test("preserves bigint amounts above Number.MAX_SAFE_INTEGER exactly", () => {
    const result = parseStorageEvents([eventByName("deposit/large-amount")]);

    expect(result.deposits[0].bytesDelta).toBe(9007199254740993n);
    expect(result.deposits[0].feeDelta).toStrictEqual({
      denom: "ugnot",
      amount: 9007199254740993n,
    });
    expect(result.bytesDelta).toBe(9007199254740993n);
    expect(result.coinsDelta).toStrictEqual([
      {
        denom: "ugnot",
        amount: 9007199254740993n,
      },
    ]);
  });
});
