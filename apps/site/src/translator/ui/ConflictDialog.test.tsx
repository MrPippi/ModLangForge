import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useWorkspace } from '../store/workspaceStore';
import { ConflictDialog } from './ConflictDialog';

const initial = useWorkspace.getState();
afterEach(() => useWorkspace.setState(initial, true));

describe('ConflictDialog', () => {
  it('treats Escape as skipping the incoming file', async () => {
    const resolveConflict = vi.fn(async () => {});
    const conflict = { modId: 'alpha', name: 'Alpha', jarName: 'alpha.jar' };
    useWorkspace.setState({ pendingConflicts: [conflict] as never, resolveConflict });
    render(<ConflictDialog />);
    expect(screen.getByRole('dialog')).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(resolveConflict).toHaveBeenCalledWith('alpha', 'skip');
  });
});
