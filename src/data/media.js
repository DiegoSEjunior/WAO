import heroDefault from '../assets/images/hero-editorial.svg'
import storyDefault from '../assets/images/story-edit.svg'
import genesisCover from '../assets/images/genesis-cover.svg'
import cover02 from '../assets/images/cover-02.svg'
import cover03 from '../assets/images/cover-03.svg'
import media from './media.json'

const mediaModules = import.meta.glob('../assets/media/**/*.{svg,jpg,jpeg,png,webp,avif}', {
  eager: true,
  query: '?url',
  import: 'default',
})

const mediaByRef = new Map(
  Object.entries(mediaModules).map(([path, url]) => [
    path.replace(/^\.\.\/assets\//, '').replace(/\\/g, '/'),
    url,
  ]),
)

/** Slot key -> illustration shipped with the site. Used while no photo is set. */
export const DEFAULT_MEDIA = {
  hero: heroDefault,
  story: storyDefault,
  'temporada-01': genesisCover,
  'temporada-02': cover02,
  'temporada-03': cover03,
}

/** Reads the ref stored in media.json for a slot key (empty string means "use default"). */
export function getMediaRef(key) {
  if (key === 'hero' || key === 'story') return media[key] ?? ''
  return media.seasons?.[key] ?? ''
}

/**
 * Resolves a media slot to a Vite URL, falling back to the bundled illustration.
 * @param {'hero'|'story'|'temporada-01'|'temporada-02'|'temporada-03'} key
 */
export function resolveMedia(key) {
  const ref = String(getMediaRef(key) ?? '').replace(/^\.?\//, '')
  if (ref) {
    const url = mediaByRef.get(ref)
    if (url) return url
    if (import.meta.env.DEV) console.warn(`[WAO] Imagen de inicio no encontrada: ${ref}`)
  }
  return DEFAULT_MEDIA[key] ?? ''
}

/** True when the slot still uses the bundled illustration instead of an uploaded photo. */
export function isDefaultMedia(key) {
  return !getMediaRef(key)
}
