import { createClient } from "redis";
import { MemoryStore, rateLimit, type Options, type Store } from "express-rate-limit";
import { env } from "../config/env.js";

const counterScript = `
local count = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if count == 1 or ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = ARGV[1]
end
return { count, ttl }
`;

const decrementScript = `
local count = redis.call('DECR', KEYS[1])
if count <= 0 then
  redis.call('DEL', KEYS[1])
end
return count
`;

const redisClient = env.REDIS_URL ? createClient({ url: env.REDIS_URL }) : undefined;
let fallbackWarningEmitted = false;

function logRedisFallback(): void {
  if (fallbackWarningEmitted || env.NODE_ENV === "test") {
    return;
  }
  fallbackWarningEmitted = true;
  console.error(JSON.stringify({
    event: "rate_limit_redis_unavailable",
    fallback: "process_memory",
  }));
}

if (redisClient) {
  redisClient.on("error", logRedisFallback);
  redisClient.on("ready", () => {
    if (fallbackWarningEmitted) {
      fallbackWarningEmitted = false;
      console.info(JSON.stringify({ event: "rate_limit_redis_reconnected" }));
    }
  });
  void redisClient.connect().catch(logRedisFallback);
} else if (env.NODE_ENV !== "test") {
  logRedisFallback();
}

class RedisFallbackStore implements Store {
  readonly localKeys = false;
  readonly prefix: string;
  private readonly fallback = new MemoryStore();

  constructor(name: string) {
    this.prefix = `visite-guinee:rate-limit:${name}:`;
  }

  init(options: Options): void {
    this.fallback.init(options);
  }

  async increment(key: string) {
    const redisKey = this.prefix + key;
    if (!redisClient?.isReady) {
      logRedisFallback();
      return this.fallback.increment(key);
    }

    try {
      const result = await redisClient.eval(counterScript, {
        keys: [redisKey],
        arguments: [String(this.fallback.windowMs)],
      });
      if (!Array.isArray(result) || result.length !== 2) {
        throw new Error("Redis returned an invalid rate-limit counter.");
      }
      const totalHits = Number(result[0]);
      const ttl = Number(result[1]);
      if (!Number.isSafeInteger(totalHits) || !Number.isFinite(ttl)) {
        throw new Error("Redis returned an invalid rate-limit counter.");
      }
      return { totalHits, resetTime: new Date(Date.now() + Math.max(ttl, 0)) };
    } catch {
      logRedisFallback();
      return this.fallback.increment(key);
    }
  }

  async decrement(key: string): Promise<void> {
    await this.fallback.decrement(key);
    if (!redisClient?.isReady) {
      return;
    }
    try {
      await redisClient.eval(decrementScript, { keys: [this.prefix + key], arguments: [] });
    } catch {
      logRedisFallback();
    }
  }

  async resetKey(key: string): Promise<void> {
    await this.fallback.resetKey(key);
    if (!redisClient?.isReady) {
      return;
    }
    try {
      await redisClient.del(this.prefix + key);
    } catch {
      logRedisFallback();
    }
  }
}

export function createRateLimiter(
  name: string,
  options: Omit<Partial<Options>, "store">,
) {
  return rateLimit({
    ...options,
    store: new RedisFallbackStore(name),
    passOnStoreError: false,
  });
}

export function closeRateLimitRedisConnection(): void {
  redisClient?.destroy();
}
