import { useState } from 'react'
import { ADMIN, gnot, hasAdena, connectWallet, shortAddr } from '../lib/gno'
import { Avatar, Tankard, useToast } from './ui'

const links: [string, string][] = [
  ['#/', 'Markets'],
  ['#/court', 'Court'],
  ['#/leaders', 'Leaders'],
  ['#/create', 'Open a market'],
  ['#/agent', 'Agent'],
  ['#/how', 'How it works'],
]

export default function Header({ addr, onConnect, hash, claimable = 0 }: { addr: string | null; onConnect: (a: string) => void; hash: string; claimable?: number }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const connect = async () => {
    if (!hasAdena()) { window.open('https://www.adena.app/', '_blank'); return }
    try { onConnect(await connectWallet()) } catch (e: any) { toast('err', e?.message ?? 'Wallet connection failed') }
  }
  const active = (h: string) => (h === '#/' ? hash === '' || hash === '#/' : hash.startsWith(h))
  const all: [string, string][] = addr ? [...links, [`#/profile/${addr}`, addr === ADMIN ? 'Me (barkeep)' : 'Me']] : links
  return (
    <header className="sticky top-0 z-40 -mx-4 px-4 backdrop-blur-md bg-[rgba(23,16,8,.72)] border-b border-edge">
      <div className="max-w-5xl mx-auto flex items-center justify-between gap-2 py-3">
        <a href="#/" className="flex items-baseline gap-2" onClick={() => setOpen(false)}>
          <Tankard />
          <span className="font-display text-2xl text-glow">Tankard</span>
          <span className="text-mute text-xs hidden md:inline border border-edge rounded-full px-2 py-0.5">Tavern Court</span>
        </a>

        <nav className="hidden md:flex items-center gap-4 text-sm" aria-label="Main">
          {all.map(([h, l]) => (
            <a key={h} href={h} aria-current={active(h) ? 'page' : undefined} className={`whitespace-nowrap ${active(h) ? 'text-glow' : 'text-cream/80 hover:text-glow'}`}>{l}</a>
          ))}
          {addr ? (
            <a href={`#/profile/${addr}`} className="card px-3 py-1.5 text-xs flex items-center gap-2">
              <Avatar addr={addr} size={18} />{shortAddr(addr)}
              {claimable > 0 && <span className="claim-badge num" title={`${gnot(claimable)} ready to claim`}>{gnot(claimable)} ready</span>}
            </a>
          ) : (
            <button className="btn btn-primary text-sm !py-2" onClick={connect}>{hasAdena() ? 'Connect wallet' : 'Get Adena'}</button>
          )}
        </nav>

        <div className="flex md:hidden items-center gap-2">
          {!addr && <button className="btn btn-primary text-xs !py-1.5 !px-3" onClick={connect}>{hasAdena() ? 'Connect' : 'Get Adena'}</button>}
          {addr && <a href={`#/profile/${addr}`} className="card px-2 py-1 text-xs flex items-center gap-1.5"><Avatar addr={addr} size={14} />{shortAddr(addr)}
            {claimable > 0 && <span className="w-2 h-2 rounded-full bg-good" aria-label={`${gnot(claimable)} ready to claim`} />}
          </a>}
          <button className="btn btn-ghost !py-1.5 !px-2.5" aria-expanded={open} aria-controls="mobile-nav"
            aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              {open ? <><path d="M4 4l10 10" /><path d="M14 4L4 14" /></> : <><path d="M3 5h12" /><path d="M3 9h12" /><path d="M3 13h12" /></>}
            </svg>
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" className="md:hidden pb-3 grid gap-1 text-sm" aria-label="Main">
          {all.map(([h, l]) => (
            <a key={h} href={h} onClick={() => setOpen(false)} aria-current={active(h) ? 'page' : undefined}
              className={`rounded-lg px-3 py-2 ${active(h) ? 'bg-white/5 text-glow' : 'text-cream/85 hover:bg-white/5'}`}>{l}</a>
          ))}
        </nav>
      )}
    </header>
  )
}
