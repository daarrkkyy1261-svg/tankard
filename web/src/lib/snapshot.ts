// A static capture of the board, written by scripts/snapshot.py.
//
// The app reads the chain live. This file is only a fallback for when that read
// fails - a testnet reset, an RPC outage, a judge on a bad network - and every
// path that serves it says on screen that it is not live. It is a plain JSON
// file on the same static host, so it does not turn the app into a client of
// some backend.

export interface Snapshot {
  capturedAt: number
  height: number
  realm: string
  board: { markets: any[]; count: number; [key: string]: any }
  activity: any[]
  details?: Record<string, any>
}

export function isUsable(v: any): v is Snapshot {
  return !!v && typeof v === 'object'
    && typeof v.capturedAt === 'number' && v.capturedAt > 0
    && typeof v.height === 'number'
    && !!v.board && Array.isArray(v.board.markets) && v.board.markets.length > 0
    && Array.isArray(v.activity)
}

/** The banner every snapshot-backed page carries. Says what, when, and what still needs the chain. */
export function bannerText(s: Snapshot, nowMs: number = Date.now()): string {
  const when = new Date(s.capturedAt * 1000).toISOString().slice(0, 16).replace('T', ' ')
  const age = Math.max(0, Math.round((nowMs / 1000 - s.capturedAt) / 3600))
  const ageText = age < 1 ? 'under an hour old' : age === 1 ? '1 hour old' : `${age} hours old`
  return `The chain is not answering, so this is a snapshot of the board taken at block ${s.height} on ${when} UTC, ${ageText}. Nothing here is live, and bets and claims need the chain.`
}

/** The market as its own page needs it: the detailed capture when there is one,
 *  because the board view carries no price history. */
export function pickMarket(s: Snapshot, id: number): any | null {
  const detail = s.details?.[String(id)]
  if (detail) return detail
  const hit = (s.board.markets || []).find((m: any) => m && m.id === id)
  return hit ?? null
}

/** No market in a capture can take a bet: a stale price is not a price.
 *  The app keys its bet panel off the phase, so a captured open market is shown
 *  as closed rather than merely unclickable. */
export function frozen(s: Snapshot): Snapshot {
  const shut = (m: any) => ({ ...m, acceptingBets: false, phase: m.phase === 'betting' ? 'awaiting' : m.phase })
  const details: Record<string, any> = {}
  for (const [k, v] of Object.entries(s.details || {})) details[k] = shut(v)
  return { ...s, board: { ...s.board, markets: (s.board.markets || []).map(shut) }, details }
}
