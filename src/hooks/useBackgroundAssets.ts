import { useEffect, useRef, useState } from 'react'
import type { SceneId, TheatreBackground } from '../types'
import { loadImage } from '../lib/imageProcessing'

interface CachedBackground {
  blob: Blob
  image: HTMLImageElement
  url: string
}

export function useBackgroundAssets(backgrounds: TheatreBackground[]) {
  const [images, setImages] = useState<Record<string, HTMLImageElement>>({})
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const cache = useRef(new Map<SceneId, CachedBackground>())

  useEffect(() => {
    let cancelled = false
    const sync = async () => {
      const activeIds = new Set<SceneId>(backgrounds.map((background) => background.id))
      for (const [id, cached] of cache.current) {
        if (!activeIds.has(id)) {
          URL.revokeObjectURL(cached.url)
          cache.current.delete(id)
        }
      }
      const failures: string[] = []
      for (const background of backgrounds) {
        if (cache.current.get(background.id)?.blob === background.blob) continue
        const cached = cache.current.get(background.id)
        if (cached) URL.revokeObjectURL(cached.url)
        try {
          const image = await loadImage(background.blob)
          if (cancelled) return
          cache.current.set(background.id, { blob: background.blob, image, url: URL.createObjectURL(background.blob) })
        } catch {
          if (cancelled) return
          cache.current.delete(background.id)
          failures.push(background.name)
        }
      }
      if (!cancelled) {
        setImages(Object.fromEntries(Array.from(cache.current, ([id, cached]) => [id, cached.image])))
        setUrls(Object.fromEntries(Array.from(cache.current, ([id, cached]) => [id, cached.url])))
        setError(failures.length > 0 ? `這些背景圖片無法讀取：${failures.join('、')}。其他背景仍可使用。` : '')
      }
    }
    void sync()
    return () => { cancelled = true }
  }, [backgrounds])

  useEffect(() => () => {
    for (const cached of cache.current.values()) URL.revokeObjectURL(cached.url)
    cache.current.clear()
  }, [])

  return { images, urls, error }
}
