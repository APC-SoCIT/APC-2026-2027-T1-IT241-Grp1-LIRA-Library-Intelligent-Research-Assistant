import { readerImageSources } from './readerAssets.js'

export function paginateBlocks(blocks, heights, availableHeight) {
  const pages = []
  let page = [], height = 0
  for (let index = 0; index < blocks.length; index++) {
    const next = heights[index]
    if (page.length && height + next > availableHeight) {
      pages.push(page); page = []; height = 0
    }
    page.push(blocks[index]); height += next
    if (next >= availableHeight) { pages.push(page); page = []; height = 0 }
  }
  if (page.length) pages.push(page)
  return pages.length ? pages : [[]]
}

export async function measureBookBlocks(blocks, { width, height, fontSize, signal }) {
  const measurer = document.createElement('div')
  measurer.style.cssText = `position:fixed;top:-99999px;left:-99999px;width:${width}px;font-family:Georgia,'Times New Roman',serif;font-size:${fontSize}px;line-height:1.72;visibility:hidden;pointer-events:none;`
  measurer.setAttribute('aria-hidden', 'true')
  document.body.appendChild(measurer)
  const heights = []
  try {
    for (let start = 0; start < blocks.length; start += 64) {
      if (signal.aborted) return null
      const fragment = document.createDocumentFragment()
      for (const block of blocks.slice(start, start + 64)) {
        let el
        if (block.tag === 'img') {
          el = document.createElement('img')
          const sources = readerImageSources(block.src)
          let sourceIndex = 0
          el.src = sources[0] || ''
          el.onerror = () => { if (sourceIndex + 1 < sources.length) el.src = sources[++sourceIndex] }
          el.alt = block.alt || ''
          el.style.cssText = `max-width:100%;max-height:${Math.floor(height * 0.85)}px;object-fit:contain;display:block;margin:1rem auto;`
        } else {
          const heading = ['h1', 'h2', 'h3', 'h4'].includes(block.tag)
          el = document.createElement(heading ? block.tag : 'p')
          el.textContent = block.text
          el.style.cssText = heading ? 'margin:0 0 1rem;line-height:1.25;font-weight:700;' : 'margin:0 0 0.9rem;text-align:justify;hyphens:auto;'
          if (heading) el.style.fontSize = ({ h1: '1.5em', h2: '1.3em', h3: '1.15em' })[block.tag] || '1em'
        }
        fragment.appendChild(el)
      }
      // Write a whole batch, then read it: one layout rather than one per paragraph.
      measurer.replaceChildren(fragment)
      for (const el of measurer.children) heights.push(el.getBoundingClientRect().height)
      if (start + 64 < blocks.length) await new Promise((resolve) => setTimeout(resolve, 0))
    }
    return signal.aborted ? null : paginateBlocks(blocks, heights, height)
  } finally { measurer.remove() }
}
