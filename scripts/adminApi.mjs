import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const CATALOG_FILE = join(ROOT, 'src', 'data', 'catalog.json')
const MEDIA_FILE = join(ROOT, 'src', 'data', 'media.json')
const ASSETS_DIR = join(ROOT, 'src', 'assets')
const MEDIA_DIR = join(ASSETS_DIR, 'media')
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.svg'])
const MAX_JSON_BYTES = 2 * 1024 * 1024
const MAX_IMAGE_BYTES = 20 * 1024 * 1024
const API_PREFIXES = ['/WAO/__admin', '/__admin']
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const MEDIA_KEYS = new Set(['hero', 'story', 'temporada-01', 'temporada-02', 'temporada-03'])
const EMPTY_MEDIA = { hero: '', story: '', seasons: { 'temporada-01': '', 'temporada-02': '', 'temporada-03': '' } }

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

function readBody(req, limit) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        rejectBody(new Error('El archivo o el catálogo supera el tamaño permitido.'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolveBody(Buffer.concat(chunks)))
    req.on('error', rejectBody)
  })
}

function safeRef(ref) {
  if (typeof ref !== 'string' || !ref.trim()) throw new Error('Referencia de imagen inválida.')
  const clean = ref.replace(/\\/g, '/').replace(/^\/+/, '')
  if (clean.split('/').some((part) => !part || part === '.' || part === '..')) {
    throw new Error('Ruta de imagen no permitida.')
  }
  if (!IMAGE_EXTENSIONS.has(extname(clean).toLowerCase())) {
    throw new Error('Formato de imagen no permitido.')
  }
  const target = resolve(ASSETS_DIR, clean)
  if (!target.startsWith(ASSETS_DIR + sep)) throw new Error('Ruta de imagen no permitida.')
  return { clean, target }
}

function validateCatalog(catalog) {
  if (!catalog || !Array.isArray(catalog.products)) {
    throw new Error('El catálogo debe contener un array "products".')
  }
  const slugs = new Set()
  catalog.products.forEach((product, index) => {
    if (!product || !SLUG_PATTERN.test(product.slug ?? '')) {
      throw new Error(`Producto ${index + 1}: el slug debe usar letras minúsculas, números y guiones.`)
    }
    if (slugs.has(product.slug)) throw new Error(`Slug repetido: ${product.slug}`)
    slugs.add(product.slug)
    if (typeof product.name !== 'string' || !product.name.trim()) {
      throw new Error(`Producto ${index + 1}: falta el nombre.`)
    }
    if (!Number.isFinite(Number(product.price)) || Number(product.price) < 0) {
      throw new Error(`Producto ${index + 1}: el precio no es válido.`)
    }
    if (!Array.isArray(product.colors) || product.colors.length === 0) {
      throw new Error(`Producto ${index + 1}: agrega al menos un color.`)
    }
    product.colors.forEach((color) => {
      if (typeof color.name !== 'string' || !color.name.trim()) {
        throw new Error(`Producto ${index + 1}: falta el nombre de un color.`)
      }
      const refs = Array.isArray(color.images)
        ? color.images
        : color.image
          ? [color.image]
          : []
      if (refs.length > 4) {
        throw new Error(`Producto ${index + 1}, color ${color.name}: máximo 4 fotos.`)
      }
      refs.forEach(safeRef)
    })
    if (!Array.isArray(product.sizes)) {
      throw new Error(`Producto ${index + 1}: "sizes" debe ser un array.`)
    }
    if (product.images !== undefined && !Array.isArray(product.images)) {
      throw new Error(`Producto ${index + 1}: "images" debe ser un array.`)
    }
    if (Array.isArray(product.images)) product.images.forEach(safeRef)
  })
}

function validateMedia(media) {
  if (!media || typeof media !== 'object' || Array.isArray(media)) {
    throw new Error('Las imágenes de inicio deben ser un objeto.')
  }
  const checkRef = (ref, label) => {
    if (ref === undefined || ref === null || ref === '') return
    const { clean } = safeRef(ref)
    if (!clean.startsWith('media/')) {
      throw new Error(`La imagen de ${label} debe estar dentro de src/assets/media.`)
    }
  }
  checkRef(media.hero, 'la portada')
  checkRef(media.story, 'la historia')
  if (media.seasons !== undefined) {
    if (!media.seasons || typeof media.seasons !== 'object' || Array.isArray(media.seasons)) {
      throw new Error('"seasons" debe ser un objeto con una imagen por temporada.')
    }
    Object.keys(media.seasons).forEach((slug) => {
      if (!MEDIA_KEYS.has(slug)) throw new Error(`Temporada desconocida: ${slug}`)
      checkRef(media.seasons[slug], `la temporada ${slug}`)
    })
  }
}

function emptyMedia() {
  return { hero: '', story: '', seasons: { ...EMPTY_MEDIA.seasons } }
}

function readMedia() {
  if (!existsSync(MEDIA_FILE)) return emptyMedia()
  try {
    return JSON.parse(readFileSync(MEDIA_FILE, 'utf8'))
  } catch {
    return emptyMedia()
  }
}

