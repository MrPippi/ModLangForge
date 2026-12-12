import { t } from '../i18n/zh-TW';
import { useHydratedCart } from './cartStore';

/** 絕對定位於導覽連結右上角，水合後出現不會推擠版面 */
export default function CartBadge() {
  const { items } = useHydratedCart();
  if (items.length === 0) return null;
  return (
    <>
      <span
        aria-hidden="true"
        className="absolute top-1 right-0.5 min-w-4.5 rounded-full bg-primary px-1.5 text-center text-[11px] leading-4.5 font-bold text-on-primary tabular-nums lg:static lg:top-auto lg:right-auto"
      >
        {items.length}
      </span>
      <span className="sr-only">{t.common.cartCount(items.length)}</span>
    </>
  );
}
