import type { Puppet, SceneId } from '../types'

export const PERFORMANCE_FORMAT = 'shadowplay-performance'
export const MAX_PERFORMANCE_BYTES = 512 * 1024
export const MAX_PERFORMANCE_DURATION = 180

export interface PerformanceCast {
  id: string
  name: string
}

interface BaseCue {
  duration: number
}

export type PerformanceCue =
  | (BaseCue & { kind: 'scene'; scene: SceneId })
  | (BaseCue & { kind: 'enter'; puppetId: string; x: number; y: number; from?: 'left' | 'right' })
  | (BaseCue & { kind: 'move'; puppetId: string; x: number; y: number })
  | (BaseCue & { kind: 'exit'; puppetId: string; to?: 'left' | 'right' })
  | (BaseCue & { kind: 'action'; puppetId: string; action: 'jump' | 'wiggle' })
  | (BaseCue & { kind: 'say'; puppetId: string; text: string })
  | (BaseCue & { kind: 'narrate'; text: string })
  | (BaseCue & { kind: 'light'; intensity?: number; softness?: number; silhouette?: boolean })

export interface Performance {
  format: typeof PERFORMANCE_FORMAT
  version: 1
  title: string
  cast: PerformanceCast[]
  cues: PerformanceCue[]
}

interface Theme {
  title: string
  scene: SceneId
  goal: string
  discovery: string
  ending: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, label: string, maximum: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maximum) throw new Error(`${label}需為 ${maximum} 字以內的文字。`)
  return value.trim()
}

function duration(value: unknown, minimum: number, maximum: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`每段演出需為 ${minimum} 到 ${maximum} 秒。`)
  }
  return Math.round(value * 10) / 10
}

function position(value: unknown, axis: 'x' | 'y'): number {
  const minimum = axis === 'x' ? 170 : 130
  const maximum = axis === 'x' ? 1030 : 625
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`舞台位置 ${axis} 需在 ${minimum} 到 ${maximum} 之間。`)
  }
  return Math.round(value)
}

function parseCue(value: unknown, castIds: Set<string>): PerformanceCue {
  if (!isRecord(value) || typeof value.kind !== 'string') throw new Error('故事包含不完整的演出指令。')
  const actor = (required = true) => {
    if (typeof value.puppetId !== 'string' || !castIds.has(value.puppetId)) {
      throw new Error(required ? '故事提到了不存在的角色，請重新檢查角色編號。' : '')
    }
    return value.puppetId
  }
  switch (value.kind) {
    case 'scene':
      if (value.scene !== 'traditional' && value.scene !== 'moonlight' && value.scene !== 'storybook') throw new Error('故事包含不支援的場景。')
      return { kind: 'scene', scene: value.scene, duration: duration(value.duration, 1, 6) }
    case 'enter':
      return { kind: 'enter', puppetId: actor(), x: position(value.x, 'x'), y: position(value.y, 'y'), from: value.from === 'right' ? 'right' : 'left', duration: duration(value.duration, 0.6, 4) }
    case 'move':
      return { kind: 'move', puppetId: actor(), x: position(value.x, 'x'), y: position(value.y, 'y'), duration: duration(value.duration, 0.6, 5) }
    case 'exit':
      return { kind: 'exit', puppetId: actor(), to: value.to === 'left' ? 'left' : 'right', duration: duration(value.duration, 0.5, 3) }
    case 'action':
      if (value.action !== 'jump' && value.action !== 'wiggle') throw new Error('故事包含不支援的角色動作。')
      return { kind: 'action', puppetId: actor(), action: value.action, duration: value.action === 'jump' ? 0.8 : 0.7 }
    case 'say':
      return { kind: 'say', puppetId: actor(), text: text(value.text, '角色台詞', 180), duration: duration(value.duration, 2.5, 14) }
    case 'narrate':
      return { kind: 'narrate', text: text(value.text, '旁白', 220), duration: duration(value.duration, 2.5, 16) }
    case 'light': {
      if (value.intensity !== undefined && (typeof value.intensity !== 'number' || value.intensity < 20 || value.intensity > 100)) throw new Error('燈光亮度需在 20 到 100 之間。')
      if (value.softness !== undefined && (typeof value.softness !== 'number' || value.softness < 0 || value.softness > 100)) throw new Error('影子柔和度需在 0 到 100 之間。')
      if (value.silhouette !== undefined && typeof value.silhouette !== 'boolean') throw new Error('剪影設定需為開啟或關閉。')
      return { kind: 'light', intensity: value.intensity as number | undefined, softness: value.softness as number | undefined, silhouette: value.silhouette as boolean | undefined, duration: 1 }
    }
    default:
      throw new Error(`不支援的演出指令：${String(value.kind).slice(0, 30)}`)
  }
}

