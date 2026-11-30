import { MetadataCache } from '../src/koha/metadata-cache';

describe('public Koha metadata cache', () => {
  afterEach(() => jest.useRealTimers());

  it('shares in-flight work, isolates returned objects, and expires', async () => {
    jest.useFakeTimers();
    const cache = new MetadataCache<{ title: string }>(30_000);
    const load = jest.fn().mockResolvedValue({ value: { title: 'Original' }, cacheable: true });
    const [a, b] = await Promise.all([cache.get('1', load), cache.get('1', load)]);
    a.title = 'Changed';
    expect(b.title).toBe('Original');
    expect((await cache.get('1', load)).title).toBe('Original');
    expect(load).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(30_001);
    await cache.get('1', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('does not cache failed or degraded reads', async () => {
    const cache = new MetadataCache<number>();
    const load = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ value: 1, cacheable: false });
    await expect(cache.get('1', load)).rejects.toThrow('offline');
    await cache.get('1', load);
    await cache.get('1', load);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('rejects stale cache fills after writes invalidate pending reads', async () => {
    const cache = new MetadataCache<number>();
    let resolve!: (value: { value: number; cacheable: boolean }) => void;
    const first = cache.get('1', () => new Promise((done) => { resolve = done; }));
    cache.clear();
    const fresh = jest.fn().mockResolvedValue({ value: 2, cacheable: true });
    await cache.get('1', fresh);
    resolve({ value: 1, cacheable: true });
    await first;
    expect(await cache.get('1', fresh)).toBe(2);
    expect(fresh).toHaveBeenCalledTimes(1);
  });
});
