// gno.ts - Tankard's chain access layer: read via RPC qeval, write via Adena.

export const RPC = 'https://rpc.onyx.testnets.gno.land:443'
export const CHAIN_ID = 'onyx-1'
export const REALM = 'gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard'
export const GNOWEB = 'https://onyx.testnets.gno.land'

export interface Outcome {
  name: string
  pool: number
  probBps: number
  multiplier: string
  myStake?: number
}

export interface Market {
  id: number
  question: string
  category: string
  source: string
  closeTime: number
  createdAt: number
  minBet: number
  status: string // open | resolved | void
  acceptingBets: boolean
  winningOutcome: number
  resolutionNote: string
  totalPool: number
  bettors: number
  outcomes: Outcome[]
}

export interface Board {
  markets: Market[]
  count: number
  feeBps: number
  treasury: number
}

export interface Positions {
  market: number
  positions: number[]
  claimed: boolean
  claimable?: number
}

export interface Winner {
  address: string
  netWon: number
  staked: number
}

// ---------- reads ----------

async function qeval(expr: string): Promise<string> {
  // abci_query data must be the base64 of the expression bytes
  const data = btoa(expr)
  const url = `${RPC}/abci_query?path=${encodeURIComponent('vm/qeval')}&data=${encodeURIComponent(data)}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`RPC ${res.status}`)
  const json = await res.json()
  const b64 = json?.result?.response?.ResponseBase?.Data ?? json?.result?.response?.Value
  if (!b64) throw new Error('empty query response')
  const raw = atob(b64)
  // qeval returns: ("<json>" string) - extract the gno string literal
  const m = raw.match(/^\("(.*)" string\)$/s)
  if (!m) throw new Error(`unexpected qeval result: ${raw.slice(0, 120)}`)
  return JSON.parse(`"${m[1]}"`)
}

export async function fetchBoard(): Promise<Board> {
  return JSON.parse(await qeval(`${REALM}.BoardJSON()`))
}

export async function fetchMarket(mid: number, bettor?: string): Promise<Market> {
  const b = bettor ? `address("${bettor}")` : 'address("")'
  return JSON.parse(await qeval(`${REALM}.MarketJSON(${mid}, ${b})`))
}

export async function fetchPositions(mid: number, bettor: string): Promise<Positions> {
  return JSON.parse(await qeval(`${REALM}.PositionsJSON(${mid}, address("${bettor}"))`))
}

export async function fetchLeaderboard(n = 20): Promise<Winner[]> {
  const j = JSON.parse(await qeval(`${REALM}.LeaderboardJSON(${n})`))
  return j.winners ?? []
}

// ---------- wallet ----------

declare global {
  interface Window { adena?: any }
}

export function hasAdena(): boolean {
  return typeof window !== 'undefined' && !!window.adena
}

async function ensureNetwork(): Promise<void> {
  try {
    if (window.adena.AddNetwork) {
      await window.adena.AddNetwork({
        chainId: CHAIN_ID,
        chainName: 'Gno onyx-1 testnet',
        rpcUrl: RPC,
        indexerUrl: '',
        gnoWebUrl: GNOWEB,
        addressPrefix: 'g',
        currency: { coinDenom: 'GNOT', coinMinimalDenom: 'ugnot', coinDecimals: 6 },
      })
    }
  } catch { /* network may already exist */ }
  try {
    if (window.adena.SwitchNetwork) await window.adena.SwitchNetwork(CHAIN_ID)
  } catch { /* wallet may already be on onyx-1 */ }
}

export async function connectWallet(): Promise<string> {
  if (!window.adena) throw new Error('Adena wallet not found')
  await window.adena.AddEstablish('Tankard')
  await ensureNetwork()
  const acct = await window.adena.GetAccount()
  return acct.address as string
}

async function doContract(msgs: any[], gasWanted = 20_000_000): Promise<any> {
  return window.adena.DoContract({
    messages: msgs,
    gasFee: 1_000_000,
    gasWanted,
    memo: '',
  })
}

export async function placeBet(caller: string, mid: number, outcome: number, ugnot: number) {
  return doContract([{
    type: '/vm.m_call',
    value: {
      caller,
      send: `${ugnot}ugnot`,
      pkg_path: REALM,
      func: 'Bet',
      args: [String(mid), String(outcome)],
    },
  }])
}

export async function claim(caller: string, mid: number) {
  return doContract([{
    type: '/vm.m_call',
    value: {
      caller,
      send: '',
      pkg_path: REALM,
      func: 'Claim',
      args: [String(mid)],
    },
  }])
}

export const ADMIN = 'g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq'

function adminCall(caller: string, func: string, args: string[]) {
  return doContract([{ type: '/vm.m_call', value: { caller, send: '', pkg_path: REALM, func, args } }])
}

export const createMarketTx = (c: string, q: string, outcomesCsv: string, cat: string, src: string, closeUnix: number, minBet: number) =>
  adminCall(c, 'CreateMarket', [q, outcomesCsv, cat, src, String(closeUnix), String(minBet)])
export const resolveTx = (c: string, mid: number, win: number, note: string) =>
  adminCall(c, 'Resolve', [String(mid), String(win), note])
export const voidTx = (c: string, mid: number, reason: string) =>
  adminCall(c, 'Void', [String(mid), reason])

// ---------- helpers ----------

export function gnot(ugnot: number): string {
  const v = ugnot / 1e6
  if (v === 0) return '0 GNOT'
  if (v % 1 === 0) return `${v} GNOT`
  // small amounts (e.g. a 0.001 GNOT min stake) keep up to 4 decimals
  return `${v.toFixed(4).replace(/\.?0+$/, '')} GNOT`
}

export function timeLeft(closeUnix: number): string {
  const s = closeUnix - Math.floor(Date.now() / 1000)
  if (s <= 0) return 'closed'
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d > 0) return `${d}d ${h}h left`
  if (h > 0) return `${h}h ${m}m left`
  return `${m}m left`
}

export function shortAddr(a: string): string {
  return a.length > 16 ? `${a.slice(0, 8)}...${a.slice(-6)}` : a
}

export function marketUrl(mid: number): string {
  return `${GNOWEB}/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard:/market/${mid}`
}
