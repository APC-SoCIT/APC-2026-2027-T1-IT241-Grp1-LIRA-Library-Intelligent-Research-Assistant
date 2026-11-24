import { ConfigService } from '@nestjs/config';
import { BookSummaryService } from '../src/catalog/book-summary.service';
import { BookSummaryExtractor } from '../src/catalog/book-summary-extractor';
import { CatalogService } from '../src/catalog/catalog.service';
import { ResourceContentService } from '../src/catalog/resource-content.service';

describe('BookSummaryService', () => {
  const originalFetch = global.fetch;
  const config = {
    get: (key: string) => ({
      'app.semantic.supabaseUrl': 'https://project.supabase.co',
      'app.semantic.supabaseServiceRoleKey': 'service-role-key',
    }[key]),
  } as unknown as ConfigService;
  const service = new BookSummaryService(
    config,
    {} as CatalogService,
    {} as ResourceContentService,
    {} as BookSummaryExtractor,
  );

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('filters review records by status and returns their catalog and resource identifiers', async () => {
    const row = {
      id: 'summary-uid',
      book_id: 42,
      resource_id: 'a'.repeat(64),
      source_hash: 'b'.repeat(64),
      book_title: 'Catalog Book',
      source_language: 'eng',
      summary: 'A generated summary.',
      brief_summary: 'A short summary.',
      status: 'approved',
      generation_token: 'generation-token',
      generated_by: 'user-id',
      generated_at: '2026-11-24T10:00:00.000Z',
      generation_started_at: '2026-11-24T10:00:00.000Z',
      reviewed_by: 'librarian-id',
      reviewed_at: '2026-11-24T11:00:00.000Z',
      reviewer_note: null,
      created_at: '2026-11-24T10:00:00.000Z',
      updated_at: '2026-11-24T11:00:00.000Z',
    };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify([row]),
    }) as jest.Mock;

    const summaries = await service.listSummaries('approved');

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('status=eq.approved'),
      expect.objectContaining({ headers: expect.objectContaining({ apikey: 'service-role-key' }) }),
    );
    expect(summaries[0]).toMatchObject({
      id: 'summary-uid',
      bookId: 42,
      resourceId: 'a'.repeat(64),
      status: 'approved',
    });
  });

  it('hides unapproved text from the student endpoint while keeping it in the librarian queue', async () => {
    const row = {
      id: 'summary-uid', book_id: 42, resource_id: 'a'.repeat(64), book_title: 'Catalog Book',
      source_language: 'eng', summary: 'Private full draft.', brief_summary: 'Private TL;DR.',
      status: 'pending_review', generated_at: '2026-11-24T10:00:00.000Z', reviewed_at: null,
      updated_at: '2026-11-24T10:00:00.000Z',
    };
    global.fetch = jest.fn().mockResolvedValue({ ok: true, text: async () => JSON.stringify([row]) }) as jest.Mock;
    const student = await service.getSummary(42, 'a'.repeat(64));
    const librarian = await service.listSummaries('pending_review');
    expect(student).toMatchObject({ status: 'pending_review', summary: null, briefSummary: null });
    expect(librarian[0]).toMatchObject({ summary: 'Private full draft.', briefSummary: 'Private TL;DR.' });
  });

  it('requires a TL;DR before approving a pending summary', async () => {
    const updatedAt = '2026-11-24T10:00:00.000Z';
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify([{ id: 'summary-uid', status: 'pending_review', summary: 'Full draft.', brief_summary: null, updated_at: updatedAt }]),
    }) as jest.Mock;
    await expect(service.reviewSummary('summary-uid', 'librarian-id', {
      action: 'approve', expectedUpdatedAt: updatedAt,
    })).rejects.toThrow('A TL;DR and full summary are required');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});
