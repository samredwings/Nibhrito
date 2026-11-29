import type { LorebookEntry } from '@nibhrito/contracts'

export type LorebookMatchMode = 'substring' | 'full-word'

export type LorebookInjectionPosition =
  | { kind: 'slot'; slot: string }
  | { kind: 'depth'; depth: number; from: 'start' | 'end'; placement: 'before' | 'after' }

export interface LorebookMessage {
  role: string
  content: string
}

export interface LorebookTriggerOptions {
  maxResults?: number
  scanDepth?: number
  matchMode?: LorebookMatchMode
  recursive?: boolean
  maxRecursiveDepth?: number
  messageCount?: number
}

export interface TriggeredLorebookEntry {
  entry: LorebookEntry
  matchedKeywords: string[]
  relevanceScore: number
  priority: number
  content: string
  injectionPosition: LorebookInjectionPosition
  activationSource: 'message' | 'lorebook'
  recursiveDepth: number
}

interface SearchSource {
  content: string
  kind: 'message' | 'lorebook'
  depth: number
}

interface ParsedEntry {
  content: string
  priority: number
  injectionPosition: LorebookInjectionPosition
  matchMode?: LorebookMatchMode
  recursive?: boolean
  activateAfter?: number
  activateEvery?: number
  excludeKeys: string[]
}

const DECORATOR_PATTERN =
  /\{\{\s*(depth|reverse_depth|position|priority|match_full_word|match_partial_word|recursive|unrecursive|activate_only_after|activate_only_every|exclude_keys)(?:::([^}]*))?\s*\}\}/giu

const CONTEXT_SLOTS = new Set([
  'IDENTITY',
  'SCENE_STATE',
  'RECENT_TURNS',
  'ROLLING_SUMMARY',
  'MEMORIES',
  'LOREBOOK',
  'CORPUS',
])

