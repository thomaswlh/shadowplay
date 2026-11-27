import { useEffect, useRef, useState } from 'react'
import type { TheatreBackground } from '../types'
import { canvasToBlob, decodeImport } from '../lib/imageProcessing'
import { Modal } from './Modal'

interface BackgroundDialogProps {
  onClose: () => void
  onAdd: (background: TheatreBackground) => void
}

export function BackgroundDialog({ onClose, onAdd }: BackgroundDialogProps) {
  const input = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [preview, setPreview] = useState('')
  const [pending, setPending] = useState<TheatreBackground | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const chooseFile = async (file: File) => {
    setBusy(true)
    setError('')
    try {
      const canvas = await decodeImport(file)
      const blob = await canvasToBlob(canvas)
      if (preview) URL.revokeObjectURL(preview)
      const initialName = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 40)
      setPreview(URL.createObjectURL(blob))
      setName(initialName)
      setPending({ id: `background:${crypto.randomUUID()}`, name: initialName, blob, width: canvas.width, height: canvas.height })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '背景圖片無法讀取。')
    } finally {
      setBusy(false)
    }
  }

  const save = () => {
    if (!pending || !name.trim()) return
    onAdd({ ...pending, name: name.trim() })
  }

  return (
    <Modal title="加入孩子的背景" description="選擇 JPG、PNG 或 WebP。圖片只保存在這台電腦，不會上傳。處理後最長邊為 1600 px。" onClose={onClose}>
      <div className="background-import">
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void chooseFile(file)
          event.currentTarget.value = ''
        }} />
        {preview ? <img src={preview} alt="即將加入的自訂背景預覽" /> : <div className="background-preview-empty">選一張孩子準備的場景圖片</div>}
        <label className="name-field"><span>背景名字</span><input value={name} maxLength={40} placeholder="例如：奶奶家的院子" onChange={(event) => setName(event.target.value)} /></label>
        {error && <p className="message message--error" role="alert">{error}</p>}
        <div className="modal-footer">
          <button className="button button--secondary" type="button" onClick={() => input.current?.click()} disabled={busy}>{busy ? '正在處理…' : preview ? '換一張' : '選擇圖片'}</button>
          <button className="button button--primary" type="button" disabled={!pending || !name.trim() || busy} onClick={save}>加入背景</button>
        </div>
      </div>
    </Modal>
  )
}
