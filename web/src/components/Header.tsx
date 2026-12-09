import { ADMIN, hasAdena, connectWallet, shortAddr } from '../lib/gno'

export default function Header({ addr, onConnect }: { addr: string | null; onConnect: (a: string) => void }) {
  const connect = async () => {
    try {
      onConnect(await connectWallet())
    } catch (e: any) {
      alert(e?.message ?? 'Wallet connection failed')
    }
  }
  return (
    <header className="flex flex-wrap items-center justify-between gap-y-3 py-5">
      <a href="#/" className="flex items-baseline gap-2">
        <span className="text-2xl">🍺</span>
        <span className="font-display text-2xl tracking-wide text-glow">Tankard</span>
        <span className="text-mute text-sm hidden sm:inline">the tavern's prediction market</span>
      </a>
      <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <a href="#/" className="text-cream hover:text-glow">Board</a>
        <a href="#/portfolio" className="text-cream hover:text-glow">My tankards</a>
        <a href="#/leaderboard" className="text-cream hover:text-glow">Leaderboard</a>
        {addr === ADMIN && <a href="#/admin" className="text-glow hover:text-cream">Desk</a>}
        {addr ? (
          <span className="card px-3 py-2 text-glow text-xs">{shortAddr(addr)}</span>
        ) : (
          <button className="btn btn-primary text-sm" onClick={connect}>
            {hasAdena() ? 'Connect wallet' : 'Install Adena'}
          </button>
        )}
      </nav>
    </header>
  )
}
