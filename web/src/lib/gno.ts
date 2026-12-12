// gno.ts - Tankard's chain access layer: read via RPC qeval, write via Adena.
// Realm: the Tavern Court. v3 (escalating bonds) when enabled, else v2.

import { mockBoard, mockMarket, mockProfile, mockLeaders, mockActivity, isMock } from './mock'
import { frozen, isUsable, pickMarket, type Snapshot } from './snapshot'

export const RPC = 'https://rpc.onyx.testnets.gno.land:443'
export const CHAIN_ID = 'onyx-1'
export const DEPLOYER = 'g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq'
export let REALM_PATH = `/r/${DEPLOYER}/tankardv3`
export let REALM = `gno.land${REALM_PATH}`
export let REALM_VERSION = 3
const selectRealm = (v: number) => { REALM_VERSION = v; REALM_PATH = `/r/${DEPLOYER}/tankardv${v}`; REALM = `gno.land${REALM_PATH}` }
export const GNOWEB = 'https://onyx.testnets.gno.land'
export const ADMIN = DEPLOYER

// ---- static snapshot fallback ----
// web/public/snapshot.json is written by scripts/snapshot.py. It is served only
// after a live read fails, or when ?offline=1 asks for it, and the app shows a
// banner whenever it is in use so nobody mistakes it for live chain state.
let SNAP: Snapshot | null = null
let SNAP_USED = false
export const usingSnapshot = () => SNAP_USED
export const snapshotNow = () => SNAP
const wantsOffline = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('offline')

export async function loadSnapshot(): Promise<Snapshot | null> {
  if (SNAP) return SNAP
  try {
    const r = await fetch('snapshot.json', { cache: 'no-cache' })
    if (!r.ok) return null
    const v = await r.json()
    if (!isUsable(v)) return null
    SNAP = v
    return SNAP
  } catch { return null }
}

function markSnapshot() {
  SNAP_USED = true
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('tankard:snapshot'))
}

async function fallbackBoard(): Promise<Board | null> {
  const s0 = await loadSnapshot()
  if (!s0) return null
  markSnapshot()
  // A captured price is not a price anyone can bet against, so the fallback
  // closes betting on every market it serves.
  const s = frozen(s0)
  const b: any = JSON.parse(JSON.stringify(s.board))
  b.markets = (b.markets ?? []).map(norm)
  return b as Board
}

export const CREATOR_BOND = 1_000_000
export const PROPOSE_BOND = 1_000_000

export type Phase = 'betting' | 'awaiting' | 'proposed' | 'finalizable' | 'disputed' | 'court' | 'resolved' | 'void'

export interface Outcome { name: string; pool: number; probBps: number; multiplier: string; myStake?: number }
export interface Proposal { by: string; outcome: number; at: number; endsAt: number; bond: number; note: string }
export interface Dispute { by: string; outcome: number; at: number; bond: number; note: string; ruling: string }
export interface Claim { by: string; outcome: number; at: number; endsAt: number; bond: number; note: string }
export interface Snap { t: number; p: number[] }

export interface Market {
  id: number
  question: string
  category: string
  source: string
  closeTime: number
  createdAt: number
  minBet: number
  status: 'open' | 'resolved' | 'void'
  phase: Phase
  acceptingBets: boolean
  winningOutcome: number
  resolutionNote: string
  totalPool: number
  bettors: number
  creator: string
  challengeSecs: number
  proposal: Proposal | null
  dispute: Dispute | null
  claims: Claim[]
  maxClaims: number
  nextBond: number
  ruling: string
  outcomes: Outcome[]
  claimed?: boolean
  claimable?: number
  history?: Snap[]
}

export interface Board {
  markets: Market[]
  count: number
  treasury: number
  bettors: number
  creatorBond: number
  proposeBond: number
  admin: string
}

export interface Profile {
  address: string
  markets: number
  staked: number
  net: number
  won: number
  lost: number
  open: number
  refunded: number
  hitRate: number
  title: string
}

export interface FeedEvent { t: number; kind: string; market: number; who: string; text: string }

// ---------- reads ----------

