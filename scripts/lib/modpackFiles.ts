import { resolve } from 'node:path';
import type { ExistingModpack, ModpackFiles } from '@mlf/core/modpackImport';
import { MODPACKS_DIR, readExistingModpack, writeModpackFiles } from '@mlf/core/node';

export const MODPACKS_DATA_DIR = resolve(import.meta.dirname, '..', '..', 'data', MODPACKS_DIR);

/** 讀取既有的 data/modpacks/<id>；不存在時回傳 null（實作與測試在 core/node/modpackStore） */
export function readExisting(id: string): Promise<ExistingModpack | null> {
  return readExistingModpack(MODPACKS_DATA_DIR, id);
}

export function writeModpack(id: string, files: ModpackFiles): Promise<void> {
  return writeModpackFiles(MODPACKS_DATA_DIR, id, files);
}
