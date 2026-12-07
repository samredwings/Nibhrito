export type PortraitFileInfo = Pick<File, 'type' | 'size'>

const MAX_SOURCE_BYTES = 8 * 1024 * 1024
const MAX_STORED_BYTES = 600 * 1024
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export function validatePortraitFile(file: PortraitFileInfo): string | null {
  if (!ALLOWED_TYPES.has(file.type)) return 'Choose a JPEG, PNG or WebP image.'
  if (file.size > MAX_SOURCE_BYTES) return 'Choose an image smaller than 8 MB.'
  return null
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('The browser could not prepare this portrait image.'))
    }, 'image/webp', quality)
  })
}

function blobDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('The browser could not read this portrait image.'))
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('The browser returned an unsupported portrait format.'))
    }
    reader.readAsDataURL(blob)
  })
}

/** Resize uploaded art before embedding it in the local VisualProfile record. */
export async function preparePortraitImage(file: File): Promise<string> {
  const validationError = validatePortraitFile(file)
  if (validationError) throw new Error(validationError)

  const objectUrl = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = objectUrl
    await image.decode()

    let dimension = 512
    let blob: Blob | null = null
    while (dimension >= 256) {
      const scale = Math.min(1, dimension / Math.max(image.naturalWidth, image.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      const context = canvas.getContext('2d')
      if (!context) throw new Error('The browser could not prepare this portrait image.')
      context.drawImage(image, 0, 0, canvas.width, canvas.height)

      for (const quality of [0.82, 0.68, 0.54]) {
        const candidate = await canvasBlob(canvas, quality)
        if (candidate.size <= MAX_STORED_BYTES) {
          blob = candidate
          break
        }
      }
      if (blob) break
      dimension = Math.floor(dimension * 0.75)
    }

    if (!blob) throw new Error('This image is too detailed to store. Choose a smaller portrait.')
    return blobDataUrl(blob)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
