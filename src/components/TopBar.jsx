import React from 'react'
import { NavLink, Link } from 'react-router-dom'
import { getSettings } from '../lib/store'

const Logo = () => (
  <svg className="logo" viewBox="0 0 64 64" aria-hidden="true">
    <rect x="6" y="10" width="52" height="38" rx="6" fill="none" stroke="#8FC7FF" strokeWidth="5" />
    <path d="M24 56h16M32 48v8" stroke="#8FC7FF" strokeWidth="5" strokeLinecap="round" />
    <path d="M22 22h12a7 7 0 0 1 0 14H22z" fill="#E8EDF4" />
  </svg>
)

export default function TopBar() {
  const s = getSettings()
  const plan = s.pricing[s.plan] || s.pricing.free
  return (
    <header className="topbar">
      <Link to="/" className="brand">
        <Logo />
        <span>
          PPT Studio AI <span className="sub" style={{ color: 'var(--text-faint)', fontWeight: 400, fontSize: '0.8rem' }}>v2.0</span>
        </span>
      </Link>
      <nav>
        <NavLink to="/workbench" className={({ isActive }) => (isActive ? 'active' : '')}>工作台</NavLink>
        <NavLink to="/files" className={({ isActive }) => (isActive ? 'active' : '')}>文件中心</NavLink>
        <NavLink to="/research" className={({ isActive }) => (isActive ? 'active' : '')}>深度研究</NavLink>
        <NavLink to="/pricing" className={({ isActive }) => (isActive ? 'active' : '')}>商业化</NavLink>
        <NavLink to="/settings" className={({ isActive }) => (isActive ? 'active' : '')}>设置</NavLink>
      </nav>
      <div className="spacer" />
      <span className="badge off" title="当前套餐">{plan.name}</span>
    </header>
  )
}
