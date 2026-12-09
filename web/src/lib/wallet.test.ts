import { describe, expect, it } from 'vitest'
import { buildCall, CHAIN_ID, RPC, REALM } from './gno'

describe('Adena request shape', () => {
  it('builds a /vm.m_call for a bet with the stake as send', () => {
    const req: any = buildCall('g1abc', 'Bet', ['1', '0'], 2_000_000)
    expect(req.messages).toHaveLength(1)
    const m = req.messages[0]
    expect(m.type).toBe('/vm.m_call')
    expect(m.value).toEqual({ caller: 'g1abc', send: '2000000ugnot', pkg_path: REALM, func: 'Bet', args: ['1', '0'] })
  })

  it('sends an empty send for calls that move no funds', () => {
    const req: any = buildCall('g1abc', 'Claim', ['1'])
    expect(req.messages[0].value.send).toBe('')
    expect(req.messages[0].value.args).toEqual(['1'])
  })

  it('pins the request to onyx-1 so the wallet cannot sign on another chain', () => {
    const req: any = buildCall('g1abc', 'Finalize', ['2'])
    expect(req.networkInfo).toEqual({ chainId: CHAIN_ID, rpcUrl: RPC })
    expect(CHAIN_ID).toBe('onyx-1')
  })

  it('points every call at the v3 realm', () => {
    expect(REALM).toMatch(/\/r\/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq\/tankardv3$/)
  })
})