export function parsePerformance(source: string, availablePuppets: Puppet[]): Performance {
  if (!source.trim()) throw new Error('請先貼上故事 JSON。')
  if (new TextEncoder().encode(source).byteLength > MAX_PERFORMANCE_BYTES) throw new Error('故事檔案超過 512 KB，請縮短內容。')
  let input = source.trim()
  if (input.startsWith('```') && input.endsWith('```')) input = input.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  let value: unknown
  try {
    value = JSON.parse(input)
  } catch {
    throw new Error('故事 JSON 格式不完整，請重新複製完整內容。')
  }
  if (!isRecord(value) || value.format !== PERFORMANCE_FORMAT || value.version !== 1) throw new Error('這不是 ShadowPlay 的 AI 魔法故事。')
  if (!Array.isArray(value.cast) || value.cast.length < 1 || value.cast.length > 8) throw new Error('故事需選擇 1 到 8 個角色。')
  if (!Array.isArray(value.cues) || value.cues.length < 3 || value.cues.length > 60) throw new Error('故事需包含 3 到 60 段演出。')
  const available = new Map(availablePuppets.map((puppet) => [puppet.id, puppet]))
  const seen = new Set<string>()
  const cast = value.cast.map((entry) => {
    if (!isRecord(entry) || typeof entry.id !== 'string' || !available.has(entry.id)) throw new Error('故事提到了舞台上沒有的角色。')
    if (seen.has(entry.id)) throw new Error('故事角色清單有重複。')
    seen.add(entry.id)
    return { id: entry.id, name: available.get(entry.id)!.name }
  })
  const cues = value.cues.map((cue) => parseCue(cue, seen))
  const entered = new Set<string>()
  const implicitEntrances = new Map<string, number>()
  const withEntrances: PerformanceCue[] = []
  for (const cue of cues) {
    if (cue.kind === 'enter') {
      const implicitIndex = implicitEntrances.get(cue.puppetId)
      if (implicitIndex !== undefined) {
        withEntrances[implicitIndex] = cue
        implicitEntrances.delete(cue.puppetId)
      } else {
        withEntrances.push(cue)
        entered.add(cue.puppetId)
      }
      continue
    }
    const puppetId = 'puppetId' in cue ? cue.puppetId : null
    if (puppetId && !entered.has(puppetId)) {
      const puppet = available.get(puppetId)!
      implicitEntrances.set(puppetId, withEntrances.length)
      withEntrances.push({ kind: 'enter', puppetId, x: puppet.x, y: puppet.y, from: 'left', duration: 1 })
      entered.add(puppetId)
    }
    withEntrances.push(cue)
    if (cue.kind === 'exit') {
      entered.delete(cue.puppetId)
      implicitEntrances.delete(cue.puppetId)
    }
  }
  const total = withEntrances.reduce((sum, cue) => sum + cue.duration, 0)
  if (total > MAX_PERFORMANCE_DURATION) throw new Error('故事超過 3 分鐘，請縮短台詞或動作。')
  return { format: PERFORMANCE_FORMAT, version: 1, title: text(value.title, '故事名稱', 60), cast, cues: withEntrances }
}

