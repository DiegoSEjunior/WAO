import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout/Layout.jsx'
import HomePage from './pages/Home/Home.jsx'
import CollectionPage from './pages/Collection/Collection.jsx'
import SeasonPage from './pages/Collection/Season.jsx'
import ProductPage from './pages/Product/Product.jsx'
import NotFoundPage from './pages/NotFound/NotFound.jsx'

const AdminPage = lazy(() => import('./pages/Admin/AdminPage.jsx'))

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/coleccion" element={<CollectionPage />} />
        <Route path="/coleccion/:seasonSlug" element={<SeasonPage />} />
        <Route path="/producto/:productSlug" element={<ProductPage />} />
        {import.meta.env.DEV && (
          <Route path="/admin" element={<Suspense fallback={null}><AdminPage /></Suspense>} />
        )}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}