/** 由整合包 id 算出固定的色相，讓每個整合包的橫幅色調不同 */
export function packHue(id: string): number {
  return [...id].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 360, 7);
}
