import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findNulBytes } from './nulBytes';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'mlf-nul-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('findNulBytes', () => {
  it('lists text files that contain NUL bytes, with forward-slash paths', async () => {
    await mkdir(join(dir, 'mods'), { recursive: true });
    await writeFile(join(dir, 'index.html'), '<p>ok</p>');
    await writeFile(join(dir, 'mods', 'index.html'), Buffer.from('翻\0\0譯'));
    await writeFile(join(dir, 'data.json'), Buffer.from('{"a":"\0"}'));
    expect(await findNulBytes(dir)).toEqual(['data.json', 'mods/index.html']);
  });

  it('ignores binary files such as images and fonts', async () => {
    await writeFile(join(dir, 'banner.webp'), Buffer.from([0, 1, 2]));
    await writeFile(join(dir, 'font.woff2'), Buffer.from([0]));
    expect(await findNulBytes(dir)).toEqual([]);
  });
});