// Onyx-1 answers from whichever node the load balancer picks, and a node that
// is a block behind returns an empty or stale reply. One retry turns most of
// those into a normal page load instead of an error card.
const TRANSIENT = /RPC error|Empty response|Cannot reach|NetworkError|Failed to fetch/

// How long one RPC read may hang before it counts as a failure.
const RPC_TIMEOUT_MS = 6000

async function qeval(expr: string, attempt = 0): Promise<string> {
  try {
    return await qevalOnce(expr)
  } catch (e: any) {
    // A node that timed out once will time out again on the retry; going
    // straight to the error path keeps the fallback a few seconds away
    // instead of doubling the wait.
    if (e?.fatal) throw e
    const msg = String(e?.message ?? e)
    if (attempt < 1 && TRANSIENT.test(msg)) {
      await new Promise((r) => setTimeout(r, 220))
      return qeval(expr, attempt + 1)
    }
    throw e
  }
}

async function qevalOnce(expr: string): Promise<string> {
  const data = btoa(expr)
  const url = `${RPC}/abci_query?path=${encodeURIComponent('vm/qeval')}&data=${encodeURIComponent(data)}`
  let res: Response
  // A node that accepts the connection and then never answers would otherwise
  // leave the board on its loading screen forever, which is worse than an
  // error: the error path is what offers the retry and the captured snapshot.
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), RPC_TIMEOUT_MS)
  try {
    res = await fetch(url, { signal: ctl.signal })
  } catch (e: any) {
    const err: any = new Error(e?.name === 'AbortError' ? 'The Gno.land RPC did not answer in time.' : 'Cannot reach the Gno.land RPC. Check your connection.')
    err.fatal = e?.name === 'AbortError'
    throw err
  } finally { clearTimeout(timer) }
  if (!res.ok) throw new Error(`RPC error ${res.status}`)
  const json = await res.json()
  const b64 = json?.result?.response?.ResponseBase?.Data ?? json?.result?.response?.Value
  if (!b64) {
    const log = json?.result?.response?.ResponseBase?.Log ?? ''
    if (/not found|package/i.test(log)) throw new Error('The Tavern Court realm is not enabled on this network yet.')
    throw new Error('Empty response from the realm.')
  }
  const raw = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))
  const m = raw.match(/^\("(.*)" string\)$/s)
  if (!m) throw new Error(`Unexpected realm response: ${raw.slice(0, 100)}`)
  return JSON.parse(`"${m[1]}"`)
}

// Both realm versions feed one shape: a chain of claims (proposal, counters).
function norm(m: any): Market {
  if (!Array.isArray(m.claims)) {
    const claims: Claim[] = []
    if (m.proposal) claims.push({ ...m.proposal })
    if (m.dispute) claims.push({ by: m.dispute.by, outcome: m.dispute.outcome, at: m.dispute.at, endsAt: m.dispute.at, bond: m.dispute.bond, note: m.dispute.note })
    m.claims = claims
    m.maxClaims = 2
    m.ruling = m.dispute?.ruling ?? ''
    if (m.phase === 'disputed') m.phase = 'court'
    m.nextBond = m.proposal ? m.proposal.bond : PROPOSE_BOND
  } else {
    m.nextBond = m.nextBond ?? 0
  }
  m.proposal = m.claims[0] ?? null
  m.dispute = m.claims[1] ?? null
  // A snapshot with an empty side has no price: one side of a parimutuel pool at
  // zero means "no market yet", and plotting it as 0% or 100% draws a spike that
  // never happened. Keep only snapshots where both sides hold money.
  if (Array.isArray(m.history)) {
    const priced = m.history.filter((s: Snap) => Array.isArray(s.p) && s.p.length > 0 && s.p.every((x) => x > 0))
    // End the line at the price right now, so a young market shows one flat
    // segment instead of nothing at all. The final point is the live pool, not
    // an estimate.
    if (priced.length && Array.isArray(m.outcomes)) {
      priced.push({ t: Math.floor(Date.now() / 1000), p: m.outcomes.map((o: Outcome) => o.pool) })
    }
    m.history = priced
  }
  return m as Market
}

