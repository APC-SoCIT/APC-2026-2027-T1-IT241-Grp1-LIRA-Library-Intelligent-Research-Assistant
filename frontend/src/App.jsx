import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import HomePage from './pages/HomePage'
import CatalogAccessPage from './pages/CatalogAccessPage'
import BookmarksPage from './pages/BookmarksPage'
const ReaderPage = lazy(() => import('./pages/ReaderPage'))
const LibrarianCatalogPage = lazy(() => import('./pages/LibrarianCatalogPage'))
const LibrarianKnowledgePage = lazy(() => import('./pages/LibrarianKnowledgePage'))
const LibrarianBookSummariesPage = lazy(() => import('./pages/LibrarianBookSummariesPage'))
const LibrarianAssistantPage = lazy(() => import('./pages/LibrarianAssistantPage'))


function App() {
  return (
    <Router>
      <Suspense fallback={<div role="status" className="p-8 text-center text-slate-500">Loading page…</div>}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/catalog" element={<CatalogAccessPage />} />
        <Route path="/catalog/lists" element={<BookmarksPage />} />
        <Route path="/catalog/cart" element={<Navigate replace to="/catalog" />} />
        <Route path="/catalog/read/:bookId" element={<ReaderPage />} />
        <Route path="/catalog/librarian" element={<LibrarianCatalogPage />} />
        <Route path="/catalog/librarian/knowledge" element={<LibrarianKnowledgePage />} />
        <Route path="/catalog/librarian/summaries" element={<LibrarianBookSummariesPage />} />
        <Route path="/catalog/librarian/assistant" element={<LibrarianAssistantPage />} />
      </Routes>
      </Suspense>
    </Router>
  )
}

export default App
