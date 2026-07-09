import { BrowserRouter, Routes, Route } from 'react-router-dom'
import HomePage from './pages/HomePage'
import GuidePage from './pages/GuidePage'
import ListenerPage from './pages/ListenerPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/guide/:tourId" element={<GuidePage />} />
        <Route path="/listen/:tourId" element={<ListenerPage />} />
      </Routes>
    </BrowserRouter>
  )
}
