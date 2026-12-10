// Preview data for design review (?mock=1&addr=g1...). It is only compiled into
// builds that opt in with VITE_ENABLE_MOCK=true (or the dev server), so the
// public site cannot be put into preview mode from the URL. The app shows a
// visible banner whenever it is active.
import type { Board, Market, Profile, FeedEvent, Phase } from './gno'

// True only in a preview build. `import.meta.env.DEV` is the dev server; a
// production build has to set VITE_ENABLE_MOCK=true explicitly.
const MOCK_ENABLED = import.meta.env.DEV || import.meta.env.VITE_ENABLE_MOCK === 'true'

// Pure so the gate can be tested without a browser or a build.
export const mockRequested = (search: string, enabled: boolean) => enabled && new URLSearchParams(search).has('mock')

export const isMock = () => mockRequested(typeof window !== 'undefined' ? window.location.search : '', MOCK_ENABLED)

const now = () => Math.floor(Date.now() / 1000)
const A = 'g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq'
const B = 'g17jsggxygzcrkf5z2jpuays76t9c6fgku2tjlxg'
const C = 'g15p7hjtay2wdyh7cll8d0gdljqj574e8nmk53ug'

function hist(n: number, start: number[], end: number[]) {
  const out = []
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1)
    const jitter = Math.sin(i * 1.7) * 0.03
    out.push({
      t: now() - (n - i) * 5400,
      p: start.map((s, k) => Math.max(1, Math.round((s + (end[k] - s) * f + (k === 0 ? jitter : -jitter)) * 10000))),
    })
  }
  return out
}

function mk(id: number, q: string, cat: string, phase: Phase, pools: number[], names: string[], extra: Partial<Market> = {}): any {
  const total = pools.reduce((a, b) => a + b, 0)
  return {
    id, question: q, category: cat, source: 'public sources', closeTime: now() + 86400 * (phase === 'betting' ? 3 : -1),
    createdAt: now() - 86400 * 4, minBet: 100000, status: phase === 'resolved' ? 'resolved' : phase === 'void' ? 'void' : 'open',
    phase, acceptingBets: phase === 'betting', winningOutcome: phase === 'resolved' ? 0 : -1, resolutionNote: '',
    totalPool: total, bettors: 7 + id, creator: id % 2 ? A : B, challengeSecs: 3600, proposal: null, dispute: null,
    outcomes: names.map((n, i) => ({ name: n, pool: pools[i], probBps: Math.round((pools[i] * 10000) / total), multiplier: `x${(total / pools[i] * 0.98 + 0.02).toFixed(2)}` })),
    history: hist(24, pools.map((p) => p / total), pools.map((p) => p / total)),
    ...extra,
  }
}

const markets: Market[] = [
  mk(6, 'Will BTC close above $100k on Dec 20?', 'crypto', 'betting', [14_200_000, 9_100_000], ['Yes', 'No']),
  mk(5, 'Will the Gnome Tavern hackathon pass 600 builds?', 'hackathon', 'betting', [6_000_000, 11_500_000], ['Yes', 'No']),
  mk(4, 'Which ship reaches Tortuga first?', 'races', 'betting', [8_000_000, 5_000_000, 2_000_000], ['The Kestrel', 'The Albatross', 'The Salty Mare']),
  mk(3, 'Will it rain in Kochi on Dec 14?', 'weather', 'proposed', [3_000_000, 4_000_000], ['Yes', 'No'], {
    proposal: { by: B, outcome: 1, at: now() - 1200, endsAt: now() + 2400, bond: 1_000_000, note: 'IMD station Kochi: 0 mm recorded.' },
  }),
  mk(2, 'Will gno.land mainnet launch in December?', 'gno', 'disputed', [5_000_000, 3_000_000], ['Yes', 'No'], {
    proposal: { by: B, outcome: 1, at: now() - 7200, endsAt: now() - 3600, bond: 1_000_000, note: 'No announcement by Dec 31.' },
    dispute: { by: C, outcome: 0, at: now() - 5400, bond: 1_000_000, note: 'Launch announced Dec 12 on the official blog.', ruling: '' },
  }),
  mk(1, 'Will the demo sunrise be before 6:40?', 'demo', 'resolved', [4_000_000, 1_500_000], ['Yes', 'No'], { resolutionNote: 'Sunrise 6:34 per timeanddate.com.', winningOutcome: 0, claimable: 1_240_000, claimed: false }),
]

export const mockBoard = async (): Promise<Board> => ({ markets, count: markets.length, treasury: 120000, bettors: 23, creatorBond: 1_000_000, proposeBond: 1_000_000, admin: A })
export const mockMarket = async (mid: number): Promise<Market> => {
  const m = markets.find((x) => x.id === mid)
  if (!m) throw new Error('no such market')
  return m
}
const prof = (a: string, t: string, net: number, won: number, lost: number): Profile => ({ address: a, markets: won + lost + 1, staked: 12_000_000, net, won, lost, open: 1, refunded: 0, hitRate: Math.round((won * 100) / Math.max(1, won + lost)), title: t })
export const mockLeaders = async (): Promise<Profile[]> => [prof(B, 'Sharp', 8_420_000, 6, 2), prof(C, 'Regular', 3_100_000, 3, 2), prof(A, 'Whale', -1_200_000, 2, 4)]
export const mockProfile = async (addr: string) => ({ profile: prof(addr, 'Sharp', 4_200_000, 5, 2), marketIds: [6, 5, 3, 1] })
export const mockActivity = async (): Promise<FeedEvent[]> => [
  { t: now() - 60, kind: 'bet', market: 6, who: B, text: 'Yes 2000000' },
  { t: now() - 600, kind: 'proposed', market: 3, who: B, text: 'No' },
  { t: now() - 1800, kind: 'disputed', market: 2, who: C, text: 'Yes' },
  { t: now() - 4000, kind: 'bet', market: 4, who: A, text: 'The Kestrel 1000000' },
  { t: now() - 9000, kind: 'created', market: 6, who: A, text: 'Will BTC close above $100k on Dec 20?' },
]
