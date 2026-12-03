import {
  type AbciQueryParams,
  type Tm2Client,
  UnknownRequestError,
} from "@gnolang/tm2-js-client";
import {
  describe,
  expect,
  test,
} from "vitest";

import {
  type GnoProvider,
  type PackageMeta,
} from "../index.js";
import {
  nodeResponse,
  TestGnoProvider,
} from "./helpers.js";

const inertMeta: PackageMeta = {
  path: "gno.land/r/test/pending",
  status: "inert",
  creator: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
  height: 100,
  max_deposit: "1000000ugnot",
  reason: "awaiting approval",
  pending: true,
};

describe("getPackageMeta", () => {
  test.each([undefined, 0, 7])("forwards the query with height %s", async (height) => {
    let forwarded: AbciQueryParams | undefined;
    const provider: GnoProvider = new TestGnoProvider({
      abciQuery: async (params: AbciQueryParams) => {
        forwarded = params;
        return nodeResponse(undefined, "", JSON.stringify(inertMeta));
      },
    } as unknown as Tm2Client);

    expect(await provider.getPackageMeta(inertMeta.path, height)).toEqual(inertMeta);
    expect(forwarded).toEqual({
      path: "vm/qpkgmeta_json",
      data: new TextEncoder().encode(inertMeta.path),
      height: height ?? 0,
      prove: false,
    });
  });

  test("preserves omitted optional fields for absent packages", async () => {
    const absent: PackageMeta = {
      path: "gno.land/r/does/not/exist",
      status: "absent",
    };
    const provider = new TestGnoProvider({
      abciQuery: async () => nodeResponse(undefined, "", JSON.stringify(absent)),
    } as unknown as Tm2Client);

    expect(await provider.getPackageMeta(absent.path)).toEqual(absent);
  });

  test("rejects malformed JSON", async () => {
    const provider = new TestGnoProvider({
      abciQuery: async () => nodeResponse(undefined, "", "invalid JSON"),
    } as unknown as Tm2Client);

    await expect(provider.getPackageMeta("gno.land/r/test/demo")).rejects.toThrow(SyntaxError);
  });

  test("maps /std.UnknownRequestError to UnknownRequestError", async () => {
    const provider = new TestGnoProvider({
      abciQuery: async () => nodeResponse(
        {
          "@type": "/std.UnknownRequestError",
        },
        "unknown vm query endpoint qpkgmeta_json in vm/qpkgmeta_json",
      ),
    } as unknown as Tm2Client);

    const error = await provider.getPackageMeta("gno.land/r/test/demo")
      .then(() => null, (thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(UnknownRequestError);
    expect(error).toHaveProperty("message", "unknown request error");
  });
});
