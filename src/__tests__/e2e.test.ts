import {
  TransactionEndpoint,
  Tx,
  TxFee,
} from "@gnolang/tm2-js-client";
import {
  ChildProcess,
  spawn,
} from "child_process";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  test,
} from "vitest";

import {
  decodeTxMessages,
  defaultTxFee,
  GnoABCIError,
  GnoJSONRPCProvider,
  GnoWallet,
  InvalidExprError,
  InvalidPkgPathError,
  MemFile,
  MemPackage,
  MsgAddPackage,
  MsgEndpoint,
  NoRenderDeclError,
  ObjectNotFoundError,
  parseStorageEvents,
} from "../index.js";

describe("E2E Tests", () => {
  const txFee: TxFee = {
    gas_wanted: 50000000n,
    gas_fee: defaultTxFee,
  };

  let provider: GnoJSONRPCProvider;
  let gnoWallet: GnoWallet;
  let gnodevProcess: ChildProcess;

  beforeAll(async () => {
    // Start gnodev server
    gnodevProcess = spawn("gnodev", ["local", "-paths", "gno.land/r/tests/vm"]);

    // Wait for server to be ready
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Server startup timeout"));
      }, 30000);

      gnodevProcess.stdout?.on("data", (data) => {
        if (data.toString().includes("node is ready")) {
          clearTimeout(timeout);
          resolve();
        }
      });

      gnodevProcess.stderr?.on("data", (data) => {
        console.error("gnodev error:", data.toString());
      });

      gnodevProcess.on("error", (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    });

    provider = await GnoJSONRPCProvider.create("http://127.0.0.1:26657");

    // Wait for the first block to be committed so status fields are populated
    for (let i = 0; i < 30; i++) {
      try {
        await provider.getBlockNumber();
        break;
      }
      catch {
        await new Promise(r => setTimeout(r, 500));
      }
    }

    // test1 already has an account balance
    gnoWallet = await GnoWallet.fromMnemonic(
      "source bonus chronic canvas draft south burst lottery vacant surface solve popular case indicate oppose farm nothing bullet exhibit title speed wink action roast",
    );
    gnoWallet.connect(provider);
  }, 40000);

  test("MsgCall with omitted empty args list and max_deposit as empty string", async () => {
    await expect(
      gnoWallet.callMethod(
        "gno.land/r/tests/vm",
        "IncCounter",
        [],
        TransactionEndpoint.BROADCAST_TX_COMMIT,
        undefined,
        undefined,
        txFee,
      ),
    ).resolves.not.toThrow();

    const result = await gnoWallet.callMethod(
      "gno.land/r/tests/vm",
      "Counter",
      [],
      TransactionEndpoint.BROADCAST_TX_COMMIT,
      undefined,
      undefined,
      txFee,
    );

    const data = result.deliver_tx.ResponseBase.Data;
    expect(data).toBeTruthy();
    const decodedData = Buffer.from(data!, "base64").toString();
    expect(decodedData).toBe("(1 int)\n\n");
  });

  test("MemPackage with omitted type and info", async () => {
    const pkgName = "hello" + Math.floor(Math.random() * 1000);
    const gnomodtoml: MemFile = {
      name: "gnomod.toml",
      body:
        "module = \"gno.land/p/g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5/"
        + pkgName
        + "\"\ngno = \"0.9\"\n",
    };
    const hello: MemFile = {
      name: pkgName + ".gno",
      body:
        "package "
        + pkgName
        + "\n\nfunc Hello() string {\n  return \"Hello, world!\"\n}\n",
    };
    const memPackage: MemPackage = {
      name: pkgName,
      path: "gno.land/p/g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5/" + pkgName,
      files: [gnomodtoml, hello],
    };

    await expect(
      gnoWallet.deployPackage(
        memPackage,
        TransactionEndpoint.BROADCAST_TX_COMMIT,
        undefined,
        undefined,
        txFee,
      ),
    ).resolves.not.toThrow();
  });

  test("simulateTx reports gas used and storage deposit events", async () => {
    const creator = await gnoWallet.getAddress();
    const pkgName = "simpkg" + Math.floor(Math.random() * 10000);
    const pkgPath = `gno.land/p/${creator}/${pkgName}`;
    const memPackage: MemPackage = {
      name: pkgName,
      path: pkgPath,
      files: [
        {
          name: "gnomod.toml",
          body: `module = "${pkgPath}"\ngno = "0.9"\n`,
        },
        {
          name: `${pkgName}.gno`,
          body: `package ${pkgName}\n\nfunc Hello() string { return "hi" }\n`,
        },
      ],
    };
    const msg: MsgAddPackage = {
      creator,
      package: memPackage,
      send: "",
      max_deposit: "",
    };
    const tx: Tx = {
      messages: [
        {
          type_url: MsgEndpoint.MSG_ADD_PKG,
          value: MsgAddPackage.encode(msg).finish(),
        },
      ],
      fee: txFee,
      memo: "",
      signatures: [],
    };

    const signedTx = await gnoWallet.signTransaction(tx, decodeTxMessages);
    const simRes = await gnoWallet.simulateTx(signedTx);
    expect(simRes.gas_used).toBeGreaterThan(0n);

    const storage = parseStorageEvents(simRes.response_base?.events);

    expect(storage.deposits.length).toBeGreaterThanOrEqual(1);
    expect(storage.bytesDelta).toBeGreaterThan(0n);
    const ugnot = storage.coinsDelta.find(c => c.denom === "ugnot");
    expect(ugnot).toBeDefined();
    expect(ugnot!.amount).toBeGreaterThan(0n);
  });

  test("a missing package is reported as InvalidPkgPathError", async () => {
    const error = await provider
      .getRenderOutput("gno.land/r/does/not/exist", "")
      .then(() => null, (thrown: unknown) => thrown as GnoABCIError);

    expect(error).toBeInstanceOf(InvalidPkgPathError);
    expect(error?.type).toBe("/vm.InvalidPkgPathError");
    expect(error?.message).toContain("package not found: gno.land/r/does/not/exist");
  });

  test("a package without Render is reported as NoRenderDeclError", async () => {
    const error = await provider
      .getRenderOutput("gno.land/p/nt/ufmt/v0", "")
      .then(() => null, (thrown: unknown) => thrown as GnoABCIError);

    expect(error).toBeInstanceOf(NoRenderDeclError);
    expect(error?.type).toBe("/vm.NoRenderDeclError");
    // The condition the caller actually needs to branch on — telling this
    // apart from a missing package used to be impossible.
    expect(error).not.toBeInstanceOf(InvalidPkgPathError);
  });

  test("a missing package is reported the same way by every VM query", async () => {
    const missing = "gno.land/r/does/not/exist";

    await expect(provider.getFileContent(missing)).rejects.toBeInstanceOf(GnoABCIError);
    await expect(provider.getFunctionSignatures(missing)).rejects.toBeInstanceOf(GnoABCIError);
    await expect(provider.evaluateExpression(missing, "Foo()"))
      .rejects.toBeInstanceOf(InvalidPkgPathError);
  });

  test("an empty Render output is not an error", async () => {
    await expect(provider.getRenderOutput("gno.land/r/tests/vm", "")).resolves.toBe("");
  });

  test("realm storage parses and its deposit matches the storage price", async () => {
    const {
      storage,
      deposit,
    } = await provider.getRealmStorage("gno.land/r/tests/vm");
    const price = await provider.getStoragePrice();

    expect(storage).toBeGreaterThan(0n);
    expect(price.denom).toBe("ugnot");
    expect(deposit).toBe(storage * BigInt(price.amount));
    await expect(provider.getRealmStorage("gno.land/r/does/not/exist"))
      .rejects.toBeInstanceOf(InvalidPkgPathError);
  });

  test("package documentation keeps the node's JSON shape", async () => {
    const doc = await provider.getPackageDocument("gno.land/r/tests/vm");

    expect(doc.package_path).toBe("gno.land/r/tests/vm");
    expect(doc.funcs?.find(f => f.name === "IncCounter")).toMatchObject({
      crossing: true,
      line: expect.any(String),
    });
    await expect(provider.getPackageDocument("gno.land/r/does/not/exist"))
      .rejects.toBeInstanceOf(InvalidPkgPathError);
  });

  test("package state references resolve to their object and type", async () => {
    const pkg = await provider.getPackageJSON("gno.land/r/tests/vm");
    expect(pkg.names).toEqual(expect.arrayContaining(["zero", "TestRealmObjectValue"]));

    const zero = pkg.values[pkg.names.indexOf("zero")]?.V as {
      Base: {
        ObjectID: string
      }
    };
    expect(zero).toMatchObject({
      Base: {
        "@type": "/gno.RefValue",
        ObjectID: expect.any(String),
      },
    });
    const objectId = zero.Base.ObjectID;
    await expect(provider.getObjectJSON(objectId)).resolves.toMatchObject({
      objectid: objectId,
      value: {
        "@type": expect.any(String),
      },
    });

    const refType = pkg.values[pkg.names.indexOf("TestRealmObjectValue")]?.T as {
      ID: string
    };
    expect(refType).toMatchObject({
      "@type": "/gno.RefType",
      ID: expect.any(String),
    });
    await expect(provider.getTypeJSON(refType.ID)).resolves.toMatchObject({
      typeid: refType.ID,
      type: {
        "@type": "/gno.DeclaredType",
      },
    });

    await expect(provider.getPackageJSON("gno.land/r/does/not/exist"))
      .rejects.toBeInstanceOf(InvalidPkgPathError);
    await expect(provider.getObjectJSON("0000000000000000000000000000000000000000:999"))
      .rejects.toBeInstanceOf(ObjectNotFoundError);
    await expect(provider.getTypeJSON("gno.land/r/tests/vm.MissingType"))
      .rejects.toBeInstanceOf(InvalidExprError);
  });

  test("package metadata reports live and absent packages", async () => {
    const live = await provider.getPackageMeta("gno.land/r/tests/vm");
    expect(live).toMatchObject({
      path: "gno.land/r/tests/vm",
      status: "live",
    });

    const absent = await provider.getPackageMeta("gno.land/r/does/not/exist");
    expect(absent).toEqual({
      path: "gno.land/r/does/not/exist",
      status: "absent",
    });
  });

  test("a chain that parks nothing lists no inert paths", async () => {
    await expect(provider.getInertPaths("gno.land/")).resolves.toEqual([]);
  });

  test("an account without sessions lists none", async () => {
    // The node encodes the empty list as JSON null.
    await expect(provider.getSessions("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")).resolves.toEqual([]);
  });

  afterAll(async () => {
    // Stop gnodev server
    if (gnodevProcess) {
      // Try to exit gracefully
      if (!gnodevProcess.kill("SIGINT")) {
        // Force kill if it doesn't exit
        gnodevProcess.kill("SIGKILL");
      }
    }
  });
});
