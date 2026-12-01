import { ConfigService } from '@nestjs/config';
import { Readable } from 'node:stream';
import { BookSummaryService } from '../src/catalog/book-summary.service';
import { BookSummaryExtractor } from '../src/catalog/book-summary-extractor';
import { CatalogService } from '../src/catalog/catalog.service';
import { ResourceContentService } from '../src/catalog/resource-content.service';

describe('BookSummaryService missing full summary', () => {
  const originalFetch = global.fetch;
  const resourceId = 'a'.repeat(64);

  afterEach(() => {
    global.fetch = originalFetch;
  });

  const generateMissingFullSummary = async (synopsisSource: 'librarian' | 'ai') => {
    const updatedAt = '2026-12-01T10:00:00.000Z';
    const synopsis = synopsisSource === 'librarian' ? 'Synopsis added by librarian.' : 'AI-generated synopsis.';
    const approved = {
      id: 'summary-id',
      book_id: 42,
      resource_id: resourceId,
      source_hash: 'b'.repeat(64),
      book_title: 'Catalog Book',
      source_language: 'en',
      summary: null,
      synopsis,
      summary_source: 'unknown',
      synopsis_source: synopsisSource,
      status: 'approved',
      generation_token: 'old-token',
      generated_by: 'librarian-id',
      generated_at: updatedAt,
      generation_started_at: updatedAt,
      reviewed_by: 'librarian-id',
      reviewed_at: updatedAt,
      reviewer_note: null,
      created_at: updatedAt,
      updated_at: updatedAt,
    };
    const claimBodies: Record<string, unknown>[] = [];
    const providerBodies: Record<string, unknown>[] = [];
    const savedBodies: Record<string, unknown>[] = [];
    const configValues: Record<string, unknown> = {
      'app.semantic.supabaseUrl': 'https://project.supabase.co',
      'app.semantic.supabaseServiceRoleKey': 'service-role-key',
    };
    const config = {
      get: (key: string) => configValues[key],
      getOrThrow: () => ({ openRouterApiKey: 'test-key', model: 'test-model' }),
    } as unknown as ConfigService;
    const catalog = {
      getBook: jest.fn().mockResolvedValue({
        id: 42,
        title: 'Catalog Book',
        language: 'en',
        description: 'Conflicting catalog description.',
        resources: [{ id: resourceId, format: 'text', contentUrl: 'https://example.test/book.txt' }],
      }),
      getResourceContent: jest.fn().mockResolvedValue({
        stream: Readable.from([Buffer.from('book file')]),
        cancel: jest.fn(),
      }),
    };
    const extractor = { extractChapters: jest.fn().mockResolvedValue(['Chapter text.']) };
    const service = new BookSummaryService(
      config,
      catalog as unknown as CatalogService,
      { maxBytes: 64_000_000 } as ResourceContentService,
      extractor as unknown as BookSummaryExtractor,
    );

    global.fetch = jest.fn(async (input, init) => {
      const url = String(input);
      if (url.includes('openrouter.ai')) {
        const request = JSON.parse(String(init?.body)) as Record<string, unknown>;
        providerBodies.push(request);
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: 'AI-generated full summary.' } }] }),
        } as Response;
      }
      if (url.includes('/rpc/claim_book_summary_generation')) {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        claimBodies.push(body);
        return {
          ok: true,
          text: async () => JSON.stringify([{
            ...approved,
            status: 'generating',
            generation_token: body.p_generation_token,
          }]),
        } as Response;
      }
      if (init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        savedBodies.push(body);
        return {
          ok: true,
          text: async () => JSON.stringify([{
            ...approved,
            ...body,
            status: 'generated',
            summary: 'AI-generated full summary.',
            summary_source: 'ai',
          }]),
        } as Response;
      }
      return { ok: true, text: async () => JSON.stringify([approved]) } as Response;
    }) as jest.Mock;

    await expect(service.generateSummary(42, resourceId, 'student-id')).resolves.toMatchObject({
      synopsis,
      synopsisSource,
      summary: 'AI-generated full summary.',
      summarySource: 'ai',
      status: 'generated',
    });

    expect(claimBodies[0]).toMatchObject({ p_usage_cost: 1 });
    expect(providerBodies[0].messages).toEqual(expect.arrayContaining([
      expect.objectContaining({ content: expect.stringContaining('Write only a coherent full summary') }),
    ]));
    expect(savedBodies[0]).toMatchObject({
      summary: 'AI-generated full summary.',
      summary_source: 'ai',
    });
    expect(savedBodies[0]).not.toHaveProperty('synopsis');
  };

  it.each(['librarian', 'ai'] as const)(
    'preserves a saved %s synopsis while generating only the missing full summary',
    generateMissingFullSummary,
  );

  it('generates only the missing synopsis while preserving a librarian full summary', async () => {
    const updatedAt = '2026-12-01T10:00:00.000Z';
    const existing = {
      id: 'summary-id',
      book_id: 42,
      resource_id: resourceId,
      source_hash: 'b'.repeat(64),
      book_title: 'Catalog Book',
      source_language: 'en',
      summary: 'Full summary added by librarian.',
      synopsis: null,
      summary_source: 'librarian',
      synopsis_source: 'unknown',
      status: 'approved',
      generation_token: 'old-token',
      generated_by: 'librarian-id',
      generated_at: updatedAt,
      generation_started_at: updatedAt,
      reviewed_by: 'librarian-id',
      reviewed_at: updatedAt,
      reviewer_note: null,
      created_at: updatedAt,
      updated_at: updatedAt,
    };
    const providerBodies: Record<string, unknown>[] = [];
    const savedBodies: Record<string, unknown>[] = [];
    const config = {
      get: (key: string) => ({
        'app.semantic.supabaseUrl': 'https://project.supabase.co',
        'app.semantic.supabaseServiceRoleKey': 'service-role-key',
      }[key]),
      getOrThrow: () => ({ openRouterApiKey: 'test-key', model: 'test-model' }),
    } as unknown as ConfigService;
    const catalog = {
      getBook: jest.fn().mockResolvedValue({
        id: 42,
        title: 'Catalog Book',
        language: 'en',
        resources: [{ id: resourceId, format: 'text', contentUrl: 'https://example.test/book.txt' }],
      }),
      getResourceContent: jest.fn().mockResolvedValue({
        stream: Readable.from([Buffer.from('book file')]),
        cancel: jest.fn(),
      }),
    };
    const service = new BookSummaryService(
      config,
      catalog as unknown as CatalogService,
      { maxBytes: 64_000_000 } as ResourceContentService,
      { extractChapters: jest.fn().mockResolvedValue(['Chapter text.']) } as unknown as BookSummaryExtractor,
    );

    global.fetch = jest.fn(async (input, init) => {
      const url = String(input);
      if (url.includes('openrouter.ai')) {
        providerBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: 'AI-generated synopsis.' } }] }),
        } as Response;
      }
      if (url.includes('/rpc/claim_book_summary_generation')) {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return {
          ok: true,
          text: async () => JSON.stringify([{
            ...existing,
            status: 'generating',
            generation_token: body.p_generation_token,
          }]),
        } as Response;
      }
      if (init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        savedBodies.push(body);
        return {
          ok: true,
          text: async () => JSON.stringify([{ ...existing, ...body, status: 'generated' }]),
        } as Response;
      }
      return { ok: true, text: async () => JSON.stringify([existing]) } as Response;
    }) as jest.Mock;

    await expect(service.generateSummary(42, resourceId, 'student-id')).resolves.toMatchObject({
      synopsis: 'AI-generated synopsis.',
      synopsisSource: 'ai',
      summary: 'Full summary added by librarian.',
      summarySource: 'librarian',
      status: 'generated',
    });

    const systemMessage = (providerBodies[0].messages as Array<{ content: string }>)[0].content;
    expect(systemMessage).toContain('Write only a concise, engaging short synopsis');
    expect(savedBodies[0]).toMatchObject({
      synopsis: 'AI-generated synopsis.',
      synopsis_source: 'ai',
    });
    expect(savedBodies[0]).not.toHaveProperty('summary');
    expect(savedBodies[0]).not.toHaveProperty('summary_source');
  });

  it('uses a catalog description as an unverified synopsis fallback and generates only the missing full summary', async () => {
    const description = 'Catalog synopsis without recorded provenance.';
    const generating = {
      id: 'summary-id',
      book_id: 42,
      resource_id: resourceId,
      source_hash: 'b'.repeat(64),
      book_title: 'Catalog Book',
      source_language: 'en',
      summary: null,
      synopsis: null,
      summary_source: 'unknown',
      synopsis_source: 'unknown',
      status: 'generating',
      generation_token: 'generation-token',
      generated_by: 'student-id',
      generated_at: '2026-12-01T10:00:00.000Z',
      generation_started_at: '2026-12-01T10:00:00.000Z',
      reviewed_by: null,
      reviewed_at: null,
      reviewer_note: null,
      created_at: '2026-12-01T10:00:00.000Z',
      updated_at: '2026-12-01T10:00:00.000Z',
    };
    const providerBodies: Record<string, unknown>[] = [];
    const savedBodies: Record<string, unknown>[] = [];
    const config = {
      get: (key: string) => ({
        'app.semantic.supabaseUrl': 'https://project.supabase.co',
        'app.semantic.supabaseServiceRoleKey': 'service-role-key',
      }[key]),
      getOrThrow: () => ({ openRouterApiKey: 'test-key', model: 'test-model' }),
    } as unknown as ConfigService;
    const book = {
      id: 42,
      title: 'Catalog Book',
      language: 'en',
      description,
      resources: [{ id: resourceId, format: 'text', contentUrl: 'https://example.test/book.txt' }],
    };
    const catalog = {
      getBook: jest.fn().mockResolvedValue(book),
      getResourceContent: jest.fn().mockResolvedValue({
        stream: Readable.from([Buffer.from('book file')]),
        cancel: jest.fn(),
      }),
    };
    const service = new BookSummaryService(
      config,
      catalog as unknown as CatalogService,
      { maxBytes: 64_000_000 } as ResourceContentService,
      { extractChapters: jest.fn().mockResolvedValue(['Chapter text.']) } as unknown as BookSummaryExtractor,
    );

    global.fetch = jest.fn(async (input, init) => {
      const url = String(input);
      if (url.includes('openrouter.ai')) {
        providerBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: 'AI-generated full summary.' } }] }),
        } as Response;
      }
      if (url.includes('/rpc/claim_book_summary_generation')) {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return {
          ok: true,
          text: async () => JSON.stringify([{ ...generating, generation_token: body.p_generation_token }]),
        } as Response;
      }
      if (init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        savedBodies.push(body);
        return {
          ok: true,
          text: async () => JSON.stringify([{ ...generating, ...body, status: 'generated' }]),
        } as Response;
      }
      return { ok: true, text: async () => '[]' } as Response;
    }) as jest.Mock;

    await expect(service.generateSummary(42, resourceId, 'student-id')).resolves.toMatchObject({
      synopsis: description,
      synopsisSource: 'unknown',
      summary: 'AI-generated full summary.',
      summarySource: 'ai',
      status: 'generated',
    });

    const systemMessage = (providerBodies[0].messages as Array<{ content: string }>)[0].content;
    expect(systemMessage).toContain('Write only a coherent full summary');
    expect(savedBodies[0]).toMatchObject({
      summary: 'AI-generated full summary.',
      summary_source: 'ai',
    });
    expect(savedBodies[0]).not.toHaveProperty('synopsis');
    expect(savedBodies[0]).not.toHaveProperty('synopsis_source');
  });
});
