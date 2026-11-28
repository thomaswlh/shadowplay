import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { LightingSettings, Puppet, PuppetAction, PuppetAsset, SceneId } from '../types'
import { hitTestPuppet, movePuppet, STAGE_HEIGHT, STAGE_WIDTH } from '../lib/stageMath'
import { renderTheatre, type SpeechBubbleLayout } from '../lib/stageRenderer'

export interface ActionRequest {
  puppetId: string
  type: PuppetAction
  nonce: number
}

export interface ActionFrame {
  puppetId: string
  type: PuppetAction
  progress: number
}

export interface SpeechBubble {
  puppetId: string
  text: string
}

interface TheatreStageProps {
  puppets: Puppet[]
  assets: Record<string, PuppetAsset>
  assetError: string
  selectedId: string | null
  scene: SceneId
  lighting: LightingSettings
  actionRequest: ActionRequest | null
  actionFrame?: ActionFrame | null
  speechBubble?: SpeechBubble | null
  backgroundImages?: Record<string, HTMLImageElement>
  interactive?: boolean
  stagingAware?: boolean
  onActionComplete: (nonce: number) => void
  onSelect: (id: string) => void
  onDragStart: () => void
  onDragEnd: () => void
  onMove: (id: string, x: number, y: number) => void
  onNudge: (id: string, changes: Partial<Pick<Puppet, 'x' | 'y' | 'scale' | 'rotation' | 'flipX'>>) => void
  onAction: (type: PuppetAction) => void
  onAdd: () => void
}

interface DragState {
  id: string
  pointerId: number
  offsetX: number
  offsetY: number
}

