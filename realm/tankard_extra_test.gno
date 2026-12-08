package tankard

import (
	"chain"
	"strconv"
	"strings"
	"testing"
	"time"
)

// TestTreasuryGuards covers fee withdrawal access and double-resolve/void
// transitions.
func TestTreasuryGuards(cur realm, t *testing.T) {
	treasuryBefore := TreasuryTotal()
	mid := createBinary(cur, t)
	issue(t, alice, 2000000)
	issue(t, bob, 2000000)
	betAs(cur, t, alice, mid, 0, 2000000)
	betAs(cur, t, bob, mid, 1, 2000000)
	testing.SkipHeights(800)

	expectAbort(t, cur, alice, "non-admin withdraw", func(cur realm) {
		WithdrawTreasury(cur)
	})

	testing.SetRealm(testing.NewUserRealm(admin))
	Resolve(cross(cur), mid, 0, "done")
	expectAbort(t, cur, admin, "double resolve", func(cur realm) {
		Resolve(cur, mid, 1, "again")
	})
	expectAbort(t, cur, admin, "void after resolve", func(cur realm) {
		Void(cur, mid, "take it back")
	})
	expectAbort(t, cur, alice, "bet on resolved", func(cur realm) {
		testing.SetOriginSend(chain.Coins{{Denom: "ugnot", Amount: 1000}})
		Bet(cur, mid, 0)
	})

	testing.SetRealm(testing.NewUserRealm(alice))
	Claim(cross(cur), mid)
	if TreasuryTotal() != treasuryBefore+40000 {
		t.Fatalf("treasury delta: got %d, want 40000", TreasuryTotal()-treasuryBefore)
	}
	testing.SetRealm(testing.NewUserRealm(admin))
	if w := WithdrawTreasury(cross(cur)); w != treasuryBefore+40000 {
		t.Fatalf("withdraw: got %d, want %d", w, treasuryBefore+40000)
	}
	if TreasuryTotal() != 0 {
		t.Fatal("treasury not drained")
	}
}

// TestMultiOutcomeMarket runs a 3-outcome market end to end and checks the
// parimutuel split when the losing pool comes from two outcomes.
func TestMultiOutcomeMarket(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(admin))
	treasuryBefore := TreasuryTotal()
	mid := CreateMarket(cross(cur), "Which ship reaches Tortuga first?", "The Kestrel,The Albatross,The Salty Mare", "races", "harbor-master", time.Now().Add(time.Hour).Unix(), 1000)

	issue(t, alice, 3000000)
	issue(t, bob, 2000000)
	issue(t, carol, 1000000)
	betAs(cur, t, alice, mid, 0, 3000000) // Kestrel
	betAs(cur, t, bob, mid, 1, 2000000)   // Albatross
	betAs(cur, t, carol, mid, 2, 1000000) // Salty Mare

	m := GetMarket(mid)
	if m.TotalPool() != 6000000 || len(m.Outcomes) != 3 {
		t.Fatalf("3-outcome pool: %d", m.TotalPool())
	}
	if got := m.ImpliedProbBps(0); got != 5000 {
		t.Fatalf("prob: got %d bps, want 5000", got)
	}

	testing.SkipHeights(800)
	testing.SetRealm(testing.NewUserRealm(admin))
	Resolve(cross(cur), mid, 0, "the Kestrel docked at dawn")

	// losing pool 3 GNOT, fee 2% = 60000, distributable 2940000,
	// alice holds the whole winning pool: 3000000 + 2940000.
	before := balanceOf(alice)
	testing.SetRealm(testing.NewUserRealm(alice))
	if got := Claim(cross(cur), mid); got != 5940000 {
		t.Fatalf("alice payout: got %d, want 5940000", got)
	}
	if balanceOf(alice) != before+5940000 {
		t.Fatal("payout did not land")
	}
	expectAbort(t, cur, bob, "loser claim 3-way", func(cur realm) {
		Claim(cur, mid)
	})
	expectAbort(t, cur, carol, "loser claim 3-way", func(cur realm) {
		Claim(cur, mid)
	})
	if TreasuryTotal() != treasuryBefore+60000 {
		t.Fatalf("treasury delta: got %d, want %d", TreasuryTotal()-treasuryBefore, 60000)
	}
}

