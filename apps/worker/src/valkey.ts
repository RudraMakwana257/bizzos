import { Redis, type RedisOptions } from 'ioredis';

export function createValkeyConnection(redisUrl: string, options?: RedisOptions): Redis {
  return new Redis(redisUrl, {
    // BullMQ requires maxRetriesPerRequest: null on blocking worker connections.
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    ...options,
  });
}

export async function assertNoEvictionPolicy(redis: Redis): Promise<void> {
  const result = (await redis.config('GET', 'maxmemory-policy')) as [string, string] | [];
  const policy = result[1];
  if (policy !== 'noeviction') {
    throw new Error(
      `Valkey queue requires maxmemory-policy=noeviction, got "${policy ?? 'unknown'}"`,
    );
  }
}
