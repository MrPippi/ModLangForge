import { parseProjectUrl, type RequestPlatform } from '@mlf/core/request';
import { apiGet, apiSend, type ApiResult, type FetchLike } from '../islands/api';

export interface ModRequest {
  readonly id: number;
  readonly platform: RequestPlatform;
  readonly slug: string;
  readonly name: string;
  readonly createdAt: string;
  readonly votes: number;
  readonly voted: boolean;
  /** 有值代表本站已收錄 */
  readonly modId: string | null;
}

export type CreateResult = { readonly kind: 'covered'; readonly modId: string } | { readonly kind: 'requested'; readonly id: number };

export const listRequests = (fetchImpl: FetchLike = fetch): Promise<ApiResult<{ requests: ModRequest[] }>> => apiGet('/api/v1/requests', fetchImpl);

export const createRequest = (url: string, fetchImpl: FetchLike = fetch): Promise<ApiResult<CreateResult>> => apiSend('/api/v1/requests', 'POST', { url }, fetchImpl);

export const setVote = (id: number, on: boolean, fetchImpl: FetchLike = fetch): Promise<ApiResult<{ voted: boolean }>> =>
  apiSend(`/api/v1/requests/${id}/vote`, on ? 'PUT' : 'DELETE', undefined, fetchImpl);

/** 投票後的新清單；順序不變，避免按下去的項目跳走 */
export function withVote(list: readonly ModRequest[], id: number, voted: boolean): readonly ModRequest[] {
  return list.map((r) => (r.id === id && r.voted !== voted ? { ...r, voted, votes: Math.max(0, r.votes + (voted ? 1 : -1)) } : r));
}

export function projectUrl({ platform, slug }: Pick<ModRequest, 'platform' | 'slug'>): string {
  const path = encodeURIComponent(slug);
  return platform === 'modrinth' ? `https://modrinth.com/mod/${path}` : `https://www.curseforge.com/minecraft/mc-mods/${path}`;
}

const NAME_MAX = 100;

/** ?q= 參數：從搜尋或匯入帶過來的模組名稱 */
export function wantedName(search: string): string {
  return (new URLSearchParams(search).get('q') ?? '').trim().slice(0, NAME_MAX);
}

/** ?url= 參數：匯入整合包時帶過來的模組頁網址；不是模組頁時忽略 */
export function prefilledUrl(search: string): string {
  const url = new URLSearchParams(search).get('url') ?? '';
  return parseProjectUrl(url) === null ? '' : url;
}

export function platformSearchUrl(platform: RequestPlatform, name: string): string {
  const q = encodeURIComponent(name);
  return platform === 'modrinth' ? `https://modrinth.com/discover/mods?q=${q}` : `https://www.curseforge.com/minecraft/search?class=mc-mods&search=${q}`;
}
