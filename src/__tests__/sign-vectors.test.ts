import {
  readFileSync,
} from "node:fs";

import {
  JSONRPCProvider,
  Tx,
  Wallet,
} from "@gnolang/tm2-js-client";
import {
  describe,
  expect,
  test,
  vi,
} from "vitest";

import {
  decodeTxMessages,
  MsgCall,
  MsgEndpoint,
  MsgSend,
} from "../index.js";

interface SignVector {
  name: string
  // base64 of amino.Marshal(tx)
  tx: string
  // tx.GetSignBytes("dev", 42, 7)
  signBytes: string
}

// Produced by the Go code of gno v1.8.0 (testdata/sign_vectors_test.go): each
// transaction's bytes and the bytes the node signs for it.
const vectors: SignVector[] = JSON.parse(
  readFileSync(new URL("./testdata/sign-vectors.json", import.meta.url), "utf8"),
);

const signBytesOf = async (tx: Tx): Promise<string> => {
  const wallet = await Wallet.createRandom();
  wallet.connect({
    getStatus: vi.fn().mockResolvedValue({
      node_info: {
        network: "dev",
      },
    }),
  } as unknown as JSONRPCProvider);
  const signSpy = vi.spyOn(wallet.getSigner(), "signData");

  await wallet.signTransaction(tx, decodeTxMessages, {
    accountNumber: "42",
    sequence: "7",
  });

  return Buffer.from(signSpy.mock.calls[0][0]).toString("utf8");
};

describe("sign document", () => {
  test("the vectors cover every message type", () => {
    const signed = new Set(vectors.flatMap(v => Tx.decode(Buffer.from(v.tx, "base64")).messages.map(m => m.type_url)));

    expect([...signed].sort()).toStrictEqual(Object.values(MsgEndpoint).sort());
  });

  test.each(vectors)("$name: signs the bytes the node verifies", async ({
    tx,
    signBytes,
  }) => {
    const decoded = Tx.decode(Buffer.from(tx, "base64"));

    // The transaction is read and written back unchanged, so what is signed is what is sent
    expect(Buffer.from(Tx.encode(decoded).finish()).toString("base64")).toBe(tx);
    expect(await signBytesOf(decoded)).toBe(signBytes);
  });

  const address = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";
  const call = (caller: string): Uint8Array => MsgCall.encode(MsgCall.create({
    caller,
    pkg_path: "gno.land/r/demo/a",
    func: "A",
  })).finish();
  const send = (amount: string): Uint8Array => MsgSend.encode(MsgSend.create({
    from_address: address,
    to_address: address,
    amount,
  })).finish();

  // A message the node cannot decode is refused here, before anything is signed.
  test.each([
    {
      name: "an unregistered message type",
      message: {
        type_url: "/foo.Bar",
        value: new Uint8Array(),
      },
      error: "unsupported message type /foo.Bar",
    },
    {
      name: "a registered type that is not a message",
      message: {
        type_url: "/std.MemPackage",
        value: new Uint8Array(),
      },
      error: "unsupported message type /std.MemPackage",
    },
    {
      name: "an address that is not bech32",
      message: {
        type_url: MsgEndpoint.MSG_CALL,
        value: call("g1nope"),
      },
      error: "invalid /vm.m_call message: unmarshal to vm.MsgCall failed: crypto.Address.fromRepr: decoding bech32 failed: invalid bech32 string length 6",
    },
    {
      name: "truncated message bytes",
      message: {
        type_url: MsgEndpoint.MSG_CALL,
        value: call(address).slice(0, 10),
      },
      error: "invalid /vm.m_call message: unmarshal to vm.MsgCall failed: insufficient bytes decoding []byte of length 40: have 8",
    },
    {
      name: "coins that do not parse",
      message: {
        type_url: MsgEndpoint.MSG_SEND,
        value: send("abc"),
      },
      error: "invalid /bank.MsgSend message: unmarshal to bank.MsgSend failed: std.Coins.fromRepr: invalid coin expression: abc",
    },
    {
      name: "a zero coin amount",
      message: {
        type_url: MsgEndpoint.MSG_SEND,
        value: send("0ugnot"),
      },
      error: "invalid /bank.MsgSend message: unmarshal to bank.MsgSend failed: std.Coins.fromRepr: parseCoins: invalid coins: non-positive coin amount: 0",
    },
  ])("refuses $name", ({
    message,
    error,
  }) => {
    expect(() => decodeTxMessages([message])).toThrow(new Error(error));
  });

  // The node reads coins through std.ParseCoins, so it signs them sorted and without leading zeros.
  test.each`
    amount            | signed
    ${"10ugnot,5foo"} | ${"5foo,10ugnot"}
    ${"007ugnot"}     | ${"7ugnot"}
  `("renders the coins '$amount' as the node does", ({
    amount,
    signed,
  }) => {
    expect(decodeTxMessages([
      {
        type_url: MsgEndpoint.MSG_SEND,
        value: send(amount),
      },
    ])).toStrictEqual([
      {
        "@type": MsgEndpoint.MSG_SEND,
        from_address: address,
        to_address: address,
        amount: signed,
      },
    ]);
  });

  // go-amino matches a type URL on its last path segment and signs the registered one.
  test("signs the registered type URL for an alias", () => {
    expect(decodeTxMessages([
      {
        type_url: "/example.com/bank.MsgSend",
        value: send("1ugnot"),
      },
    ])).toStrictEqual([
      {
        "@type": MsgEndpoint.MSG_SEND,
        from_address: address,
        to_address: address,
        amount: "1ugnot",
      },
    ]);
  });
});