// The realm the app serves. 3 = tankardv3 (escalating bonds). Flip to 3 once
// the organizers enable tankardv3 on gnoweb, so the realm link in the footer
// works for visitors. ?v=3 or ?v=2 forces a version for demos.
export const PREFERRED: 2 | 3 = 3

export async function initRealm(): Promise<number> {
  const forced = Number(new URLSearchParams(window.location.search).get('v'))
  if (isMock()) { selectRealm(forced === 2 ? 2 : PREFERRED); return REALM_VERSION }
  if (wantsOffline()) {
    const s = await loadSnapshot()
    const v = s && /tankardv2$/.test(s.realm) ? 2 : 3
    selectRealm(v)
    return REALM_VERSION
  }
  if (forced === 2 || forced === 3) { selectRealm(forced); return forced }
  selectRealm(PREFERRED)
  if (PREFERRED === 2) return 2
  try {
    const b = JSON.parse(await qeval(`${REALM}.BoardJSON()`))
    if ((b.count ?? 0) > 0) return 3
  } catch { /* fall through */ }
  selectRealm(2)
  return 2
}

const addrArg = (a?: string) => `address("${a ?? ''}")`

export async function fetchBoard(): Promise<Board> {
  if (isMock()) { const b: any = await mockBoard(); b.markets = b.markets.map(norm); return b }
  if (wantsOffline()) { const s = await fallbackBoard(); if (s) return s }
  try {
    const b = JSON.parse(await read(`${REALM}.BoardJSON()`, 12_000))
    b.markets = (b.markets ?? []).map(norm)
    return b
  } catch (e) {
    const s = await fallbackBoard()
    if (s) return s
    throw e
  }
}
export async function fetchMarket(mid: number, bettor?: string): Promise<Market> {
  if (isMock()) return norm(await mockMarket(mid) as any)
  const fromSnapshot = async () => {
    const s = await loadSnapshot()
    if (!s) return null
    const hit = pickMarket(frozen(s), mid)
    if (!hit) return null
    markSnapshot()
    return norm(JSON.parse(JSON.stringify(hit)))
  }
  if (wantsOffline()) { const m = await fromSnapshot(); if (m) return m }
  try {
    const m = JSON.parse(await read(`${REALM}.MarketJSON(${mid}, ${addrArg(bettor)})`, 8_000))
    if (m.error) throw new Error(m.error)
    return norm(m)
  } catch (e) {
    const m = await fromSnapshot()
    if (m) return m
    throw e
  }
}
export async function fetchProfile(addr: string): Promise<{ profile: Profile; marketIds: number[] }> {
  if (isMock()) return mockProfile(addr)
  return JSON.parse(await read(`${REALM}.ProfileJSON(${addrArg(addr)})`, 15_000))
}
export async function fetchLeaders(n = 20): Promise<Profile[]> {
  if (isMock()) return mockLeaders()
  return JSON.parse(await read(`${REALM}.LeaderboardJSON(${n})`, 30_000)).leaders ?? []
}
export async function fetchActivity(): Promise<FeedEvent[]> {
  if (isMock()) return mockActivity()
  const fromSnapshot = async () => {
    const s = await loadSnapshot()
    if (!s) return null
    markSnapshot()
    return s.activity as FeedEvent[]
  }
  if (wantsOffline()) { const a = await fromSnapshot(); if (a) return a }
  try {
    return JSON.parse(await read(`${REALM}.ActivityJSON()`, 20_000)).events ?? []
  } catch (e) {
    const a = await fromSnapshot()
    if (a) return a
    throw e
  }
}

// Reads are cached for a few seconds, and identical reads in flight share one
// request: the board polls, and a visitor who opens a market and comes back
// should not pay for the same snapshot twice.
const CACHE = new Map<string, { at: number; val: any }>()
const INFLIGHT = new Map<string, Promise<any>>()

/** Drop cached reads. Called after a transaction so the next load is fresh. */
export function bustCache(prefix = '') {
  for (const k of CACHE.keys()) if (k.startsWith(prefix)) CACHE.delete(k)
}

