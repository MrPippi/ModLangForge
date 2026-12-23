import type { AdminModRequest, ModRequest, NewRequest, RequestRepo, RequestRecord } from './types';

interface ListRow {
  readonly id: number;
  readonly platform: ModRequest['platform'];
  readonly slug: string;
  readonly name: string;
  readonly created_at: string;
  readonly votes: number;
  readonly voted: number;
}

/** 停權使用者的票不計入 */
const COUNTED_VOTES = `SELECT v.request_id, COUNT(*) AS votes FROM mod_request_votes v
  JOIN users u ON u.id = v.user_id AND u.banned = 0 GROUP BY v.request_id`;

async function list(db: D1Database, userId: number | null, limit: number): Promise<ModRequest[]> {
  const { results } = await db
    .prepare(`SELECT r.id, r.platform, r.slug, r.name, r.created_at, c.votes,
                EXISTS (SELECT 1 FROM mod_request_votes m WHERE m.request_id = r.id AND m.user_id = ?1) AS voted
              FROM mod_requests r JOIN (${COUNTED_VOTES}) c ON c.request_id = r.id
              WHERE r.status = 'open'
              ORDER BY c.votes DESC, r.id
              LIMIT ?2`)
    .bind(userId, limit)
    .all<ListRow>();
  return results.map((r) => ({ id: r.id, platform: r.platform, slug: r.slug, name: r.name, createdAt: r.created_at, votes: r.votes, voted: r.voted === 1 }));
}

async function listAll(db: D1Database, limit: number): Promise<AdminModRequest[]> {
  const { results } = await db
    .prepare(`SELECT r.id, r.platform, r.slug, r.name, r.created_at, r.status, COALESCE(c.votes, 0) AS votes
              FROM mod_requests r LEFT JOIN (${COUNTED_VOTES}) c ON c.request_id = r.id
              ORDER BY r.id DESC LIMIT ?`)
    .bind(limit)
    .all<Omit<ListRow, 'voted'> & Pick<AdminModRequest, 'status'>>();
  return results.map((r) => ({ id: r.id, platform: r.platform, slug: r.slug, name: r.name, createdAt: r.created_at, votes: r.votes, status: r.status }));
}

const insertVote = (db: D1Database, userId: number, now: string, where: string, args: readonly (string | number)[]) =>
  db.prepare(`INSERT INTO mod_request_votes (request_id, user_id, created_at)
              SELECT id, ?1, ?2 FROM mod_requests WHERE status = 'open' AND ${where}
              ON CONFLICT DO NOTHING`).bind(userId, now, ...args);

async function createWithVote(db: D1Database, r: NewRequest): Promise<RequestRecord> {
  // batch 為單一交易：兩人同時許同一個願時，後到的只會多一票
  const results = await db.batch<RequestRecord>([
    db.prepare(`INSERT INTO mod_requests (platform, slug, name, created_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5)
                ON CONFLICT (platform, slug) DO NOTHING`).bind(r.platform, r.slug, r.name, r.userId, r.now),
    insertVote(db, r.userId, r.now, 'platform = ?3 AND slug = ?4', [r.platform, r.slug]),
    db.prepare('SELECT id, status FROM mod_requests WHERE platform = ? AND slug = ?').bind(r.platform, r.slug),
  ]);
  const stored = results[2]?.results[0];
  if (!stored) throw new Error('create request returned no row');
  return stored;
}

export function createD1Requests(db: D1Database): RequestRepo {
  const isOpen = async (id: number): Promise<boolean> =>
    (await db.prepare(`SELECT 1 AS hit FROM mod_requests WHERE id = ? AND status = 'open'`).bind(id).first()) !== null;
  return {
    list: (userId, limit) => list(db, userId, limit),
    listAll: (limit) => listAll(db, limit),
    find: ({ platform, slug }) => db.prepare('SELECT id, status FROM mod_requests WHERE platform = ? AND slug = ?').bind(platform, slug).first<RequestRecord>(),
    createWithVote: (r) => createWithVote(db, r),
    async vote(id, userId, now) {
      await insertVote(db, userId, now, 'id = ?3', [id]).run();
      return isOpen(id);
    },
    async unvote(id, userId) {
      await db.prepare('DELETE FROM mod_request_votes WHERE request_id = ? AND user_id = ?').bind(id, userId).run();
      return isOpen(id);
    },
    async setStatus(id, status) {
      const result = await db.prepare('UPDATE mod_requests SET status = ? WHERE id = ?').bind(status, id).run();
      return result.meta.changes > 0;
    },
  };
}
