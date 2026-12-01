import { ConfigService } from '@nestjs/config';
import { BookSummaryService } from '../src/catalog/book-summary.service';
import { BookSummaryExtractor } from '../src/catalog/book-summary-extractor';
import { CatalogService } from '../src/catalog/catalog.service';
import { ResourceContentService } from '../src/catalog/resource-content.service';

describe('BookSummaryService content provenance', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('marks a librarian-edited synopsis without changing the AI-generated full summary source', async () => {
    const updatedAt = '2026-12-01T10:00:00.000Z';
    const existing = {
      id: 'summary-id',
      book_id: 42,
      resource_id: 'a'.repeat(64),
      book_title: 'Catalog Book',
      source_language: 'en',
      summary: 'AI full summary.',
      synopsis: null,
      summary_source: 'ai',
      synopsis_source: 'unknown',
      status: 'pending_review',
      generated_at: updatedAt,
      reviewed_at: null,
      updated_at: updatedAt,
    };
    const saved: Record<string, unknown>[] = [];
    global.fetch = jest.fn(async (_input, init) => {
      if (init?.method === 'PATCH') {
        saved.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        return {
          ok: true,
          text: async () => JSON.stringify([{
            ...existing,
            synopsis: 'Librarian-added synopsis.',
            synopsis_source: 'librarian',
            status: 'approved',
          }]),
        } as Response;
      }
      return { ok: true, text: async () => JSON.stringify([existing]) } as Response;
    }) as jest.Mock;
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

    await expect(service.reviewSummary('summary-id', 'librarian-id', {
      action: 'approve',
      synopsis: 'Librarian-added synopsis.',
      expectedUpdatedAt: updatedAt,
    })).resolves.toMatchObject({
      synopsis: 'Librarian-added synopsis.',
      synopsisSource: 'librarian',
      summary: 'AI full summary.',
      summarySource: 'ai',
    });

    expect(saved[0]).toMatchObject({
      synopsis: 'Librarian-added synopsis.',
      synopsis_source: 'librarian',
      status: 'approved',
    });
    expect(saved[0]).not.toHaveProperty('summary_source');
  });

  it('lets librarians correct both field attributions without changing content or review status', async () => {
    const updatedAt = '2026-12-01T10:00:00.000Z';
    const existing = {
      id: 'summary-id',
      book_id: 42,
      resource_id: 'a'.repeat(64),
      book_title: 'Catalog Book',
      source_language: 'en',
      summary: 'Full summary text.',
      synopsis: 'Synopsis text.',
      summary_source: 'ai',
      synopsis_source: 'unknown',
      status: 'approved',
      generated_at: updatedAt,
      reviewed_at: updatedAt,
      updated_at: updatedAt,
    };
    const saved: Record<string, unknown>[] = [];
    global.fetch = jest.fn(async (_input, init) => {
      if (init?.method === 'PATCH') {
        const patch = JSON.parse(String(init.body)) as Record<string, unknown>;
        saved.push(patch);
        return { ok: true, text: async () => JSON.stringify([{ ...existing, ...patch }]) } as Response;
      }
      return { ok: true, text: async () => JSON.stringify([existing]) } as Response;
    }) as jest.Mock;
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

    await expect(service.updateSummaryProvenance('summary-id', {
      summarySource: 'librarian',
      synopsisSource: 'ai',
      expectedUpdatedAt: updatedAt,
    })).resolves.toMatchObject({
      summary: 'Full summary text.',
      synopsis: 'Synopsis text.',
      summarySource: 'librarian',
      synopsisSource: 'ai',
      status: 'approved',
    });

    expect(saved[0]).toMatchObject({
      summary_source: 'librarian',
      synopsis_source: 'ai',
    });
    expect(saved[0]).not.toHaveProperty('summary');
    expect(saved[0]).not.toHaveProperty('synopsis');
  });

  it('does not assign attribution when the corresponding field is empty', async () => {
    const updatedAt = '2026-12-01T10:00:00.000Z';
    const existing = {
      id: 'summary-id',
      book_id: 42,
      resource_id: 'a'.repeat(64),
      book_title: 'Catalog Book',
      source_language: 'en',
      summary: 'Full summary text.',
      synopsis: null,
      summary_source: 'ai',
      synopsis_source: 'unknown',
      status: 'generated',
      generated_at: updatedAt,
      reviewed_at: null,
      updated_at: updatedAt,
    };
    global.fetch = jest.fn(async () => ({
      ok: true,
      text: async () => JSON.stringify([existing]),
    })) as jest.Mock;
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

    await expect(service.updateSummaryProvenance('summary-id', {
      synopsisSource: 'librarian',
      expectedUpdatedAt: updatedAt,
    })).rejects.toThrow('Cannot set attribution for an empty synopsis.');
  });
});
