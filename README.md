# WAO storefront

React + Vite storefront for WAO. The public site is static and deployed to GitHub Pages through `.github/workflows/deploy.yml` on every push to `main`.

## Commands

Requires Node 20.19+ or 22.12+ (Vite 7).

```bash
npm ci
npm run dev      # local development, including the catalog admin
npm run build    # production build in dist/
npm run preview  # preview the production build
```

The app is served under `/WAO/` (see `vite.config.js`).

## Managing products and photos

There is a local admin panel at **`/WAO/admin`**. It is only registered during development (`import.meta.env.DEV`) and talks to a small middleware in `scripts/adminApi.mjs`, which writes directly to the repository:

- `src/data/catalog.json` — product data.
- `src/assets/products/<slug>/<color>/` — photos uploaded for a specific product and color.

The panel is intentionally not available in production: GitHub Pages cannot write files. Changes become public when you push to `main` and the deploy workflow rebuilds the site. There is no authentication because the panel only exists on your machine while `npm run dev` is running.

In the panel you can:

1. Select an existing product or create a new one.
2. Edit name, slug, price, stock, category, season, badge, sizes and featured flag.
3. Edit each color (default: Negro, Blanco, Arena `#f5e79f`, Verde `#1d9163`) and its hex value.
4. Upload up to 4 photos per color; they are saved under `products/<slug>/<color>/` and shown in slot order: frente, espalda, modelo, detalle.
5. Reorder, remove or pick photos from the library for the color selected in "Agregar al color".
6. Edit description, details (one per line) and care instructions.
7. Click **Guardar catálogo**. The API validates the catalog before writing it.

The Genesis collection has three designs: **RUAH** (Espíritu Santo), **LUMEN** (Jesús mi luz) and **CREADOR** (large typography). Each design has the same four colors. On the product page, choosing a color shows only that color's photos, in the order saved in the catalog.

Delete actions ask for confirmation. Deleting a product removes it from `catalog.json` but keeps its image files.

## Managing homepage images

The panel also has an **Inicio de la tienda** section for the five images that used to be hard-coded:

| Slot | Where it appears |
| --- | --- |
| `hero` | Home hero block. |
| `story` | Home editorial block ("Nuestra historia"). |
| `temporada-01`, `temporada-02`, `temporada-03` | Season cards, featured collection and each `/coleccion/<season>` page. |

Selections are written to `src/data/media.json`:

```json
{
  "hero": "media/hero/portada.jpg",
  "story": "",
  "seasons": {
    "temporada-01": "",
    "temporada-02": "",
    "temporada-03": ""
  }
}
```

An empty value means "use the illustration bundled in `src/assets/images/`". Uploaded files go to `src/assets/media/<slot>/`; the panel crops each photo to 4:5 and exports a 1200×1500 JPEG in the browser before uploading. **Usar SVG** clears the slot and restores the original illustration. `src/data/media.js` resolves these references with `import.meta.glob` and falls back to the default SVG when a file is missing.

## How images are resolved

`src/data/productImages.js` collects every image under `src/assets/images/` and `src/assets/products/` with `import.meta.glob`. Catalog entries reference images by their path relative to `src/assets/`:

```json
{
  "colors": [
    {
      "name": "Negro",
      "hex": "#17171a",
      "images": [
        "products/ruah/negro/frente.jpg",
        "products/ruah/negro/espalda.jpg",
        "products/ruah/negro/modelo.jpg",
        "products/ruah/negro/detalle.jpg"
      ]
    }
  ]
}
```

`src/data/products.js` resolves those references to Vite URLs and exports the same API as before (`products`, `featuredProducts`, `getProductsBySeason`, `getProductBySlug`). Dropping a new image into an existing product folder makes it appear in the admin library automatically; assigning it to a color still requires saving the catalog. The old single `image` field is accepted as a one-photo colors entry.

Supported formats: `.jpg`, `.jpeg`, `.png`, `.webp`, `.avif`, `.svg`. Upper size limits: 2 MB for the catalog JSON and 20 MB per uploaded image.

## Catalog fields

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Internal identifier. |
| `slug` | string | URL segment, lowercase letters/numbers/hyphens. Cannot be changed after creation. |
| `name`, `category`, `badge` | strings | `badge` can be empty. |
| `price`, `stock` | numbers | COP and available units. `stock: 0` renders as sold out. |
| `seasonSlug` | string | Must match a slug in `src/data/seasons.js`. |
| `featured` | boolean | Shows the product on the home page. |
| `colors` | array | At least one `{ name, hex, images }`; up to 4 ordered photos per color (`image` also accepted as a single photo). |
| `sizes` | array of strings | E.g. `["S", "M", "L", "XL"]`. |
| `images` | array of strings | Optional fallback gallery; image references relative to `src/assets/`. |
| `description`, `care` | strings | Product detail copy. |
| `details` | array of strings | Bullet list in the detail page. |

## Admin API (development only)

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/__admin/catalog` | Read `src/data/catalog.json`. |
| PUT | `/__admin/catalog` | Validate and write the catalog. |
| GET | `/__admin/images` | List available image references. |
| GET | `/__admin/media` | Read `src/data/media.json` (homepage slots). |
| PUT | `/__admin/media` | Validate and write the homepage image references. |
| POST | `/__admin/upload` | Save an image. Headers: `x-product-slug`, optional `x-color-slug`, `x-file-name`. Add `x-media-key` (`hero`, `story`, `temporada-0X`) to save under `media/<slot>/` instead. |
| DELETE | `/__admin/image?ref=...` | Delete an image under `products/` or `media/` only. |

Both `/__admin/...` and `/WAO/__admin/...` are accepted by the middleware.

## Checkout

**Finalizar compra por WhatsApp** opens `https://wa.me/<number>` with a prefilled order message. It lists every cart line as quantity, product, size, color and unit price, followed by the subtotal. The customer confirms the message in WhatsApp; the site never sends messages on its own because it has no backend.

The destination number is `brand.whatsapp.number` in `src/data/brand.js` (digits only, with country code). `brand.whatsapp.display` is the human-readable version for future UI use.

## Other notes

- Instagram is configured in `src/data/brand.js` (`socials` array): `@somosunowao`.
- The newsletter form is still a visual placeholder; it does not store emails.
- Theme preference and the cart are stored in the browser's `localStorage`.
