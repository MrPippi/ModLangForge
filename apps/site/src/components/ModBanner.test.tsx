import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ModBanner } from './ModBanner';

describe('ModBanner', () => {
  it('lazy-loads by default and eager-loads above the fold', () => {
    const { container, rerender } = render(<ModBanner src="/mod-banners/a.webp" name="A" fallback="none" />);
    expect(container.querySelector('img')?.getAttribute('loading')).toBe('lazy');
    rerender(<ModBanner src="/mod-banners/a.webp" name="A" fallback="none" eager />);
    expect(container.querySelector('img')?.getAttribute('loading')).toBe('eager');
  });

  it('gives only the eager banner a high fetch priority', () => {
    const { container, rerender } = render(<ModBanner src="/mod-banners/a.webp" name="A" fallback="none" eager />);
    expect(container.querySelector('img')).toHaveAttribute('fetchpriority', 'high');
    rerender(<ModBanner src="/mod-banners/a.webp" name="A" fallback="none" />);
    expect(container.querySelector('img')).not.toHaveAttribute('fetchpriority');
  });

  it('uses the small image when asked', () => {
    const { container } = render(<ModBanner src="/mod-banners/a.webp" name="A" fallback="none" small />);
    expect(container.querySelector('img')).toHaveAttribute('src', '/mod-banners/small/a.webp');
  });

  it('has a small image for every banner', () => {
    const dir = join(import.meta.dirname, '../../public/mod-banners');
    const webp = (path: string) => readdirSync(path).filter((f) => f.endsWith('.webp')).sort();
    expect(webp(join(dir, 'small'))).toEqual(webp(dir));
  });

  it('renders nothing without a banner when fallback is none', () => {
    const { container } = render(<ModBanner src={null} name="A" fallback="none" />);
    expect(container).toBeEmptyDOMElement();
  });
});
