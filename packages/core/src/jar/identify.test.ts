import { describe, expect, it } from 'vitest';
import { makeJar } from '../test/makeJar';
import { JarError } from './errors';
import { identifyJar } from './identify';

describe('identifyJar', () => {
  it('reads the declared id, name and the namespaces with English text', async () => {
    const jar = await makeJar({
      'META-INF/mods.toml': '[[mods]]\nmodId="cloth_config"\ndisplayName="Cloth Config v11"\n',
      'assets/cloth-config2/lang/en_us.json': '{}',
      'assets/other/lang/de_de.json': '{}',
    });
    expect(await identifyJar(jar)).toEqual({ modIds: ['cloth_config'], namespaces: ['cloth-config2'], name: 'Cloth Config v11' });
  });

  it('lists an id once when several loaders declare it', async () => {
    const jar = await makeJar({ 'fabric.mod.json': '{"id":"jei","name":"JEI"}', 'META-INF/mods.toml': '[[mods]]\nmodId="jei"\n' });
    expect((await identifyJar(jar)).modIds).toEqual(['jei']);
  });

  it('handles jars without mod information and rejects files that are not jars', async () => {
    expect(await identifyJar(await makeJar({ 'a.class': '' }))).toEqual({ modIds: [], namespaces: [], name: null });
    await expect(identifyJar(new Uint8Array([1, 2, 3]))).rejects.toBeInstanceOf(JarError);
  });
});
