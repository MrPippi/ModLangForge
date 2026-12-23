import type { ProjectRef, RequestStatus } from '@mlf/core/request';
import type { LoginProvider, Role, SuggestionStatus } from '@mlf/core/review';
import type { ReviewRepo } from './reviewTypes';

export interface NewSuggestion {
  readonly modId: string;
  readonly key: string;
  readonly baseTarget: string | null;
  readonly proposed: string;
  readonly note: string | null;
  readonly formatWarning: boolean;
  readonly authorUserId: number | null;
  readonly authorHash: string;
  readonly createdAt: string;
}

export interface StoredSuggestion extends NewSuggestion {
  readonly id: number;
  readonly status: 'pending';
}

export type AuthorRef = { readonly userId: number } | { readonly hash: string };

export interface MySuggestion {
  readonly id: number;
  readonly modId: string;
  readonly key: string;
  readonly proposed: string;
  readonly status: SuggestionStatus;
  readonly reviewNote: string | null;
  readonly createdAt: string;
  readonly reviewedAt: string | null;
}

/** rate_events 保留 24 小時，寫入新事件時順便清除更舊的列 */
export const RATE_RETENTION_MS = 24 * 60 * 60 * 1000;

export interface SuggestionRepo {
  /** 同主體（authorUserId ?? authorHash）對同 mod/key 已有 pending 時覆蓋該列，否則新增；單一交易 */
  upsertPending(s: NewSuggestion): Promise<StoredSuggestion>;
  /** 原子操作：視窗內未達上限才記錄一次並回傳 true */
  tryConsumeRate(subject: string, at: Date, limit: number, windowMs: number): Promise<boolean>;
  listByAuthor(author: AuthorRef, limit: number): Promise<MySuggestion[]>;
}

export interface BlockRecord {
  readonly subject: string;
  readonly reason: string | null;
  readonly createdAt: string;
}

export interface BlockRepo {
  isBlocked(subjects: readonly string[]): Promise<boolean>;
  list(limit: number): Promise<BlockRecord[]>;
  /** 已存在時只更新理由 */
  add(subject: string, reason: string | null, nowIso: string): Promise<void>;
  remove(subject: string): Promise<boolean>;
}

export interface ContributorSummary {
  readonly id: number;
  readonly displayName: string;
  readonly minecraftUuid: string | null;
  readonly published: number;
  readonly mods: number;
  /** 最多 3 個已發布數最多的模組 id（數量相同依 id） */
  readonly topMods: readonly string[];
}
export interface ContributorModCount { readonly modId: string; readonly count: number }
export interface ContributorProfile {
  readonly id: number;
  readonly displayName: string;
  readonly minecraftName: string | null;
  readonly minecraftUuid: string | null;
  readonly minecraftVerified: boolean;
  readonly published: number;
  readonly mods: readonly ContributorModCount[];
}
export interface ContributorRepo {
  ranking(input: { readonly modId: string | null; readonly limit: number }): Promise<ContributorSummary[]>;
  profile(id: number, modLimit: number): Promise<ContributorProfile | null>;
}

/** 審核者負責的模組；空清單代表沒有限制 */
export interface ReviewScopeRepo {
  list(userId: number): Promise<string[]>;
  /** 整份取代（去除重複）；單一 batch */
  replace(userId: number, modIds: readonly string[], now: string): Promise<void>;
}

export interface ModRequest extends ProjectRef {
  readonly id: number;
  readonly name: string;
  readonly createdAt: string;
  readonly votes: number;
  /** 目前使用者是否投過票；未登入一律 false */
  readonly voted: boolean;
}
export interface AdminModRequest extends Omit<ModRequest, 'voted'> { readonly status: RequestStatus }
export interface NewRequest extends ProjectRef { readonly name: string; readonly userId: number; readonly now: string }
export interface RequestRecord { readonly id: number; readonly status: RequestStatus }
export interface RequestRepo {
  /** 開放中且至少有一票的許願，票數多的在前 */
  list(userId: number | null, limit: number): Promise<ModRequest[]>;
  /** 管理用：含已隱藏與沒有票的許願，最新的在前 */
  listAll(limit: number): Promise<AdminModRequest[]>;
  find(ref: ProjectRef): Promise<RequestRecord | null>;
  /** 新增許願並投一票；已存在時只投票，隱藏中的不投票 */
  createWithVote(r: NewRequest): Promise<RequestRecord>;
  /** 許願不存在或已隱藏時回傳 false；重複投票不會多算 */
  vote(id: number, userId: number, now: string): Promise<boolean>;
  unvote(id: number, userId: number): Promise<boolean>;
  setStatus(id: number, status: RequestStatus): Promise<boolean>;
}

export interface Repos {
  readonly requests: RequestRepo;
  readonly suggestions: SuggestionRepo;
  readonly blocks: BlockRepo;
  readonly users: UserRepo;
  readonly review: ReviewRepo;
  readonly contributors: ContributorRepo;
  readonly reviewScopes: ReviewScopeRepo;
}

export interface UserRecord { id: number; displayName: string; role: Role; isPublic: boolean; banned: boolean; sessionVersion: number; createdAt: string }
export interface NewIdentity { provider: LoginProvider; providerUserId: string; username: string | null }
export interface IdentityRecord extends NewIdentity { linkedAt: string }
export interface UserProfile {
  readonly id: number;
  readonly displayName: string;
  readonly isPublic: boolean;
  readonly minecraftName: string | null;
  readonly minecraftUuid: string | null;
  readonly minecraftVerified: boolean;
}
export interface ProfilePatch { readonly displayName?: string; readonly isPublic?: boolean }
export interface MinecraftProfile { readonly name: string; readonly uuid: string }
export interface AdminUserView { id: number; displayName: string; role: Role; banned: boolean; isPublic: boolean; createdAt: string; identities: readonly { provider: string; username: string | null }[]; reviewMods: readonly string[] }
export type LinkOutcome = 'linked' | 'already' | 'taken' | 'provider_linked';
export interface UserRepo {
  findById(id: number): Promise<UserRecord | null>;
  findByIdentity(provider: LoginProvider, providerUserId: string): Promise<UserRecord | null>;
  hasAdmin(): Promise<boolean>;
  create(input: { displayName: string; role: Role; identity: NewIdentity; now: string }): Promise<UserRecord>;
  linkIdentity(userId: number, identity: NewIdentity, now: string): Promise<LinkOutcome>;
  listIdentities(userId: number): Promise<IdentityRecord[]>;
  search(query: string, limit: number): Promise<AdminUserView[]>;
  /** 同時遞增 session_version */
  setRole(id: number, role: Role): Promise<UserRecord | null>;
  /** 同時遞增 session_version */
  setBanned(id: number, banned: boolean): Promise<UserRecord | null>;
  getProfile(id: number): Promise<UserProfile | null>;
  /** 只改傳入的欄位；不遞增 session_version（session 只存 id） */
  updateProfile(id: number, patch: ProfilePatch): Promise<UserProfile | null>;
  /** null 清除；minecraft_verified 一律 0（3.1 才會驗證） */
  setMinecraft(id: number, profile: MinecraftProfile | null): Promise<UserProfile | null>;
}
