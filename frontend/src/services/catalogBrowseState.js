// Kept only for this tab's lifetime and scoped to the signed-in user.
const views = new Map()
export function getCatalogBrowseState(key) { return views.get(key) }
export function saveCatalogBrowseState(key, value) {
  if (!views.has(key) && views.size >= 10) views.delete(views.keys().next().value)
  views.set(key, value)
}
export function clearCatalogBrowseState() { views.clear() }
