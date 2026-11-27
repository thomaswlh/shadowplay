import { useEffect, useRef, useState } from 'react'
import type { Puppet, PuppetAsset } from '../types'
import { loadImage, makeSilhouette } from '../lib/imageProcessing'

interface CachedAsset {
  blob: Blob
  asset: PuppetAsset
}

export function usePuppetAssets(puppets: Puppet[]) {
  const [assets, setAssets] = useState<Record<string, PuppetAsset>>({})
  const [error, setError] = useState('')
  const cache = useRef(new Map<string, CachedAsset>())

  useEffect(() => {
    let cancelled = false

    const sync = async () => {
      const activeIds = new Set(puppets.map((puppet) => puppet.id))
      for (const [id, cached] of cache.current) {
        if (!activeIds.has(id)) {
          URL.revokeObjectURL(cached.asset.url)
          cache.current.delete(id)
        }
      }

      const failures: string[] = []
      for (const puppet of puppets) {
        const cached = cache.current.get(puppet.id)
        if (cached?.blob === puppet.processedBlob) continue
        try {
          const image = await loadImage(puppet.processedBlob)
          if (cancelled) return
          if (cached) URL.revokeObjectURL(cached.asset.url)
          cache.current.set(puppet.id, {
            blob: puppet.processedBlob,
            asset: { url: URL.createObjectURL(puppet.processedBlob), image, silhouette: makeSilhouette(image) },
          })
        } catch {
          if (cancelled) return
          if (cached) URL.revokeObjectURL(cached.asset.url)
          cache.current.delete(puppet.id)
          failures.push(puppet.name)
        }
      }

      if (!cancelled) {
        setAssets(Object.fromEntries(Array.from(cache.current, ([id, cached]) => [id, cached.asset])))
        setError(failures.length > 0 ? `這些角色的圖片無法讀取：${failures.join('、')}。其他角色仍可演出。` : '')
      }
    }

    void sync()
    return () => { cancelled = true }
  }, [puppets])

  useEffect(() => () => {
    for (const cached of cache.current.values()) URL.revokeObjectURL(cached.asset.url)
    cache.current.clear()
  }, [])

  return { assets, error }
}
