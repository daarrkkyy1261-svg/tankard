package tankardv4

import (
	"encoding/base64"
	"strconv"
	"strings"
)

// gnoweb will not run a script, but it does render a markdown image whose src is
// a base64 SVG data URI (the sandbox's image validator allows exactly that, and
// nothing else outside http). So the realm can draw its own charts and gnoweb
// shows them with no frontend at all: the odds path below is built from the same
// history snapshots the app's chart reads, encoded here, and rendered by the
// browser as an image.
const (
	chartW = 720
	chartH = 240
	// Padding inside the frame, in SVG units.
	chartPadX = 44
	chartPadY = 22
)

// svgPoint is one sample of the odds path: x in [0,1] across the history, y in
// [0,1] up the chart.
type svgPoint struct {
	x float64
	y float64
}

func round1(v float64) string {
	// One decimal is plenty at this size and keeps the document small. Go's
	// FormatFloat with -1 precision would print 17 digits of noise.
	scaled := int64(v*10 + 0.5)
	if v < 0 {
		scaled = int64(v*10 - 0.5)
	}
	whole := scaled / 10
	frac := scaled % 10
	if frac < 0 {
		frac = -frac
	}
	return strconv.FormatInt(whole, 10) + "." + strconv.FormatInt(frac, 10)
}

// oddsPath turns one outcome's share of the pot at each snapshot into points
// inside the frame.
func oddsPath(mid uint64, idx int) []svgPoint {
	h := history[mid]
	if len(h) == 0 {
		return nil
	}
	pts := make([]svgPoint, 0, len(h))
	span := len(h) - 1
	if span == 0 {
		span = 1
	}
	for i := 0; i < len(h); i++ {
		var total int64
		for _, p := range h[i].Pools {
			total += p
		}
		share := 0.0
		if total > 0 && idx < len(h[i].Pools) {
			share = float64(h[i].Pools[idx]) / float64(total)
		}
		pts = append(pts, svgPoint{
			x: float64(chartPadX) + float64(chartW-2*chartPadX)*float64(i)/float64(span),
			y: float64(chartH-chartPadY) - float64(chartH-2*chartPadY)*share,
		})
	}
	return pts
}

func polyline(pts []svgPoint, colour string) string {
	if len(pts) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString(`<polyline fill="none" stroke="` + colour + `" stroke-width="2.5" points="`)
	for i, p := range pts {
		if i > 0 {
			b.WriteString(" ")
		}
		b.WriteString(round1(p.x) + "," + round1(p.y))
	}
	b.WriteString(`"/>`)
	return b.String()
}

// oddsSVG draws both outcomes' paths over the market's price history, with the
// 50% line for reference. The colours match the app (gold for the first
// outcome, blue for the second).
func oddsSVG(mid uint64) string {
	var b strings.Builder
	b.WriteString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ` +
		itoa(chartW) + " " + itoa(chartH) + `" width="` + itoa(chartW) + `" height="` + itoa(chartH) + `">`)
	b.WriteString(`<rect x="0" y="0" width="` + itoa(chartW) + `" height="` + itoa(chartH) + `" rx="10" fill="#171008"/>`)
	// Frame and the 50% reference line.
	b.WriteString(`<rect x="0.75" y="0.75" width="` + itoa(chartW-2) + `" height="` + itoa(chartH-2) + `" rx="10" fill="none" stroke="#3c2e1e" stroke-width="1.5"/>`)
	midY := round1(float64(chartH) / 2)
	b.WriteString(`<line x1="` + itoa(chartPadX) + `" y1="` + midY + `" x2="` + itoa(chartW-chartPadX) + `" y2="` + midY + `" stroke="#3c2e1e" stroke-width="1" stroke-dasharray="4 6"/>`)
	// Axis labels: 100% at the top, 50% in the middle, 0% at the bottom.
	b.WriteString(`<text x="6" y="` + itoa(chartPadY+4) + `" fill="#a89880" font-family="sans-serif" font-size="12">100%</text>`)
	b.WriteString(`<text x="10" y="` + itoa(chartH/2+4) + `" fill="#a89880" font-family="sans-serif" font-size="12">50%</text>`)
	b.WriteString(`<text x="16" y="` + itoa(chartH-chartPadY+4) + `" fill="#a89880" font-family="sans-serif" font-size="12">0%</text>`)

	m := GetMarket(mid)
	if m != nil {
		if len(m.Outcomes) > 0 {
			b.WriteString(polyline(oddsPath(mid, 0), "#f6b140"))
		}
		if len(m.Outcomes) > 1 {
			b.WriteString(polyline(oddsPath(mid, 1), "#7fb0e0"))
		}
		// The outcome names, so the chart is readable on its own.
		y := int64(chartH - 6)
		for i, o := range m.Outcomes {
			if i > 1 {
				break
			}
			colour := "#f6b140"
			if i == 1 {
				colour = "#7fb0e0"
			}
			x := int64(chartPadX + i*180)
			b.WriteString(`<text x="` + itoa(x) + `" y="` + itoa(y) + `" fill="` + colour + `" font-family="sans-serif" font-size="12">` + svgText(o.Name) + `</text>`)
		}
	}
	b.WriteString(`</svg>`)
	return b.String()
}

// svgText escapes text that goes inside an SVG document. Outcome names come
// from whoever created the market, so they are not trusted: a stray < would
// otherwise end the text node and let a creator write markup into every page
// that renders the chart.
func svgText(s string) string {
	var b strings.Builder
	for _, r := range s {
		switch r {
		case '&':
			b.WriteString("&amp;")
		case '<':
			b.WriteString("&lt;")
		case '>':
			b.WriteString("&gt;")
		case '"':
			b.WriteString("&quot;")
		case '\'':
			b.WriteString("&apos;")
		default:
			if r < 0x20 {
				continue
			}
			b.WriteRune(r)
		}
	}
	return b.String()
}

// hasPricedHistory reports whether any recorded snapshot had money in the pot.
// A market records a snapshot when it is created, with both pools at zero, and
// a flat chart of nothing is worse than saying there is nothing to draw yet.
func hasPricedHistory(mid uint64) bool {
	for _, h := range history[mid] {
		var total int64
		for _, p := range h.Pools {
			total += p
		}
		if total > 0 {
			return true
		}
	}
	return false
}

// oddsChartMarkdown is the chart as a markdown image with a data URI, which is
// what gnoweb renders. The alt text is plain words so the image still says
// something when it cannot be drawn.
func oddsChartMarkdown(mid uint64) string {
	if !hasPricedHistory(mid) {
		return ""
	}
	svg := oddsSVG(mid)
	if svg == "" {
		return ""
	}
	enc := base64.StdEncoding.EncodeToString([]byte(svg))
	return "![odds over time for market " + uitoa(mid) + "](data:image/svg+xml;base64," + enc + ")\n"
}