function listImages() {
  const refs = []
  function walk(directory) {
    readdirSync(directory, { withFileTypes: true }).forEach((entry) => {
      if (entry.name.startsWith('.')) return
      const fullPath = join(directory, entry.name)
      if (entry.isDirectory()) {
        walk(fullPath)
      } else if (IMAGE_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
        refs.push(fullPath.slice(ASSETS_DIR.length + 1).replace(/\\/g, '/'))
      }
    })
  }
  walk(ASSETS_DIR)
  return refs.sort()
}

async function uploadMedia(req, res, mediaKey) {
  if (!MEDIA_KEYS.has(mediaKey)) throw new Error('Sección de inicio no válida.')
  const rawName = String(req.headers['x-file-name'] ?? '')
  const fileName = rawName.split(/[/\\]/).pop().replace(/[^a-zA-Z0-9._-]/g, '-')
  if (!fileName || !IMAGE_EXTENSIONS.has(extname(fileName).toLowerCase())) {
    throw new Error('Nombre de archivo o formato no válido.')
  }
  const buffer = await readBody(req, MAX_IMAGE_BYTES)
  if (!buffer.length) throw new Error('El archivo está vacío.')
  const directory = join(MEDIA_DIR, mediaKey)
  mkdirSync(directory, { recursive: true })
  const target = join(directory, fileName)
  const replaced = existsSync(target)
  writeFileSync(target, buffer)
  return sendJson(res, 200, { ref: `media/${mediaKey}/${fileName}`, replaced })
}

export function adminApi() {
  return {
    name: 'wao-admin-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const prefix = API_PREFIXES.find((candidate) => req.url.startsWith(candidate))
        if (!prefix) return next()

        const separator = req.url.indexOf('?')
        const pathname = separator === -1 ? req.url : req.url.slice(0, separator)
        const route = pathname.slice(prefix.length)
        const query = new URLSearchParams(separator === -1 ? '' : req.url.slice(separator + 1))

        try {
          if (req.method === 'GET' && route === '/catalog') {
            return sendJson(res, 200, JSON.parse(readFileSync(CATALOG_FILE, 'utf8')))
          }

          if (req.method === 'PUT' && route === '/catalog') {
            const raw = (await readBody(req, MAX_JSON_BYTES)).toString('utf8')
            const catalog = JSON.parse(raw)
            validateCatalog(catalog)
            writeFileSync(CATALOG_FILE, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8')
            return sendJson(res, 200, { ok: true })
          }

          if (req.method === 'GET' && route === '/images') {
            return sendJson(res, 200, { images: listImages() })
          }

          if (req.method === 'GET' && route === '/media') {
            return sendJson(res, 200, readMedia())
          }

          if (req.method === 'PUT' && route === '/media') {
            const raw = (await readBody(req, MAX_JSON_BYTES)).toString('utf8')
            const media = JSON.parse(raw)
            validateMedia(media)
            writeFileSync(MEDIA_FILE, `${JSON.stringify(media, null, 2)}\n`, 'utf8')
            return sendJson(res, 200, { ok: true })
          }

          if (req.method === 'POST' && route === '/upload') {
            const mediaKey = String(req.headers['x-media-key'] ?? '')
            if (mediaKey) return await uploadMedia(req, res, mediaKey)

            const slug = String(req.headers['x-product-slug'] ?? '')
            const colorSlug = String(req.headers['x-color-slug'] ?? '')
            const rawName = String(req.headers['x-file-name'] ?? '')
            if (!SLUG_PATTERN.test(slug)) throw new Error('Slug de producto no válido.')
            if (colorSlug && !SLUG_PATTERN.test(colorSlug)) throw new Error('Slug de color no válido.')
            const fileName = rawName.split(/[/\\]/).pop().replace(/[^a-zA-Z0-9._-]/g, '-')
            if (!fileName || !IMAGE_EXTENSIONS.has(extname(fileName).toLowerCase())) {
              throw new Error('Nombre de archivo o formato no válido.')
            }
            const buffer = await readBody(req, MAX_IMAGE_BYTES)
            if (!buffer.length) throw new Error('El archivo está vacío.')
            const folder = colorSlug ? `${slug}/${colorSlug}` : slug
            const directory = join(ASSETS_DIR, 'products', folder)
            mkdirSync(directory, { recursive: true })
            const target = join(directory, fileName)
            const replaced = existsSync(target)
            writeFileSync(target, buffer)
            return sendJson(res, 200, { ref: `products/${folder}/${fileName}`, replaced })
          }

          if (req.method === 'DELETE' && route === '/image') {
            const { clean, target } = safeRef(query.get('ref'))
            if (!clean.startsWith('products/') && !clean.startsWith('media/')) {
              throw new Error('Solo se pueden borrar imágenes de products o media.')
            }
            if (!existsSync(target)) throw new Error('La imagen no existe.')
            unlinkSync(target)
            return sendJson(res, 200, { ok: true })
          }

          return sendJson(res, 404, { error: 'Ruta del panel no encontrada.' })
        } catch (error) {
          return sendJson(res, 400, { error: error.message })
        }
      })
    },
  }
}
