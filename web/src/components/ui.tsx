import { createContext, useContext, useState, useCallback, type ReactNode } from 'react'
import type { Phase, Snap } from '../lib/gno'

// ---------- toasts ----------
type Toast = { id: number; kind: 'ok' | 'err' | 'info'; text: string }
const ToastCtx = createContext<(kind: Toast['kind'], text: string) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const push = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x, { id, kind, text }])
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 6000)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 grid gap-2 max-w-sm" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} role={t.kind === 'err' ? 'alert' : undefined} className={`toast card px-4 py-3 text-sm ${t.kind === 'err' ? 'border-bad text-[#f0b6a9]' : t.kind === 'ok' ? 'border-good' : ''}`}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

// ---------- small bits ----------
export const PHASE_LABEL: Record<Phase, string> = {
  betting: 'Open for bets', awaiting: 'Awaiting result', proposed: 'Result proposed', finalizable: 'Ready to finalize',
  disputed: 'Disputed', court: 'In court', resolved: 'Settled', void: 'Void, refunded',
}
export const Pill = ({ phase }: { phase: Phase }) => <span className={`pill pill-${phase}`}>{PHASE_LABEL[phase]}</span>

export const Skeleton = ({ className = 'h-24' }: { className?: string }) => <div className={`skeleton ${className}`} />

function hue(addr: string) {
  let h = 0
  for (let i = 0; i < addr.length; i++) h = (h * 31 + addr.charCodeAt(i)) % 360
  return h
}
export function Avatar({ addr, size = 28 }: { addr: string; size?: number }) {
  const h = hue(addr)
  return <span className="inline-block rounded-full shrink-0" style={{ width: size, height: size, background: `conic-gradient(from 40deg, hsl(${h} 70% 55%), hsl(${(h + 70) % 360} 70% 40%), hsl(${h} 70% 55%))` }} />
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="card p-10 text-center">
      <div className="mb-2 flex justify-center"><Tankard size={36} /></div>
      <div className="font-display text-xl">{title}</div>
      {hint && <p className="text-mute text-sm mt-1">{hint}</p>}
    </div>
  )
}

export function ErrorBox({ message, retry, realm }: { message: string; retry?: () => void; realm?: string }) {
  return (
    <div className="card p-8 text-center border-bad" role="alert">
      <div className="font-display text-xl">The chain did not answer</div>
      <p className="text-mute text-sm mt-2 max-w-lg mx-auto">
        {message.replace(/\.$/, '')}. Onyx-1 is load balanced and single nodes lag, so this is usually
        a slow node rather than a dead realm. Retry in a moment.
      </p>
      <div className="flex items-center justify-center gap-3 mt-4">
        {retry && <button className="btn btn-ghost" onClick={retry}>Try again</button>}
        {realm && (
          <a className="btn btn-ghost" href={`https://onyx.testnets.gno.land/r/${realm}`} target="_blank" rel="noreferrer">
            Read the realm directly
          </a>
        )}
      </div>
    </div>
  )
}

// ---------- charts ----------
const COLORS = ['#f5b445', '#7fb0e0', '#b07fe0', '#7fb069', '#e07a62', '#c9c9c9']

function series(h: Snap[], k: number) {
  return h.map((s) => {
    const total = s.p.reduce((a, b) => a + b, 0)
    return total > 0 ? (s.p[k] / total) * 100 : 100 / s.p.length
  })
}

/** Small area sparkline of the leading outcome's probability. */
export function Spark({ history, outcome = 0, w = 120, h = 36 }: { history?: Snap[]; outcome?: number; w?: number; h?: number }) {
  if (!history || history.length < 2) return <svg width={w} height={h} aria-hidden="true" />
  const ys = series(history, outcome)
  const pts = ys.map((y, i) => [(i / (ys.length - 1)) * w, h - 2 - (y / 100) * (h - 4)])
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={`${line} L${w} ${h} L0 ${h} Z`} fill="rgba(245,180,69,.12)" />
      <path d={line} fill="none" stroke="#f5b445" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  )
}

/** Full probability-over-time chart, one line per outcome. */
export function OddsChart({ history, names }: { history?: Snap[]; names: string[] }) {
  const W = 640, H = 220, P = 28
  if (!history || history.length < 2) return <div className="text-mute text-sm py-10 text-center">The chart fills in as bets land.</div>
  const last = history[history.length - 1]
  const total = last.p.reduce((a, b) => a + b, 0)
  const now = names.map((n, k) => `${n} ${total > 0 ? ((last.p[k] / total) * 100).toFixed(0) : Math.round(100 / names.length)}%`).join(', ')
  const first = history[0]
  const open = names.map((n, k) => `${n} ${first.p.reduce((a, b) => a + b, 0) > 0 ? ((first.p[k] / first.p.reduce((a, b) => a + b, 0)) * 100).toFixed(0) : 50}%`).join(', ')
  const x = (i: number) => P + (i / (history.length - 1)) * (W - P * 1.5)
  const y = (v: number) => H - P - (v / 100) * (H - P * 1.6)
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`Odds over time across ${history.length} snapshots. Opened at ${open}. Now ${now}.`}>
        {[0, 25, 50, 75, 100].map((g) => (
          <g key={g}>
            <line x1={P} x2={W - P / 2} y1={y(g)} y2={y(g)} stroke="#3a2c1a" strokeDasharray="3 5" />
            <text x={2} y={y(g) + 4} fontSize="10" fill="#a08d6d">{g}%</text>
          </g>
        ))}
        {names.map((_, k) => {
          const ys = series(history, k)
          const d = ys.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
          return <path key={k} d={d} fill="none" stroke={COLORS[k % COLORS.length]} strokeWidth="2.4" strokeLinejoin="round" />
        })}
      </svg>
      <div className="flex flex-wrap gap-4 text-xs text-mute mt-1">
        {names.map((n, k) => (
          <span key={k} className="flex items-center gap-1.5"><i className="inline-block w-3 h-1 rounded" style={{ background: COLORS[k % COLORS.length] }} />{n}</span>
        ))}
      </div>
    </div>
  )
}
export const outcomeColor = (k: number) => COLORS[k % COLORS.length]

export const Tankard = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <path d="M7 11h15v14a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3z" fill="#f6b140" />
    <path d="M22 14h3a3 3 0 0 1 0 8h-3" fill="none" stroke="#f6b140" strokeWidth="2.5" />
    <path d="M6 11c0-3 2-5 5-5 1-2 4-2 5 0 3-1 6 1 6 5z" fill="#f0e4cd" />
    <rect x="10" y="15" width="2" height="9" rx="1" fill="#171008" opacity=".25" />
  </svg>
)

