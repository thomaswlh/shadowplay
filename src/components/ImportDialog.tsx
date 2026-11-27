import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent, type PointerEvent } from 'react'
import type { BackgroundMode, Puppet } from '../types'
import {
  canvasToBlob,
  cropTransparentBounds,
  decodeImport,
  removeConnectedBackground,
} from '../lib/imageProcessing'
import { Modal } from './Modal'

interface ImportDialogProps {
  onClose: () => void
  onAdd: (puppet: Puppet) => void
}

type BrushTool = 'erase' | 'restore'
interface Point { x: number; y: number }

export function ImportDialog({ onClose, onAdd }: ImportDialogProps) {
  const [originalBlob, setOriginalBlob] = useState<Blob | null>(null)
  const [sourceCanvas, setSourceCanvas] = useState<HTMLCanvasElement | null>(null)
  const [name, setName] = useState('')
  const [mode, setMode] = useState<BackgroundMode>('auto')
  const [tolerance, setTolerance] = useState(30)
  const [tool, setTool] = useState<BrushTool>('erase')
  const [brushSize, setBrushSize] = useState(42)
  const [showOriginal, setShowOriginal] = useState(false)
  const [canUndo, setCanUndo] = useState(false)
  const [cursor, setCursor] = useState<Point | null>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'saving'>('idle')
  const [error, setError] = useState('')
  const workingCanvas = useRef<HTMLCanvasElement | null>(null)
  const displayCanvas = useRef<HTMLCanvasElement | null>(null)
  const history = useRef<ImageData[]>([])
  const lastPoint = useRef<Point | null>(null)
  const drawing = useRef(false)

  const drawWorking = useCallback(() => {
    const display = displayCanvas.current
    const working = workingCanvas.current
    if (!display || !working) return
    const context = display.getContext('2d')
    if (!context) return
    context.clearRect(0, 0, display.width, display.height)
    context.drawImage(showOriginal ? sourceCanvas! : working, 0, 0)
  }, [showOriginal, sourceCanvas])

  const applyAutomatic = useCallback(() => {
    const source = sourceCanvas
    if (!source) return
    const context = source.getContext('2d', { willReadFrequently: true })
    const working = workingCanvas.current
    const target = working?.getContext('2d')
    if (!context || !working || !target) return
    const result = removeConnectedBackground(context.getImageData(0, 0, source.width, source.height), { mode, tolerance })
    target.putImageData(result, 0, 0)
    history.current = []
    setCanUndo(false)
    setShowOriginal(false)
    setError('')
    drawWorking()
  }, [drawWorking, mode, sourceCanvas, tolerance])

  const openFile = async (file: File) => {
    setStatus('loading')
    setError('')
    try {
      const canvas = await decodeImport(file)
      const working = document.createElement('canvas')
      working.width = canvas.width
      working.height = canvas.height
      setOriginalBlob(file)
      setSourceCanvas(canvas)
      setWorkingCanvasState(canvas, working)
      setName(file.name.replace(/\.[^.]+$/, '').slice(0, 24) || '我的皮影')
      setStatus('idle')
    } catch (reason) {
      setStatus('idle')
      setError(reason instanceof Error ? reason.message : '圖片載入失敗，請再試一次。')
    }
  }

  function setWorkingCanvasState(source: HTMLCanvasElement, working: HTMLCanvasElement) {
    workingCanvas.current = working
    if (displayCanvas.current) {
      displayCanvas.current.width = source.width
      displayCanvas.current.height = source.height
    }
    const context = source.getContext('2d', { willReadFrequently: true })
    const target = working.getContext('2d', { willReadFrequently: true })
    if (context && target) {
      target.putImageData(removeConnectedBackground(context.getImageData(0, 0, source.width, source.height), { mode: 'auto', tolerance: 30 }), 0, 0)
    }
    window.requestAnimationFrame(() => {
      const display = displayCanvas.current
      if (display) {
        display.width = source.width
        display.height = source.height
        const displayContext = display.getContext('2d')
        displayContext?.drawImage(working, 0, 0)
      }
    })
  }

  useEffect(() => {
    if (sourceCanvas) applyAutomatic()
  }, [sourceCanvas])

  useEffect(() => {
    drawWorking()
  }, [drawWorking])

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) void openFile(file)
    event.target.value = ''
  }

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault()
    const file = event.dataTransfer.files[0]
    if (file) void openFile(file)
  }

  const pointFromEvent = (event: PointerEvent<HTMLCanvasElement>): Point => {
    const rectangle = event.currentTarget.getBoundingClientRect()
    return {
      x: (event.clientX - rectangle.left) * event.currentTarget.width / rectangle.width,
      y: (event.clientY - rectangle.top) * event.currentTarget.height / rectangle.height,
    }
  }

  const paint = (from: Point | null, to: Point) => {
    const working = workingCanvas.current
    const source = sourceCanvas
    if (!working || !source) return
    const context = working.getContext('2d', { willReadFrequently: true })
    if (!context) return
    const start = from ?? to

    if (tool === 'erase') {
      context.save()
      context.globalCompositeOperation = 'destination-out'
      context.fillStyle = '#000'
      context.strokeStyle = '#000'
      context.lineWidth = brushSize * 2
      context.lineCap = 'round'
      if (from && Math.hypot(to.x - start.x, to.y - start.y) > 0) {
        context.beginPath()
        context.moveTo(start.x, start.y)
        context.lineTo(to.x, to.y)
        context.stroke()
      } else {
        context.beginPath()
        context.arc(to.x, to.y, brushSize, 0, Math.PI * 2)
        context.fill()
      }
      context.restore()
    } else {
      const distance = Math.hypot(to.x - start.x, to.y - start.y)
      const steps = Math.max(1, Math.ceil(distance / Math.max(4, brushSize / 3)))
      context.save()
      for (let step = 0; step <= steps; step += 1) {
        const x = start.x + (to.x - start.x) * step / steps
        const y = start.y + (to.y - start.y) * step / steps
        context.beginPath()
        context.arc(x, y, brushSize, 0, Math.PI * 2)
        context.clip()
        context.drawImage(source, 0, 0)
      }
      context.restore()
    }
    drawWorking()
  }

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (showOriginal || !workingCanvas.current) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const context = workingCanvas.current.getContext('2d', { willReadFrequently: true })
    if (!context) return
    history.current.push(context.getImageData(0, 0, workingCanvas.current.width, workingCanvas.current.height))
    if (history.current.length > 6) history.current.shift()
    setCanUndo(true)
    drawing.current = true
    const point = pointFromEvent(event)
    lastPoint.current = point
    paint(null, point)
  }

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = pointFromEvent(event)
    setCursor(point)
    if (!drawing.current) return
    paint(lastPoint.current, point)
    lastPoint.current = point
  }

  const stopPainting = () => {
    drawing.current = false
    lastPoint.current = null
  }

  const undoBrush = () => {
    const working = workingCanvas.current
    const previous = history.current.pop()
    if (!working || !previous) return
    working.getContext('2d')?.putImageData(previous, 0, 0)
    setCanUndo(history.current.length > 0)
    drawWorking()
  }

  const savePuppet = async () => {
    if (!workingCanvas.current || !originalBlob || !name.trim()) return
    setStatus('saving')
    setError('')
    try {
      const cropped = cropTransparentBounds(workingCanvas.current)
      const processedBlob = await canvasToBlob(cropped)
      onAdd({
        id: crypto.randomUUID(),
        name: name.trim(),
        originalBlob,
        processedBlob,
        x: 600,
        y: 420,
        scale: 1,
        rotation: 0,
        flipX: false,
        visible: true,
        isExample: false,
      })
    } catch (reason) {
      setStatus('idle')
      setError(reason instanceof Error ? reason.message : '作品輸出失敗，請再試一次。')
    }
  }

  return (
    <Modal
      title={sourceCanvas ? '修整你的皮影' : '讓親手做的角色登場'}
      description={sourceCanvas ? '先去背，再用畫筆修補。原始照片會完整保留。' : '選擇一張角色照片，所有處理都在這台電腦上完成。'}
      onClose={onClose}
      wide
    >
      {!sourceCanvas ? (
        <div className="import-start">
          <label
            className={`dropzone${error ? ' dropzone--error' : ''}`}
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
          >
            <input className="file-input" type="file" accept="image/*" onChange={handleFileChange} disabled={status === 'loading'} />
            <span className="dropzone-mark" aria-hidden="true">影</span>
            <strong>{status === 'loading' ? '正在讀取照片…' : '選擇或拖入角色照片'}</strong>
            <span>JPG、PNG、WebP，25 MB 以內</span>
            <span className="button button--primary">{status === 'loading' ? '請稍候' : '選擇照片'}</span>
          </label>
          {error && <p className="message message--error" role="alert">{error}</p>}
          <div className="photo-guidance">
            <h3>照片這樣拍，去背更順利</h3>
            <ul>
              <li>把角色平放在單色、對比明顯的背景上，例如深色桌布配淺色作品。</li>
              <li>避免陰影、反光和混雜景物，控制桿儘量不要入鏡。</li>
              <li>透明塑膠被背景透出的顏色無法自動還原，之後可用「補回」畫筆修正。</li>
            </ul>
          </div>
        </div>
      ) : (
        <div className="import-editor">
          <div className="editor-toolbar">
            <div className="segmented-control" aria-label="去背方式">
              {([['auto', '自動'], ['light', '淺色底'], ['dark', '深色底']] as const).map(([value, label]) => (
                <button key={value} type="button" className={mode === value ? 'is-active' : ''} aria-pressed={mode === value} onClick={() => setMode(value)}>{label}</button>
              ))}
            </div>
            <label className="compact-range">
              <span>去背強度</span>
              <input type="range" min="8" max="64" value={tolerance} onChange={(event) => setTolerance(Number(event.target.value))} />
              <output>{tolerance}</output>
            </label>
            <button className="button button--secondary" type="button" onClick={applyAutomatic}>重新去背</button>
          </div>

          <div className="editor-canvas-wrap">
            <canvas
              ref={(node) => {
                displayCanvas.current = node
                if (node && sourceCanvas && (node.width !== sourceCanvas.width || node.height !== sourceCanvas.height)) {
                  node.width = sourceCanvas.width
                  node.height = sourceCanvas.height
                  node.getContext('2d')?.drawImage(showOriginal ? sourceCanvas : workingCanvas.current!, 0, 0)
                }
              }}
              className="editor-canvas"
              aria-label="皮影去背編輯畫布，可用畫筆擦除或補回"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={stopPainting}
              onPointerCancel={stopPainting}
              onPointerLeave={() => { setCursor(null); stopPainting() }}
            />
            {cursor && !showOriginal && (
              <span
                className={`brush-cursor brush-cursor--${tool}`}
                style={{
                  left: `${cursor.x / sourceCanvas.width * 100}%`,
                  top: `${cursor.y / sourceCanvas.height * 100}%`,
                  width: `${brushSize * 2 / sourceCanvas.width * 100}%`,
                  aspectRatio: '1',
                }}
              />
            )}
            {showOriginal && <span className="original-label">原始照片</span>}
          </div>

          <div className="brush-toolbar">
            <div className="segmented-control" aria-label="修整畫筆">
              <button type="button" className={tool === 'erase' ? 'is-active' : ''} aria-pressed={tool === 'erase'} onClick={() => setTool('erase')}>擦除</button>
              <button type="button" className={tool === 'restore' ? 'is-active' : ''} aria-pressed={tool === 'restore'} onClick={() => setTool('restore')}>補回</button>
            </div>
            <label className="compact-range brush-size">
              <span>筆刷大小</span>
              <input type="range" min="8" max="120" value={brushSize} onChange={(event) => setBrushSize(Number(event.target.value))} />
              <output>{brushSize}</output>
            </label>
            <button className="button button--quiet" type="button" onClick={undoBrush} disabled={!canUndo}>復原一筆</button>
            <button className="button button--quiet" type="button" aria-pressed={showOriginal} onClick={() => setShowOriginal((value) => !value)}>{showOriginal ? '看修整結果' : '看原始照片'}</button>
            <button className="button button--quiet" type="button" onClick={() => { setOriginalBlob(null); setSourceCanvas(null); setError('') }}>換一張</button>
          </div>

          <div className="editor-footer">
            <label className="name-field">
              <span>角色名字</span>
              <input value={name} maxLength={24} onChange={(event) => setName(event.target.value)} placeholder="例如：我的恐龍" />
            </label>
            {error && <p className="message message--error" role="alert">{error}</p>}
            <button className="button button--primary button--large" type="button" disabled={!name.trim() || status === 'saving'} onClick={() => void savePuppet()}>
              {status === 'saving' ? '正在放上舞台…' : '放上舞台'}
            </button>
          </div>
          <p className="editor-note">重新去背會清除手動修整。原圖永遠保留，可隨時換一張或重新開始。</p>
        </div>
      )}
    </Modal>
  )
}
