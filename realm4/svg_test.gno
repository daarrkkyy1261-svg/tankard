package tankardv4

import (
	"encoding/base64"
	"strings"
	"testing"
)

func TestOddsChartIsADataURI(cur realm, t *testing.T) {
	mid := openMarket(cur, t, 600)

	// No price moves yet: no chart, and the page says why rather than drawing
	// an empty frame.
	if md := oddsChartMarkdown(mid); md != "" {
		t.Fatalf("a market with no history should not draw a chart, got %d bytes", len(md))
	}
	if !strings.Contains(Render("market/"+uitoa(mid)), "No price moves yet") {
		t.Fatal("the page should explain the missing chart")
	}

	betAs(cur, alice, mid, 0, 3000000)
	betAs(cur, bob, mid, 1, 1000000)

	md := oddsChartMarkdown(mid)
	if !strings.HasPrefix(md, "![") || !strings.Contains(md, "](data:image/svg+xml;base64,") {
		t.Fatalf("the chart should be a markdown image with an SVG data URI: %s", md)
	}
	start := strings.Index(md, "base64,") + len("base64,")
	end := strings.Index(md[start:], ")")
	if end < 0 {
		t.Fatal("the data URI is not closed")
	}
	raw, err := base64.StdEncoding.DecodeString(md[start : start+end])
	if err != nil {
		t.Fatalf("the data URI does not decode: %v", err)
	}
	svg := string(raw)
	for _, want := range []string{"<svg", "</svg>", "<polyline", "100%", "50%", "0%"} {
		if !strings.Contains(svg, want) {
			t.Fatalf("the chart is missing %q:\n%s", want, svg)
		}
	}
	if got := strings.Count(svg, "<polyline"); got != 2 {
		t.Fatalf("expected one line per outcome, got %d", got)
	}
	if !strings.Contains(Render("market/"+uitoa(mid)), "data:image/svg+xml;base64,") {
		t.Fatal("the market page should carry the chart")
	}
}

func TestOddsPathFollowsThePools(cur realm, t *testing.T) {
	mid := openMarket(cur, t, 600)
	betAs(cur, alice, mid, 0, 3000000)
	pts := oddsPath(mid, 0)
	if len(pts) == 0 {
		t.Fatal("expected at least one point after a bet")
	}
	// 3 GNOT against 0 means Yes is at 100%, the top of the frame.
	if pts[len(pts)-1].y > float64(chartPadY)+0.5 {
		t.Fatalf("a 100%% share should sit at the top of the chart, y=%.1f", pts[len(pts)-1].y)
	}
	if pts[0].x != float64(chartPadX) {
		t.Fatalf("the first point should sit on the left padding, x=%.1f", pts[0].x)
	}
}
