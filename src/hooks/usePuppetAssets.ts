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
  const assetKey = puppets.map((puppet) => puppet.id).join('|')

  useEffect(() => {
    let cancelled = false

    const sync = async () => {
      try {
        const activeIds = new Set(puppets.map((puppet) => puppet.id))
        for (const [id, cached] of cache.current) {
          if (!activeIds.has(id)) {
            URL.revokeObjectURL(cached.asset.url)
            cache.current.delete(id)
          }
        }

        for (const puppet of puppets) {
          const cached = cache.current.get(puppet.id)
          if (cached?.blob === puppet.processedBlob) continue
          const image = await loadImage(puppet.processedBlob)
          if (cancelled) return
          if (cached) URL.revokeObjectURL(cached.asset.url)
          cache.current.set(puppet.id, {
            blob: puppet.processedBlob,
            asset: { url: URL.createObjectURL(puppet.processedBlob), image, silhouette: makeSilhouette(image) },
          })
        }

        if (!cancelled) {
          setAssets(Object.fromEntries(Array.from(cache.current, ([id, cached]) => [id, cached.asset])))
          setError('')
        }
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : '角色圖片載入失敗。')
      }
    }

    void sync()
    return () => { cancelled = true }
  }, [assetKey])

  useEffect(() => () => {
    for (const cached of cache.current.values()) URL.revokeObjectURL(cached.asset.url)
    cache.current.clear()
  }, [])

  return { assets, error }
}
