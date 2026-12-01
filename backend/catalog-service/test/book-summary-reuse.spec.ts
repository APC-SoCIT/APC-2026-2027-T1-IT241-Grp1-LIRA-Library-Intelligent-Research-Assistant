import { ConfigService } from '@nestjs/config';
import { BookSummaryService } from '../src/catalog/book-summary.service';
import { BookSummaryExtractor } from '../src/catalog/book-summary-extractor';
import { CatalogService } from '../src/catalog/catalog.service';
import { ResourceContentService } from '../src/catalog/resource-content.service';

describe('Available summary reuse during content outages', () => {
  const originalFetch = global.fetch;
  const resourceId = 'a'.repeat(64);
  const row = { id: 'summary-id', book_id: 440, resource_id: resourceId, book_title: 'Pride and Prejudice',
    source_language: 'eng', summary: 'Approved full summary.', synopsis: 'Approved synopsis.', status: 'approved',
    generated_at: '2026-11-30T00:00:00Z', reviewed_at: '2026-11-30T01:00:00Z', updated_at: '2026-11-30T01:00:00Z' };
  const values: Record<string, unknown> = { 'app.semantic.supabaseUrl': 'https://project.supabase.co', 'app.semantic.supabaseServiceRoleKey': 'fixture-key' };
  const config = { get: (key: string) => values[key] } as unknown as ConfigService;
  let getBook: jest.Mock;
  let getResourceContent: jest.Mock;
  let service: BookSummaryService;
  beforeEach(() => {
    getBook = jest.fn().mockRejectedValue(Error('Koha unavailable'));
    getResourceContent = jest.fn().mockRejectedValue(Error('Reading sources unavailable'));
    service = new BookSummaryService(config, { getBook, getResourceContent } as unknown as CatalogService,
      {} as ResourceContentService, {} as BookSummaryExtractor);
  });
  afterEach(() => { global.fetch = originalFetch; });

  it.each(['approved', 'generated', 'pending_review', 'failed'])('returns complete %s text without contacting Koha, mirrors, the AI provider, or the generation claim', async status => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, text: async () => JSON.stringify([{ ...row, status }]) }) as jest.Mock;
    await expect(service.generateSummary(440, resourceId, 'student-id')).resolves.toMatchObject({
      status, summary: row.summary, synopsis: row.synopsis, resourceId,
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(getBook).not.toHaveBeenCalled();
    expect(getResourceContent).not.toHaveBeenCalled();
  });

  it('does not treat rejected text as reusable', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, text: async () => JSON.stringify([{ ...row, status: 'rejected' }]) }) as jest.Mock;
    await expect(service.generateSummary(440, resourceId, 'student-id')).rejects.toThrow('Koha unavailable');
    expect(getBook).toHaveBeenCalledWith(440);
  });

  it('still requires source bytes for explicit librarian regeneration', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, text: async () => JSON.stringify([{ ...row, status: 'pending_review' }]) }) as jest.Mock;
    getBook.mockResolvedValue({ id: 440, resources: [{ id: resourceId, format: 'html', contentUrl: '/content' }] });
    await expect(service.regenerateSummary(row.id, 'librarian-id', { expectedUpdatedAt: row.updated_at }))
      .rejects.toThrow('Reading sources unavailable');
    expect(getResourceContent).toHaveBeenCalledWith(440, resourceId);
  });
});
