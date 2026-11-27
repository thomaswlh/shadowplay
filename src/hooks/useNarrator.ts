import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export interface NarratorVoice {
  id: string
  name: string
  lang: string
  local: boolean
}

interface SpeakOptions {
  voiceId?: string
  rate?: number
  pitch?: number
  onEnd?: () => void
  onError?: (message: string) => void
}

function isTraditionalChinese(voice: SpeechSynthesisVoice): boolean {
  const language = voice.lang.toLowerCase().replace('_', '-')
  return language.startsWith('zh-tw') || language.startsWith('zh-hant') || language === 'zh-hk'
}

export function useNarrator() {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window
  const [voices, setVoices] = useState<NarratorVoice[]>([])
  const [voiceId, setVoiceId] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [speaking, setSpeaking] = useState(false)
  const [loading, setLoading] = useState(supported)
  const [error, setError] = useState('')
  const generation = useRef(0)
  const activeUtterance = useRef<SpeechSynthesisUtterance | null>(null)

  useEffect(() => {
    if (!supported) return
    const synth = window.speechSynthesis
    const refresh = () => {
      const available = synth.getVoices()
        .filter(isTraditionalChinese)
        .map((voice) => ({ id: voice.voiceURI, name: voice.name, lang: voice.lang, local: voice.localService }))
      setVoices(available)
      setLoading(false)
      setVoiceId((current) => available.some((voice) => voice.id === current) ? current : available.find((voice) => voice.local)?.id ?? available[0]?.id ?? '')
    }
    refresh()
    const timeout = window.setTimeout(() => setLoading(false), 2500)
    synth.addEventListener('voiceschanged', refresh)
    return () => {
      window.clearTimeout(timeout)
      synth.removeEventListener('voiceschanged', refresh)
      generation.current += 1
      activeUtterance.current = null
      synth.cancel()
      synth.resume()
    }
  }, [supported])

  const cancel = useCallback(() => {
    generation.current += 1
    activeUtterance.current = null
    setSpeaking(false)
    if (supported) {
      window.speechSynthesis.cancel()
      window.speechSynthesis.resume()
    }
  }, [supported])

  const speak = useCallback((text: string, options: SpeakOptions = {}) => {
    if (!supported || !enabled || !text.trim()) return false
    const synth = window.speechSynthesis
    const requestedId = options.voiceId ?? voiceId
    const voice = synth.getVoices().find((item) => item.voiceURI === requestedId)
      ?? synth.getVoices().find(isTraditionalChinese)
    if (!voice) {
      setError('尚未找到繁體中文聲音，故事將只使用字幕。')
      return false
    }
    const token = ++generation.current
    synth.cancel()
    synth.resume()
    setError('')
    const utterance = new SpeechSynthesisUtterance(text)
    activeUtterance.current = utterance
    utterance.voice = voice
    utterance.lang = voice.lang
    utterance.rate = options.rate ?? 0.92
    utterance.pitch = options.pitch ?? 1.02
    utterance.volume = 1
    utterance.onstart = () => {
      if (generation.current === token) setSpeaking(true)
    }
    const finish = () => {
      if (generation.current !== token) return
      activeUtterance.current = null
      setSpeaking(false)
      options.onEnd?.()
    }
    utterance.onend = finish
    utterance.onerror = (event) => {
      if (generation.current !== token) return
      const message = event.error === 'canceled' || event.error === 'interrupted' ? '' : `朗讀暫時無法播放（${event.error}），故事將繼續使用字幕。`
      activeUtterance.current = null
      setSpeaking(false)
      setError(message)
      options.onError?.(message)
      if (event.error !== 'canceled' && event.error !== 'interrupted') finish()
    }
    setSpeaking(true)
    synth.speak(utterance)
    return true
  }, [enabled, supported, voiceId])

  const pause = useCallback(() => {
    if (supported && activeUtterance.current) window.speechSynthesis.pause()
  }, [supported])

  const resume = useCallback(() => {
    if (supported && activeUtterance.current) window.speechSynthesis.resume()
  }, [supported])

  const status = useMemo(() => {
    if (!enabled) return '已關閉朗讀，故事仍可透過字幕理解。'
    if (!supported) return '此瀏覽器不支援朗讀，將使用字幕。'
    if (loading) return '正在等待系統中文聲音清單…'
    if (voices.length === 0) return '尚未找到繁體中文聲音，將使用字幕。'
    if (error) return error
    return `將使用${voices.find((voice) => voice.id === voiceId)?.name ?? '系統中文聲音'}朗讀。`
  }, [enabled, error, loading, supported, voiceId, voices])

  return { supported, voices, voiceId, setVoiceId, enabled, setEnabled, speaking, loading, error, speak, cancel, pause, resume, status }
}
