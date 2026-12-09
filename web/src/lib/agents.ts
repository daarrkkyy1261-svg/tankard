// Addresses of programs that trade on Tankard, with the name their operator
// gave them. This list lives in the repo, not in realm state: the realm treats
// every bettor the same, and the app only uses this to label the leaderboard.
// Add an address here only after its bot has actually traded on onyx-1.
export type Agent = { address: string; name: string; what: string }

export const AGENTS: Agent[] = [
  {
    address: 'g1lyeudy523n74vslvd25qmsqca6t6v0csua622k',
    name: 'Tavern agent',
    what: 'scripts/agent_bot.py: reads the evidence, sizes with capped quarter Kelly, proposes results and disputes claims',
  },
]

const byAddress = new Map(AGENTS.map((a) => [a.address, a]))

export function agentFor(address: string): Agent | undefined {
  return byAddress.get(address)
}

export function isAgent(address: string): boolean {
  return byAddress.has(address)
}