export function TheatreStage({
  puppets,
  assets,
  assetError,
  selectedId,
  scene,
  lighting,
  actionRequest,
  actionFrame,
  speechBubble = null,
  backgroundImages = {},
  interactive = true,
  stagingAware = false,
  onActionComplete,
  onSelect,
  onDragStart,
  onDragEnd,
  onMove,
  onNudge,
  onAction,
  onAdd,
}: TheatreStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const bubbleLayout = useRef<SpeechBubbleLayout | null>(null)
  const drag = useRef<DragState | null>(null)
  const [dragging, setDragging] = useState(false)
  const [localActionFrame, setLocalActionFrame] = useState<ActionFrame | null>(null)
  const renderedActionFrame = actionFrame !== undefined
    ? actionFrame
    : localActionFrame?.puppetId === actionRequest?.puppetId ? localActionFrame : null

  const draw = useCallback((frame = renderedActionFrame) => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    if (canvas.width !== STAGE_WIDTH * ratio || canvas.height !== STAGE_HEIGHT * ratio) {
      canvas.width = STAGE_WIDTH * ratio
      canvas.height = STAGE_HEIGHT * ratio
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    bubbleLayout.current = renderTheatre(context, scene, lighting, puppets, assets, selectedId, frame, speechBubble, backgroundImages[scene], bubbleLayout.current, stagingAware)
  }, [renderedActionFrame, assets, backgroundImages, lighting, puppets, scene, selectedId, speechBubble, stagingAware])

  useEffect(() => {
    draw()
  }, [draw])

  useEffect(() => {
    if (!actionRequest || actionFrame !== undefined) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setLocalActionFrame(null)
      draw()
      onActionComplete(actionRequest.nonce)
      return
    }

    let animationFrame = 0
    const startedAt = performance.now()
    const duration = actionRequest.type === 'jump' ? 720 : 620
    const animate = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration)
      setLocalActionFrame({ puppetId: actionRequest.puppetId, type: actionRequest.type, progress })
      if (progress < 1) animationFrame = requestAnimationFrame(animate)
      else {
        setLocalActionFrame(null)
        onActionComplete(actionRequest.nonce)
      }
    }
    animationFrame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(animationFrame)
  }, [actionRequest, onActionComplete])

  const stagePoint = (event: PointerEvent<HTMLCanvasElement>) => {
    const rectangle = event.currentTarget.getBoundingClientRect()
    return {
      x: (event.clientX - rectangle.left) * STAGE_WIDTH / rectangle.width,
      y: (event.clientY - rectangle.top) * STAGE_HEIGHT / rectangle.height,
    }
  }

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || event.button !== 0 || drag.current) return
    const point = stagePoint(event)
    const hit = [...puppets].reverse().find((puppet) => {
      const asset = assets[puppet.id]
      return asset && hitTestPuppet(point, puppet, asset.image)
    })
    canvasRef.current?.focus()
    if (!hit) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    onSelect(hit.id)
    onDragStart()
    drag.current = { id: hit.id, pointerId: event.pointerId, offsetX: point.x - hit.x, offsetY: point.y - hit.y }
    setDragging(true)
  }

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return
    const point = stagePoint(event)
    const puppet = puppets.find((item) => item.id === drag.current?.id)
    const asset = puppet ? assets[puppet.id] : null
    if (!puppet || !asset) return
    const position = movePuppet(puppet, asset.image, point.x - drag.current.offsetX, point.y - drag.current.offsetY)
    onMove(puppet.id, position.x, position.y)
  }

  const stopDragging = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return
    drag.current = null
    setDragging(false)
    onDragEnd()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (!interactive || !selectedId) return
    const puppet = puppets.find((item) => item.id === selectedId)
    const asset = puppet ? assets[puppet.id] : null
    if (!puppet || !asset) return
    const distance = event.shiftKey ? 2 : 12
    const changes: Partial<Puppet> = {}
    if (event.key === 'ArrowLeft') changes.x = puppet.x - distance
    if (event.key === 'ArrowRight') changes.x = puppet.x + distance
    if (event.key === 'ArrowUp') changes.y = puppet.y - distance
    if (event.key === 'ArrowDown') changes.y = puppet.y + distance
    if (event.key === '+' || event.key === '=') changes.scale = puppet.scale + 0.08
    if (event.key === '-') changes.scale = puppet.scale - 0.08
    if (event.key.toLowerCase() === 'r') changes.rotation = puppet.rotation + (event.shiftKey ? -10 : 10)
    if (event.key.toLowerCase() === 'f') changes.flipX = !puppet.flipX
    if (Object.keys(changes).length > 0) {
      event.preventDefault()
      const position = movePuppet(puppet, asset.image, changes.x ?? puppet.x, changes.y ?? puppet.y)
      onNudge(puppet.id, { ...changes, ...position })
    }
    if (event.key.toLowerCase() === 'j' || event.key === ' ') {
      event.preventDefault()
      onAction('jump')
    }
    if (event.key.toLowerCase() === 'w') {
      event.preventDefault()
      onAction('wiggle')
    }
  }

  const loadedCount = puppets.filter((puppet) => assets[puppet.id]).length

  return (
    <div className={`stage-shell${dragging ? ' is-dragging' : ''}`}>
      <canvas
        ref={canvasRef}
        className="theatre-canvas"
        width={STAGE_WIDTH}
        height={STAGE_HEIGHT}
        tabIndex={interactive ? 0 : -1}
        role={interactive ? 'application' : 'img'}
        aria-label={interactive ? '皮影舞台。拖動角色表演，方向鍵移動，加減鍵縮放，R 旋轉，F 翻面，J 跳躍，W 搖晃。' : '皮影戲舞台，正在呈現故事中的角色與場景。'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
        onLostPointerCapture={stopDragging}
        onKeyDown={handleKeyDown}
        onContextMenu={(event) => event.preventDefault()}
      />
      {!assetError && loadedCount < puppets.length && <div className="stage-status" role="status">正在點亮戲台上的角色…</div>}
      {puppets.length === 0 && (
        <div className="stage-empty" role="status">
          <strong>戲台還是空的</strong>
          <span>加入孩子做的角色，就可以開演。</span>
          {interactive && <button className="button button--primary" type="button" onClick={onAdd}>加入第一件作品</button>}
        </div>
      )}
    </div>
  )
}
