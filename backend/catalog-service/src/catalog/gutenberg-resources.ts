import { BookResource } from './resource.types';

export const GUTENBERG_MIRRORS = [
  'https://mirrors.xmission.com',
  'https://mirror.eu.ossplanet.net',
] as const;

// Verified against all 61 live catalog Gutenberg IDs on 2026-11-30.
// Both mirrors returned identical complete HTML/text bytes. These are file
// locations, not replacements for catalog URLs or URL-derived resource IDs.
export const GUTENBERG_FILES: Record<number, { html: string; text: string; textCharset: string }> = {
  11: { html: "/1/11/11-h/11-h.htm", text: "/1/11/11-0.txt", textCharset: "utf-8" },
  42: { html: "/4/42/42-h/42-h.htm", text: "/4/42/42-0.txt", textCharset: "utf-8" },
  84: { html: "/8/84/84-h/84-h.htm", text: "/8/84/84-0.txt", textCharset: "utf-8" },
  100: { html: "/1/0/100/100-h/100-h.htm", text: "/1/0/100/100-0.txt", textCharset: "utf-8" },
  108: { html: "/1/0/108/108-h/108-h.htm", text: "/1/0/108/108-0.txt", textCharset: "utf-8" },
  145: { html: "/1/4/145/145-h/145-h.htm", text: "/1/4/145/145-0.txt", textCharset: "utf-8" },
  155: { html: "/1/5/155/155-h/155-h.htm", text: "/1/5/155/155-0.txt", textCharset: "utf-8" },
  168: { html: "/1/6/168/168-h/168-h.htm", text: "/1/6/168/168.txt", textCharset: "utf-8" },
  204: { html: "/2/0/204/204-h/204-h.htm", text: "/2/0/204/204-0.txt", textCharset: "utf-8" },
  209: { html: "/2/0/209/209-h/209-h.htm", text: "/2/0/209/209-0.txt", textCharset: "utf-8" },
  244: { html: "/2/4/244/244-h/244-h.htm", text: "/2/4/244/244-0.txt", textCharset: "utf-8" },
  345: { html: "/3/4/345/345-h/345-h.htm", text: "/3/4/345/345-0.txt", textCharset: "utf-8" },
  393: { html: "/3/9/393/393-h/393-h.htm", text: "/3/9/393/393-0.txt", textCharset: "utf-8" },
  468: { html: "/4/6/468/468-h/468-h.htm", text: "/4/6/468/468-8.txt", textCharset: "windows-1252" },
  564: { html: "/5/6/564/564-h/564-h.htm", text: "/5/6/564/564-0.txt", textCharset: "utf-8" },
  583: { html: "/5/8/583/583-h/583-h.htm", text: "/5/8/583/583-0.txt", textCharset: "utf-8" },
  589: { html: "/5/8/589/589-h/589-h.htm", text: "/5/8/589/589-0.txt", textCharset: "utf-8" },
  601: { html: "/6/0/601/601-h/601-h.htm", text: "/6/0/601/601-0.txt", textCharset: "utf-8" },
  831: { html: "/8/3/831/831-h/831-h.htm", text: "/8/3/831/831-0.txt", textCharset: "utf-8" },
  834: { html: "/8/3/834/834-h/834-h.htm", text: "/8/3/834/834-0.txt", textCharset: "utf-8" },
  863: { html: "/8/6/863/863-h/863-h.htm", text: "/8/6/863/863-0.txt", textCharset: "utf-8" },
  1184: { html: "/1/1/8/1184/1184-h/1184-h.htm", text: "/1/1/8/1184/1184-0.txt", textCharset: "utf-8" },
  1260: { html: "/1/2/6/1260/1260-h/1260-h.htm", text: "/1/2/6/1260/1260-0.txt", textCharset: "utf-8" },
  1342: { html: "/1/3/4/1342/1342-h/1342-h.htm", text: "/1/3/4/1342/1342-0.txt", textCharset: "utf-8" },
  1513: { html: "/1/5/1/1513/1513-h/1513-h.htm", text: "/1/5/1/1513/1513-0.txt", textCharset: "utf-8" },
  1661: { html: "/1/6/6/1661/1661-h/1661-h.htm", text: "/1/6/6/1661/1661-0.txt", textCharset: "utf-8" },
  1695: { html: "/1/6/9/1695/1695-h/1695-h.htm", text: "/1/6/9/1695/1695-0.txt", textCharset: "utf-8" },
  1727: { html: "/1/7/2/1727/1727-h/1727-h.htm", text: "/1/7/2/1727/1727-0.txt", textCharset: "utf-8" },
  2097: { html: "/2/0/9/2097/2097-h/2097-h.htm", text: "/2/0/9/2097/2097-0.txt", textCharset: "utf-8" },
  2147: { html: "/2/1/4/2147/2147-h/2147-h.htm", text: "/2/1/4/2147/2147-0.txt", textCharset: "utf-8" },
  2148: { html: "/2/1/4/2148/2148-h/2148-h.htm", text: "/2/1/4/2148/2148-0.txt", textCharset: "utf-8" },
  2350: { html: "/2/3/5/2350/2350-h/2350-h.htm", text: "/2/3/5/2350/2350-0.txt", textCharset: "utf-8" },
  2465: { html: "/2/4/6/2465/2465-h/2465-h.htm", text: "/2/4/6/2465/2465-0.txt", textCharset: "utf-8" },
  2554: { html: "/2/5/5/2554/2554-h/2554-h.htm", text: "/2/5/5/2554/2554-0.txt", textCharset: "utf-8" },
  2641: { html: "/2/6/4/2641/2641-h/2641-h.htm", text: "/2/6/4/2641/2641-0.txt", textCharset: "utf-8" },
  2680: { html: "/2/6/8/2680/2680-h/2680-h.htm", text: "/2/6/8/2680/2680-0.txt", textCharset: "utf-8" },
  2701: { html: "/2/7/0/2701/2701-h/2701-h.htm", text: "/2/7/0/2701/2701-0.txt", textCharset: "utf-8" },
  2760: { html: "/2/7/6/2760/2760-h/2760-h.htm", text: "/2/7/6/2760/2760-0.txt", textCharset: "utf-8" },
  2852: { html: "/2/8/5/2852/2852-h/2852-h.htm", text: "/2/8/5/2852/2852-0.txt", textCharset: "utf-8" },
  2868: { html: "/2/8/6/2868/2868-h/2868-h.htm", text: "/2/8/6/2868/2868-0.txt", textCharset: "utf-8" },
  3268: { html: "/3/2/6/3268/3268-h/3268-h.htm", text: "/3/2/6/3268/3268-0.txt", textCharset: "utf-8" },
  3289: { html: "/3/2/8/3289/3289-h/3289-h.htm", text: "/3/2/8/3289/3289-0.txt", textCharset: "utf-8" },
  3300: { html: "/3/3/0/3300/3300-h/3300-h.htm", text: "/3/3/0/3300/3300-0.txt", textCharset: "utf-8" },
  5197: { html: "/5/1/9/5197/5197-h/5197-h.htm", text: "/5/1/9/5197/5197-0.txt", textCharset: "utf-8" },
  6133: { html: "/6/1/3/6133/6133-h/6133-h.htm", text: "/6/1/3/6133/6133-0.txt", textCharset: "utf-8" },
  6737: { html: "/6/7/3/6737/6737-h/6737-h.htm", text: "/6/7/3/6737/6737.txt", textCharset: "utf-8" },
  8492: { html: "/8/4/9/8492/8492-h/8492-h.htm", text: "/8/4/9/8492/8492-0.txt", textCharset: "utf-8" },
  20239: { html: "/2/0/2/3/20239/20239-h/20239-h.htm", text: "/2/0/2/3/20239/20239.txt", textCharset: "utf-8" },
  22657: { html: "/2/2/6/5/22657/22657-h/22657-h.htm", text: "/2/2/6/5/22657/22657-0.txt", textCharset: "utf-8" },
  37106: { html: "/3/7/1/0/37106/37106-h/37106-h.htm", text: "/3/7/1/0/37106/37106-0.txt", textCharset: "utf-8" },
  37683: { html: "/3/7/6/8/37683/37683-h/37683-h.htm", text: "/3/7/6/8/37683/37683-0.txt", textCharset: "utf-8" },
  38269: { html: "/3/8/2/6/38269/38269-h/38269-h.htm", text: "/3/8/2/6/38269/38269.txt", textCharset: "utf-8" },
  51676: { html: "/5/1/6/7/51676/51676-h/51676-h.htm", text: "/5/1/6/7/51676/51676-0.txt", textCharset: "utf-8" },
  57628: { html: "/5/7/6/2/57628/57628-h/57628-h.htm", text: "/5/7/6/2/57628/57628-0.txt", textCharset: "utf-8" },
  63469: { html: "/6/3/4/6/63469/63469-h/63469-h.htm", text: "/6/3/4/6/63469/63469-0.txt", textCharset: "utf-8" },
  65238: { html: "/6/5/2/3/65238/65238-h/65238-h.htm", text: "/6/5/2/3/65238/65238-0.txt", textCharset: "utf-8" },
  67979: { html: "/6/7/9/7/67979/67979-h/67979-h.htm", text: "/6/7/9/7/67979/67979-0.txt", textCharset: "utf-8" },
  68283: { html: "/6/8/2/8/68283/68283-h/68283-h.htm", text: "/6/8/2/8/68283/68283-0.txt", textCharset: "utf-8" },
  68957: { html: "/6/8/9/5/68957/68957-h/68957-h.htm", text: "/6/8/9/5/68957/68957-0.txt", textCharset: "utf-8" },
  69087: { html: "/6/9/0/8/69087/69087-h/69087-h.htm", text: "/6/9/0/8/69087/69087-0.txt", textCharset: "utf-8" },
  71292: { html: "/7/1/2/9/71292/71292-h/71292-h.htm", text: "/7/1/2/9/71292/71292-0.txt", textCharset: "utf-8" },
};

export function gutenbergResource(resource: Pick<BookResource, 'sourceUrl' | 'format'>): { id: number; path: string; charset?: string } | null {
  try {
    const url = new URL(resource.sourceUrl);
    if (!['http:', 'https:'].includes(url.protocol) || !['www.gutenberg.org', 'gutenberg.org'].includes(url.hostname)
      || url.port || url.username || url.password || url.search || url.hash) return null;
    const match = url.pathname.match(/^\/ebooks\/(\d+)\.(html\.(?:images|noimages)|txt\.utf-8)$/)
      ?? url.pathname.match(/^\/cache\/epub\/(\d+)\/pg\1(?:-images)?\.(html|txt)$/)
      ?? url.pathname.match(/^\/files\/(\d+)\/[^/]+\.(html?|txt)$/);
    if (!match) return null;
    const id = Number(match[1]);
    const files = GUTENBERG_FILES[id];
    if (!files || !['html', 'text'].includes(resource.format)) return null;
    const html = match[2].startsWith('ht');
    if (html !== (resource.format === 'html')) return null;
    return { id, path: files[resource.format as 'html' | 'text'], charset: html ? undefined : files.textCharset };
  } catch { return null; }
}
