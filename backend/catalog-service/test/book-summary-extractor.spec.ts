import * as AdmZip from 'adm-zip';
import { BookSummaryExtractor } from '../src/catalog/book-summary-extractor';

describe('BookSummaryExtractor', () => {
  const extractor = new BookSummaryExtractor();

  it('normalizes text resources before returning them', async () => {
    await expect(extractor.extract(Buffer.from('  One\r\n\r\n\r\n two  '), 'text', 'en'))
      .resolves.toBe('One\n\ntwo');
  });

  it('extracts EPUB chapters in spine order', async () => {
    const epub = new AdmZip();
    epub.addFile('META-INF/container.xml', Buffer.from(
      '<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>',
    ));
    epub.addFile('OEBPS/content.opf', Buffer.from(
      '<package><manifest><item id="chapter" href="chapter.xhtml"/></manifest><spine><itemref idref="chapter"/></spine></package>',
    ));
    epub.addFile('OEBPS/chapter.xhtml', Buffer.from(
      '<html><body><h1>Chapter One</h1><p>Readable chapter text.</p></body></html>',
    ));

    await expect(extractor.extract(epub.toBuffer(), 'epub', 'en'))
      .resolves.toBe('Chapter One\nReadable chapter text.');
  });

  it('returns EPUB spine entries as separate chapters', async () => {
    const epub = new AdmZip();
    epub.addFile('META-INF/container.xml', Buffer.from(
      '<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>',
    ));
    epub.addFile('OEBPS/content.opf', Buffer.from(
      '<package><manifest><item id="one" href="one.xhtml"/><item id="two" href="two.xhtml"/></manifest><spine><itemref idref="one"/><itemref idref="two"/></spine></package>',
    ));
    epub.addFile('OEBPS/one.xhtml', Buffer.from('<html><body><p>First chapter.</p></body></html>'));
    epub.addFile('OEBPS/two.xhtml', Buffer.from('<html><body><p>Second chapter.</p></body></html>'));

    await expect(extractor.extractChapters(epub.toBuffer(), 'epub', 'en'))
      .resolves.toEqual(['First chapter.', 'Second chapter.']);
  });

  it('splits plain text at chapter headings', async () => {
    await expect(extractor.extractChapters(
      Buffer.from('Preface text.\nChapter 1: Beginning\nFirst chapter.\nChapter 2: End\nSecond chapter.'),
      'text',
      'en',
    )).resolves.toEqual([
      'Preface text.',
      'Chapter 1: Beginning\nFirst chapter.',
      'Chapter 2: End\nSecond chapter.',
    ]);
  });

  it('accepts extracted text larger than the former automatic limit', async () => {
    await expect(extractor.extract(Buffer.from('x'.repeat(600_001)), 'text', 'en'))
      .resolves.toHaveLength(600_001);
  });
});
