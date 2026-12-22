import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toastError, toastInfo, useToasts } from '../store/toastStore';
import { ToastContainer } from './Toast';

beforeEach(() => {
  vi.useFakeTimers();
  useToasts.setState({ toasts: [] });
});
afterEach(() => vi.useRealTimers());

describe('ToastContainer', () => {
  it('keeps live regions mounted and only auto-dismisses non-error messages', () => {
    render(<ToastContainer />);
    const errors = screen.getByRole('alert');
    const infos = screen.getByRole('status');
    act(() => {
      toastError('匯出失敗');
      toastInfo('已完成');
    });
    expect(errors).toHaveTextContent('匯出失敗');
    expect(infos).toHaveTextContent('已完成');
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(errors).toHaveTextContent('匯出失敗');
    expect(infos).not.toHaveTextContent('已完成');
  });
});
