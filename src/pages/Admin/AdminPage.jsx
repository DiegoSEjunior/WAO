import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { seasons } from '../../data/seasons.js'
import './Admin.css'

const API = '/__admin'
const IMAGE_BASE = `${import.meta.env.BASE_URL}src/assets/`
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function slugify(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function imageUrl(ref) {
  return IMAGE_BASE + ref.split('/').map(encodeURIComponent).join('/')
}

async function request(path, options) {
  const response = await fetch(`${API}${path}`, options)
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `Error ${response.status}`)
  return data
}

const DEFAULT_COLORS = [
  { name: 'Negro', hex: '#17171a' },
  { name: 'Blanco', hex: '#f2f1ed' },
  { name: 'Arena', hex: '#f5e79f' },
  { name: 'Verde', hex: '#1d9163' },
]

function colorImages(color) {
  if (Array.isArray(color.images)) return color.images
  return color.image ? [color.image] : []
}

function blankProduct() {
  return {
    id: `p-${Date.now().toString(36)}`,
    slug: '',
    name: '',
    price: 0,
    category: 'Hoodie',
    seasonSlug: seasons.find((season) => season.featured)?.slug ?? seasons[0]?.slug ?? '',
    badge: '',
    featured: false,
    colors: DEFAULT_COLORS.map((color) => ({ ...color, images: [] })),
    sizes: ['S', 'M', 'L', 'XL'],
    stock: 0,
    images: [],
    description: '',
    details: [],
    care: '',
  }
}

function validateDraft(draft) {
  if (!draft.name.trim()) return 'El producto necesita un nombre.'
  if (!SLUG_PATTERN.test(draft.slug)) return 'El slug debe usar minúsculas, números y guiones.'
  if (!Number.isFinite(Number(draft.price)) || Number(draft.price) <= 0) return 'Ingresa un precio válido.'
  if (!draft.colors.length || draft.colors.some((color) => !color.name.trim())) {
    return 'Cada color necesita un nombre.'
  }
  if (draft.colors.some((color) => colorImages(color).length === 0)) {
    return 'Cada color necesita al menos una imagen.'
  }
  if (draft.colors.some((color) => colorImages(color).length > 4)) {
    return 'Cada color permite máximo 4 fotos.'
  }
  return ''
}

