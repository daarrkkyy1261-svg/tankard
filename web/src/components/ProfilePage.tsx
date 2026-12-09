import { useEffect, useState } from 'react'
import { claim, fetchMarket, fetchProfile, gnot, shortAddr, type Market, type Profile } from '../lib/gno'
import { Avatar, ErrorBox, Pill, Skeleton, useToast } from './ui'

export default function ProfilePage({ who, addr }: { who: string; addr: string | null }) {
  const toast = useToast()
  const [d, setD] = useState<{ profile: Profile; marketIds: number[] } | null>(null)
  const [markets, setMarkets] = useState<Market[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState<number | null>(null)

  const load = () => {
    setErr('')
    fetchProfile(who)
      .then(async (p) => {
        setD(p)
        const list = await Promise.all(p.marketIds.map((id) => fetchMarket(id, who).catch(() => null)))
        setMarkets(list.filter(Boolean) as Market[])
      })
      .catch((e) => setErr(String(e?.message ?? e)))
  }
  useEffect(() => { load() }, [who])

  if (err) return <div className="mt-10"><ErrorBox message={err} retry={load} /></div>
  if (!d || !markets) return <Skeleton className="h-64 mt-10" />

  const p = d.profile
  const stats: [string, string][] = [
    ['Net', `${p.net >= 0 ? '+' : ''}${gnot(p.net)}`],
    ['Staked', gnot(p.staked)],
    ['Won / lost', `${p.won} / ${p.lost}`],
    // The realm sends a whole percent already; dividing it again showed 100% as 1%.
    ['Hit rate', p.hitRate >= 0 ? `${p.hitRate}%` : 'no settled markets'],
    ['Open bets', String(p.open)],
    ['Markets opened', String(p.markets)],
  ]

  const mine = (m: Market) => m.outcomes.filter((o) => (o.myStake ?? 0) > 0)
  const settled = markets.filter((m) => m.phase === 'resolved' || m.phase === 'void')
  const live = markets.filter((m) => m.phase !== 'resolved' && m.phase !== 'void')
  const isMe = !!addr && addr === who

  const doClaim = async (m: Market) => {
    if (!addr) return toast('err', 'Connect your wallet first.')
    setBusy(m.id)
    try {
      await claim(addr, m.id)
      toast('ok', 'Claimed. The coins are in your wallet.')
      setTimeout(load, 3500)
    } catch (e: any) {
      toast('err', e?.message ?? 'Claim failed')
    } finally { setBusy(null) }
  }

  const Row = ({ m }: { m: Market }) => {
    const stakes = mine(m)
    const claimable = m.claimable ?? 0
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <a href={`#/market/${m.id}`} className="font-display flex-1 min-w-[200px] hover:text-glow">{m.question}</a>
        <span className="text-xs text-mute num">
          {stakes.length === 0 ? 'no stake' : stakes.map((o) => `${o.name} ${gnot(o.myStake ?? 0)}`).join(' · ')}
        </span>
        <Pill phase={m.phase} />
        {claimable > 0 && (
          m.claimed ? <span className="text-xs text-mute">claimed</span>
          : isMe ? (
            <button className="btn btn-primary text-xs !py-1.5" disabled={busy === m.id} onClick={() => doClaim(m)}>
              {busy === m.id ? 'Claiming...' : `Claim ${gnot(claimable)}`}
            </button>
          ) : <span className="text-xs text-good num">{gnot(claimable)} unclaimed</span>
        )}
      </div>
    )
  }

  return (
    <div className="pt-10">
      <div className="flex items-center gap-4">
        <Avatar addr={who} size={56} />
        <div>
          <h1 className="font-display text-3xl">{shortAddr(who)}</h1>
          <span className="pill pill-betting">{p.title}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-6">
        {stats.map(([k, v]) => (
          <div key={k} className="card p-4"><div className="text-xs text-mute">{k}</div>
            <div className="font-display text-2xl num whitespace-nowrap">{v}</div></div>
        ))}
      </div>

      <h2 className="font-display text-2xl mt-8 mb-3">Open positions</h2>
      {live.length === 0
        ? <p className="text-mute text-sm">Nothing live. Every market this wallet touched has settled.</p>
        : <div className="card divide-y divide-edge">{live.map((m) => <Row key={m.id} m={m} />)}</div>}

      <h2 className="font-display text-2xl mt-8 mb-3">History</h2>
      {settled.length === 0
        ? <p className="text-mute text-sm">No settled markets yet.</p>
        : <div className="card divide-y divide-edge">{settled.map((m) => <Row key={m.id} m={m} />)}</div>}
    </div>
  )
}
