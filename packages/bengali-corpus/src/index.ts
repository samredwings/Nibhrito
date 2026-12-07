
/**
 * Bengali Adult Fiction Language Engine
 * Version: 2.0
 *
 * Language registers:
 * 1. Standard Bengali
 * 2. Dhakaiya Colloquial
 * 3. Adult Fiction
 * 4. Mixed Bengali + Banglish
 * 5. Literary Bengali
 *
 * Supports:
 * - Bengali Unicode normalization
 * - Regional slang and dialect variations
 * - Adult and sexual terminology
 * - Profanity and vulgar vocabulary
 * - Banglish transliteration
 * - Context-aware vocabulary retrieval
 * - Character-specific dialogue
 * - Story chunking
 */

export type BengaliWritingRegister =
  | 'standard'
  | 'dhakaiya'
  | 'adult'
  | 'mixed'
  | 'literary'

export type VocabularyCategory =
  | 'standard'
  | 'regional'
  | 'slang'
  | 'profanity'
  | 'adult'
  | 'sexual'
  | 'romantic'
  | 'banglish'
  | 'other'

export interface BengaliVocabularyEntry {
  id?: string
  term: string
  variants: string[]
  category: VocabularyCategory
  register: BengaliWritingRegister[]
  meaning?: string
  aliases?: string[]
  banglish?: string[]
  examples?: string[]
  source?: string
  approved?: boolean
}

export interface CorpusExcerpt {
  text: string
  score: number
  matchedTerms: string[]
}

export interface CharacterDialogueProfile {
  name: string
  register: BengaliWritingRegister
  dialect?: string
  vocabularyIntensity?: 'mild' | 'natural' | 'strong'
  preferredPronouns?: string[]
  speakingStyle?: string
}

/**
 * 1. Unicode normalization
 */

