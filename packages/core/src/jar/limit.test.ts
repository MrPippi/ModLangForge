import { describe, expect, it, vi } from 'vitest';
import { makeJar } from '../test/makeJar';

vi.mock('./errors', async (importOriginal) => ({ ...(await importOriginal<typeof import('./errors')>()), MAX_UNCOMPRESSED_BYTES: 300 }));

describe('readJar uncompressed limit', () => {
  it('counts guide files toward the uncompressed size limit', async () => {
    const { readJar } = await import('./readJar');
    const big = JSON.stringify({ name: 'x'.repeat(400) });
    const jar = await makeJar({
      'assets/demo/lang/en_us.json': '{"a":"A"}',
      'assets/demo/patchouli_books/guide/en_us/entries/big.json': big,
    });
    await expect(readJar(jar, 'demo.jar')).rejects.toMatchObject({ code: 'too-large' });
  });
});
