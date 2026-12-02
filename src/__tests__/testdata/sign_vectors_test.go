package vm

import (
	"encoding/base64"
	"encoding/json"
	"os"
	"testing"

	gno "github.com/gnolang/gno/gnovm/pkg/gnolang"
	"github.com/gnolang/gno/tm2/pkg/amino"
	"github.com/gnolang/gno/tm2/pkg/crypto"
	"github.com/gnolang/gno/tm2/pkg/crypto/ed25519"
	"github.com/gnolang/gno/tm2/pkg/crypto/multisig"
	"github.com/gnolang/gno/tm2/pkg/crypto/secp256k1"
	"github.com/gnolang/gno/tm2/pkg/sdk/auth"
	"github.com/gnolang/gno/tm2/pkg/sdk/bank"
	"github.com/gnolang/gno/tm2/pkg/std"
)

type signVector struct {
	Name      string `json:"name"`
	Tx        string `json:"tx"`
	SignBytes string `json:"signBytes"`
}

// Generates sign-vectors.json: for each case, the amino bytes of a transaction
// and the bytes the node signs for it, tx.GetSignBytes("dev", 42, 7).
//
// To regenerate, copy this file into gno.land/pkg/sdk/vm/ of a gnolang/gno
// checkout at the wanted version and run:
//
//	VECTORS_OUT=<path>/sign-vectors.json go test ./gno.land/pkg/sdk/vm/ -run TestSignVectors -count=1
func TestSignVectors(t *testing.T) {
	a1 := crypto.AddressFromPreimage([]byte("gno-js-client/a1"))
	a2 := crypto.AddressFromPreimage([]byte("gno-js-client/a2"))
	secp := secp256k1.GenPrivKeySecp256k1([]byte("gno-js-client/secp")).PubKey()
	secp2 := secp256k1.GenPrivKeySecp256k1([]byte("gno-js-client/secp2")).PubKey()
	ed := ed25519.GenPrivKeyFromSecret([]byte("gno-js-client/ed")).PubKey()
	multi := multisig.NewPubKeyMultisigThreshold(2, []crypto.PubKey{secp, ed, secp2})
	secp3 := secp256k1.GenPrivKeySecp256k1([]byte("gno-js-client/secp3")).PubKey()
	nested := multisig.NewPubKeyMultisigThreshold(1, []crypto.PubKey{multi, secp3})
	coins := func(s string) std.Coins { return std.MustParseCoins(s) }

	runFiles := []*std.MemFile{{Name: "main.gno", Body: "package main\n\nfunc main() { println(\"hi\") }\n"}}
	pkgFiles := []*std.MemFile{
		{Name: "a.gno", Body: "package a\n\nfunc A() string { return \"<a&b>\" }\n"},
		{Name: "gnomod.toml", Body: "module = \"gno.land/r/demo/a\"\ngno = \"0.9\"\n"},
	}
	run := func(typ any, maxSend string) MsgRun {
		m := NewMsgRun(a1, nil, runFiles)
		m.Package.Type = typ
		m.MaxSend = coins(maxSend)
		return m
	}
	addpkg := func(typ any, send, deposit string) MsgAddPackage {
		m := NewMsgAddPackage(a1, "gno.land/r/demo/a", pkgFiles)
		m.Package.Type = typ
		m.Send = coins(send)
		m.MaxDeposit = coins(deposit)
		return m
	}

	cases := []struct {
		name string
		msgs []std.Msg
		memo string
	}{
		{"send", []std.Msg{bank.MsgSend{FromAddress: a1, ToAddress: a2, Amount: coins("1000ugnot")}}, ""},
		{"send/multi-denom", []std.Msg{bank.MsgSend{FromAddress: a1, ToAddress: a2, Amount: coins("5foo,1000ugnot")}}, ""},
		{"call/no-args", []std.Msg{MsgCall{Caller: a1, PkgPath: "gno.land/r/demo/a", Func: "A"}}, ""},
		{"call/empty-args", []std.Msg{MsgCall{Caller: a1, PkgPath: "gno.land/r/demo/a", Func: "A", Args: []string{}}}, ""},
		{"call/args", []std.Msg{MsgCall{Caller: a1, PkgPath: "gno.land/r/demo/a", Func: "A", Args: []string{"hello", "", "42"}}}, ""},
		{"call/send-and-deposit", []std.Msg{MsgCall{Caller: a1, Send: coins("5foo,1000ugnot"), MaxDeposit: coins("2000000ugnot"), PkgPath: "gno.land/r/demo/a", Func: "A", Args: []string{"x"}}}, ""},
		{"call/escaped-text", []std.Msg{MsgCall{Caller: a1, PkgPath: "gno.land/r/demo/a", Func: "A", Args: []string{"<b>&\"quoted\"\\   \u007f\x01\t\n", "héllo \U0001F600 日本"}}}, "memo <&>   \U0001F600"},
		{"addpkg", []std.Msg{addpkg(nil, "", "")}, ""},
		{"addpkg/type-mpuserall", []std.Msg{addpkg(gno.MPUserAll, "", "")}, ""},
		{"addpkg/send-and-deposit", []std.Msg{addpkg(gno.MPUserAll, "1000ugnot", "5000000ugnot")}, ""},
		{"run", []std.Msg{run(nil, "")}, ""},
		{"run/type-mpuserprod", []std.Msg{run(gno.MPUserProd, "")}, ""},
		{"run/max-send", []std.Msg{run(nil, "5foo,1000ugnot")}, ""},
		{"run/type-and-max-send", []std.Msg{run(gno.MPUserProd, "1000ugnot")}, ""},
		{"enable-pkg", []std.Msg{MsgEnablePackage{Approver: a1, PkgPath: "gno.land/r/demo/a", PkgHash: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}}, ""},
		{"enable-pkg/no-hash", []std.Msg{MsgEnablePackage{Approver: a1, PkgPath: "gno.land/r/demo/a"}}, ""},
		{"reject-pkg", []std.Msg{MsgRejectPackage{Sender: a1, PkgPath: "gno.land/r/demo/a"}}, ""},
		{"create-session/minimal", []std.Msg{auth.MsgCreateSession{Creator: a1, SessionKey: secp}}, ""},
		{"create-session/full", []std.Msg{auth.MsgCreateSession{Creator: a1, SessionKey: secp, ExpiresAt: 1900000000, AllowPaths: []string{"vm/exec:gno.land/r/demo/a", "bank/send"}, SpendLimit: coins("5foo,1000ugnot"), SpendPeriod: 86400}}, ""},
		{"create-session/wildcard", []std.Msg{auth.MsgCreateSession{Creator: a1, SessionKey: secp, AllowPaths: []string{"*"}}}, ""},
		{"create-session/ed25519", []std.Msg{auth.MsgCreateSession{Creator: a1, SessionKey: ed, ExpiresAt: 1900000000}}, ""},
		{"create-session/multisig", []std.Msg{auth.MsgCreateSession{Creator: a1, SessionKey: multi}}, ""},
		{"create-session/nested-multisig", []std.Msg{auth.MsgCreateSession{Creator: a1, SessionKey: nested}}, ""},
		{"revoke-session", []std.Msg{auth.MsgRevokeSession{Creator: a1, SessionKey: secp}}, ""},
		{"revoke-session/ed25519", []std.Msg{auth.MsgRevokeSession{Creator: a1, SessionKey: ed}}, ""},
		{"revoke-all-sessions", []std.Msg{auth.MsgRevokeAllSessions{Creator: a1}}, ""},
		{"multi-msg", []std.Msg{
			bank.MsgSend{FromAddress: a1, ToAddress: a2, Amount: coins("1ugnot")},
			MsgCall{Caller: a1, PkgPath: "gno.land/r/demo/a", Func: "A", Args: []string{"x"}},
			run(gno.MPUserProd, ""),
		}, "three messages"},
	}

	out := make([]signVector, 0, len(cases))
	for _, c := range cases {
		tx := std.Tx{Msgs: c.msgs, Fee: std.NewFee(5000000, std.MustParseCoin("1000000ugnot")), Memo: c.memo}
		signBytes, err := tx.GetSignBytes("dev", 42, 7)
		if err != nil {
			t.Fatalf("%s: %v", c.name, err)
		}
		out = append(out, signVector{c.name, base64.StdEncoding.EncodeToString(amino.MustMarshal(tx)), string(signBytes)})
	}
	bz, err := json.MarshalIndent(out, "", "  ")
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(os.Getenv("VECTORS_OUT"), append(bz, '\n'), 0o644); err != nil {
		t.Fatal(err)
	}
}
