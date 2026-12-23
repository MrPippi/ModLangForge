/** 檔案不是整合包，或已損毀 */
export class PackFileError extends Error {
  constructor(options?: { cause?: unknown }) {
    super('unreadable pack file', options);
    this.name = 'PackFileError';
  }
}
