import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { Landing } from './pages/Landing'
import { HostPage } from './pages/HostPage'
import { HowToPlayPage } from './pages/HowToPlayPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SettingsPage } from './pages/SettingsPage'
import { JoinPage } from './pages/JoinPage'
import { LeaderboardPage } from './pages/LeaderboardPage'
import { PlayPage } from './pages/PlayPage'
import { SoloPage } from './pages/SoloPage'

// Design system preview (DESIGN-SYSTEM.md). Lazy so the game bundle doesn't carry it.
const Styleguide = lazy(() => import('./routes/styleguide/StyleguidePage'))

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/solo" element={<SoloPage />} />
        <Route path="/host" element={<HostPage />} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/join/:code" element={<JoinPage />} />
        <Route path="/play/:code" element={<PlayPage />} />
        <Route path="/styleguide" element={<Suspense><Styleguide /></Suspense>} />
        <Route path="/how-to-play" element={<HowToPlayPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}
