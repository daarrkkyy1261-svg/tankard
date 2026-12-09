import { useEffect, useState } from 'react'
import { fetchLeaders, gnot, shortAddr, type Profile } from '../lib/gno'
import { Avatar, Empty, ErrorBox, Skeleton } from './ui'
import { agentFor } from '../lib/agents'

export default function Leaders() {
  const [p, setP] = useState<Profile[] | null>(null)
  const [err, setErr] = useState('')
  const load = () => fetchLeaders(25).then((x) => { setP(x); setErr('') }).catch((e) => { setP(null); setErr(String(e?.message ?? e)) })
  useEffect(() => { load() }, [])
  return (
    <div className="pt-10">
      <h1 className="font-display text-4xl mb-1">Leaderboard</h1>
      <p className="text-mute mb-5">Ranked by net winnings across settled markets.</p>
      {err ? <ErrorBox message={err} retry={load} realm="g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3" />
        : !p ? <Skeleton className="h-64" /> : p.length === 0 ? <Empty title="No forecasters yet" /> : (
        <div className="card divide-y divide-edge">
          {p.map((x, i) => (
            <a key={x.address} href={`#/profile/${x.address}`} className="flex items-center gap-4 px-4 py-3 hover:bg-white/5">
              <span className="w-6 text-mute num">{i + 1}</span><Avatar addr={x.address} />
              <span className="flex-1 min-w-0"><span className="block flex items-center gap-2">{shortAddr(x.address)}{agentFor(x.address) && <span className="pill pill-proposed">agent</span>}</span><span className="text-xs text-mute">{agentFor(x.address)?.name ? agentFor(x.address)!.name + ' · ' : ''}{x.title} · {x.won}W {x.lost}L · {x.markets} opened</span></span>
              <span className={`num ${x.net >= 0 ? 'text-good' : 'text-bad'}`}>{x.net >= 0 ? '+' : ''}{gnot(x.net)}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  )
}
