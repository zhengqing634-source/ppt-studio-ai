import React, { createContext, useCallback, useContext, useState } from 'react'

/** Toast + Dialog 通用 UI */
const UiContext = createContext(null)

export function UiProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [dialog, setDialog] = useState(null)

  const toast = useCallback((text, kind = 'info') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t, { id, text, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200)
  }, [])

  return (
    <UiContext.Provider value={{ toast, dialog, setDialog }}>
      {children}
      <div style={{ position: 'fixed', right: 18, bottom: 18, display: 'grid', gap: '0.6rem', zIndex: 300 }}>
        {toasts.map((t) => (
          <div key={t.id} className="card" style={{ padding: '0.75rem 1.15rem', minWidth: 240, animation: 'riseIn 0.3s var(--ease)', borderColor: t.kind === 'error' ? 'rgba(255,123,114,0.5)' : t.kind === 'ok' ? 'rgba(127,214,189,0.5)' : 'var(--line-strong)' }}>
            <span style={{ fontSize: '0.88rem' }}>{t.text}</span>
          </div>
        ))}
      </div>
      {dialog && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setDialog(null)}>
          <div className="dialog" role="dialog" aria-modal="true">
            <div className="dialog-head">
              <strong>{dialog.title}</strong>
              <button className="btn btn--ghost btn--sm" onClick={() => setDialog(null)}>✕</button>
            </div>
            <div className="dialog-body">{dialog.body}</div>
            <div className="dialog-foot">
              <button className="btn btn--ghost" onClick={() => setDialog(null)}>取消</button>
              <button
                className={`btn ${dialog.danger ? 'btn--danger' : 'btn--primary'}`}
                onClick={() => { dialog.onConfirm?.(); setDialog(null) }}
              >
                {dialog.confirmText || '确认'}
              </button>
            </div>
          </div>
        </div>
      )}
    </UiContext.Provider>
  )
}

export function useUi() {
  return useContext(UiContext)
}
