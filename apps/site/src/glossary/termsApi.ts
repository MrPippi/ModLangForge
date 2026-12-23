import { z } from 'zod';
import { API_TIMEOUT_MS } from '../lib/config';
import type { TermsBody } from '../lib/terms';

export const TERMS_URL = '/api/v1/terms.json';

const termsSchema = z.object({
  version: z.literal(1),
  mods: z.record(z.string(), z.string()),
  terms: z.array(z.object({
    en: z.string(),
    modCount: z.number().int().positive(),
    variants: z.array(z.object({ zh: z.string(), modIds: z.array(z.string()) })),
  })),
}) satisfies z.ZodType<TermsBody>;

export async function fetchTerms(fetchImpl: typeof fetch = fetch): Promise<TermsBody> {
  const res = await fetchImpl(TERMS_URL, { signal: AbortSignal.timeout(API_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`terms.json HTTP ${res.status}`);
  return termsSchema.parse(await res.json());
}
