import { useEffect, useState } from 'react'
import { fetchProfile, gnot, shortAddr, type Profile } from '../lib/gno'
import { Avatar, ErrorBox, Skeleton } from './ui'

export default function ProfilePage({ who }: { who: string }) {
  const [d, setD] = useState<{ profile: Profile; marketIds: number[] } | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { fetchProfile(who).then(setD).catch((e) => setErr(String(e?.message ?? e))) }, [who])
  if (err) return <div className="mt-10"><ErrorBox message={err} /></div>
  if (!d) return <Skeleton className="h-64 mt-10" />
  const p = d.profile
  const stats: [string, string][] = [['Net', `${p.net >= 0 ? '+' : ''}${gnot(p.net)}`], ['Staked', gnot(p.staked)], ['Won / lost', `${p.won} / ${p.lost}`], ['Hit rate', `${(p.hitRate / 100).toFixed(0)}%`], ['Open bets', String(p.open)], ['Markets opened', String(p.markets)]]
  return (
    <div className="pt-10">
      <div className="flex items-center gap-4"><Avatar addr={who} size={56} /><div><h1 className="font-display text-3xl">{shortAddr(who)}</h1><span className="pill pill-betting">{p.title}</span></div></div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-6">{stats.map(([k, v]) => <div key={k} className="card p-4"><div className="text-xs text-mute">{k}</div><div className="font-display text-2xl num">{v}</div></div>)}</div>
      <h2 className="font-display text-2xl mt-8 mb-3">Markets touched</h2>
      <div className="flex flex-wrap gap-2">{d.marketIds.length === 0 ? <span className="text-mute text-sm">None yet.</span> : d.marketIds.map((i) => <a key={i} className="btn btn-ghost text-sm" href={`#/market/${i}`}>#{i}</a>)}</div>
    </div>
  )
}
