import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Maximize2, Minus, Plus } from 'lucide-react'
import type { PhotoItem } from '../../core/photo'
import { renderWatermark } from '../../core/render'
import type { WatermarkSettings } from '../../core/settings'
import { useI18n } from '../../i18n/context'

interface Props {
  photo: PhotoItem
  settings: WatermarkSettings
}

const BASE_MAX_SIDE = 2400 // 适应状态下的预览渲染分辨率
const MIN_ZOOM = 1 // 1 = 适应窗口
const MAX_ZOOM = 8
const STEP = 1.25
const RENDER_DEBOUNCE = 120

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** 实时预览:缩放(滚轮/工具条)+ 拖拽平移 + 渲染分辨率随缩放联动。 */
export function Preview({ photo, settings }: Props) {
  const { t } = useI18n()
  const scrollRef = useRef<HTMLDivElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const anchorRef = useRef<{ x: number; y: number; oldW: number; oldH: number } | null>(null)
  const dragRef = useRef<{ x: number; y: number; sl: number; st: number } | null>(null)

  const [zoom, setZoom] = useState(MIN_ZOOM)
  const [canvasSize, setCanvasSize] = useState({ w: 0, h: 0 })
  const [baseRatio, setBaseRatio] = useState(1)
  const [hostSize, setHostSize] = useState({ w: 0, h: 0 })
  const [dragging, setDragging] = useState(false)

  // 渲染:分辨率随 zoom 联动(放大后水印保持锐利),防抖合并连击
  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      const renderSide = Math.min(
        Math.max(photo.width, photo.height),
        Math.round(BASE_MAX_SIDE * Math.max(1, zoom)),
      )
      // 百分比基准 = 基础分辨率(2400)画布:canvas 尺寸 × 该比值,不随重渲染变化
      const ratio = Math.min(Math.max(photo.width, photo.height), BASE_MAX_SIDE) / renderSide
      void renderWatermark(photo, settings, renderSide)
        .then((canvas) => {
          if (cancelled || !wrapRef.current) return
          canvas.className = 'preview-canvas'
          setCanvasSize({ w: canvas.width, h: canvas.height })
          setBaseRatio(ratio)
          wrapRef.current.replaceChildren(canvas)
        })
        .catch(() => {
          /* 渲染失败时保留上一帧 */
        })
    }, RENDER_DEBOUNCE)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [photo, settings, zoom])

  // 跟随容器/窗口尺寸
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect
      if (r) setHostSize({ w: r.width, h: r.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // 切换照片重置为适应窗口(调整设置不重置,便于放大对比)
  useEffect(() => {
    setZoom(MIN_ZOOM)
  }, [photo.id])

  const fitScale =
    canvasSize.w > 0 && hostSize.w > 0 ? Math.min(hostSize.w / canvasSize.w, hostSize.h / canvasSize.h) : 0
  const displayW = Math.max(1, Math.round(canvasSize.w * fitScale * zoom))
  const displayH = Math.max(1, Math.round(canvasSize.h * fitScale * zoom))
  const overflow = displayW > hostSize.w + 1 || displayH > hostSize.h + 1
  // 百分比 = 显示像素 / 基准分辨率画布像素(100% = 2400px 渲染下的 1:1)
  const baseW = canvasSize.w * baseRatio
  const pct = baseW > 0 ? Math.round((displayW / baseW) * 100) : 100

  // 供事件回调读取的最新值
  const displayRef = useRef({ w: displayW, h: displayH })
  displayRef.current = { w: displayW, h: displayH }
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const hostRef = useRef(hostSize)
  hostRef.current = hostSize

  // 缩放后按锚点校正滚动位置,保持锚点下的内容不动
  useEffect(() => {
    const el = scrollRef.current
    const a = anchorRef.current
    anchorRef.current = null
    if (!el || !a || a.oldW <= 0 || displayW <= 0) return
    el.scrollLeft = (el.scrollLeft + a.x) * (displayW / a.oldW) - a.x
    el.scrollTop = (el.scrollTop + a.y) * (displayH / a.oldH) - a.y
  }, [displayW, displayH])

  const applyZoom = useCallback((next: number, ax: number, ay: number) => {
    const clamped = clamp(next, MIN_ZOOM, MAX_ZOOM)
    if (clamped === zoomRef.current) return
    anchorRef.current = { x: ax, y: ay, oldW: displayRef.current.w, oldH: displayRef.current.h }
    setZoom(clamped)
  }, [])

  // 滚轮缩放(需要 preventDefault,必须非 passive)
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.deltaY) return
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      applyZoom(zoomRef.current * Math.exp(-dy * 0.0015), e.clientX - rect.left, e.clientY - rect.top)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [applyZoom])

  const zoomIn = () => applyZoom(zoomRef.current * STEP, hostRef.current.w / 2, hostRef.current.h / 2)
  const zoomOut = () => applyZoom(zoomRef.current / STEP, hostRef.current.w / 2, hostRef.current.h / 2)
  const zoomFit = () => applyZoom(MIN_ZOOM, hostRef.current.w / 2, hostRef.current.h / 2)

  // 拖拽平移(仅在溢出时启用)
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!overflow || e.button !== 0) return
    const el = scrollRef.current
    if (!el) return
    el.setPointerCapture(e.pointerId)
    dragRef.current = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop }
    setDragging(true)
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    const el = scrollRef.current
    if (!d || !el) return
    el.scrollLeft = d.sl - (e.clientX - d.x)
    el.scrollTop = d.st - (e.clientY - d.y)
  }
  const endDrag = () => {
    dragRef.current = null
    setDragging(false)
  }

  return (
    <div className="preview-root">
      <div
        ref={scrollRef}
        className={dragging ? 'preview-scroll dragging' : overflow ? 'preview-scroll pannable' : 'preview-scroll'}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div ref={wrapRef} className="preview-wrap" style={{ width: displayW, height: displayH }} />
      </div>
      <div className="preview-toolbar">
        <button type="button" className="tool-btn" disabled={zoom <= MIN_ZOOM} onClick={zoomOut} aria-label={t('preview.zoomOut')}>
          <Minus size={14} aria-hidden />
        </button>
        <span className="tool-label tnum" aria-live="polite">
          {pct}%
        </span>
        <button type="button" className="tool-btn" disabled={zoom >= MAX_ZOOM} onClick={zoomIn} aria-label={t('preview.zoomIn')}>
          <Plus size={14} aria-hidden />
        </button>
        <button type="button" className="tool-btn" onClick={zoomFit} aria-label={t('preview.zoomFit')} title={t('preview.zoomFit')}>
          <Maximize2 size={14} aria-hidden />
        </button>
      </div>
    </div>
  )
}
