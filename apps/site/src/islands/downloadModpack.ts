import { z } from 'zod';
import type { ModProject } from '@mlf/core';
import { exportProjects, type ExportResult, questFiles } from '@mlf/core/export';
import { noProtoKey, questApiSchema, questProject, questTranslations } from '@mlf/core/ftbquests';
import {
  type CatalogModpack, catalogModpackSchema, includedModIds, isValidNamespace, type KubejsData, kubejsProjects, langRecordSchema, modpackRef,
  type QuestData, resolvedModpackModSchema, type ResolvedModpackMod,
} from '@mlf/core/modpack';
import { modpackApiUrl } from '../lib/config';
import { fetchModData, type ModPayload, payloadToProject } from './downloadPack';

type FetchLike = NonNullable<Parameters<typeof fetchModData>[1]>;

export interface ModpackPayload {
  readonly meta: CatalogModpack;
  readonly mods: readonly ResolvedModpackMod[];
  readonly kubejs: KubejsData;
  /** FTB 任務文字；只在 supported 時存在 */
  readonly ftbquests?: QuestData;
}

/** 命名空間會成為資源包路徑 assets/<ns>/lang/，不合法者整份 payload 視為無效 */
const namespace = z.string().refine(isValidNamespace, { message: '命名空間不合法' });

/** 任務的 layout 決定 config/ 底下的輸出路徑，只接受 single／split；key 必須符合 FTB 任務 key 規則 */
const payloadSchema = z.object({
  version: z.literal(1),
  meta: catalogModpackSchema,
  mods: z.array(resolvedModpackModSchema),
  kubejs: noProtoKey.pipe(z.record(namespace, z.object({ en_us: langRecordSchema, zh_tw: langRecordSchema }))),
  ftbquests: questApiSchema.optional(),
});

export async function fetchModpackData(id: string, fetchImpl: FetchLike = fetch): Promise<ModpackPayload> {
  const res = await fetchImpl(modpackApiUrl(id));
  if (!res.ok) throw new Error(`HTTP ${res.status} for modpack ${id}`);
  const body = payloadSchema.parse(await res.json());
  if (body.meta.id !== id) throw new Error(`modpack payload id mismatch: requested ${id}, got ${body.meta.id}`);
  const quests = body.ftbquests?.status === 'supported'
    ? { layout: body.ftbquests.layout, en: body.ftbquests.en_us, zh: body.ftbquests.zh_tw }
    : undefined;
  return {
    meta: body.meta,
    mods: body.mods,
    kubejs: Object.fromEntries(Object.entries(body.kubejs).map(([ns, texts]) => [ns, { en: texts.en_us, zh: texts.zh_tw }])),
    ...(quests ? { ftbquests: quests } : {}),
  };
}

/** 取得整合包中已收錄的模組（內建繁中者不需翻譯資料，略過）；每個 modId 只請求一次，已下架（404）的模組略過 */
export async function fetchIncludedMods(pack: ModpackPayload, fetchImpl: FetchLike = fetch): Promise<ModPayload[]> {
  const payloads = await Promise.all(includedModIds(pack.mods, { includeBuiltin: false }).map((id) => fetchModData(id, fetchImpl)));
  return payloads.filter((p): p is ModPayload => p !== null);
}

export function modpackPackFileName(id: string, mcVersion: string): string {
  return `${id}-zh_tw-${mcVersion}.zip`;
}

/** 未翻譯的 KubeJS 條目不寫入：遊戲本來就會退回 KubeJS 自己的英文，寫入只會蓋掉既有的中文 */
function translatedOnly(project: ModProject): ModProject {
  return { ...project, entries: project.entries.filter((e) => e.target !== '') };
}

/** 已收錄模組（含手冊）＋ KubeJS 譯文合成一個資源包，下載的檔案本身就是資源包；資源包格式（pack.mcmeta）依整合包的 Minecraft 版本；沒有任何內容時為 null */
export async function buildModpackResourcePack(pack: ModpackPayload, mods: readonly ModPayload[]): Promise<ExportResult | null> {
  const projects = [
    ...mods.map((m) => payloadToProject(m, pack.meta.source.mcVersion)),
    ...kubejsProjects(modpackRef(pack.meta), pack.kubejs, 0).map(translatedOnly),
  ];
  if (projects.length === 0) return null;
  const result = await exportProjects(projects, {
    kind: 'merged-pack',
    untranslated: 'keep-source',
    mcVersion: pack.meta.source.mcVersion,
    description: `ModLangForge 繁中翻譯 · ${pack.meta.name} · ${new Date().toISOString().slice(0, 10)}`,
  });
  return { fileName: modpackPackFileName(pack.meta.id, pack.meta.source.mcVersion), blob: result.blob };
}

/** FTB 任務翻譯檔（只含已翻譯條目，未翻譯的由遊戲退回英文）；沒有已翻條目或不支援任務時為 null */
export function buildModpackQuestFile(pack: ModpackPayload): ExportResult | null {
  if (!pack.ftbquests) return null;
  const translations = questTranslations(questProject(modpackRef(pack.meta), pack.ftbquests, 0));
  return questFiles([{ modpackId: pack.meta.id, layout: pack.ftbquests.layout, translations }])[0] ?? null;
}
