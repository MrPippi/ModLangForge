import { afterEach, describe, expect, it } from 'vitest';
import { bindMenuDismiss } from './dismissMenu';

let unbind = () => {};
afterEach(() => {
  unbind();
  document.body.innerHTML = '';
});

function setup() {
  document.body.innerHTML = '<details open><summary>更多</summary><a href="#a">關於</a></details><button>外面</button>';
  const details = document.querySelector('details')!;
  unbind = bindMenuDismiss(details);
  return { details, link: document.querySelector('a')!, outside: document.querySelector('button')! };
}

describe('bindMenuDismiss', () => {
  it('stays open while focus moves inside, closes when it leaves', () => {
    const { details, link, outside } = setup();
    details.querySelector('summary')!.focus();
    link.focus();
    expect(details.open).toBe(true);
    outside.focus();
    expect(details.open).toBe(false);
  });

  it('closes on outside pointerdown and on Escape, returning focus', () => {
    const { details, link, outside } = setup();
    outside.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(details.open).toBe(false);
    details.open = true;
    link.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')).toHaveFocus();
  });
});