function normalize(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase()
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function matchesKeyword(text: string, keyword: string, mode: LorebookMatchMode): boolean {
  const haystack = normalize(text)
  const needle = normalize(keyword)
  if (!needle) return false

  if (mode === 'substring') return haystack.includes(needle)

  const boundaryPattern = new RegExp(
    `(^|[^\\p{L}\\p{N}_])${escapeRegExp(needle)}(?=$|[^\\p{L}\\p{N}_])`,
    'u'
  )
  return boundaryPattern.test(haystack)
}

function parsePosition(value: string): LorebookInjectionPosition {
  const normalized = value.trim()
  const alias: Record<string, string> = {
    before_desc: 'IDENTITY',
    after_desc: 'IDENTITY',
    personality: 'IDENTITY',
    scenario: 'SCENE_STATE',
    system_prompt: 'LOREBOOK',
  }
  const slot = alias[normalized.toLocaleLowerCase()] ?? normalized.toUpperCase()
  return {
    kind: 'slot',
    slot: CONTEXT_SLOTS.has(slot) ? slot : 'LOREBOOK',
  }
}

function parseEntry(entry: LorebookEntry): ParsedEntry {
  const parsed: ParsedEntry = {
    content: entry.content,
    priority: entry.priority,
    injectionPosition: { kind: 'slot', slot: 'LOREBOOK' },
    excludeKeys: [],
  }

  parsed.content = entry.content.replace(
    DECORATOR_PATTERN,
    (_decorator, rawName: string, rawArgument?: string) => {
      const name = rawName.toLocaleLowerCase()
      const argument = rawArgument?.trim() ?? ''

      switch (name) {
        case 'depth': {
          const depth = Number.parseInt(argument, 10)
          if (Number.isFinite(depth) && depth >= 0) {
            parsed.injectionPosition = { kind: 'depth', depth, from: 'end', placement: 'after' }
          }
          break
        }
        case 'reverse_depth': {
          const depth = Number.parseInt(argument, 10)
          if (Number.isFinite(depth) && depth >= 0) {
            parsed.injectionPosition = { kind: 'depth', depth, from: 'start', placement: 'before' }
          }
          break
        }
        case 'position':
          if (argument) parsed.injectionPosition = parsePosition(argument)
          break
        case 'priority': {
          const priority = Number.parseInt(argument, 10)
          if (Number.isFinite(priority)) parsed.priority = priority
          break
        }
        case 'match_full_word':
          parsed.matchMode = 'full-word'
          break
        case 'match_partial_word':
          parsed.matchMode = 'substring'
          break
        case 'recursive':
          parsed.recursive = true
          break
        case 'unrecursive':
          parsed.recursive = false
          break
        case 'activate_only_after': {
          const threshold = Number.parseInt(argument, 10)
          if (Number.isFinite(threshold) && threshold >= 0) parsed.activateAfter = threshold
          break
        }
        case 'activate_only_every': {
          const interval = Number.parseInt(argument, 10)
          if (Number.isFinite(interval) && interval > 0) parsed.activateEvery = interval
          break
        }
        case 'exclude_keys':
          parsed.excludeKeys.push(...argument.split(',').map((item) => item.trim()).filter(Boolean))
          break
      }

      return ''
    }
  ).replace(/\n{3,}/g, '\n\n').trim()

  return parsed
}

function splitKeywords(keywords: string): string[] {
  return keywords.split(/[,;\n]/).map((keyword) => keyword.trim()).filter(Boolean)
}

function matchEntry(
  keywords: string[],
  sources: SearchSource[],
  mode: LorebookMatchMode
): { matchedKeywords: string[]; activationSource: 'message' | 'lorebook'; recursiveDepth: number } {
  const matchedKeywords: string[] = []
  let activationSource: 'message' | 'lorebook' = 'message'
  let recursiveDepth = 0

  for (const keyword of keywords) {
    const matchingSource = sources.find((source) => matchesKeyword(source.content, keyword, mode))
    if (!matchingSource) continue

    matchedKeywords.push(keyword)
    if (matchingSource.kind === 'lorebook') activationSource = 'lorebook'
    recursiveDepth = Math.max(recursiveDepth, matchingSource.depth)
  }

  return { matchedKeywords, activationSource, recursiveDepth }
}

/**
 * Match enabled lore entries against recent messages. Entries may optionally activate
 * other entries by contributing their own content to the next recursive scan pass.
 *
 * Supported content decorators:
 * {{depth::N}}, {{reverse_depth::N}}, {{position::SLOT}}, {{priority::N}},
 * {{match_full_word}}, {{match_partial_word}}, {{recursive}}, {{unrecursive}},
 * {{activate_only_after::N}}, {{activate_only_every::N}}, and {{exclude_keys::a,b}}.
 */
export function triggerLorebook(
  entries: readonly LorebookEntry[],
  messages: readonly LorebookMessage[],
  options?: LorebookTriggerOptions
): TriggeredLorebookEntry[]
export function triggerLorebook(
  entries: readonly LorebookEntry[],
  query: string,
  maxResults?: number
): TriggeredLorebookEntry[]
export function triggerLorebook(
  entries: readonly LorebookEntry[],
  messagesOrQuery: readonly LorebookMessage[] | string,
  optionsOrLimit: LorebookTriggerOptions | number = {}
): TriggeredLorebookEntry[] {
  const messages = typeof messagesOrQuery === 'string'
    ? [{ role: 'USER', content: messagesOrQuery }]
    : [...messagesOrQuery]
  const options = typeof optionsOrLimit === 'number'
    ? { maxResults: optionsOrLimit }
    : optionsOrLimit

  const maxResults = Math.max(0, options.maxResults ?? 10)
  if (maxResults === 0) return []

  const scanDepth = options.scanDepth === undefined
    ? messages.length
    : Math.max(0, options.scanDepth)
  const messageSources: SearchSource[] = messages
    .slice(Math.max(0, messages.length - scanDepth))
    .map((message) => ({ content: message.content, kind: 'message', depth: 0 }))
  const recursiveSources: SearchSource[] = []
  const globalMode = options.matchMode ?? 'substring'
  const allowRecursive = options.recursive ?? true
  const maxRecursiveDepth = Math.max(0, options.maxRecursiveDepth ?? 5)
  const messageCount = options.messageCount ?? messages.length
  const activated = new Map<number, TriggeredLorebookEntry>()

  for (let pass = 0; pass <= maxRecursiveDepth; pass += 1) {
    let activatedInPass = 0

    entries.forEach((entry, index) => {
      if (!entry.isEnabled || activated.has(index)) return

      const parsed = parseEntry(entry)
      if (parsed.activateAfter !== undefined && messageCount < parsed.activateAfter) return
      if (parsed.activateEvery !== undefined && messageCount % parsed.activateEvery !== 0) return

      const keywords = splitKeywords(entry.keywords)
      if (keywords.length === 0) return

      const entryAllowsRecursive = parsed.recursive ?? allowRecursive
      const sources = entryAllowsRecursive && allowRecursive
        ? [...messageSources, ...recursiveSources]
        : messageSources
      const mode = parsed.matchMode ?? globalMode

      if (parsed.excludeKeys.some((key) => sources.some((source) => matchesKeyword(source.content, key, mode)))) {
        return
      }

      const match = matchEntry(keywords, sources, mode)
      if (match.matchedKeywords.length === 0) return

      const triggered: TriggeredLorebookEntry = {
        entry,
        matchedKeywords: match.matchedKeywords,
        relevanceScore: match.matchedKeywords.length * parsed.priority,
        priority: parsed.priority,
        content: parsed.content,
        injectionPosition: parsed.injectionPosition,
        activationSource: match.activationSource,
        recursiveDepth: match.recursiveDepth,
      }
      activated.set(index, triggered)
      activatedInPass += 1

      if (entryAllowsRecursive && pass < maxRecursiveDepth && parsed.content) {
        recursiveSources.push({
          content: parsed.content,
          kind: 'lorebook',
          depth: pass + 1,
        })
      }
    })

    if (activatedInPass === 0) break
  }

  return [...activated.entries()]
    .sort((a, b) =>
      b[1].priority - a[1].priority ||
      b[1].relevanceScore - a[1].relevanceScore ||
      a[0] - b[0]
    )
    .slice(0, maxResults)
    .map(([, result]) => result)
}
