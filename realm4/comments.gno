package tankardv4

import (
	"errors"
	"strings"
)

// Comments are the tavern's table talk: a short note on a market from anyone,
// stored on chain, readable in gnoweb and in the app. They are deliberately not
// a chat room and not a bet:
//
//   - no money moves, and a comment never changes a pool or a phase;
//   - a comment is capped in length, and a market is capped in how many it holds,
//     so a hostile wallet cannot turn one market's page into a billboard;
//   - one wallet can only write so many per market, so a single account cannot
//     fill the cap on its own;
//   - text is stored as given and escaped at render time (see svgText and
//     jsonStr), so nothing written here can break the page it appears on.
//
// The limits are constants, not admin settings: there is no switch anyone can
// flip to change them after the fact.

const (
	// MaxCommentLen is the longest comment, in bytes, after trimming spaces. It
	// matches the note limit the court already applies to evidence notes.
	MaxCommentLen = MaxNoteLen
	// MaxNotesPerMarket caps a market's comment list.
	MaxNotesPerMarket = 200
	// MaxNotesPerAuthor caps how many comments one wallet can leave on one
	// market, so the market cap cannot be filled by a single account.
	MaxNotesPerAuthor = 20
)

// Note is one comment on one market.
type Note struct {
	By   address
	Text string
	At   int64
}

var (
	notes = map[uint64][]Note{}

	ErrEmptyNote      = errors.New("tavern: a comment cannot be empty")
	ErrNoteFull       = errors.New("tavern: that market has all the comments it holds")
	ErrNoteQuotaSpent = errors.New("tavern: this wallet has left all its comments on this market")
)

// Comment adds a note to a market. Anyone may comment, including someone who
// has not bet, and including the barkeep: it is talk, and it moves nothing.
// The comment is refused if the market does not exist, if it is empty after
// trimming, if it is longer than MaxCommentLen, or if either cap is reached.
func Comment(cur realm, mid uint64, text string) {
	m := GetMarket(mid)
	if m == nil {
		panic(ErrNoSuchMarket)
	}
	clean := strings.TrimSpace(text)
	if clean == "" {
		panic(ErrEmptyNote)
	}
	if len(clean) > MaxCommentLen {
		panic(ErrNoteTooLong)
	}
	if len(notes[mid]) >= MaxNotesPerMarket {
		panic(ErrNoteFull)
	}
	by := requireUser(cur)
	mine := 0
	for _, n := range notes[mid] {
		if n.By == by {
			mine++
		}
	}
	if mine >= MaxNotesPerAuthor {
		panic(ErrNoteQuotaSpent)
	}
	notes[mid] = append(notes[mid], Note{By: by, Text: clean, At: nowUnix()})
}

// NotesOf returns a copy of a market's comments, oldest first.
func NotesOf(mid uint64) []Note {
	src := notes[mid]
	out := make([]Note, len(src))
	copy(out, src)
	return out
}

// NoteCount is how many comments a market holds.
func NoteCount(mid uint64) int { return len(notes[mid]) }
