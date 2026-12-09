import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import SlideRenderer from '../components/SlideRenderer'
import { getProject } from '../lib/store'
import { SLIDE_RATIOS } from '../lib/themes'

/** 演示播放：全屏 / 键盘 / 自动播放 / 演讲者视图 / 缩略图 / 转场 / 激光笔 / 计时 */
export default function Present() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const presenter = params.get('presenter') === '1'
  const nav = useNavigate()
  const project = getProject(id)
  const [idx, setIdx] = useState(0)
  const [phase, setPhase] = useState('in') // in|out
  const [autoplay, setAutoplay] = useState(false)
  const [secPerSlide, setSecPerSlide] = useState(8)
  const [laser, setLaser] = useState(false)
  const [showNotes, setShowNotes] = useState(false)
  const [showThumbs, setShowThumbs] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [slideTime, setSlideTime] = useState(0)
  const laserRef = useRef({ x: -100, y: -100 })
  const [laserPos, setLaserPos] = useState({ x: -100, y: -100 })
  const wrapRef = useRef(null)

  const R = SLIDE_RATIOS[project?.ratio || '16:9']
  const slides = project?.slides || []

  const go = (next) => {
    setPhase('out')
    setTimeout(() => {
      setIdx(Math.max(0, Math.min(slides.length - 1, next)))
      setSlideTime(0)
      setPhase('in')
    }, 260)
  }

  /* 全屏 */
  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await wrapRef.current?.requestFullscreen()
      else await document.exitFullscreen()
    } catch { /* 浏览器拒绝 */ }
  }

  /* 计时 */
  useEffect(() => {
    const t = setInterval(() => {
      setElapsed((e) => e + 1)
      setSlideTime((s) => s + 1)
    }, 1000)
    return () => clearInterval(t)
  }, [])

  /* 自动播放 */
  useEffect(() => {
    if (!autoplay) return
    const t = setInterval(() => {
      setIdx((i) => {
        if (i >= slides.length - 1) { setAutoplay(false); return i }
        setPhase('out')
        setTimeout(() => { setPhase('in') }, 260)
        setSlideTime(0)
        return i + 1
      })
    }, secPerSlide * 1000)
    return () => clearInterval(t)
  }, [autoplay, secPerSlide, slides.length])

  /* 键盘 */
  useEffect(() => {
    const onKey = (e) => {
      if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'].includes(e.key)) { e.preventDefault(); go(idx + 1) }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); go(idx - 1) }
      else if (e.key === 'Home') go(0)
      else if (e.key === 'End') go(slides.length - 1)
      else if (e.key === 'Escape') nav(-1)
      else if (e.key.toLowerCase() === 'f') toggleFullscreen()
      else if (e.key.toLowerCase() === 'l') setLaser((v) => !v)
      else if (e.key.toLowerCase() === 'n') setShowNotes((v) => !v)
      else if (e.key.toLowerCase() === 't') setShowThumbs((v) => !v)
      else if (e.key.toLowerCase() === 'p') setAutoplay((v) => !v)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useEffect(() => {
    const move = (e) => {
      if (!laser) return
      laserRef.current = { x: e.clientX, y: e.clientY }
      setLaserPos({ x: e.clientX, y: e.clientY })
    }
    window.addEventListener('mousemove', move)
    return () => window.removeEventListener('mousemove', move)
  }, [laser])

  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  const slide = slides[idx]
  const nextSlide = slides[idx + 1]

  if (!project) {
    return (
      <div className="present-root" style={{ color: '#fff', display: 'grid', placeItems: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <p>项目不存在</p>
          <button className="btn btn--primary" onClick={() => nav('/files')}>返回文件中心</button>
        </div>
      </div>
    )
  }

  /* ---------- 演讲者视图（独立布局） ---------- */
  if (presenter) {
    return (
      <div className="presenter-grid">
        <div>
          <div className="fine">当前幻灯片</div>
          <SlideRenderer slide={slide} width={R.w} height={R.h} scale={Math.min((window.innerWidth * 0.55) / R.w, 0.9)} />
          <div className="wrap-row" style={{ marginTop: '1rem' }}>
            <button className="btn" onClick={() => go(idx - 1)}>← 上一页</button>
            <button className="btn btn--primary" onClick={() => go(idx + 1)}>下一页 →</button>
            <span className="badge">{idx + 1} / {slides.length}</span>
            <span className="badge ok tnum">本页 {fmt(slideTime)}</span>
            <span className="badge tnum">总计 {fmt(elapsed)}</span>
          </div>
        </div>
        <div style={{ display: 'grid', gap: '1.15rem', alignContent: 'start' }}>
          <div className="card">
            <strong>演讲者备注</strong>
            <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{slide?.notes || '（本页无备注）'}</p>
          </div>
          <div className="card">
            <strong>下一页预览</strong>
            {nextSlide ? (
              <SlideRenderer slide={nextSlide} width={R.w} height={R.h} scale={280 / R.w} />
            ) : (
              <p className="fine">已是最后一页</p>
            )}
          </div>
          <div className="card">
            <strong>页面缩略图</strong>
            <div className="thumb-strip" style={{ borderTop: 'none', background: 'transparent', padding: '0.65rem 0' }}>
              {slides.map((s, i) => (
                <div key={s.id} className={`slide-thumb${i === idx ? ' active' : ''}`} style={{ ['--slide-ratio']: `${R.w}/${R.h}` }} onClick={() => go(i)}>
                  <SlideRenderer slide={s} width={R.w} height={R.h} scale={120 / R.w} />
                  <span className="num">{i + 1}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  /* ---------- 主演示视图 ---------- */
  return (
    <div
      className="present-root"
      ref={wrapRef}
      onClick={(e) => { if (!laser) e.clientX > window.innerWidth * 0.5 ? go(idx + 1) : go(idx - 1) }}
    >
      <div className={`present-slide ${phase === 'out' ? (slide?.transition === 'slide' ? 'slide-out' : 'fade-out') : ''}`}>
        <SlideRenderer slide={slide} width={R.w} height={R.h} scale={Math.min(window.innerWidth / R.w, window.innerHeight / R.h) * 0.98} />
      </div>

      {laser && <div className="laser-dot" style={{ left: laserPos.x, top: laserPos.y }} />}

      {showNotes && (
        <div className="card" style={{ position: 'fixed', right: 18, top: 18, width: 320, zIndex: 130, background: 'rgba(15,19,25,0.92)' }}>
          <strong>演讲者备注</strong>
          <p className="muted" style={{ whiteSpace: 'pre-wrap', fontSize: '0.88rem' }}>{slide?.notes || '（无）'}</p>
        </div>
      )}

      {showThumbs && (
        <div className="thumb-strip" style={{ position: 'fixed', left: 0, right: 0, bottom: 56, zIndex: 130, background: 'rgba(15,19,25,0.92)' }}>
          {slides.map((s, i) => (
            <div key={s.id} className={`slide-thumb${i === idx ? ' active' : ''}`} style={{ ['--slide-ratio']: `${R.w}/${R.h}` }} onClick={(e) => { e.stopPropagation(); go(i) }}>
              <SlideRenderer slide={s} width={R.w} height={R.h} scale={120 / R.w} />
              <span className="num">{i + 1}</span>
            </div>
          ))}
        </div>
      )}

      <div className="present-hud show" onClick={(e) => e.stopPropagation()}>
        <span className="badge tnum">{idx + 1} / {slides.length}</span>
        <span className="badge ok tnum">本页 {fmt(slideTime)}</span>
        <span className="badge tnum">总时长 {fmt(elapsed)}</span>
        <div className="sep" style={{ width: 1, height: 20, background: 'var(--line)' }} />
        <button className="btn btn--sm" onClick={() => go(idx - 1)}>←</button>
        <button className="btn btn--sm" onClick={() => go(idx + 1)}>→</button>
        <button className={`btn btn--sm ${autoplay ? 'btn--primary' : ''}`} onClick={() => setAutoplay(!autoplay)}>⏱ 自动播放</button>
        {autoplay && (
          <label className="fine">
            每页
            <input className="input tnum" style={{ width: 56, padding: '0.2rem 0.4rem', margin: '0 0.35rem' }} type="number" min={2} max={120} value={secPerSlide} onChange={(e) => setSecPerSlide(Math.max(2, +e.target.value || 8))} />
            秒
          </label>
        )}
        <button className={`btn btn--sm ${laser ? 'btn--primary' : ''}`} onClick={() => setLaser(!laser)}>🔴 激光笔</button>
        <button className={`btn btn--sm ${showNotes ? 'btn--primary' : ''}`} onClick={() => setShowNotes(!showNotes)}>N 备注</button>
        <button className={`btn btn--sm ${showThumbs ? 'btn--primary' : ''}`} onClick={() => setShowThumbs(!showThumbs)}>T 缩略图</button>
        <button className="btn btn--sm" onClick={toggleFullscreen}>F 全屏</button>
        <button className="btn btn--sm" onClick={() => window.open(`#/present/${id}?presenter=1`, '_blank', 'width=1280,height=800')}>演讲者视图</button>
        <div style={{ flex: 1 }} />
        <span className="fine">← → 翻页 · F 全屏 · L 激光笔 · N 备注 · T 缩略图 · P 自动 · Esc 退出</span>
        <button className="btn btn--sm btn--danger" onClick={() => nav(-1)}>退出</button>
      </div>
    </div>
  )
}
