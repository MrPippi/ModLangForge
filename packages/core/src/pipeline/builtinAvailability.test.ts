import { describe, expect, it } from 'vitest';
import { buildLoadersAt, keepOfferedVersions } from './builtinAvailability';
import { fromModrinthVersion, type PlatformBuild } from './build';

const v = (id: string, games: string[], loaders: string[], prerelease = false): PlatformBuild => ({
  ...fromModrinthVersion({ id, version_number: id, game_versions: games, loaders, date_published: '2026-01-01', files: [{ url: `https://cdn/${id}.jar`, filename: `${id}.jar`, primary: true }] }),
  ...(prerelease ? { prerelease: true } : {}),
});

describe('buildLoadersAt', () => {
  const builds = [v('a', ['26.3'], ['neoforge']), v('b', ['26.3'], ['fabric', 'quilt']), v('c', ['26.3'], ['forge'], true), v('d', ['1.21.1'], ['forge'])];

  it('lists the loaders that have a build at that version, in LOADERS order', () => {
    expect(buildLoadersAt(builds, '26.3')).toEqual(['forge', 'neoforge', 'fabric', 'quilt']);
  });

  it('can count only release builds', () => {
    expect(buildLoadersAt(builds, '26.3', { releaseOnly: true })).toEqual(['neoforge', 'fabric', 'quilt']);
  });

  it('leaves out loaders that did not exist yet at that version', () => {
    expect(buildLoadersAt([v('e', ['1.16.5'], ['forge', 'neoforge'])], '1.16.5')).toEqual(['forge']);
  });
});

describe('keepOfferedVersions', () => {
  it('keeps only loaders that have a build at each recorded version', () => {
    const versions = [{ mcVersion: '26.3', loaders: ['forge', 'neoforge', 'fabric'] as const }, { mcVersion: '1.21.1', loaders: ['forge', 'fabric'] as const }];
    const builds = [v('a', ['26.3'], ['neoforge', 'fabric']), v('b', ['1.21.1'], ['forge', 'fabric'])];
    expect(keepOfferedVersions(versions, builds)).toEqual([
      { mcVersion: '26.3', loaders: ['neoforge', 'fabric'] },
      { mcVersion: '1.21.1', loaders: ['forge', 'fabric'] },
    ]);
  });

  it('counts Quilt when a Fabric build exists, and 1.20.1 NeoForge when a Forge build exists', () => {
    const versions = [{ mcVersion: '1.21.1', loaders: ['fabric', 'quilt'] as const }, { mcVersion: '1.20.1', loaders: ['forge', 'neoforge'] as const }];
    const builds = [v('a', ['1.21.1'], ['fabric']), v('b', ['1.20.1'], ['forge'])];
    expect(keepOfferedVersions(versions, builds)).toEqual(versions.map((x) => ({ ...x, loaders: [...x.loaders] })));
  });

  it('keeps the recorded loaders of a version with no builds at all, minus loaders that did not exist yet', () => {
    const versions = [{ mcVersion: '1.16.5', loaders: ['forge', 'neoforge', 'fabric'] as const }];
    expect(keepOfferedVersions(versions, [v('a', ['1.21.1'], ['forge'])])).toEqual([{ mcVersion: '1.16.5', loaders: ['forge', 'fabric'] }]);
  });

  it('always keeps the checked pair and drops versions left without loaders', () => {
    const versions = [{ mcVersion: '26.3', loaders: ['forge'] as const }, { mcVersion: '1.21.1', loaders: ['forge'] as const }];
    const builds = [v('a', ['26.3'], ['neoforge']), v('b', ['1.21.1'], ['neoforge'])];
    expect(keepOfferedVersions(versions, builds, { mcVersion: '1.21.1', loader: 'forge' })).toEqual([{ mcVersion: '1.21.1', loaders: ['forge'] }]);
  });
});
