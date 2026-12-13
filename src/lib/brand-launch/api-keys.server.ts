/**
 * API Key store & per-key sliding-window rate limiter for Public API /api/v1.
 * Keys are hashed with SHA-256; raw key is returned ONLY once on creation.
 * Currently in-memory; maps 1:1 to `public.brand_api_keys` in docs/brand-launch/schema.proposal.sql.
 */
import { createHash, randomBytes } from 'node:crypto';

export type BrandApiKeyRecord = {
  id: string;
  userId: string;
  name: string;
  keyPrefix: string;
  keyHash: string;
  rateLimitPerMin: number;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};

export type PublicApiKeyView = Omit<BrandApiKeyRecord, 'keyHash'>;

function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

export class ApiKeyManager {
  private keys = new Map<string, BrandApiKeyRecord>(); // keyed by id
  private hashIndex = new Map<string, string>(); // keyHash -> id
  private windows = new Map<string, number[]>(); // id -> timestamps (ms)

  createKey(userId: string, name: string, rateLimitPerMin = 30): { record: PublicApiKeyView; rawKey: string } {
    const cleanName = name.trim().slice(0, 60) || 'Chave API';
    const secret = randomBytes(24).toString('base64url');
    const rawKey = `bl_live_${secret}`;
    const keyHash = sha256(rawKey);
    const record: BrandApiKeyRecord = {
      id: crypto.randomUUID(),
      userId,
      name: cleanName,
      keyPrefix: rawKey.slice(0, 14),
      keyHash,
      rateLimitPerMin: Math.max(5, Math.min(300, Math.round(rateLimitPerMin))),
      lastUsedAt: null,
      revokedAt: null,
      createdAt: new Date().toISOString(),
    };
    this.keys.set(record.id, record);
    this.hashIndex.set(keyHash, record.id);
    const { keyHash: _, ...view } = record;
    return { record: view, rawKey };
  }

  listKeys(userId: string): PublicApiKeyView[] {
    return [...this.keys.values()]
      .filter((k) => k.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ keyHash: _, ...view }) => view);
  }

  revokeKey(userId: string, keyId: string): boolean {
    const rec = this.keys.get(keyId);
    if (!rec || rec.userId !== userId) return false;
    rec.revokedAt = new Date().toISOString();
    return true;
  }

  authenticate(rawKey: string | null | undefined, nowMs = Date.now()):
    | { ok: true; userId: string; keyId: string; remaining: number }
    | { ok: false; status: 401 | 429; error: string; retryAfterSec?: number } {
    if (!rawKey || !rawKey.startsWith('bl_live_')) {
      return { ok: false, status: 401, error: 'API key ausente ou inválida.' };
    }
    const id = this.hashIndex.get(sha256(rawKey.trim()));
    if (!id) return { ok: false, status: 401, error: 'API key não reconhecida.' };
    const rec = this.keys.get(id);
    if (!rec || rec.revokedAt) return { ok: false, status: 401, error: 'API key revogada.' };

    const cutoff = nowMs - 60_000;
    const recent = (this.windows.get(id) ?? []).filter((t) => t > cutoff);
    if (recent.length >= rec.rateLimitPerMin) {
      const oldest = recent[0] ?? nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + 60_000 - nowMs) / 1000));
      return {
        ok: false,
        status: 429,
        error: `Limite de ${rec.rateLimitPerMin} requisições por minuto atingido.`,
        retryAfterSec,
      };
    }
    recent.push(nowMs);
    this.windows.set(id, recent);
    rec.lastUsedAt = new Date(nowMs).toISOString();
    return { ok: true, userId: rec.userId, keyId: id, remaining: rec.rateLimitPerMin - recent.length };
  }
}

export const brandApiKeyManager = new ApiKeyManager();
