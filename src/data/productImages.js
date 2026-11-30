const imageModules = {
  ...import.meta.glob('../assets/images/*.{svg,jpg,jpeg,png,webp,avif}', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
  ...import.meta.glob('../assets/products/**/*.{svg,jpg,jpeg,png,webp,avif}', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
}

const imagesByRef = new Map(
  Object.entries(imageModules).map(([path, url]) => [
    path.replace(/^\.\.\/assets\//, '').replace(/\\/g, '/'),
    url,
  ]),
)

/** Resolves a catalog image reference (relative to src/assets) to a Vite URL. */
export function resolveProductImage(ref) {
  if (!ref) return ''
  if (/^(https?:|data:|\/)/.test(ref)) return ref

  const normalized = String(ref).replace(/\\/g, '/').replace(/^\.?\//, '')
  const url = imagesByRef.get(normalized)
  if (url) return url

  if (import.meta.env.DEV) console.warn(`[WAO] Imagen no encontrada en el catálogo: ${ref}`)
  return ''
}

export const productImageRefs = [...imagesByRef.keys()].sort()
