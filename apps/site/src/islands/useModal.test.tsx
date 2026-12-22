import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Modal } from '../translator/ui/Modal';

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>開啟</button>
      {open && (
        // 每次 render 都是新的 onClose，焦點仍不可跳動
        <Modal title="測試" onClose={() => setOpen(false)}>
          <input data-autofocus aria-label="欄位" />
          <button type="button">完成</button>
        </Modal>
      )}
    </>
  );
}

describe('Modal focus handling', () => {
  it('focuses the autofocus target, restores the opener on Escape, every time', async () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: '開啟' });
    for (let round = 0; round < 2; round += 1) {
      await userEvent.click(opener);
      expect(screen.getByLabelText('欄位')).toHaveFocus();
      expect(document.documentElement.style.overflow).toBe('hidden');
      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(opener).toHaveFocus();
      expect(document.documentElement.style.overflow).toBe('');
    }
  });

  it('keeps Tab inside the dialog', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: '開啟' }));
    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByLabelText('欄位')).toHaveFocus();
    screen.getByRole('dialog').focus();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole('button', { name: '完成' })).toHaveFocus();
  });
});
