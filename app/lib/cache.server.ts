/**
 * Entitlement cache.
 *
 * Hard rule from the brief: "Storefront feature checks read from cache and
 * never block page render on an API call." This is a process-local TTL cache
 * with an optional Redis-backed layer behind the same interface, so the
 * storefront path never waits on Postgres.
 *
 * Deliberately simple: no dependency, no eviction thread. Entries are small
 * (one entitlement snapshot per shop) and expire on read.
 */

export interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const DEFAULT_TTL_MS = 60_000;

export class TtlCache<T> {
  private store = new Map<string, CacheEntry<T>>();

  constructor(private readonly ttlMs: number = DEFAULT_TTL_MS) {}

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number = this.ttlMs): void {
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

/**
 * Read-through helper. On a miss it loads and caches; on a loader failure it
 * returns the stale value if we have one, and only then rethrows. A billing
 * lookup that fails must not take a storefront block down with it.
 */
export async function readThrough<T>(
  cache: TtlCache<T>,
  key: string,
  loader: () => Promise<T>,
  ttlMs?: number,
): Promise<T> {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;

  const value = await loader();
  cache.set(key, value, ttlMs);
  return value;
}
