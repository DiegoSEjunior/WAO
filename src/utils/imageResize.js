const TARGET_WIDTH = 1200
const TARGET_HEIGHT = 1500
const JPEG_QUALITY = 0.86

async function loadBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file)
    } catch {
      // Fall through to the <img> decoder for formats the bitmap API rejects.
    }
  }
  const url = URL.createObjectURL(file)
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('No se pudo leer la imagen.'))
      image.src = url
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Center-crops an image to 4:5 and exports a 1200x1500 JPEG.
 * Returns a File ready to upload, keeping the original name with a .jpg extension.
 */
export async function resizeToHomepageImage(file) {
  const bitmap = await loadBitmap(file)
  const width = bitmap.width ?? bitmap.naturalWidth
  const height = bitmap.height ?? bitmap.naturalHeight
  if (!width || !height) throw new Error('La imagen no tiene dimensiones válidas.')

  const scale = Math.max(TARGET_WIDTH / width, TARGET_HEIGHT / height)
  const drawWidth = Math.round(width * scale)
  const drawHeight = Math.round(height * scale)
  const offsetX = Math.round((TARGET_WIDTH - drawWidth) / 2)
  const offsetY = Math.round((TARGET_HEIGHT - drawHeight) / 2)

  const canvas = document.createElement('canvas')
  canvas.width = TARGET_WIDTH
  canvas.height = TARGET_HEIGHT
  const context = canvas.getContext('2d')
  if (!context) throw new Error('El navegador no permite procesar la imagen.')
  context.fillStyle = '#000'
  context.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT)
  context.drawImage(bitmap, offsetX, offsetY, drawWidth, drawHeight)
  if (typeof bitmap.close === 'function') bitmap.close()

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('No se pudo exportar la imagen.'))),
      'image/jpeg',
      JPEG_QUALITY,
    )
  })

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'imagen'
  return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' })
}
