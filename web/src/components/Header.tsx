import { ADMIN, hasAdena, connectWallet, shortAddr } from '../lib/gno'
import { Avatar, Tankard, useToast } from './ui'

const links = [
  ['#/', 'Markets'],
  ['#/court', 'Court'],
  ['#/leaders', 'Leaders'],
  ['#/create', 'Open a market'],
  ['#/how', 'How it works'],
]

export default function Header({ addr, onConnect, hash }: { addr: string | null; onConnect: (a: string) => void; hash: string }) {
  const toast = useToast()
  const connect = async () => {
    if (!hasAdena()) { window.open('https://www.adena.app/', '_blank'); return }
    try { onConnect(await connectWallet()) } catch (e: any) { toast('err', e?.message ?? 'Wallet connection failed') }
  }
  const active = (h: string) => (h === '#/' ? hash === '' || hash === '#/' : hash.startsWith(h))
  return (
    <header className="sticky top-0 z-40 -mx-4 px-4 backdrop-blur-md bg-[rgba(23,16,8,.72)] border-b border-edge">
      <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-y-2 py-3">
        <a href="#/" className="flex items-baseline gap-2">
          <Tankard />
          <span className="font-display text-2xl text-glow">Tankard</span>
          <span className="text-mute text-xs hidden md:inline border border-edge rounded-full px-2 py-0.5">Tavern Court</span>
        </a>
        <nav className="flex items-center gap-3 text-sm max-w-full">
          <div className="flex items-center gap-x-4 sm:gap-x-5 overflow-x-auto whitespace-nowrap py-1">
            {links.map(([h, l]) => (
              <a key={h} href={h} className={active(h) ? 'text-glow' : 'text-cream/80 hover:text-glow'}>{l}</a>
            ))}
            {addr && <a href={`#/profile/${addr}`} className={hash.startsWith('#/profile') ? 'text-glow' : 'text-cream/80 hover:text-glow'}>{addr === ADMIN ? 'Me (barkeep)' : 'Me'}</a>}
          </div>
          {addr ? (
            <span className="card px-3 py-1.5 text-xs flex items-center gap-2"><Avatar addr={addr} size={18} />{shortAddr(addr)}</span>
          ) : (
            <button className="btn btn-primary text-sm !py-2" onClick={connect}>{hasAdena() ? 'Connect wallet' : 'Get Adena'}</button>
          )}
        </nav>
      </div>
    </header>
  )
}
