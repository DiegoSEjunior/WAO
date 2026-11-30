import catalog from './catalog.json'
import { resolveProductImage } from './productImages.js'

export const currencyNote = 'IVA incluido'

function normalizeColor(color) {
  const refs = Array.isArray(color.images)
    ? color.images
    : color.image
      ? [color.image]
      : []
  const images = refs.map(resolveProductImage).filter(Boolean)
  return { ...color, images, image: images[0] ?? '' }
}

function normalizeProduct(product) {
  return {
    ...product,
    colors: (product.colors ?? []).map(normalizeColor),
    images: (product.images ?? []).map(resolveProductImage).filter(Boolean),
  }
}

export const products = (catalog.products ?? []).map(normalizeProduct)

export const featuredProducts = products.filter((product) => product.featured)

export function getProductsBySeason(slug) {
  return products.filter((product) => product.seasonSlug === slug)
}

export function getProductBySlug(slug) {
  return products.find((product) => product.slug === slug)
}
