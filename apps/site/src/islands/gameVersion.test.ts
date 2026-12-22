import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { GAME_VERSION_KEY, readGameVersion, rememberGameVersion, useGameVersion } from './gameVersion';

beforeEach(() => localStorage.clear());

describe('game version memory', () => {
  it('remembers a supported version', () => {
    expect(readGameVersion()).toBeNull();
    rememberGameVersion('1.20.1');
    expect(readGameVersion()).toBe('1.20.1');
  });

  it.each(['', '9.9.9', '<script>'])('ignores the unknown stored value %j', (raw) => {
    localStorage.setItem(GAME_VERSION_KEY, raw);
    expect(readGameVersion()).toBeNull();
  });

  it('does not store unknown versions', () => {
    rememberGameVersion('9.9.9');
    expect(localStorage.getItem(GAME_VERSION_KEY)).toBeNull();
  });

  it('works without storage', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(readGameVersion()).toBeNull();
    spy.mockRestore();
  });

  it('updates mounted components when the version changes', () => {
    const { result } = renderHook(() => useGameVersion());
    expect(result.current).toBeNull();
    act(() => rememberGameVersion('1.20.1'));
    expect(result.current).toBe('1.20.1');
  });
});
