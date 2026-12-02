import {
  describe,
  expect,
  test,
} from "vitest";

import {
  Any,
  decodeTxMessages,
  MsgAddPackage,
  MsgEndpoint,
  MsgRun,
} from "../index.js";

// What gnokey sets: amino encodes the MemPackageType string as field 1.
const memPackageType = (mptype: string): Any => ({
  type_url: "/gno.MemPackageType",
  value: Uint8Array.from([0x0a, mptype.length, ...new TextEncoder().encode(mptype)]),
});

const gnoPackage = (path: string) => ({
  name: "main",
  path,
  files: [
    {
      name: "main.gno",
      body: "package main\n\nfunc main() {}\n",
    },
  ],
});

describe("package type", () => {
  test("renders MsgAddPackage package type as amino JSON", () => {
    expect(decodeTxMessages([
      {
        type_url: MsgEndpoint.MSG_ADD_PKG,
        value: MsgAddPackage.encode(MsgAddPackage.create({
          creator: "g1creator",
          package: {
            ...gnoPackage("gno.land/r/g1creator/main"),
            type: memPackageType("MPUserAll"),
          },
        })).finish(),
      },
    ])).toEqual([
      {
        "@type": "/vm.m_addpkg",
        creator: "g1creator",
        send: "",
        max_deposit: "",
        package: {
          ...gnoPackage("gno.land/r/g1creator/main"),
          type: {
            "@type": "/gno.MemPackageType",
            value: "MPUserAll",
          },
        },
      },
    ]);
  });

  test("renders MsgRun package type as amino JSON", () => {
    expect(decodeTxMessages([
      {
        type_url: MsgEndpoint.MSG_RUN,
        value: MsgRun.encode(MsgRun.create({
          caller: "g1caller",
          package: {
            ...gnoPackage(""),
            type: memPackageType("MPUserProd"),
          },
        })).finish(),
      },
    ])).toEqual([
      {
        "@type": "/vm.m_run",
        caller: "g1caller",
        send: "",
        max_deposit: "",
        package: {
          ...gnoPackage(""),
          type: {
            "@type": "/gno.MemPackageType",
            value: "MPUserProd",
          },
        },
      },
    ]);
  });

  test("rejects package values it cannot render as amino JSON", () => {
    expect(() => decodeTxMessages([
      {
        type_url: MsgEndpoint.MSG_RUN,
        value: MsgRun.encode(MsgRun.create({
          caller: "g1caller",
          package: {
            ...gnoPackage(""),
            info: {
              type_url: "/gno.Unknown",
              value: new Uint8Array(),
            },
          },
        })).finish(),
      },
    ])).toThrow("unsupported package value type /gno.Unknown");
  });
});
