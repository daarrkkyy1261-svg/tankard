package tankardv4

import (
	"strings"
	"testing"
)

// commentAs posts a comment from one wallet, the way a person would.
func commentAs(cur realm, u address, mid uint64, text string) {
	testing.SetRealm(testing.NewUserRealm(u))
	Comment(cross(cur), mid, text)
}

func TestCommentsAreStoredAndRendered(cur realm, t *testing.T) {
	mid := openMarket(cur, t, 600)
	if NoteCount(mid) != 0 {
		t.Fatal("a new market starts with no comments")
	}

	commentAs(cur, alice, mid, "  the almanac says rain  ")
	commentAs(cur, bob, mid, "the almanac is a rumour")
	if NoteCount(mid) != 2 {
		t.Fatalf("expected 2 notes, got %d", NoteCount(mid))
	}
	ns := NotesOf(mid)
	if ns[0].Text != "the almanac says rain" {
		t.Fatalf("a comment should be trimmed, got %q", ns[0].Text)
	}
	if ns[0].By != alice || ns[1].By != bob {
		t.Fatal("a comment must be attributed to the wallet that wrote it")
	}
	if ns[0].At == 0 {
		t.Fatal("a comment must carry a timestamp")
	}

	page := Render("market/" + uitoa(mid))
	if !strings.Contains(page, "Table talk") || !strings.Contains(page, "the almanac says rain") {
		t.Fatalf("the market page should show its comments:\n%s", page)
	}
	js := NotesJSON(mid)
	if !strings.Contains(js, `"notes":[`) || !strings.Contains(js, "the almanac says rain") {
		t.Fatalf("NotesJSON should carry the notes: %s", js)
	}
	if !strings.Contains(MarketJSON(mid, alice), `"notes":[`) {
		t.Fatal("MarketJSON should carry the notes too")
	}
	if !strings.Contains(NotesJSON(4242), "no such market") {
		t.Fatal("NotesJSON for a missing market should say so")
	}
}

func TestCommentLimits(cur realm, t *testing.T) {
	mid := openMarket(cur, t, 600)

	expectAbort(t, cur, alice, "empty comment", func(cur realm) { Comment(cur, mid, "   ") })
	expectAbort(t, cur, alice, "no such market", func(cur realm) { Comment(cur, 4242, "hello") })
	expectAbort(t, cur, alice, "comment too long", func(cur realm) {
		Comment(cur, mid, strings.Repeat("x", MaxCommentLen+1))
	})

	// Exactly at the limit is allowed: the cap is a ceiling, not an estimate.
	commentAs(cur, alice, mid, strings.Repeat("y", MaxCommentLen))
	if NoteCount(mid) != 1 {
		t.Fatal("a comment at the length limit should be accepted")
	}

	// One wallet cannot fill a market's list on its own.
	for i := 0; i < MaxNotesPerAuthor; i++ {
		commentAs(cur, bob, mid, "note "+itoa(int64(i)))
	}
	if NoteCount(mid) != MaxNotesPerAuthor+1 {
		t.Fatalf("expected %d notes, got %d", MaxNotesPerAuthor+1, NoteCount(mid))
	}
	expectAbort(t, cur, bob, "quota spent", func(cur realm) { Comment(cur, mid, "one more") })
	// A different wallet still can: the quota is per wallet, not per market.
	commentAs(cur, carol, mid, "carol can still talk")
	if NoteCount(mid) != MaxNotesPerAuthor+2 {
		t.Fatal("another wallet should still be able to comment")
	}
}

func TestCommentCannotBreakThePage(cur realm, t *testing.T) {
	mid := openMarket(cur, t, 600)
	commentAs(cur, alice, mid, `</script><script>alert(1)</script> & "quoted"`)

	js := NotesJSON(mid)
	if strings.Contains(js, "<script>") || strings.Contains(js, "</script>") {
		t.Fatalf("the JSON view must not carry a raw tag: %s", js)
	}
	if !strings.Contains(js, `\u003c`) {
		t.Fatalf("expected the angle brackets to be escaped in JSON: %s", js)
	}
	if !strings.Contains(js, `\u0026`) {
		t.Fatalf("expected the ampersand to be escaped in JSON: %s", js)
	}

	// The chart is an SVG document. Comments never reach it, but outcome names
	// do, and a creator chooses those.
	m := GetMarket(mid)
	m.Outcomes[0].Name = `Yes"><script>alert(1)</script>`
	svg := oddsSVG(mid)
	if strings.Contains(svg, "<script>") {
		t.Fatalf("an outcome name must not inject markup into the chart:\n%s", svg)
	}
	if !strings.Contains(svg, "&lt;script&gt;") {
		t.Fatalf("expected the name to be escaped in the chart:\n%s", svg)
	}
}
