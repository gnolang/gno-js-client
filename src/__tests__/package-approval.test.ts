import {
  describe,
  expect,
  test,
} from "vitest";

import {
  decodeTxMessages,
  MsgEnablePackage,
  MsgEndpoint,
  MsgRejectPackage,
} from "../index.js";

describe("package approval messages", () => {
  test("decodes enable and reject package messages", () => {
    const enablePackage = MsgEnablePackage.create({
      approver: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
      pkg_path: "gno.land/r/demo/foo",
      pkg_hash: "abc123",
      pkg_height: 42n,
    });
    const rejectPackage = MsgRejectPackage.create({
      sender: "g12kd6k4hajl2dtpxj30dlwm9jakdpdehqfck84c",
      pkg_path: "gno.land/r/demo/foo",
    });

    expect(decodeTxMessages([
      {
        type_url: MsgEndpoint.MSG_ENABLE_PKG,
        value: MsgEnablePackage.encode(enablePackage).finish(),
      },
      {
        type_url: MsgEndpoint.MSG_REJECT_PKG,
        value: MsgRejectPackage.encode(rejectPackage).finish(),
      },
    ])).toEqual([
      {
        "@type": MsgEndpoint.MSG_ENABLE_PKG,
        approver: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
        pkg_path: "gno.land/r/demo/foo",
        pkg_hash: "abc123",
        pkg_height: "42",
      },
      {
        "@type": MsgEndpoint.MSG_REJECT_PKG,
        sender: "g12kd6k4hajl2dtpxj30dlwm9jakdpdehqfck84c",
        pkg_path: "gno.land/r/demo/foo",
      },
    ]);
  });
});
