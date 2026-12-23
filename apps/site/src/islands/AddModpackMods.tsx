import { useState } from 'react';
import { Icon } from '../components/Icon';
import { t } from '../i18n/zh-TW';
import { useHydratedCart } from './cartStore';
import { rememberGameVersion } from './gameVersion';

interface AddModpackModsProps {
  /** 已收錄、需要下載翻譯的模組 */
  readonly modIds: readonly string[];
  readonly mcVersion: string;
  /** 整合包自己有翻譯，這些不會進合併資源包 */
  readonly hasOwnText: boolean;
}

/** 整合包頁：把已收錄的模組一次加入合併資源包，給自己又加裝其他模組的玩家 */
export default function AddModpackMods({ modIds, mcVersion, hasOwnText }: AddModpackModsProps) {
  const cart = useHydratedCart();
  const [added, setAdded] = useState(0);
  const missing = modIds.filter((id) => !cart.items.includes(id));
  const allAdded = cart.hydrated && missing.length === 0;

  const add = () => {
    cart.addMany(missing);
    // 合併資源包頁會先選好這個整合包的 Minecraft 版本
    rememberGameVersion(mcVersion);
    setAdded(missing.length);
  };

  return (
    <div className="grid gap-1.5">
      <h3 className="text-sm font-bold">{t.quickAdd.modpackTitle}</h3>
      <p className="text-hint">{t.quickAdd.modpackLead}{hasOwnText && t.quickAdd.ownTextNote}</p>
      {!allAdded && (
        <button type="button" className="btn btn-secondary w-full" disabled={!cart.hydrated} onClick={add}>
          <Icon name="plus" />{t.importMods.addAll(missing.length)}
        </button>
      )}
      <p role="status" className="text-sm font-medium text-link">{allAdded && (added > 0 ? t.quickAdd.added(added) : t.importMods.allAdded)}</p>
      {allAdded && <a className="link inline-flex min-h-11 items-center gap-1 justify-self-start text-sm" href="/pack/">{t.quickAdd.openPack}<Icon name="arrowRight" size={12} /></a>}
    </div>
  );
}
