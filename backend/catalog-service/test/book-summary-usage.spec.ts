import { ConfigService } from '@nestjs/config';
import { Readable } from 'node:stream';
import { BookSummaryService } from '../src/catalog/book-summary.service';
import { BookSummaryExtractor } from '../src/catalog/book-summary-extractor';
import { CatalogService } from '../src/catalog/catalog.service';
import { ResourceContentService } from '../src/catalog/resource-content.service';

describe('BookSummaryService usage costs', () => {
  const originalFetch = global.fetch;
  const resourceId = 'a'.repeat(64);

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('charges two daily uses for more than 600,000 extracted characters and summarizes sections separately', async () => {
    const chapters = [
      `Chapter 1\n${'a'.repeat(300_000)}`,
      `Chapter 2\n${'b'.repeat(300_001)}`,
    ];
    const extractor = { extractChapters: jest.fn().mockResolvedValue(chapters) };
    const catalog = {
      getBook: jest.fn().mockResolvedValue({
        id: 42,
        title: 'Large book',
        language: 'en',
        resources: [{ id: resourceId, format: 'text', contentUrl: 'https://example.test/book.txt' }],
      }),
      getResourceContent: jest.fn().mockResolvedValue({
        stream: Readable.from([Buffer.from('book')]),
        cancel: jest.fn(),
      }),
    };
    const configValues: Record<string, unknown> = {
      'app.semantic.supabaseUrl': 'https://project.supabase.co',
      'app.semantic.supabaseServiceRoleKey': 'service-role-key',
    };
    const config = {
      get: (key: string) => configValues[key],
      getOrThrow: () => ({ openRouterApiKey: 'test-key', model: 'test-model' }),
    } as unknown as ConfigService;
    const service = new BookSummaryService(
      config,
      catalog as unknown as CatalogService,
      { maxBytes: 64_000_000 } as ResourceContentService,
      extractor as unknown as BookSummaryExtractor,
    );
    const claimedBody: Record<string, unknown>[] = [];
    const providerSources: string[] = [];
    const summaryRow = {
      id: 'summary-id',
      book_id: 42,
      resource_id: resourceId,
      source_hash: 'b'.repeat(64),
      book_title: 'Large book',
      source_language: 'en',
      summary: null,
      synopsis: null,
      summary_source: 'unknown',
      synopsis_source: 'unknown',
      status: 'generated',
      generation_token: 'generation-token',
      generated_by: 'student-id',
      generated_at: '2026-12-01T00:00:00.000Z',
      generation_started_at: '2026-12-01T00:00:00.000Z',
      reviewed_by: null,
      reviewed_at: null,
      reviewer_note: null,
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-01T00:00:00.000Z',
    };
    global.fetch = jest.fn(async (input, init) => {
      const url = String(input);
      if (url.includes('openrouter.ai')) {
        const request = JSON.parse(String(init?.body)) as {
          max_tokens: number;
          messages: Array<{ content: string | Array<{ text: string }> }>;
        };
        providerSources.push(JSON.stringify(request.messages));
        return {
          ok: true,
          json: async () => ({
            choices: [{ message: { content: request.max_tokens === 1400
              ? JSON.stringify({ synopsis: 'A synopsis.', summary: 'A complete summary.' })
              : 'Chapter summary.' } }],
          }),
        } as Response;
      }
      if (url.includes('/rpc/claim_book_summary_generation')) {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        claimedBody.push(body);
        return {
          ok: true,
          text: async () => JSON.stringify([{
            ...summaryRow,
            status: 'generating',
            generation_token: body.p_generation_token,
          }]),
        } as Response;
      }
      if (init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        return {
          ok: true,
          text: async () => JSON.stringify([{ ...summaryRow, ...body, status: 'generated' }]),
        } as Response;
      }
      return { ok: true, text: async () => '[]' } as Response;
    }) as jest.Mock;

    await expect(service.generateSummary(42, resourceId, 'student-id'))
      .resolves.toMatchObject({ status: 'generated', summary: 'A complete summary.' });

    expect(claimedBody[0]).toMatchObject({ p_daily_limit: 3, p_usage_cost: 2 });
    expect(providerSources.some((source) => source.includes('Chapter 1'))).toBe(true);
    expect(providerSources.some((source) => source.includes('Chapter 2'))).toBe(true);
    expect(providerSources.length).toBeGreaterThan(2);
  });
});
