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
} from "../index.js";
import {
  nodeResponse,
  TestGnoProvider,
} from "./helpers.js";

const paths = ["gno.land/r/test/a", "gno.land/r/test/b"];

describe("getInertPaths", () => {
  test.each([undefined, 0, 7])("forwards the query with height %s and splits the paths", async (height) => {
    let forwarded: AbciQueryParams | undefined;
    const provider: GnoProvider = new TestGnoProvider({
      abciQuery: async (params: AbciQueryParams) => {
        forwarded = params;
        return nodeResponse(undefined, "", paths.join("\n"));
      },
    } as unknown as Tm2Client);

    expect(await provider.getInertPaths("gno.land/r/test", height)).toEqual(paths);
    expect(forwarded).toEqual({
      path: "vm/qinertpaths",
      data: new TextEncoder().encode("gno.land/r/test"),
      height: height ?? 0,
      prove: false,
    });
  });

  test("returns an empty list when nothing is parked", async () => {
    const provider = new TestGnoProvider({
      abciQuery: async () => nodeResponse(),
    } as unknown as Tm2Client);

    expect(await provider.getInertPaths("gno.land/")).toEqual([]);
  });

  test("maps /std.UnknownRequestError to UnknownRequestError", async () => {
    const provider = new TestGnoProvider({
      abciQuery: async () => nodeResponse(
        {
          "@type": "/std.UnknownRequestError",
        },
        "unknown vm query endpoint qinertpaths in vm/qinertpaths",
      ),
    } as unknown as Tm2Client);

    await expect(provider.getInertPaths("gno.land/"))
      .rejects.toBeInstanceOf(UnknownRequestError);
  });
});