export function performanceDuration(performance: Performance): number {
  return Math.round(performance.cues.reduce((sum, cue) => sum + cue.duration, 0))
}

function themeFor(idea: string): Theme {
  if (/月|太空|火箭|星星|冰/.test(idea)) return { title: '月光大冒險', scene: 'moonlight', goal: '找到月亮上的巨大冰淇淋', discovery: '冰淇淋像一座閃閃發亮的小山', ending: '大家分著吃，月亮也變得甜甜的' }
  if (/海|魚|船|水|潛/.test(idea)) return { title: '藍色海灣奇遇', scene: 'storybook', goal: '找回海灣裡失去光澤的珍珠', discovery: '珍珠一直躲在一朵會唱歌的海葵後面', ending: '海灣重新亮起來，朋友們一起唱歌回家' }
  if (/森林|樹|朋友|小花|昆蟲/.test(idea)) return { title: '森林裡的秘密', scene: 'storybook', goal: '幫助迷路的小光蟲找到回家方向', discovery: '原來最美的路標是大家一起點亮的燈', ending: '森林變得暖呼呼的，每個朋友都有了新發現' }
  return { title: '神秘小旅行', scene: 'traditional', goal: '尋找地圖上沒有寫過的神奇寶物', discovery: '寶物竟然是一顆願意傾聽的種子', ending: '大家把種子種下，約定下次一起來看它長大' }
}

function speechDuration(value: string): number {
  return Math.min(14, Math.max(3, Math.round(value.length * 0.32 * 10) / 10))
}

export function createStoryDraft(puppets: Puppet[], idea: string, variation = 0): Performance {
  if (puppets.length === 0) throw new Error('請先選擇至少一個角色。')
  const cast = puppets.slice(0, 6).map((puppet) => ({ id: puppet.id, name: puppet.name }))
  const ideaText = idea.trim().replace(/[。！？!?]+$/, '')
  const theme = themeFor(ideaText)
  const first = cast[0]
  const second = cast[1]
  const last = cast.at(-1)!
  const positions = cast.map((_, index) => ({ x: Math.round(260 + index * (520 / Math.max(1, cast.length - 1))), y: index % 2 === 0 ? 430 : 525 }))
  const variations = [
    { opening: '輕輕推開一扇會發光的門', obstacle: '前面出現一座搖搖晃晃的小橋', solution: '大家手牽手，一步一步慢慢過橋', soloSolution: '鼓起勇氣，一步一步慢慢過橋' },
    { opening: '跟著一張會跳舞的地圖前進', obstacle: '調皮的風把地圖吹到了高高的樹上', solution: '最年輕的朋友想出新點子，大家把地圖救了回來', soloSolution: '想到一個新點子，把地圖救了回來' },
    { opening: '坐上一朵慢慢飄過來的白雲', obstacle: '白雲忽然停了下來，不知道該往哪裡去', solution: '每個人說出一個願望，白雲終於知道方向', soloSolution: '說出一個願望，白雲終於知道方向' },
  ]
  const variant = variations[variation % variations.length]
  const cues: PerformanceCue[] = [
    { kind: 'scene', scene: theme.scene, duration: 2 },
    { kind: 'narrate', text: `今天，${first.name}有一個想法：「${ideaText || theme.goal}」。`, duration: speechDuration(`今天，${first.name}有一個想法：「${ideaText || theme.goal}」。`) },
    { kind: 'narrate', text: `${cast.map((entry) => entry.name).join('、')}${variant.opening}，決定${theme.goal}。`, duration: speechDuration(`${cast.map((entry) => entry.name).join('、')}${variant.opening}，決定${theme.goal}。`) },
  ]
  cast.forEach((entry, index) => {
    cues.push({ kind: 'enter', puppetId: entry.id, ...positions[index], from: index % 2 === 0 ? 'left' as const : 'right' as const, duration: 1.2 })
  })
  const openingLine = second ? `我準備好了！我們一起${theme.goal}吧。` : `我準備好了！我要${theme.goal}！`
  const obstacleLine = `${variant.obstacle}。${second ? `${second.name}說：「別怕，我們一起想辦法！」` : `${first.name}說：「我可以再試一次！」`}`
  const solution = second ? variant.solution : variant.soloSolution
  const discoveryLine = `${solution}。忽然，${theme.discovery}！`
  const treasureLine = second ? '原來真正的寶物，是和大家一起完成冒險！' : '原來真正的寶物，是勇敢嘗試新事情！'
  const ending = second ? theme.ending : `${first.name}完成了今天的冒險，心裡甜甜的`
  cues.push(
    { kind: 'say', puppetId: first.id, text: openingLine, duration: speechDuration(openingLine) },
    { kind: 'narrate', text: obstacleLine, duration: speechDuration(obstacleLine) },
    { kind: 'move', puppetId: first.id, x: Math.min(900, positions[0].x + 170), y: positions[0].y - 35, duration: 2.2 },
    { kind: 'action', puppetId: first.id, action: 'jump', duration: 0.8 },
    { kind: 'narrate', text: discoveryLine, duration: speechDuration(discoveryLine) },
    { kind: 'say', puppetId: last.id, text: treasureLine, duration: speechDuration(treasureLine) },
    { kind: 'action', puppetId: last.id, action: 'wiggle', duration: 0.7 },
    { kind: 'narrate', text: `${ending}。今天的故事，在掌聲中結束。`, duration: speechDuration(`${ending}。今天的故事，在掌聲中結束。`) },
    { kind: 'light', intensity: 88, silhouette: false, duration: 1 },
  )
  return { format: PERFORMANCE_FORMAT, version: 1, title: `${first.name}的${theme.title}`, cast, cues }
}

