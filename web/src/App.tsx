import { useEffect, useState } from 'react'
import Header from './components/Header'
import Board from './components/Board'
import Market from './components/Market'
import Portfolio from './components/Portfolio'
import Admin from './components/Admin'
import Leaderboard from './components/Leaderboard'

function useHashRoute() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const fn = () => setHash(window.location.hash)
    window.addEventListener('hashchange', fn)
    return () => window.removeEventListener('hashchange', fn)
  }, [])
  return hash
}

export default function App() {
  const hash = useHashRoute()
  const [addr, setAddr] = useState<string | null>(null)

  let page
  const mkt = hash.match(/^#\/market\/(\d+)/)
  if (mkt) page = <Market id={Number(mkt[1])} addr={addr} />
  else if (hash.startsWith('#/portfolio')) page = <Portfolio addr={addr} />
  else if (hash.startsWith('#/admin')) page = <Admin addr={addr} />
  else if (hash.startsWith('#/leaderboard')) page = <Leaderboard />
  else page = <Board />

  return (
    <div className="max-w-3xl mx-auto px-4 pb-16">
      <Header addr={addr} onConnect={setAddr} />
      {page}
      <footer className="text-mute text-xs mt-16 text-center">
        Tankard runs entirely on a Gno.land realm on the onyx-1 testnet. Parimutuel pools, 2% house fee on the losing side.
      </footer>
    </div>
  )
}
