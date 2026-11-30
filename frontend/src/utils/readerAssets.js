const mirrorOrigins = ['https://mirrors.xmission.com', 'https://mirror.eu.ossplanet.net']

export function readerImageSources(value) {
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return []
    const sources = [url.href]
    if (mirrorOrigins.includes(url.origin) && url.pathname.startsWith('/gutenberg/')) {
      for (const origin of mirrorOrigins) sources.push(`${origin}${url.pathname}${url.search}${url.hash}`)
    }
    return [...new Set(sources)]
  } catch { return [] }
}
