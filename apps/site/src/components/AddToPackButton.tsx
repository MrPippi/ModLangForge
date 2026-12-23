import { t } from '../i18n/zh-TW';
import { useCart } from '../islands/cartStore';
import { Icon } from './Icon';

interface AddToPackButtonProps {
  readonly modId: string;
  readonly name: string;
}

/** 目錄裡的「＋」：加入或移出合併資源包。清單從瀏覽器載入前先停用，避免蓋掉原本的內容 */
export function AddToPackButton({ modId, name }: AddToPackButtonProps) {
  const hydrated = useCart((s) => s.hydrated);
  const inPack = useCart((s) => s.items.includes(modId));
  const add = useCart((s) => s.add);
  const remove = useCart((s) => s.remove);
  return (
    <button
      type="button"
      className="icon-btn relative z-1 border border-line-strong aria-pressed:border-primary-line aria-pressed:bg-primary-soft aria-pressed:text-link"
      aria-pressed={inPack}
      aria-label={t.quickAdd.button(name)}
      title={inPack ? t.download.inPack : t.download.addToPack}
      disabled={!hydrated}
      onClick={() => (inPack ? remove(modId) : add(modId))}
    >
      <Icon name={inPack ? 'check' : 'plus'} size={15} />
    </button>
  );
}