function read<T>(expr: string, ttlMs: number): Promise<T> {
  const hit = CACHE.get(expr)
  if (hit && Date.now() - hit.at < ttlMs) return Promise.resolve(hit.val as T)
  const flight = INFLIGHT.get(expr)
  if (flight) return flight as Promise<T>
  const p = qeval(expr)
    .then((raw) => { CACHE.set(expr, { at: Date.now(), val: raw }); return raw })
    .finally(() => { INFLIGHT.delete(expr) })
  INFLIGHT.set(expr, p)
  return p as Promise<T>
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
  } catch { /* network already added */ }
  try {
    if (window.adena.SwitchNetwork) await window.adena.SwitchNetwork(CHAIN_ID)
  } catch { /* already on onyx-1 */ }
}

export async function connectWallet(): Promise<string> {
  if (!window.adena) throw new Error('Adena wallet not found')
  // Add the network before asking for a connection, so the approval covers
  // onyx-1 rather than whatever chain the wallet happens to be on.
  await ensureNetwork()
  try {
    await window.adena.AddEstablish('Tankard', [CHAIN_ID])
  } catch (e: any) {
    // 4001 ALREADY_CONNECTED is the normal path on a second visit.
    if (!String(e?.message ?? e).includes('ALREADY_CONNECTED')) throw e
  }
  const acct = await window.adena.GetAccount()
  // Adena answers {code, status, data:{address,...}}; older builds answered
  // with the account fields at the top level. Accept both.
  const address = acct?.data?.address ?? acct?.address
  if (!address) throw new Error('The wallet did not return an account. Unlock Adena and try again.')
  return address as string
}

// The exact request handed to Adena. Exported so the shape can be tested.
export function buildCall(caller: string, func: string, args: string[], sendUgnot = 0) {
  return {
    messages: [{
      type: '/vm.m_call',
      value: {
        caller,
        send: sendUgnot > 0 ? `${sendUgnot}ugnot` : '',
        pkg_path: REALM,
        func,
        args,
      },
    }],
    memo: '',
    networkInfo: { chainId: CHAIN_ID, rpcUrl: RPC },
  }
}

async function call(caller: string, func: string, args: string[], sendUgnot = 0): Promise<any> {
  if (!window.adena) throw new Error('Adena wallet not found')
  bustCache()
  const res = await window.adena.DoContract(buildCall(caller, func, args, sendUgnot))
  // Adena answers {code, status, message, data}; anything but code 0 is a
  // rejection or a failed transaction and must not look like success.
  if (res && typeof res.code === 'number' && res.code !== 0) {
    throw new Error(res.message || 'The wallet did not send the transaction.')
  }
  return res
}

export const placeBet = (c: string, mid: number, outcome: number, ugnot: number) => call(c, 'Bet', [String(mid), String(outcome)], ugnot)
export const claim = (c: string, mid: number) => call(c, 'Claim', [String(mid)])
export const propose = (c: string, mid: number, outcome: number, evidence: string, bond: number) =>
  call(c, 'Propose', [String(mid), String(outcome), evidence], bond)
export const dispute = (c: string, mid: number, outcome: number, evidence: string, bond: number) =>
  call(c, 'Dispute', [String(mid), String(outcome), evidence], bond)
export const finalize = (c: string, mid: number) => call(c, 'Finalize', [String(mid)])
export const voidExpired = (c: string, mid: number) => call(c, 'VoidExpired', [String(mid)])
export const rule = (c: string, mid: number, outcome: number, note: string) => call(c, 'Rule', [String(mid), String(outcome), note])
export const ruleVoid = (c: string, mid: number, reason: string) => call(c, 'RuleVoid', [String(mid), reason])
export const createMarket = (c: string, q: string, outcomesCsv: string, cat: string, src: string, closeUnix: number, minBet: number, challengeSecs: number) =>
  call(c, 'CreateMarket', [q, outcomesCsv, cat, src, String(closeUnix), String(minBet), String(challengeSecs)], CREATOR_BOND)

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
  return `${GNOWEB}${REALM_PATH}:market/${mid}`
}

export function ago(unix: number): string {
  const s = Math.max(0, Math.floor(Date.now() / 1000) - unix)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

export function countdown(unix: number): string {
  const s = unix - Math.floor(Date.now() / 1000)
  if (s <= 0) return 'now'
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m ${s % 60}s`
}