export function normalizeBengaliText(input: string): string {
  if (!input) return ''

  return input
    .normalize('NFC')
    .replace(/[\u200B\u200E\u200F\uFEFF\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * 2. Token estimation
 */

export function estimateBengaliTokens(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean)

  return Math.ceil(
    words.reduce((total, word) => {
      const english = /^[a-zA-Z0-9]+$/.test(word)
      return total + (english ? word.length / 4 : 1.3)
    }, 0)
  )
}

/**
 * 3. Bengali story chunking
 */

export function chunkBengaliStory(
  text: string,
  maxChunkTokens = 250
): string[] {
  const normalized = normalizeBengaliText(text)

  if (!normalized) return []

  const chunks: string[] = []
  const paragraphs = normalized.split(/\n+/)

  let current = ''

  for (const paragraph of paragraphs) {
    const sentences = paragraph
      .split(/([।॥!?]+|[.!?]+)/)
      .reduce<string[]>((acc, part, index, arr) => {
        if (index % 2 === 0 && part.trim()) {
          acc.push((part + (arr[index + 1] || '')).trim())
        }
        return acc
      }, [])

    for (const sentence of sentences) {
      const candidate = current
        ? `${current} ${sentence}`
        : sentence

      if (
        estimateBengaliTokens(candidate) > maxChunkTokens &&
        current
      ) {
        chunks.push(current.trim())
        current = sentence
      } else {
        current = candidate
      }
    }
  }

  if (current.trim()) chunks.push(current.trim())

  return chunks
}

/**
 * 4. Extensible Bengali vocabulary database
 *
 * Add new vocabulary entries here.
 * Variants include spelling, dialect and transliteration variants.
 */

export const BENGALI_VOCABULARY: BengaliVocabularyEntry[] = [

  // Standard Bengali
  {
    term: 'কথা',
    variants: ['কথা', 'কই', 'কও', 'বলছে'],
    category: 'standard',
    register: ['standard', 'dhakaiya', 'mixed']
  },
  {
    term: 'তুমি',
    variants: ['তুমি', 'তুই', 'আপনি', 'তোমরা'],
    category: 'standard',
    register: ['standard', 'dhakaiya', 'mixed']
  },
  {
    term: 'কেন',
    variants: ['কেন', 'ক্যান', 'কী কারণে'],
    category: 'regional',
    register: ['dhakaiya', 'mixed']
  },

  // Dhakaiya vocabulary
  {
    term: 'মিয়া',
    variants: ['মিয়া', 'মিয়া', 'মিঞা'],
    category: 'regional',
    register: ['dhakaiya', 'mixed']
  },
  {
    term: 'ফাজলামি',
    variants: ['ফাজলামি', 'ফাজিলি', 'মশকরা'],
    category: 'slang',
    register: ['dhakaiya', 'mixed']
  },
  {
    term: 'খিস্তি',
    variants: ['খিস্তি', 'খেউড়', 'গালাগালি'],
    category: 'profanity',
    register: ['dhakaiya', 'adult', 'mixed']
  },
  {
    term: 'প্যাঁচাল',
    variants: ['প্যাঁচাল', 'প্যাচাল', 'বকবক'],
    category: 'slang',
    register: ['dhakaiya', 'mixed']
  },
  {
    term: 'মাস্তি',
    variants: ['মাস্তি', 'ফুর্তি', 'দুষ্টুমি'],
    category: 'slang',
    register: ['dhakaiya', 'adult', 'mixed']
  },

  // Profanity and vulgar language
  {
    term: 'গালি',
    variants: ['গালি', 'গালাগালি', 'খিস্তি', 'খেউড়'],
    category: 'profanity',
    register: ['dhakaiya', 'adult', 'mixed']
  },
  {
    term: 'অশ্লীল',
    variants: ['অশ্লীল', 'অসভ্য', 'নোংরা ভাষা'],
    category: 'profanity',
    register: ['adult', 'mixed']
  },
  {
    term: 'শালা',
    variants: ['শালা', 'শালার', 'শালারে'],
    category: 'profanity',
    register: ['dhakaiya', 'adult', 'mixed']
  },

  // Adult and sexual terminology
  {
    term: 'যৌনতা',
    variants: ['যৌনতা', 'যৌন সম্পর্ক', 'শারীরিক সম্পর্ক'],
    category: 'sexual',
    register: ['adult', 'mixed']
  },
  {
    term: 'যৌনাঙ্গ',
    variants: ['যৌনাঙ্গ', 'প্রজনন অঙ্গ'],
    category: 'sexual',
    register: ['adult', 'mixed']
  },
  {
    term: 'যৌনক্রিয়া',
    variants: ['যৌনক্রিয়া', 'যৌন মিলন', 'সহবাস'],
    category: 'sexual',
    register: ['adult', 'mixed']
  },
  {
    term: 'অন্তরঙ্গতা',
    variants: ['অন্তরঙ্গতা', 'ঘনিষ্ঠতা', 'শারীরিক নৈকট্য'],
    category: 'adult',
    register: ['adult', 'mixed', 'literary']
  },
  {
    term: 'চুম্বন',
    variants: ['চুম্বন', 'চুমু', 'কিস'],
    category: 'romantic',
    register: ['adult', 'mixed', 'literary']
  },
  {
    term: 'কামনা',
    variants: ['কামনা', 'আকাঙ্ক্ষা', 'যৌন আকর্ষণ'],
    category: 'sexual',
    register: ['adult', 'mixed', 'literary']
  },
  {
    term: 'উত্তেজনা',
    variants: ['উত্তেজনা', 'যৌন উত্তেজনা', 'রোমাঞ্চ'],
    category: 'sexual',
    register: ['adult', 'mixed']
  },
  {
    term: 'প্রাপ্তবয়স্ক',
    variants: ['প্রাপ্তবয়স্ক', 'অ্যাডাল্ট', 'adult'],
    category: 'adult',
    register: ['adult', 'mixed']
  },

  // Banglish vocabulary
  {
    term: 'ভালোবাসা',
    variants: ['bhalobasha', 'valobasha', 'love'],
    category: 'banglish',
    register: ['standard', 'adult', 'mixed']
  },
  {
    term: 'চুমু',
    variants: ['chumu', 'chumuk', 'kiss'],
    category: 'banglish',
    register: ['adult', 'mixed']
  },
  {
    term: 'যৌনতা',
    variants: ['jounota', 'sexuality', 'sex'],
    category: 'banglish',
    register: ['adult', 'mixed']
  }
]

/**
 * 5. Vocabulary normalization
 */

export function normalizeSearchText(text: string): string {
  return normalizeBengaliText(text)
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * 6. Query expansion
 *
 * Matches Bengali, Banglish, regional and adult terminology.
 */

export function expandBengaliQuery(
  query: string,
  register?: BengaliWritingRegister,
  vocabulary: BengaliVocabularyEntry[] = BENGALI_VOCABULARY
): string[] {

  const normalized = normalizeSearchText(query)

  if (!normalized) return []

  const terms = new Set(
    normalized.split(/\s+/).filter(term => term.length > 1)
  )

  for (const entry of vocabulary) {

    if (
      register &&
      !entry.register.includes(register)
    ) continue

    const vocabulary = [
      entry.term,
      ...entry.variants,
      ...(entry.aliases || []),
      ...(entry.banglish || [])
    ]

    const matched = vocabulary.some(word => {
      const normalizedWord = normalizeSearchText(word)

      return (
        normalized.includes(normalizedWord) ||
        terms.has(normalizedWord)
      )
    })

    if (matched) {
      vocabulary.forEach(word => {
        normalizeSearchText(word)
          .split(/\s+/)
          .forEach(term => terms.add(term))
      })
    }
  }

  return Array.from(terms)
}

/**
 * 7. Corpus retrieval
 */

export function retrieveCorpusExcerpts(
  query: string,
  corpusChunks: string[],
  topK = 3,
  register?: BengaliWritingRegister,
  vocabulary: BengaliVocabularyEntry[] = BENGALI_VOCABULARY
): CorpusExcerpt[] {

  if (!query || !corpusChunks.length || topK <= 0) {
    return []
  }

  const queryTerms = expandBengaliQuery(query, register, vocabulary)

  const scored = corpusChunks.map(chunk => {

    const normalized = normalizeSearchText(chunk)
    const words = normalized.split(/\s+/)

    let score = 0
    const matchedTerms: string[] = []

    for (const term of queryTerms) {

      const exact = words.includes(term)
      const phrase = (' ' + normalized + ' ').includes(' ' + term + ' ')

      if (exact || phrase) {

        const frequency = words.filter(
          word => word === term
        ).length

        score += exact
          ? 2 + Math.min(frequency, 3) * 0.25
          : 1

        matchedTerms.push(term)
      }
    }

    return {
      text: chunk,
      score,
      matchedTerms
    }
  })

  return scored
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
}

/**
 * 8. Vocabulary filtering
 */

export function getVocabularyByCategory(
  categories: VocabularyCategory[],
  register?: BengaliWritingRegister
): BengaliVocabularyEntry[] {

  return BENGALI_VOCABULARY.filter(entry => {

    const categoryMatch = categories.includes(entry.category)

    const registerMatch =
      !register || entry.register.includes(register)

    return categoryMatch && registerMatch
  })
}

/**
 * 9. Character dialogue profiles
 */

export function createDialogueProfile(
  name: string,
  options: Partial<CharacterDialogueProfile> = {}
): CharacterDialogueProfile {

  return {
    name,
    register: options.register || 'standard',
    dialect: options.dialect || 'Dhakaiya',
    vocabularyIntensity: options.vocabularyIntensity || 'natural',
    preferredPronouns: options.preferredPronouns || [],
    speakingStyle: options.speakingStyle || 'Natural conversational Bengali'
  }
}

/**
 * 10. Register-specific writing instructions
 */

export const BENGALI_CHOLITO_REGISTER_INSTRUCTIONS = `
[BENGALI LANGUAGE ENGINE]

LANGUAGE:
- Use natural contemporary Bengali.
- Support Standard Bengali and authentic Dhakaiya dialect.
- Avoid unnecessary সাধুভাষা and artificial formal expressions.
- Preserve colloquial grammar and natural speech patterns.

DHAKAIYA:
- Support regional pronunciation, dialect, slang and local expressions.
- Use consistent regional vocabulary.
- Distinguish Dhakaiya speech from standard Bengali.
- Do not randomly combine unrelated regional dialects.

SLANG:
- Understand profanity, vulgar expressions, insults and informal language.
- Preserve contextual meaning and original vocabulary intensity.
- Distinguish friendly teasing, sarcasm, anger and hostility.
- Avoid unnecessary sanitization or repetitive profanity.

ADULT VOCABULARY:
- Support mature Bengali terminology and sexual vocabulary.
- Recognize direct anatomical terminology and common expressions.
- Understand colloquial, formal and regional variants.
- Preserve original terminology instead of automatically replacing it
  with euphemisms.
- Distinguish romantic, suggestive and explicit contexts.
- Maintain appropriate boundaries for fictional adult characters.

BILINGUAL:
- Support Bengali-English code switching.
- Recognize Banglish transliteration.
- Understand alternative spellings.
- Preserve meaning during Bengali transliteration.

STORYTELLING:
- Maintain believable character dialogue.
- Separate narration, thoughts and spoken dialogue.
- Maintain consistent character vocabulary.
- Use natural conversational rhythm.
- Avoid robotic, repetitive or unnecessarily formal writing.

SAFETY:
- Adult fictional characters must be adults.
- Do not sexualize minors.
- Do not generate sexual violence or coercive sexual content.

QUALITY:
- Do not automatically sanitize adult vocabulary.
- Do not force formal Bengali into regional dialogue.
- Do not invent unnatural slang.
- Maintain linguistic and contextual consistency.
`.trim()

/**
 * 11. Register selector
 */

export function getBengaliRegisterInstructions(
  register: BengaliWritingRegister = 'standard'
): string {

  const modes: Record<BengaliWritingRegister, string> = {

    standard: `
Use contemporary standard Bengali.
Maintain clear and natural conversational dialogue.
`,

    dhakaiya: `
Use authentic Dhakaiya colloquial Bengali.
Include regional expressions, slang and local conversational patterns.
Maintain consistent dialect throughout dialogue.
`,

    adult: `
Use mature Bengali vocabulary and adult-fiction terminology.
Preserve direct terminology, natural dialogue and contextual expressions.
`,

    mixed: `
Combine standard Bengali, Dhakaiya dialect, Banglish,
regional slang, profanity and adult vocabulary naturally.
Maintain consistent character-specific speech.
`,

    literary: `
Use expressive contemporary Bengali narration.
Maintain natural dialogue and emotional depth.
Avoid archaic vocabulary and artificial sentence structures.
`
  }

  return `
${BENGALI_CHOLITO_REGISTER_INSTRUCTIONS}

[ACTIVE REGISTER: ${register.toUpperCase()}]

${modes[register]}
`.trim()
}

/**
 * 12. Complete prompt builder
 */

export function buildBengaliStoryPrompt(options: {
  register?: BengaliWritingRegister
  character?: CharacterDialogueProfile
  additionalInstructions?: string
}): string {

  const register = options.register || 'standard'

  const characterInstructions = options.character
    ? `
[CHARACTER PROFILE]

Name: ${options.character.name}
Register: ${options.character.register}
Dialect: ${options.character.dialect}
Vocabulary intensity: ${options.character.vocabularyIntensity}
Preferred pronouns: ${options.character.preferredPronouns?.join(', ')}
Speaking style: ${options.character.speakingStyle}
`
    : ''

  return [
    getBengaliRegisterInstructions(register),
    characterInstructions,
    options.additionalInstructions || ''
  ].filter(Boolean).join('\n\n')
}


// Document learning, JSON persistence and corpus-import APIs.
export * from './corpusDatabase'
export * from './documentImport'
export * from './learning'
