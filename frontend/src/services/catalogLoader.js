// Only public book metadata belongs here. Account data and reading files are not cached.
export function createCatalogLoader(request, { now = Date.now, ttl = 60_000, capacity = 30 } = {}) {
  const entries = new Map()
  const entryFor = (key) => {
    if (!entries.has(key)) {
      if (entries.size >= capacity) {
        const idle = [...entries].find(([, value]) => !value.pending)
        entries.delete(idle ? idle[0] : entries.keys().next().value)
      }
      entries.set(key, { items: [], complete: false, savedAt: 0, listeners: new Set() })
    }
    return entries.get(key)
  }
  const snapshot = (key) => {
    const entry = entries.get(key)
    return entry ? { items: entry.items, complete: entry.complete } : null
  }
  async function load(key, pathForPage, { onProgress, progressive = false, singlePage = false } = {}) {
    const entry = entryFor(key)
    if (onProgress) entry.listeners.add(onProgress)
    const publish = () => {
      if (entries.get(key) !== entry) return
      for (const listener of entry.listeners) listener({ items: entry.items, complete: entry.complete })
    }
    try {
      if (onProgress && (entry.items.length || entry.complete)) onProgress(snapshot(key))
      if (entry.complete && now() - entry.savedAt < ttl) return entry.items
      if (!entry.pending) {
        entry.pending = (async () => {
          const retainComplete = entry.complete
          // A small preview makes first entry useful before the full collection arrives.
          if (progressive && !retainComplete && !entry.items.length) {
            const preview = await request(pathForPage(1, 8))
            entry.items = preview.items || []
            entry.complete = entry.items.length < 8
            publish()
            if (entry.complete) { entry.savedAt = now(); return entry.items }
          }
          const books = new Map()
          for (let page = 1; ; page++) {
            const payload = await request(pathForPage(page, 100))
            const batch = payload.items || []
            for (const book of batch) books.set(book.id, book)
            const complete = singlePage || batch.length < 100
            // Never replace an existing full collection with a partial refresh.
            if (!retainComplete || complete) {
              entry.items = [...books.values()]
              entry.complete = complete
              publish()
            }
            if (complete) break
          }
          entry.savedAt = now()
          return entry.items
        })().finally(() => { entry.pending = null })
      }
      return await entry.pending
    } finally {
      if (onProgress) entry.listeners.delete(onProgress)
    }
  }
  return { load, snapshot, clear: () => entries.clear() }
}
