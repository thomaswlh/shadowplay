import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export interface NarratorVoice {
  id: string
  name: string
  lang: string
  local: boolean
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
  const generation = useRef(0)

  useEffect(() => {
    if (!supported) return
    const synth = window.speechSynthesis
    const refresh = () => {
      const available = synth.getVoices()
        .filter(isTraditionalChinese)
        .map((voice) => ({ id: voice.voiceURI, name: voice.name, lang: voice.lang, local: voice.localService }))
      setVoices(available)
      setVoiceId((current) => available.some((voice) => voice.id === current) ? current : available.find((voice) => voice.local)?.id ?? available[0]?.id ?? '')
    }
    refresh()
    synth.addEventListener('voiceschanged', refresh)
    return () => {
      synth.removeEventListener('voiceschanged', refresh)
      generation.current += 1
      synth.cancel()
      synth.resume()
    }
  }, [supported])

  const cancel = useCallback(() => {
    generation.current += 1
    setSpeaking(false)
    if (supported) {
      window.speechSynthesis.cancel()
      window.speechSynthesis.resume()
    }
  }, [supported])

  const speak = useCallback((text: string) => {
    if (!supported || !enabled || voices.length === 0) return false
    const synth = window.speechSynthesis
    const token = ++generation.current
    synth.cancel()
    synth.resume()
    const utterance = new SpeechSynthesisUtterance(text)
    const voice = window.speechSynthesis.getVoices().find((item) => item.voiceURI === voiceId)
      ?? window.speechSynthesis.getVoices().find(isTraditionalChinese)
    if (!voice) return false
    utterance.voice = voice
    utterance.lang = voice.lang
    utterance.rate = 0.92
    utterance.pitch = 1.02
    utterance.volume = 1
    utterance.onstart = () => {
      if (generation.current === token) setSpeaking(true)
    }
    const finish = () => {
      if (generation.current === token) setSpeaking(false)
    }
    utterance.onend = finish
    utterance.onerror = finish
    setSpeaking(true)
    synth.speak(utterance)
    return true
  }, [enabled, supported, voiceId, voices.length])

  const pause = useCallback(() => {
    if (supported) window.speechSynthesis.pause()
  }, [supported])

  const resume = useCallback(() => {
    if (supported) window.speechSynthesis.resume()
  }, [supported])

  const status = useMemo(() => {
    if (!enabled) return '已關閉朗讀，故事仍可透過字幕理解。'
    if (!supported) return '此瀏覽器不支援朗讀，將使用字幕。'
    if (voices.length === 0) return '尚未找到繁體中文聲音，將使用字幕。'
    return `將使用${voices.find((voice) => voice.id === voiceId)?.name ?? '系統中文聲音'}朗讀。`
  }, [enabled, supported, voiceId, voices])

  return { supported, voices, voiceId, setVoiceId, enabled, setEnabled, speaking, speak, cancel, pause, resume, status }
}
