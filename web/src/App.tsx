import { Suspense, lazy, useEffect, useState } from 'react'
import Header from './components/Header'
import Board from './components/Board'
import { Skeleton, ToastProvider } from './components/ui'
import { isMock } from './lib/mock'
import { GNOWEB, REALM_PATH, initRealm, snapshotNow, usingSnapshot } from './lib/gno'
import { bannerText } from './lib/snapshot'
import { useClaimable } from './lib/claimable'

// The board is the landing page and ships in the main bundle. Every other
// route loads on demand, so a first visit downloads what it renders.
const MarketPage = lazy(() => import('./components/MarketPage'))
const ProfilePage = lazy(() => import('./components/ProfilePage'))
const Create = lazy(() => import('./components/Create'))
const Court = lazy(() => import('./components/Court'))
const Leaders = lazy(() => import('./components/Leaders'))
const HowItWorks = lazy(() => import('./components/HowItWorks'))
const AgentPage = lazy(() => import('./components/AgentPage'))
const ProofPage = lazy(() => import('./components/Proof'))

function RouteFallback() {
  return (
    <div className="grid gap-4 mt-10" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading this page</span>
      <Skeleton className="h-12" />
      <Skeleton className="h-64" />
    </div>
  )
}

// Shown whenever the app is serving web/public/snapshot.json instead of the
// chain: the live read failed, or ?offline=1 asked for the capture.
function SnapshotBanner() {
  const [snap, setSnap] = useState<any>(null)
  useEffect(() => {
    const update = () => { const s = snapshotNow(); if (s && usingSnapshot()) setSnap(s) }
    update()
    window.addEventListener('tankard:snapshot', update)
    return () => window.removeEventListener('tankard:snapshot', update)
  }, [])
  if (!snap) return null
  return (
    <div role="status" className="text-center text-xs bg-[#3a2c1a] text-glow py-1 -mx-4">
      {bannerText(snap)}
    </div>
  )
}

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
  // ?mock=1&addr=g1... previews the connected state for design review, in
  // preview builds only (see lib/mock.ts); a public build ignores it.
  const [addr, setAddr] = useState<string | null>(
    isMock() ? new URLSearchParams(window.location.search).get('addr') : null)
  const [ready, setReady] = useState(false)
  const claim = useClaimable(addr)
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
  else if (hash.startsWith('#/agent')) page = <AgentPage />
  else if (hash.startsWith('#/proof')) page = <ProofPage />
  else page = <Board addr={addr} claim={claim} />

  return (
    <ToastProvider>
      <div className="px-4">
        <a className="skip-link" href="#markets">Skip to markets</a>
        {isMock() && <div className="text-center text-xs bg-[#3a2c1a] text-glow py-1 -mx-4">Preview data for design review. Not live chain state.</div>}
        <SnapshotBanner />
        <Header addr={addr} onConnect={setAddr} hash={hash} claimable={claim?.total ?? 0} />
        <main id="markets" className="max-w-5xl mx-auto pb-20 fade-in" key={hash}>
          <Suspense fallback={<RouteFallback />}>{page}</Suspense>
        </main>
        <footer className="max-w-5xl mx-auto text-mute text-xs pb-10 pt-6 border-t border-edge flex flex-wrap gap-x-6 gap-y-1 justify-between">
          <span>Tankard runs entirely in a Gno.land realm on the onyx-1 testnet. No backend, no custody. This page is the onyx-1 instance; the same realm is also deployed on Gno.land mainnet: <a className="underline" href={`https://gno.land${REALM_PATH}`} target="_blank" rel="noreferrer">mainnet realm</a>.</span>
          <span className="flex gap-4">
            <a className="underline" href={`${GNOWEB}${REALM_PATH}`} target="_blank" rel="noreferrer">realm on gnoweb</a>
            <a className="underline" href="#/proof">the receipts</a>
            <a className="underline" href="https://github.com/daarrkkyy1261-svg/tankard" target="_blank" rel="noreferrer">source</a>
            <a className="underline" href="https://github.com/daarrkkyy1261-svg/tankard/releases/download/v0.5-demo/tankard_demo_v5.mp4" target="_blank" rel="noreferrer">104s demo</a>
          </span>
        </footer>
      </div>
    </ToastProvider>
  )
}
