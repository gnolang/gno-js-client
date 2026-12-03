import {
  type AbciQueryParams,
  type Tm2Client,
  UnknownRequestError,
} from "@gnolang/tm2-js-client";
import {
  describe,
  expect,
  test,
  vi,
} from "vitest";

import {
  InvalidExprError,
  InvalidPkgPathError,
  type ObjectJSON,
  ObjectNotFoundError,
  type PackageJSON,
  type TypeJSON,
} from "../index.js";
import {
  nodeResponse,
  TestGnoProvider,
} from "./helpers.js";

const packagePath = "gno.land/r/test/qpkg";
const pkg: PackageJSON = {
  names: ["MyStruct", "myInt", "myStruct"],
  values: [
    {
      T: {
        "@type": "/gno.TypeType",
      },
      V: {
        "@type": "/gno.TypeValue",
        Type: {
          "@type": "/gno.RefType",
          ID: "gno.land/r/test/qpkg.MyStruct",
        },
      },
    },
    {
      T: {
        "@type": "/gno.PrimitiveType",
        value: "32",
      },
      N: "KgAAAAAAAAA=",
    },
    {
      T: {
        "@type": "/gno.RefType",
        ID: "gno.land/r/test/qpkg.MyStruct",
      },
      V: {
        "@type": "/gno.RefValue",
        ObjectID: "715383ba05505afed61caa873216e2ee896bede9:10",
      },
    },
  ],
};

const obj: ObjectJSON = {
  objectid: "08fac97482b733b2035b59fff3b5e13f0e453257:4",
  value: {
    "@type": "/gno.HeapItemValue",
    ObjectInfo: {
      ID: "08fac97482b733b2035b59fff3b5e13f0e453257:4",
      Hash: "291be0f405abc15ffc4cb008e7a030f69a7ce2e1",
      OwnerID: "08fac97482b733b2035b59fff3b5e13f0e453257:3",
      ModTime: "0",
      RefCount: "1",
      LastObjectSize: "340",
    },
    Value: {
      T: {
        "@type": "/gno.RefType",
        ID: "gno.land/r/test/obj.Item",
      },
      V: {
        "@type": "/gno.RefValue",
        ObjectID: "08fac97482b733b2035b59fff3b5e13f0e453257:5",
        Hash: "89c79af1dcd0818b1bf59fed8e5d0fa5464143f0",
      },
    },
  },
};

const declared: TypeJSON = {
  typeid: "gno.land/r/test/obj.Item",
  type: {
    "@type": "/gno.DeclaredType",
    PkgPath: "gno.land/r/test/obj",
    Name: "Item",
    Base: {
      "@type": "/gno.StructType",
      Fields: [
        {
          Name: "Name",
          Type: {
            "@type": "/gno.PrimitiveType",
            value: "16",
          },
        },
        {
          Name: "Value",
          Type: {
            "@type": "/gno.PrimitiveType",
            value: "32",
          },
        },
      ],
    },
  },
};

const mockProvider = (response: ReturnType<typeof nodeResponse>) => {
  const abciQuery = vi.fn(async (_params: AbciQueryParams) => response);
  const provider = new TestGnoProvider({
    abciQuery,
  } as unknown as Tm2Client);
  return {
    provider,
    abciQuery,
  };
};

describe.each([
  {
    method: "getPackageJSON" as const,
    path: "vm/qpkg_json",
    arg: packagePath,
    fixture: pkg,
    invalid: [
      {
        names: null,
        values: [],
      },
      {
        names: [],
        values: null,
      },
      {
        names: ["myInt"],
        values: [],
      },
    ] as unknown[],
    invalidError: "vm/qpkg_json response must contain names and values arrays of equal length",
    nodeError: {
      type: "/vm.InvalidPkgPathError",
      error: InvalidPkgPathError,
    },
  },
  {
    method: "getObjectJSON" as const,
    path: "vm/qobject_json",
    arg: obj.objectid,
    fixture: obj,
    invalid: [
      null,
      [],
      obj.value,
      {
        objectid: obj.objectid,
      },
      {
        objectid: 1,
        value: obj.value,
      },
    ] as unknown[],
    invalidError: "vm/qobject_json response must contain a string objectid and a value field",
    nodeError: {
      type: "/vm.ObjectNotFoundError",
      error: ObjectNotFoundError,
    },
  },
  {
    method: "getTypeJSON" as const,
    path: "vm/qtype_json",
    arg: declared.typeid,
    fixture: declared,
    invalid: [
      null,
      [],
      declared.type,
      {
        typeid: declared.typeid,
      },
      {
        typeid: 1,
        type: declared.type,
      },
      {
        typeid: declared.typeid,
        type: null,
      },
    ] as unknown[],
    invalidError: "vm/qtype_json response must contain a string typeid and a non-null type field",
    nodeError: {
      type: "/vm.InvalidExprError",
      error: InvalidExprError,
    },
  },
])("$method", ({
  method,
  path,
  arg,
  fixture,
  invalid,
  invalidError,
  nodeError,
}) => {
  test.each([undefined, 0, 7])("forwards the query with height %s and preserves the envelope", async (height) => {
    const {
      provider,
      abciQuery,
    } = mockProvider(nodeResponse(undefined, "", JSON.stringify(fixture)));

    expect(await provider[method](arg, height)).toEqual(fixture);
    expect(abciQuery).toHaveBeenCalledWith({
      path,
      data: new TextEncoder().encode(arg),
      height: height ?? 0,
      prove: false,
    });
  });

  test("rejects malformed JSON", async () => {
    const {
      provider,
    } = mockProvider(nodeResponse(undefined, "", "invalid JSON"));
    await expect(provider[method](arg)).rejects.toThrow(SyntaxError);
  });

  test.each(invalid)("rejects the malformed envelope %j", async (payload) => {
    const {
      provider,
    } = mockProvider(nodeResponse(undefined, "", JSON.stringify(payload)));
    await expect(provider[method](arg)).rejects.toThrow(invalidError);
  });

  test(`maps ${nodeError.type}`, async () => {
    const {
      provider,
    } = mockProvider(nodeResponse({
      "@type": nodeError.type,
    }));
    await expect(provider[method](arg)).rejects.toBeInstanceOf(nodeError.error);
  });

  test("maps an older node's unknown endpoint to UnknownRequestError", async () => {
    const {
      provider,
    } = mockProvider(nodeResponse({
      "@type": "/std.UnknownRequestError",
    }, `unknown vm query endpoint in ${path}`));
    await expect(provider[method](arg)).rejects.toBeInstanceOf(UnknownRequestError);
  });
});