export default function AdminPage() {
  const [catalog, setCatalog] = useState(null)
  const [draft, setDraft] = useState(null)
  const [activeSlug, setActiveSlug] = useState('')
  const [isNew, setIsNew] = useState(false)
  const [images, setImages] = useState([])
  const [filter, setFilter] = useState('')
  const [targetColor, setTargetColor] = useState(0)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [uploadingColor, setUploadingColor] = useState(-1)

  const load = useCallback(async () => {
    setSaving(true)
    setError('')
    try {
      const [catalogData, imageData] = await Promise.all([
        request('/catalog'),
        request('/images'),
      ])
      setCatalog(catalogData)
      setImages(imageData.images ?? [])
      const first = catalogData.products[0]
      setActiveSlug(first?.slug ?? '')
      setDraft(first ? JSON.parse(JSON.stringify(first)) : blankProduct())
      setIsNew(!first)
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setSaving(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  function update(field, value) {
    setDraft((current) => ({ ...current, [field]: value }))
  }

  function updateName(value) {
    setDraft((current) => ({
      ...current,
      name: value,
      slug: isNew && (!current.slug || current.slug === slugify(current.name)) ? slugify(value) : current.slug,
    }))
  }

  function selectProduct(product) {
    setDraft(JSON.parse(JSON.stringify(product)))
    setActiveSlug(product.slug)
    setIsNew(false)
    setError('')
    setStatus('')
  }

  function startNew() {
    setDraft(blankProduct())
    setActiveSlug('')
    setIsNew(true)
    setError('')
    setStatus('')
  }

  function updateColor(index, patch) {
    setDraft((current) => ({
      ...current,
      colors: current.colors.map((color, position) => (position === index ? { ...color, ...patch } : color)),
    }))
  }

  function addColor() {
    setDraft((current) => ({
      ...current,
      colors: [...current.colors, { name: '', hex: '#cccccc', images: [] }],
    }))
  }

  function removeColor(index) {
    setDraft((current) => ({
      ...current,
      colors: current.colors.filter((_, position) => position !== index),
    }))
    setTargetColor(0)
  }

  function setColorImages(colorIndex, refs) {
    setDraft((current) => ({
      ...current,
      colors: current.colors.map((color, position) =>
        position === colorIndex
          ? { ...color, images: refs, image: refs[0] ?? '' }
          : color,
      ),
    }))
  }

  function setColorImage(colorIndex, slotIndex, ref) {
    setDraft((current) => ({
      ...current,
      colors: current.colors.map((color, position) => {
        if (position !== colorIndex) return color
        const next = colorImages(color)
        while (next.length < slotIndex) next.push('')
        if (ref) next[slotIndex] = ref
        else next.splice(slotIndex, 1)
        const cleaned = next.filter(Boolean)
        return { ...color, images: cleaned, image: cleaned[0] ?? '' }
      }),
    }))
  }

  function moveColorImage(colorIndex, slotIndex, offset) {
    setDraft((current) => ({
      ...current,
      colors: current.colors.map((color, position) => {
        if (position !== colorIndex) return color
        const next = [...colorImages(color)]
        const target = slotIndex + offset
        if (target < 0 || target >= next.length) return color
        ;[next[slotIndex], next[target]] = [next[target], next[slotIndex]]
        return { ...color, images: next, image: next[0] ?? '' }
      }),
    }))
  }

  function toggleColorImage(ref) {
    setDraft((current) => ({
      ...current,
      colors: current.colors.map((color, position) => {
        if (position !== targetColor) return color
        const next = colorImages(color)
        if (next.includes(ref)) {
          const filtered = next.filter((item) => item !== ref)
          return { ...color, images: filtered, image: filtered[0] ?? '' }
        }
        if (next.length >= 4) return color
        const added = [...next, ref]
        return { ...color, images: added, image: added[0] }
      }),
    }))
  }

  async function handleUpload(event, colorIndex) {
    const files = [...(event.target.files ?? [])]
    event.target.value = ''
    if (!files.length) return
    if (!SLUG_PATTERN.test(draft.slug)) {
      setError('Define un slug válido antes de subir fotos.')
      return
    }
    const color = draft.colors[colorIndex]
    const colorSlug = slugify(color?.name ?? '')
    if (!SLUG_PATTERN.test(colorSlug)) {
      setError('El color necesita un nombre válido antes de subir fotos.')
      return
    }
    if (colorImages(color).length + files.length > 4) {
      setError('Cada color permite máximo 4 fotos.')
      return
    }
    setUploadingColor(colorIndex)
    setError('')
    try {
      const refs = []
      for (const file of files) {
        const data = await request('/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'x-product-slug': draft.slug,
            'x-color-slug': colorSlug,
            'x-file-name': file.name,
          },
          body: await file.arrayBuffer(),
        })
        refs.push(data.ref)
      }
      setDraft((current) => ({
        ...current,
        colors: current.colors.map((item, position) => {
          if (position !== colorIndex) return item
          const next = [...new Set([...colorImages(item), ...refs])]
          return { ...item, images: next, image: next[0] ?? '' }
        }),
      }))
      const imageData = await request('/images')
      setImages(imageData.images ?? [])
      setStatus(`${refs.length} foto(s) subidas al color ${color.name}. Guarda el catálogo para publicarlas.`)
    } catch (uploadError) {
      setError(uploadError.message)
    } finally {
      setUploadingColor(-1)
    }
  }

  async function deleteImage(ref) {
    if (!window.confirm(`¿Borrar ${ref} del repositorio? No se puede deshacer.`)) return
    try {
      await request(`/image?ref=${encodeURIComponent(ref)}`, { method: 'DELETE' })
      setImages((current) => current.filter((item) => item !== ref))
      setDraft((current) => ({
        ...current,
        images: current.images.filter((item) => item !== ref),
        colors: current.colors.map((color) => {
          const refs = colorImages(color).filter((item) => item !== ref)
          return { ...color, images: refs, image: refs[0] ?? '' }
        }),
      }))
      setStatus('Imagen borrada. Guarda el catálogo para aplicar el cambio.')
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  async function save() {
    const problem = validateDraft(draft)
    if (problem) {
      setError(problem)
      return
    }
    setSaving(true)
    setError('')
    try {
      const updatedProducts = [...catalog.products]
      const index = updatedProducts.findIndex((product) => product.slug === draft.slug)
      if (index >= 0) updatedProducts[index] = draft
      else updatedProducts.push(draft)
      const nextCatalog = { ...catalog, products: updatedProducts }
      await request('/catalog', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextCatalog),
      })
      setCatalog(nextCatalog)
      setActiveSlug(draft.slug)
      setIsNew(false)
      setStatus('Guardado en src/data/catalog.json. Haz push a main para publicarlo.')
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  async function deleteProduct() {
    if (isNew) {
      startNew()
      return
    }
    if (!window.confirm(`¿Eliminar "${draft.name}" del catálogo? Las fotos se conservan.`)) return
    try {
      const nextCatalog = {
        ...catalog,
        products: catalog.products.filter((product) => product.slug !== activeSlug),
      }
      await request('/catalog', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextCatalog),
      })
      setCatalog(nextCatalog)
      startNew()
      setStatus('Producto eliminado del catálogo. Las imágenes siguen en el repositorio.')
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  const visibleImages = images.filter((ref) => ref.toLowerCase().includes(filter.toLowerCase()))

  return (
    <section className="admin-page">
      <div className="container admin-container">
        <header className="admin-header">
          <div>
            <p className="eyebrow">Herramienta interna · solo en desarrollo</p>
            <h1 className="admin-title">Administrar catálogo</h1>
            <p className="admin-intro">
              Edita productos, sube fotos y guarda. Todo se escribe en el repositorio; la tienda pública no se modifica visualmente.
            </p>
          </div>
          <div className="admin-header-actions">
            <Link to="/" className="btn btn-ghost">Ver tienda</Link>
            <button type="button" className="btn btn-primary" onClick={save} disabled={!draft || saving}>
              {saving ? 'Guardando…' : 'Guardar catálogo'}
            </button>
          </div>
        </header>

        {status && <p className="admin-status" role="status">{status}</p>}
        {error && <p className="admin-error" role="alert">{error}</p>}

        {!draft ? (
          <p className="admin-loading">Cargando catálogo…</p>
        ) : (
          <div className="admin-layout">
            <aside className="admin-sidebar">
              <div className="admin-sidebar-head">
                <h2>Productos</h2>
                <button type="button" className="admin-mini-btn" onClick={startNew}>+ Nuevo</button>
              </div>
              <ul className="admin-product-list">
                {catalog?.products.map((product) => (
                  <li key={product.slug}>
                    <button
                      type="button"
                      className={`admin-product-item ${!isNew && activeSlug === product.slug ? 'is-active' : ''}`}
                      onClick={() => selectProduct(product)}
                    >
                      <span>{product.name}</span>
                      <small>{product.slug}</small>
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className="admin-reload" onClick={load}>Recargar desde archivo</button>
            </aside>

            <div className="admin-main">
              <section className="admin-panel">
                <h2>Datos básicos</h2>
                <div className="admin-grid">
                  <label className="admin-field">
                    <span>Nombre</span>
                    <input className="field" value={draft.name} onChange={(event) => updateName(event.target.value)} />
                  </label>
                  <label className="admin-field">
                    <span>Slug</span>
                    <input
                      className="field"
                      value={draft.slug}
                      onChange={(event) => update('slug', slugify(event.target.value))}
                      disabled={!isNew}
                      title={isNew ? '' : 'El slug de un producto existente no se cambia'}
                    />
                  </label>
                  <label className="admin-field">
                    <span>Precio (COP)</span>
                    <input
                      className="field"
                      type="number"
                      min="0"
                      step="1000"
                      value={draft.price}
                      onChange={(event) => update('price', Number(event.target.value))}
                    />
                  </label>
                  <label className="admin-field">
                    <span>Stock</span>
                    <input
                      className="field"
                      type="number"
                      min="0"
                      value={draft.stock}
                      onChange={(event) => update('stock', Number(event.target.value))}
                    />
                  </label>
                  <label className="admin-field">
                    <span>Categoría</span>
                    <input
                      className="field"
                      value={draft.category}
                      onChange={(event) => update('category', event.target.value)}
                      placeholder="Hoodie, Tee, Jogger…"
                    />
                  </label>
                  <label className="admin-field">
                    <span>Temporada</span>
                    <select
                      className="field"
                      value={draft.seasonSlug}
                      onChange={(event) => update('seasonSlug', event.target.value)}
                    >
                      {seasons.map((season) => (
                        <option key={season.slug} value={season.slug}>
                          Temporada {season.number} · {season.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="admin-field">
                    <span>Etiqueta</span>
                    <input
                      className="field"
                      value={draft.badge ?? ''}
                      onChange={(event) => update('badge', event.target.value)}
                      placeholder="Nuevo, Edición limitada…"
                    />
                  </label>
                  <label className="admin-field">
                    <span>Tallas (separadas por coma)</span>
                    <input
                      className="field"
                      value={draft.sizes.join(', ')}
                      onChange={(event) => update('sizes', event.target.value.split(',').map((size) => size.trim()).filter(Boolean))}
                    />
                  </label>
                </div>
                <label className="admin-check">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.featured)}
                    onChange={(event) => update('featured', event.target.checked)}
                  />
                  Destacar en la página principal
                </label>
              </section>

              <section className="admin-panel">
                <div className="admin-panel-head">
                  <h2>Colores y fotos</h2>
                  <button type="button" className="admin-mini-btn" onClick={addColor}>+ Agregar color</button>
                </div>
                <p className="admin-help">
                  Cada color muestra hasta 4 fotos en este orden: frente, espalda, modelo y detalle. En la tienda, al elegir un color se muestran solo sus fotos.
                </p>
                <div className="admin-colors">
                  {draft.colors.map((color, index) => {
                    const refs = colorImages(color)
                    return (
                      <div className="admin-color" key={index}>
                        <div className="admin-color-top">
                          <label className="admin-field">
                            <span>Nombre</span>
                            <input
                              className="field"
                              value={color.name}
                              onChange={(event) => updateColor(index, { name: event.target.value })}
                            />
                          </label>
                          <label className="admin-field">
                            <span>Hex</span>
                            <input
                              className="field"
                              type="color"
                              value={/^#[0-9a-f]{6}$/i.test(color.hex) ? color.hex : '#cccccc'}
                              onChange={(event) => updateColor(index, { hex: event.target.value })}
                            />
                          </label>
                          <button
                            type="button"
                            className="admin-mini-btn admin-remove"
                            onClick={() => removeColor(index)}
                            disabled={draft.colors.length === 1}
                          >
                            Quitar
                          </button>
                        </div>
                        <div className="admin-color-photos">
                          <div className="admin-color-photos-head">
                            <strong>{refs.length}/4 fotos</strong>
                            <label className="admin-upload admin-upload-sm">
                              {uploadingColor === index ? 'Subiendo…' : '+ Subir fotos'}
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                onChange={(event) => handleUpload(event, index)}
                                disabled={uploadingColor === index}
                              />
                            </label>
                          </div>
                          <div className="admin-color-slots">
                            {[0, 1, 2, 3].map((slotIndex) => {
                              const ref = refs[slotIndex] ?? ''
                              return (
                                <div className="admin-color-slot" key={slotIndex}>
                                  <span className="admin-slot-label">{['Frente', 'Espalda', 'Modelo', 'Detalle'][slotIndex]}</span>
                                  {ref && <img src={imageUrl(ref)} alt="" loading="lazy" />}
                                  <select
                                    className="field"
                                    value={ref}
                                    onChange={(event) => setColorImage(index, slotIndex, event.target.value)}
                                    aria-label={`Foto ${slotIndex + 1} del color ${color.name}`}
                                  >
                                    <option value="">— Vacío —</option>
                                    {images.map((item) => <option key={item} value={item}>{item}</option>)}
                                  </select>
                                  <div className="admin-slot-actions">
                                    <button
                                      type="button"
                                      onClick={() => moveColorImage(index, slotIndex, -1)}
                                      disabled={slotIndex === 0 || !ref}
                                      aria-label="Mover foto antes"
                                    >
                                      ↑
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => moveColorImage(index, slotIndex, 1)}
                                      disabled={slotIndex === refs.length - 1 || !ref}
                                      aria-label="Mover foto después"
                                    >
                                      ↓
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setColorImage(index, slotIndex, '')}
                                      disabled={!ref}
                                      aria-label="Quitar foto"
                                    >
                                      ×
                                    </button>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>

              <section className="admin-panel">
                <div className="admin-panel-head">
                  <h2>Librería de imágenes</h2>
                  <label className="admin-target">
                    <span>Agregar al color</span>
                    <select
                      className="field"
                      value={targetColor}
                      onChange={(event) => setTargetColor(Number(event.target.value))}
                    >
                      {draft.colors.map((color, index) => (
                        <option key={index} value={index}>{color.name || `Color ${index + 1}`}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <p className="admin-help">
                  Haz clic en una imagen para agregarla al color seleccionado (máximo 4). Si ya está en ese color, se quita.
                </p>
                <label className="admin-field admin-search">
                  <span>Buscar en la librería</span>
                  <input className="field" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Nombre del archivo" />
                </label>
                <div className="admin-library">
                  {visibleImages.map((ref) => (
                    <div
                      className={`admin-library-item ${colorImages(draft.colors[targetColor] ?? {}).includes(ref) ? 'is-selected' : ''}`}
                      key={ref}
                    >
                      <button type="button" onClick={() => toggleColorImage(ref)} title="Agregar o quitar del color seleccionado">
                        <img src={imageUrl(ref)} alt="" loading="lazy" />
                        <span>{ref.split('/').pop()}</span>
                      </button>
                      {ref.startsWith('products/') && (
                        <button
                          type="button"
                          className="admin-library-delete"
                          onClick={() => deleteImage(ref)}
                          title="Borrar archivo del repositorio"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <section className="admin-panel">
                <h2>Textos</h2>
                <div className="admin-stack">
                  <label className="admin-field">
                    <span>Descripción</span>
                    <textarea
                      className="field"
                      rows="4"
                      value={draft.description ?? ''}
                      onChange={(event) => update('description', event.target.value)}
                    />
                  </label>
                  <label className="admin-field">
                    <span>Detalles (uno por línea)</span>
                    <textarea
                      className="field"
                      rows="5"
                      value={(draft.details ?? []).join('\n')}
                      onChange={(event) => update('details', event.target.value.split('\n').map((line) => line.trim()).filter(Boolean))}
                    />
                  </label>
                  <label className="admin-field">
                    <span>Cuidado</span>
                    <textarea
                      className="field"
                      rows="3"
                      value={draft.care ?? ''}
                      onChange={(event) => update('care', event.target.value)}
                    />
                  </label>
                </div>
              </section>

              <section className="admin-panel admin-danger">
                <div>
                  <h2>Eliminar producto</h2>
                  <p className="admin-help">Quita el producto del catálogo. Las imágenes no se borran.</p>
                </div>
                <button type="button" className="btn btn-ghost" onClick={deleteProduct}>
                  {isNew ? 'Descartar borrador' : 'Eliminar del catálogo'}
                </button>
              </section>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
