type CacheEntry<T> = {
  expiresAt: number;
  value: T;
};

const MAX_ENTRIES = 2_000;

type GlobalCacheState = {
  cacheStore?: Map<string, CacheEntry<unknown>>;
  inFlightStore?: Map<string, Promise<unknown>>;
};

const globalCacheState = globalThis as GlobalCacheState;

const cacheStore = globalCacheState.cacheStore ?? new Map<string, CacheEntry<unknown>>();
const inFlightStore = globalCacheState.inFlightStore ?? new Map<string, Promise<unknown>>();

globalCacheState.cacheStore = cacheStore;
globalCacheState.inFlightStore = inFlightStore;

function pruneExpiredEntries(now: number) {
  for (const [key, entry] of cacheStore) {
    if (entry.expiresAt <= now) {
      cacheStore.delete(key);
    }
  }
}

function pruneToMaxSize() {
  if (cacheStore.size <= MAX_ENTRIES) {
    return;
  }
  const overflow = cacheStore.size - MAX_ENTRIES;
  const keys = cacheStore.keys();
  for (let i = 0; i < overflow; i++) {
    const next = keys.next();
    if (next.done) {
      break;
    }
    cacheStore.delete(next.value);
  }
}

export async function withCache<T>(
  key: string,
  ttlMs: number,
  producer: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const cached = cacheStore.get(key) as CacheEntry<T> | undefined;
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const inFlight = inFlightStore.get(key) as Promise<T> | undefined;
  if (inFlight) {
    return inFlight;
  }

  const requestPromise = producer()
    .then((value) => {
      cacheStore.set(key, { value, expiresAt: Date.now() + ttlMs });
      pruneExpiredEntries(Date.now());
      pruneToMaxSize();
      return value;
    })
    .finally(() => {
      inFlightStore.delete(key);
    });

  inFlightStore.set(key, requestPromise);
  return requestPromise;
}