// TestTwoSidedBettor bets on both sides of one market as one user: only the
// winning side is paid, the losing stake goes to the pool.
func TestTwoSidedBettor(cur realm, t *testing.T) {
	wonBefore := TotalWon(alice)
	mid := createBinary(cur, t)
	issue(t, alice, 3000000)
	issue(t, bob, 1000000)
	betAs(cur, t, alice, mid, 0, 2000000) // Yes
	betAs(cur, t, alice, mid, 1, 1000000) // No (hedge)
	betAs(cur, t, bob, mid, 1, 1000000)   // No

	if StakeTotalOf(mid, alice) != 3000000 {
		t.Fatalf("alice total stake: %d", StakeTotalOf(mid, alice))
	}

	testing.SkipHeights(800)
	testing.SetRealm(testing.NewUserRealm(admin))
	Resolve(cross(cur), mid, 0, "yes it is")

	// losing pool 2000000, fee 40000, distributable 1960000; alice holds the
	// whole winning pool: 2000000 + 1960000 = 3960000, net +960000 on 3000000 staked.
	testing.SetRealm(testing.NewUserRealm(alice))
	if got := Claim(cross(cur), mid); got != 3960000 {
		t.Fatalf("hedged payout: got %d, want 3960000", got)
	}
	// totalWon tracks payout minus the winning stake: 3960000 - 2000000.
	if TotalWon(alice) != wonBefore+1960000 {
		t.Fatalf("alice net delta: got %d, want 1960000", TotalWon(alice)-wonBefore)
	}
}

// TestLeaderboardAggregation wins the same user in two markets and checks the
// leaderboard sums net winnings across them.
func TestLeaderboardAggregation(cur realm, t *testing.T) {
	wonBefore := TotalWon(alice)
	stakedBefore := TotalStaked(alice)
	// market 1: alice 3000000 vs bob 1000000 -> alice net +980000
	mid1 := createBinary(cur, t)
	issue(t, alice, 3000000)
	issue(t, bob, 1000000)
	betAs(cur, t, alice, mid1, 0, 3000000)
	betAs(cur, t, bob, mid1, 1, 1000000)
	testing.SkipHeights(800)
	testing.SetRealm(testing.NewUserRealm(admin))
	Resolve(cross(cur), mid1, 0, "resolved")
	testing.SetRealm(testing.NewUserRealm(alice))
	Claim(cross(cur), mid1)

	// market 2: alice 2000000 vs bob 2000000 -> alice net +1960000
	testing.SetRealm(testing.NewUserRealm(admin))
	mid2 := CreateMarket(cross(cur), "Round two?", "Yes,No", "c", "s", time.Now().Add(time.Hour).Unix(), 1000)
	issue(t, alice, 2000000)
	issue(t, bob, 2000000)
	betAs(cur, t, alice, mid2, 0, 2000000)
	betAs(cur, t, bob, mid2, 1, 2000000)
	testing.SkipHeights(800)
	testing.SetRealm(testing.NewUserRealm(admin))
	Resolve(cross(cur), mid2, 0, "resolved")
	testing.SetRealm(testing.NewUserRealm(alice))
	Claim(cross(cur), mid2)

	if TotalWon(alice) != wonBefore+2940000 {
		t.Fatalf("total won delta: got %d, want 2940000", TotalWon(alice)-wonBefore)
	}
	if TotalStaked(alice) != stakedBefore+5000000 {
		t.Fatalf("total staked delta: got %d, want 5000000", TotalStaked(alice)-stakedBefore)
	}
	top := TopWinners(10)
	if len(top) == 0 || top[0].Address != alice || top[0].NetWon != wonBefore+2940000 {
		t.Fatalf("leaderboard: %+v", top)
	}
	if lj := LeaderboardJSON(10); !strings.Contains(lj, strconv.FormatInt(wonBefore+2940000, 10)) {
		t.Fatalf("leaderboard json missing net: %s", lj)
	}
}

// TestViewJSONShape pins the JSON keys the web app depends on.
func TestViewJSONShape(cur realm, t *testing.T) {
	mid := createBinary(cur, t)
	issue(t, alice, 5000000)
	betAs(cur, t, alice, mid, 1, 2000000)

	mj := MarketJSON(mid, alice)
	for _, key := range []string{`"id":`, `"question":"Will BTC close above $100k tomorrow?"`, `"outcomes":[`, `"status":"open"`, `"closeTime":`, `"minBet":1000`, `"myStake":2000000`} {
		if !strings.Contains(mj, key) {
			t.Fatalf("market json missing %s: %s", key, mj)
		}
	}
	if ej := MarketJSON(999, alice); !strings.Contains(ej, `"error"`) {
		t.Fatalf("missing-market json: %s", ej)
	}
	testing.SkipHeights(800)
	testing.SetRealm(testing.NewUserRealm(admin))
	Resolve(cross(cur), mid, 1, "no it is not")
	testing.SetRealm(testing.NewUserRealm(alice))
	Claim(cross(cur), mid)
	pj := PositionsJSON(mid, alice)
	if !strings.Contains(pj, `"claimed":true`) || !strings.Contains(pj, `"claimable":`) {
		t.Fatalf("positions json after claim: %s", pj)
	}
}
