import { describe, expect, it } from 'vitest';
import type { SourceVersion } from '../catalog/schema';
import { dropShadowedQuiltRows } from './index';

const row = (loader: SourceVersion['loader'], missingKeys: string[], modVersion?: string, mcVersion = '1.20.1'): SourceVersion =>
  ({ ...(modVersion ? { modVersion } : {}), mcVersion, loader, missingKeys });

describe('dropShadowedQuiltRows', () => {
  it('drops an unrecorded Quilt row when a Fabric row of the same Minecraft version covers its keys', () => {
    const rows = [row('quilt', ['a', 'b', 'c']), row('fabric', ['a'], '1.0')];
    expect(dropShadowedQuiltRows(rows)).toEqual([row('fabric', ['a'], '1.0')]);
  });

  it('keeps recorded Quilt rows, Quilt rows of other versions, and Quilt rows with keys the Fabric row lacks', () => {
    const recorded = row('quilt', ['a'], '1.0-quilt');
    const otherMc = row('quilt', ['a'], undefined, '1.19.2');
    const extraKeys = row('quilt', [], undefined, '1.21.1');
    const rows = [recorded, otherMc, extraKeys, row('fabric', ['a'], '1.0'), row('fabric', ['x'], '2.0', '1.21.1')];
    expect(dropShadowedQuiltRows(rows)).toEqual(rows);
  });

  it('returns the same array when nothing is dropped', () => {
    const rows = [row('fabric', [], '1.0')];
    expect(dropShadowedQuiltRows(rows)).toBe(rows);
  });
});
