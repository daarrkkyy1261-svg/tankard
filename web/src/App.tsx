import { useEffect, useState } from 'react'
import Header from './components/Header'
import Board from './components/Board'
import MarketPage from './components/MarketPage'
import Create from './components/Create'
import Court from './components/Court'
import Leaders from './components/Leaders'
import ProfilePage from './components/ProfilePage'
import HowItWorks from './components/HowItWorks'
import { ToastProvider } from './components/ui'
import { isMock } from './lib/mock'
import { GNOWEB, REALM_PATH, initRealm } from './lib/gno'

function useHashRoute() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const fn = () => { setHash(window.location.hash); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', fn)
    return () => window.removeEventListener('hashchange', fn)
  }, [])
  return hash
}

export default function App() {
  const hash = useHashRoute()
  const [addr, setAddr] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => { initRealm().finally(() => setReady(true)) }, [])

  if (!ready) return <div className="min-h-screen grid place-items-center text-mute">Pouring the first pint...</div>
  let page
  const mkt = hash.match(/^#\/market\/(\d+)/)
  const prof = hash.match(/^#\/profile\/(g1[a-z0-9]+)/)
  if (mkt) page = <MarketPage id={Number(mkt[1])} addr={addr} />
  else if (prof) page = <ProfilePage who={prof[1]} addr={addr} />
  else if (hash.startsWith('#/create')) page = <Create addr={addr} />
  else if (hash.startsWith('#/court')) page = <Court addr={addr} />
  else if (hash.startsWith('#/leaders')) page = <Leaders />
  else if (hash.startsWith('#/how')) page = <HowItWorks />
  else page = <Board addr={addr} />

  return (
    <ToastProvider>
      <div className="px-4">
        {isMock() && <div className="text-center text-xs bg-[#3a2c1a] text-glow py-1 -mx-4">Preview data for design review. Not live chain state.</div>}
        <Header addr={addr} onConnect={setAddr} hash={hash} />
        <main className="max-w-5xl mx-auto pb-20 fade-in" key={hash}>{page}</main>
        <footer className="max-w-5xl mx-auto text-mute text-xs pb-10 pt-6 border-t border-edge flex flex-wrap gap-x-6 gap-y-1 justify-between">
          <span>Tankard runs entirely in a Gno.land realm on the onyx-1 testnet. No backend, no custody.</span>
          <span className="flex gap-4">
            <a className="underline" href={`${GNOWEB}${REALM_PATH}`} target="_blank" rel="noreferrer">realm on gnoweb</a>
            <a className="underline" href="https://github.com/daarrkkyy1261-svg/tankard" target="_blank" rel="noreferrer">source</a>
          </span>
        </footer>
      </div>
    </ToastProvider>
  )
}