export function createExamplePerformance(puppets: Puppet[]): Performance {
  if (puppets.length === 0) throw new Error('請先加入至少一個角色。')
  const cast = puppets.slice(0, 3).map((puppet) => ({ id: puppet.id, name: puppet.name }))
  const first = cast[0]
  const friend = cast[1] ?? cast[0]
  const helper = cast[2] ?? cast[1] ?? cast[0]
  return {
    format: PERFORMANCE_FORMAT,
    version: 1,
    title: `${first.name}的月光冰淇淋`,
    cast,
    cues: [
      { kind: 'scene', scene: 'moonlight', duration: 2 },
      { kind: 'narrate', text: `夜深了，${first.name}抬起頭，看見月亮像一支巨大的冰淇淋。`, duration: 6 },
      { kind: 'enter', puppetId: first.id, x: 350, y: 455, from: 'left', duration: 1.5 },
      { kind: 'say', puppetId: first.id, text: '如果我能去月亮上，一定要嚐嚐它是什麼味道！', duration: 5.5 },
      { kind: 'enter', puppetId: friend.id, x: 720, y: 440, from: 'right', duration: 1.5 },
      { kind: 'say', puppetId: friend.id, text: '那就一起出發吧！我帶路，你帶上勇氣。', duration: 5 },
      ...(cast.length > 1 ? [{ kind: 'move' as const, puppetId: first.id, x: 530, y: 420, duration: 2.5 } satisfies PerformanceCue] : []),
      { kind: 'action', puppetId: first.id, action: 'jump', duration: 0.8 },
      { kind: 'narrate', text: '白雲托著大家，輕輕飛過松樹和遠方的山谷。', duration: 5 },
      { kind: 'scene', scene: 'storybook', duration: 2 },
      ...(cast.length > 2 ? [{ kind: 'enter', puppetId: helper.id, x: 860, y: 530, from: 'right' as const, duration: 1.5 } satisfies PerformanceCue] : []),
      { kind: 'say', puppetId: helper.id, text: '歡迎來到月亮派對！冰淇淋要一起分享才好吃。', duration: 5.5 },
      { kind: 'action', puppetId: helper.id, action: 'wiggle', duration: 0.7 },
      { kind: 'say', puppetId: first.id, text: '謝謝你！下次冒險，我們還要一起去。', duration: 4.5 },
      { kind: 'narrate', text: '月光下，朋友們笑著揮手。孩子的想像，變成了今晚最甜的故事。', duration: 6 },
      { kind: 'exit', puppetId: first.id, to: 'left', duration: 1.5 },
      ...(cast.length > 1 ? [{ kind: 'exit', puppetId: friend.id, to: 'right' as const, duration: 1.5 } satisfies PerformanceCue] : []),
      ...(cast.length > 2 ? [{ kind: 'exit', puppetId: helper.id, to: 'right' as const, duration: 1.5 } satisfies PerformanceCue] : []),
      { kind: 'light', intensity: 76, silhouette: false, duration: 1 },
    ],
  }
}

