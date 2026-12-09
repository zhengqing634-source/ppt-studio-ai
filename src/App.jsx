import React from 'react'
import { HashRouter, Routes, Route, useLocation } from 'react-router-dom'
import TopBar from './components/TopBar'
import { UiProvider } from './components/Ui'
import Home from './pages/Home'
import Workbench from './pages/Workbench'
import Editor from './pages/Editor'
import Present from './pages/Present'
import Files from './pages/Files'
import Research from './pages/Research'
import Pricing from './pages/Pricing'
import Settings from './pages/Settings'

function Shell() {
  const loc = useLocation()
  // 演示/编辑器全屏页面不带顶栏
  const bare = loc.pathname.startsWith('/present/') || loc.pathname.startsWith('/editor/')
  return (
    <div className="app-shell">
      {!bare && <TopBar />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/workbench" element={<Workbench />} />
        <Route path="/editor/:id" element={<Editor />} />
        <Route path="/present/:id" element={<Present />} />
        <Route path="/files" element={<Files />} />
        <Route path="/research" element={<Research />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </div>
  )
}

export default function App() {
  return (
    <UiProvider>
      <HashRouter>
        <Shell />
      </HashRouter>
    </UiProvider>
  )
}
