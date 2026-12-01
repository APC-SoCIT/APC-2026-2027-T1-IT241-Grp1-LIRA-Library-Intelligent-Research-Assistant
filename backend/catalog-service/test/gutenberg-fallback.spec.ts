import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { Readable } from 'node:stream';
import { of, throwError } from 'rxjs';
import { buildBookResources } from '../src/catalog/book-resources';
import { GUTENBERG_FILES, gutenbergResource } from '../src/catalog/gutenberg-resources';
import { ResourceContentService } from '../src/catalog/resource-content.service';
import { decodeResourceText } from '../src/catalog/resource-text';

describe('Verified Gutenberg fallback', () => {
  const source = 'https://www.gutenberg.org/ebooks/1342.html.images';
  const primary = 'https://mirrors.xmission.com/gutenberg/1/3/4/1342/1342-h/1342-h.htm';
  const backup = primary.replace('mirrors.xmission.com', 'mirror.eu.ossplanet.net');
  const bytes = Buffer.from('<html><title>Pride and Prejudice</title><p>Project Gutenberg</p></html>');
  const resource = (url = source, type = 'text/html') => buildBookResources([{ url, formats: [type], labels: [] }])[0];
  const response = (body = bytes, status = 200, headers = {}) => of({ data: Readable.from([body]), status, headers: { 'content-type': 'text/html', ...headers } });
  let get: jest.Mock;
  let service: ResourceContentService;
  const makeService = (overrides: Record<string, unknown> = {}) => {
    const values: Record<string, unknown> = { 'app.resources.opacBaseUrl': 'http://koha.test:8080', ...overrides };
    return new ResourceContentService({ get } as unknown as HttpService, { get: (key: string) => values[key] } as unknown as ConfigService);
  };
  beforeEach(() => { get = jest.fn(); service = makeService(); });

  it('contains the audited HTML/text file mappings for all 61 distinct Gutenberg IDs', () => {
    expect(Object.keys(GUTENBERG_FILES)).toHaveLength(61);
    for (const id of Object.keys(GUTENBERG_FILES)) {
      expect(gutenbergResource(resource(`https://www.gutenberg.org/ebooks/${id}.html.images`)))
        .toMatchObject({ id: Number(id), path: expect.stringMatching(/\.html?$/) });
      expect(gutenbergResource(resource(`https://www.gutenberg.org/ebooks/${id}.txt.utf-8`, 'text/plain')))
        .toMatchObject({ id: Number(id), path: expect.stringMatching(/\.txt$/) });
    }
  });

  it.each(['https://www.gutenberg.org.evil.test/ebooks/1342.html.images',
    'https://user:password@www.gutenberg.org/ebooks/1342.html.images',
    'https://www.gutenberg.org/ebooks/999999.html.images',
    'https://www.gutenberg.org/ebooks/1342.html.images?url=private',
    'https://www.gutenberg.org/ebooks/1342.html.images#fragment'])('does not map an unverified URL %s', url => {
    expect(gutenbergResource({ sourceUrl: url, format: 'html' })).toBeNull();
  });

  it('tries Gutenberg first and preserves the original resource URL and ID after fallback', async () => {
    get.mockReturnValueOnce(response(bytes, 503)).mockReturnValueOnce(response());
    const original = resource();
    const result = await service.retrieve(original, 'Pride and Prejudice');
    expect(result).toMatchObject({ sourceUrl: source, resolvedUrl: primary, bytes });
    expect(original.id).toBe(resource().id);
    expect(get.mock.calls.map(c => c[0])).toEqual([source, primary]);
    expect(get.mock.calls[0][1].timeout).toBe(8000);
    expect(get.mock.calls[1][1]).not.toHaveProperty('auth');
  });

  it('uses the backup after a complete-body failure without exposing partial bytes', async () => {
    const broken = Readable.from((async function* () { yield bytes; throw Error('private upstream failure'); })());
    get.mockReturnValueOnce(response(bytes, 503))
      .mockReturnValueOnce(of({ data: broken, status: 200, headers: { 'content-type': 'text/html' } }))
      .mockReturnValueOnce(response());
    await expect(service.retrieve(resource(), null)).resolves.toMatchObject({ bytes, resolvedUrl: backup });
    expect(broken.destroyed).toBe(true);
  });

  it('briefly skips a failing provider across books, then probes it again', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1000);
    try {
      get.mockReturnValueOnce(response(bytes, 503)).mockImplementation(() => response());
      await service.retrieve(resource(), null);
      await service.retrieve(resource('https://www.gutenberg.org/ebooks/11.html.images'), null);
      expect(get.mock.calls[2][0]).toContain('mirrors.xmission.com');
      clock.mockReturnValue(62000);
      await service.retrieve(resource(), null);
      expect(get.mock.calls[3][0]).toBe(source);
    } finally { clock.mockRestore(); }
  });

  it('a 404 for one title does not mark the entire provider unavailable', async () => {
    get.mockReturnValueOnce(response(bytes, 404)).mockImplementation(() => response());
    await service.retrieve(resource(), null);
    await service.retrieve(resource('https://www.gutenberg.org/ebooks/11.html.images'), null);
    expect(get.mock.calls[2][0]).toBe('https://www.gutenberg.org/ebooks/11.html.images');
  });

  it('does not bypass source exclusions or opt-out configuration', async () => {
    service = makeService({ 'app.resources.allowedOrigins': [] });
    await expect(service.retrieve(resource(), null)).rejects.toMatchObject({ status: 400 });
    expect(get).not.toHaveBeenCalled();
    service = makeService({ 'app.resources.gutenbergMirrorFallback': false });
    get.mockReturnValue(response(bytes, 503));
    await expect(service.retrieve(resource(), null)).rejects.toMatchObject({ status: 502 });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('rejects unsafe redirects, cancellation, and size violations without trying a mirror', async () => {
    get.mockReturnValue(response(Buffer.alloc(0), 302, { location: 'http://127.0.0.1/private' }));
    await expect(service.retrieve(resource(), null)).rejects.toMatchObject({ status: 400 });
    expect(get).toHaveBeenCalledTimes(1);
    get.mockClear();
    const controller = new AbortController(); controller.abort();
    await expect(service.openStream(resource(), null, controller.signal)).rejects.toMatchObject({ status: 503 });
    expect(get).not.toHaveBeenCalled();
    get.mockReturnValue(response(bytes, 200, { 'content-length': '1000' }));
    await expect(service.openStream(resource(), null, undefined, 100)).rejects.toMatchObject({ status: 413 });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('returns a useful error when all sources fail and does not expose upstream details', async () => {
    get.mockReturnValue(throwError(() => Error('secret host information')));
    await expect(service.retrieve(resource(), null)).rejects.toMatchObject({ status: 503,
      message: expect.stringContaining('Book details and saved summaries are still accessible') });
    expect(get).toHaveBeenCalledTimes(3);
  });

  it('decodes legacy mirror HTML and text without losing accents', async () => {
    const latin = Buffer.from('<meta charset="iso-8859-1"><p>Project Gutenberg: caf\xe9</p>', 'latin1');
    get.mockReturnValueOnce(response(bytes, 503)).mockReturnValueOnce(response(latin));
    const result = await service.retrieve(resource(), null);
    expect(result.charset).toBe('iso-8859-1');
    expect(decodeResourceText(result.bytes, result.mediaType, result.charset)).toContain('café');
    expect(decodeResourceText(Buffer.from('caf\xe9', 'latin1'), 'text/plain', 'windows-1252')).toBe('café');
    expect(() => decodeResourceText(Buffer.from([0xff]), 'text/plain')).toThrow('character encoding');
  });

  it('increases the bounded reader envelope only for audited Shakespeare', () => {
    expect(service.readerLimit(resource('https://www.gutenberg.org/ebooks/100.html.images'))).toBe(12000000);
    expect(service.readerLimit(resource())).toBe(4000000);
  });

  it('retains a downstream deadline after buffering a mirror document', async () => {
    service = makeService({ 'app.resources.timeoutMs': 30 });
    get.mockReturnValue(response());
    const content = await service.openStream(resource(), null);
    await new Promise(resolve => setTimeout(resolve, 60));
    expect(content.signal?.aborted).toBe(true);
    expect(content.stream.destroyed).toBe(true);
    content.cancel();
  });
});
