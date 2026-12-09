// Warm a route's code before the click lands. Opening a market is the most
// common move from the board, and on a phone the chunk download is visible.
export const prefetchMarket = () => { void import('../components/MarketPage') }
export const prefetchProfile = () => { void import('../components/ProfilePage') }
export const prefetchCourt = () => { void import('../components/Court') }
export const prefetchCreate = () => { void import('../components/Create') }
export const prefetchHow = () => { void import('../components/HowItWorks') }
