import { BrowserRouter, Route, Routes } from 'react-router'
import { Landing } from './pages/Landing'
import { SoloPage } from './pages/SoloPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/solo" element={<SoloPage />} />
        <Route path="*" element={<Landing />} />
      </Routes>
    </BrowserRouter>
  )
}
