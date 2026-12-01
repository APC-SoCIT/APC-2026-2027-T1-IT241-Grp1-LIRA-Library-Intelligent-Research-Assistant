// Public bibliographic metadata only; never use this for patrons or reading lists.
export class MetadataCache<T> {
  private readonly entries = new Map<string, { value: T; expiresAt: number }>();
  private readonly pending = new Map<string, Promise<T>>();
  private generation = 0;

  constructor(private readonly ttlMs = 30_000, private readonly capacity = 100) {}

  async get(key: string, load: () => Promise<{ value: T; cacheable: boolean }>): Promise<T> {
    const cached = this.entries.get(key);
    if (cached && cached.expiresAt > Date.now()) return structuredClone(cached.value);
    let promise = this.pending.get(key);
    if (!promise) {
      const generation = this.generation;
      promise = load().then(({ value, cacheable }) => {
        if (cacheable && generation === this.generation && this.pending.get(key) === promise) {
          if (this.entries.size >= this.capacity) this.entries.delete(this.entries.keys().next().value!);
          this.entries.set(key, { value, expiresAt: Date.now() + this.ttlMs });
        }
        return value;
      }).finally(() => {
        if (this.pending.get(key) === promise) this.pending.delete(key);
      });
      // Bound request sharing too; evicting a reference does not cancel the caller.
      if (this.pending.size >= this.capacity) this.pending.delete(this.pending.keys().next().value!);
      this.pending.set(key, promise);
    }
    return structuredClone(await promise);
  }

  clear(): void {
    this.generation += 1;
    this.entries.clear();
    this.pending.clear();
  }
}
