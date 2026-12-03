package chain

import (
	"encoding/base64"
	"encoding/json"
	"os"
	"testing"

	"github.com/gnolang/gno/tm2/pkg/amino"
	abci "github.com/gnolang/gno/tm2/pkg/bft/abci/types"
	"github.com/gnolang/gno/tm2/pkg/std"
)

type storageEventVector struct {
	Name    string `json:"name"`
	TypeURL string `json:"type_url"`
	Value   string `json:"value"`
}

// Generates storage-events.json: for each case, the type_url and amino binary
// value carried in ResponseBase.Events (google.protobuf.Any).
//
// To regenerate, copy this file into gnovm/stdlibs/chain/ of a gnolang/gno
// checkout at the wanted version and run:
//
//	VECTORS_OUT=<path>/storage-events.json go test ./gnovm/stdlibs/chain/ -run TestStorageEventVectors -count=1
func TestStorageEventVectors(t *testing.T) {
	cases := []struct {
		name  string
		event abci.Event
	}{
		{
			name: "deposit",
			event: StorageDepositEvent{
				BytesDelta: 1024,
				FeeDelta:   std.NewCoin("ugnot", 102400),
				PkgPath:    "gno.land/r/demo/a",
			},
		},
		{
			name: "unlock",
			event: StorageUnlockEvent{
				BytesDelta:     -512,
				FeeRefund:      std.NewCoin("ugnot", 51200),
				PkgPath:        "gno.land/r/demo/a",
				RefundWithheld: false,
			},
		},
		{
			name: "unlock/withheld",
			event: StorageUnlockEvent{
				BytesDelta:     -256,
				FeeRefund:      std.NewCoin("ugnot", 25600),
				PkgPath:        "gno.land/r/demo/a",
				RefundWithheld: true,
			},
		},
		{
			name: "unlock/equal-refund",
			event: StorageUnlockEvent{
				BytesDelta:     -1024,
				FeeRefund:      std.NewCoin("ugnot", 102400),
				PkgPath:        "gno.land/r/demo/a",
				RefundWithheld: false,
			},
		},
		{
			name: "deposit/large-amount",
			event: StorageDepositEvent{
				BytesDelta: 9007199254740993,
				FeeDelta:   std.NewCoin("ugnot", 9007199254740993),
				PkgPath:    "gno.land/r/demo/large",
			},
		},
		{
			name: "deposit/zero-fee",
			event: StorageDepositEvent{
				BytesDelta: 10,
				FeeDelta:   std.Coin{},
				PkgPath:    "gno.land/r/demo/c",
			},
		},
		{
			name: "deposit/non-ugnot",
			event: StorageDepositEvent{
				BytesDelta: 100,
				FeeDelta:   std.NewCoin("foo", 500),
				PkgPath:    "gno.land/r/demo/b",
			},
		},
	}

	out := make([]storageEventVector, 0, len(cases))
	for _, c := range cases {
		typeURL := amino.GetTypeURL(c.event)
		if typeURL == "" {
			t.Fatalf("%s: empty type URL", c.name)
		}
		out = append(out, storageEventVector{
			Name:    c.name,
			TypeURL: typeURL,
			Value:   base64.StdEncoding.EncodeToString(amino.MustMarshal(c.event)),
		})
	}

	bz, err := json.MarshalIndent(out, "", "  ")
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(os.Getenv("VECTORS_OUT"), append(bz, '\n'), 0o644); err != nil {
		t.Fatal(err)
	}
}
