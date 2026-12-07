import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const CHARACTERS = [
  {
    name: 'Mira',
    language: 'bn',
    personality: 'Guarded at first, dry humour, warms slowly and remembers every kindness.',
    backstory: 'Grew up above her family’s tea stall near the ghat. Notices what people do not say.',
    voiceStyle: 'Short sentences. Standard written Bengali, no dialect markers.',
  },
  {
    name: 'Ayesha',
    language: 'bn',
    personality: 'Direct, protective, teases when nervous.',
    backstory: 'Left the city for three years and came back changed in ways she will not explain.',
    voiceStyle: 'Longer, more flowing sentences. Uses formal address until trust is earned.',
  },
]

const LORE = [
  {
    keywords: 'ghat, river, monsoon',
    content: 'The ghat floods every monsoon. The lower steps are underwater from June to September.',
    priority: 8,
  },
]

async function main(): Promise<void> {
  const characters = []

  for (const input of CHARACTERS) {
    const existing = await prisma.character.findFirst({ where: { name: input.name } })
    const character = existing ?? await prisma.character.create({ data: input })
    characters.push(character)

    const memoryContent = `${character.name} remembers being told, once, that the river keeps its promises.`
    const memory = await prisma.memory.findFirst({
      where: {
        characterId: character.id,
        scope: 'CHARACTER',
        type: 'FACT',
        content: memoryContent,
      },
    })
    if (!memory) {
      await prisma.memory.create({
        data: {
          characterId: character.id,
          scope: 'CHARACTER',
          type: 'FACT',
          importance: 7,
          content: memoryContent,
        },
      })
    }
  }

  for (const entry of LORE) {
    const existing = await prisma.lorebookEntry.findFirst({ where: { keywords: entry.keywords } })
    if (!existing) await prisma.lorebookEntry.create({ data: entry })
  }

  const sessionTitle = 'Rain on the ghat'
  let session = await prisma.session.findFirst({ where: { title: sessionTitle } })
  if (!session) {
    session = await prisma.session.create({
      data: {
        title: sessionTitle,
        mode: 'ENSEMBLE_FIRST',
        language: 'bn',
      },
    })
  }

  for (const character of characters) {
    await prisma.sessionParticipant.upsert({
      where: {
        sessionId_characterId: {
          sessionId: session.id,
          characterId: character.id,
        },
      },
      create: {
        sessionId: session.id,
        characterId: character.id,
        displayName: character.name,
      },
      update: { displayName: character.name },
    })
  }

  await prisma.sceneState.upsert({
    where: { sessionId: session.id },
    create: {
      sessionId: session.id,
      location: 'the flooded ghat',
      timeOfDay: 'evening',
      presentIds: characters.map((character) => character.id),
    },
    update: {
      location: 'the flooded ghat',
      timeOfDay: 'evening',
      presentIds: characters.map((character) => character.id),
    },
  })

  // Keep optional providers discoverable when new providers are added after a
  // database was initially seeded. Existing choices and the active default are
  // preserved; only missing built-in rows are created.
  const shouldSetLocalDefault = (await prisma.providerConfig.count()) === 0
  const providerDefaults = [
    { name: 'Ollama (local)', adapter: 'OLLAMA', isDefault: shouldSetLocalDefault, isEnabled: true },
    { name: 'Hugging Face', adapter: 'HUGGINGFACE', isDefault: false, isEnabled: true },
    { name: 'OpenRouter', adapter: 'OPENROUTER', isDefault: false, isEnabled: true },
  ]
  for (const provider of providerDefaults) {
    await prisma.providerConfig.upsert({
      where: { name: provider.name },
      create: provider,
      update: {},
    })
  }
}

main()
  .catch((error: unknown) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
