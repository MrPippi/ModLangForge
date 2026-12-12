interface Props {
  readonly src: string | null;
  readonly name: string;
  /** 顯示尺寸（px） */
  readonly size: number;
  readonly className?: string;
  /** 首屏的圖示不延遲載入 */
  readonly eager?: boolean;
}

/** 由名稱算出固定色相，讓沒有圖示的模組各有自己的底色 */
function hueOf(name: string): number {
  return Array.from(name).reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
}

/** 模組圖示；名稱已在旁邊顯示，所以圖片不另加替代文字。沒有圖示時顯示名稱首字 */
export function ModIcon({ src, name, size, className = '', eager = false }: Props) {
  const box = `inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[22%] ${className}`;
  if (src) {
    return <img src={src} alt="" width={size} height={size} loading={eager ? 'eager' : 'lazy'} decoding="async" className={`${box} bg-surface-2 object-contain`} />;
  }
  const hue = hueOf(name);
  const background = `linear-gradient(135deg, hsl(${hue} 45% 46%), hsl(${hue} 50% 32%))`;
  return (
    <span aria-hidden="true" className={`${box} font-black text-white`} style={{ width: size, height: size, fontSize: Math.round(size * 0.42), background }}>
      {name.trim().replace(/^\W+/, '').charAt(0).toUpperCase() || '?'}
    </span>
  );
}
