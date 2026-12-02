import { describe, expect, it } from 'vitest';
import { fakeFetch } from '../test/fakeFetch';
import { ModpackImportError } from './errors';
import type { FetchLike } from './http';
import { chunk, fetchBytes, fetchJson, USER_AGENT } from './index';

describe('chunk', () => {
  it('splits lists into fixed-size batches', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 2)).toEqual([]);
  });
});

describe('fetchJson / fetchBytes', () => {
  it('adds the User-Agent, keeps extra headers and reports HTTP errors without headers', async () => {
    const f = fakeFetch({ 'https://a.test/x': { ok: 1 } });
    expect(await fetchJson(f, 'https://a.test/x', { headers: { Accept: 'application/json' } })).toEqual({ ok: 1 });
    expect(f.calls[0]?.init?.headers).toEqual({ 'User-Agent': USER_AGENT, Accept: 'application/json' });
    await expect(fetchJson(f, 'https://a.test/missing', { headers: { 'x-api-key': 'secret' } })).rejects.toThrow(/^HTTP 404 https:\/\/a\.test\/missing$/);
  });

  it('downloads bytes with only the User-Agent and enforces the size limit', async () => {
    const f = fakeFetch({ 'https://cdn.test/f.zip': new Uint8Array([1, 2, 3]) });
    expect(await fetchBytes(f, 'https://cdn.test/f.zip')).toEqual(new Uint8Array([1, 2, 3]));
    expect(f.calls[0]?.init?.headers).toEqual({ 'User-Agent': USER_AGENT });
    await expect(fetchBytes(f, 'https://cdn.test/f.zip', 2)).rejects.toThrow('https://cdn.test/f.zip 超過 2 bytes');
    await expect(fetchBytes(f, 'https://cdn.test/none.zip')).rejects.toThrow('HTTP 404 https://cdn.test/none.zip');
  });

  it('wraps network and JSON failures in ModpackImportError', async () => {
    const boom: FetchLike = async () => { throw new TypeError('socket hang up'); };
    await expect(fetchJson(boom, 'https://a.test/x')).rejects.toBeInstanceOf(ModpackImportError);
    await expect(fetchBytes(boom, 'https://a.test/x')).rejects.toBeInstanceOf(ModpackImportError);
    const badJson: FetchLike = async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('bad'); }, arrayBuffer: async () => new ArrayBuffer(0) });
    await expect(fetchJson(badJson, 'https://a.test/x')).rejects.toThrow('https://a.test/x');
  });

  it('rejects by content-length and while streaming, before reading the whole body', async () => {
    const declared: FetchLike = async () => ({
      ok: true, status: 200, headers: { get: () => '999' },
      json: async () => ({}), arrayBuffer: async () => { throw new Error('should not be read'); },
    });
    await expect(fetchBytes(declared, 'https://a.test/big', 10)).rejects.toThrow('超過 10 bytes');
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) { pulled += 1; controller.enqueue(new Uint8Array(6)); if (pulled > 50) controller.close(); },
    });
    const streaming: FetchLike = async () => ({
      ok: true, status: 200, body, json: async () => ({}), arrayBuffer: async () => { throw new Error('should not be read'); },
    });
    await expect(fetchBytes(streaming, 'https://a.test/s', 10)).rejects.toThrow('超過 10 bytes');
    expect(pulled).toBeLessThan(10);
  });
});