export function describeCue(cue: PerformanceCue, cast: PerformanceCast[]): string {
  const name = (id: string) => cast.find((entry) => entry.id === id)?.name ?? '角色'
  switch (cue.kind) {
    case 'scene': return `換成${cue.scene === 'moonlight' ? '月夜山林' : cue.scene === 'storybook' ? '紙上奇遇' : '傳統皮影戲'}`
    case 'enter': return `${name(cue.puppetId)}進場`
    case 'move': return `${name(cue.puppetId)}走到舞台新位置`
    case 'exit': return `${name(cue.puppetId)}退場`
    case 'action': return `${name(cue.puppetId)}${cue.action === 'jump' ? '跳一下' : '搖一搖'}`
    case 'say': return `${name(cue.puppetId)}說：「${cue.text}」`
    case 'narrate': return `旁白：「${cue.text}」`
    case 'light': return '調整舞台燈光'
  }
}

export function buildStoryPrompt(performance: Performance, idea: string): string {
  return `你是兒童皮影戲導演。請用 6 到 12 歲孩子聽得懂的繁體中文，把孩子的想法編成 1 到 3 分鐘、溫柔有趣的短故事。只使用提供的角色，不可生成新角色、圖片、網址或程式。\n\n孩子點子：${idea.trim() || '請給孩子一個溫柔的驚喜。'}\n故事名稱：${performance.title}\n可用角色：${performance.cast.map((entry) => `${entry.name} (id: ${entry.id})`).join('、')}\n\n只輸出完整 JSON，不要 Markdown、解說或程式碼區塊。格式：\n{\n  "format": "shadowplay-performance",\n  "version": 1,\n  "title": "故事名稱",\n  "cast": [{ "id": "角色id", "name": "角色名字" }],\n  "cues": [\n    { "kind": "scene", "scene": "traditional", "duration": 2 },\n    { "kind": "narrate", "text": "旁白", "duration": 5 },\n    { "kind": "enter", "puppetId": "角色id", "x": 350, "y": 450, "from": "left", "duration": 1.5 },\n    { "kind": "move", "puppetId": "角色id", "x": 650, "y": 420, "duration": 2.5 },\n    { "kind": "action", "puppetId": "角色id", "action": "jump", "duration": 0.8 },\n    { "kind": "say", "puppetId": "角色id", "text": "台詞", "duration": 5 },\n    { "kind": "light", "intensity": 76, "silhouette": false, "duration": 1 },\n    { "kind": "exit", "puppetId": "角色id", "to": "right", "duration": 1.5 }\n  ]\n}\n\n規則：scene 只能用 traditional、moonlight、storybook。action 只能用 jump 或 wiggle。enter 的 from 與 exit 的 to 用 left 或 right。x 介於 170 到 1030，y 介於 130 到 625。台詞最多 180 字，旁白最多 220 字。單句 duration：台詞與旁白 2.5 到 16 秒，進場 0.6 到 4 秒，移動 0.6 到 5 秒，退場 0.5 到 3 秒，換景 1 到 6 秒。每句只做一件事，3 到 60 段，總長不超過 180 秒。至少包含開場、問題、合作與快樂結尾。`
}
