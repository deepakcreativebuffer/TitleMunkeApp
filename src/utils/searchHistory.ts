import { getAgentSearches, listSearchHistories } from '../api/userAdmin.api';

// Helpers shared by every screen that reads /list-search-histories
// (dashboard recents, Search recents, Search History).

// The PA history endpoint can still return New York searches. Same rule as
// the web (common/history.jsx isNewYorkRecord): NY lives in its own history.
export const isNewYorkRecord = (h: any): boolean => {
  const addr = String(h?.address ?? '');
  return (
    /,?\s*(NY|New York)\b/i.test(addr) ||
    /\b(Brooklyn|Queens|Manhattan|Bronx|Staten Island)\b/i.test(addr) ||
    Boolean(h?.boro) ||
    Boolean(h?.borough)
  );
};

// Rows + cursor from one response ({data: {listSearchHistories: {items,
// nextToken}}}), with NY rows removed.
export const extractPaHistoryPage = (
  res: any,
): { items: any[]; nextToken: string | null } => {
  const node = res?.data?.listSearchHistories ?? res?.listSearchHistories;
  const raw: any[] =
    node?.items ??
    res?.items ??
    res?.data?.items ??
    (Array.isArray(res) ? res : []);
  const nextToken = node?.nextToken ?? res?.nextToken ?? null;
  return { items: raw.filter(h => !isNewYorkRecord(h)), nextToken };
};

// Who-is-asking fields for /list-search-histories, same as the web
// (GeneralSearch / history.jsx): brokerId only for brokers, and the role
// spelled the way the backend expects ("organisation").
export const historyOwnerParams = (
  role: string | null | undefined,
  userId: string | null | undefined,
): { userType: string; userId?: string; brokerId?: string } => {
  const r = String(role ?? '').toLowerCase();
  const userType = r === 'organization' ? 'organisation' : r;
  return {
    userType,
    ...(userId ? { userId } : {}),
    ...(userType === 'broker' && userId ? { brokerId: userId } : {}),
  };
};

// One page of the signed-in user's PA history, the way the web loads it:
// agents → GET /get-agent-searches (web common/history.jsx; /list-search-histories
// returns nothing for agents), everyone else → /list-search-histories. The agent
// endpoint returns the whole list at once, so it is paged here with an offset
// cursor to keep "load more" working the same on every screen. NY rows hidden.
export const fetchPaHistoryPage = async (
  role: string | null | undefined,
  userId: string | null | undefined,
  opts: {
    limit: number;
    nextToken?: string | null;
    fromDatetime?: string;
    toDatetime?: string;
  },
): Promise<{ items: any[]; nextToken: string | null }> => {
  const { limit, nextToken, fromDatetime, toDatetime } = opts;
  if (String(role ?? '').toLowerCase() === 'agent') {
    if (!userId) {
      return { items: [], nextToken: null };
    }
    const res: any = await getAgentSearches(userId, fromDatetime, toDatetime);
    const all: any[] = (
      Array.isArray(res) ? res : res?.items ?? res?.data ?? []
    ).filter((h: any) => !isNewYorkRecord(h));
    const time = (h: any) =>
      new Date(h?.createdAt ?? h?.created_at ?? 0).getTime() || 0;
    all.sort((a, b) => time(b) - time(a));
    const start = Number(nextToken) || 0;
    const end = start + limit;
    return {
      items: all.slice(start, end),
      nextToken: end < all.length ? String(end) : null,
    };
  }
  const res = await listSearchHistories({
    ...historyOwnerParams(role, userId),
    limit,
    ...(fromDatetime ? { fromDatetime } : {}),
    ...(toDatetime ? { toDatetime } : {}),
    ...(nextToken ? { nextToken } : {}),
  });
  return extractPaHistoryPage(res);
};

// usePaginatedFetch extractor for fetchPaHistoryPage (already {items, nextToken}).
export const samePage = (p: { items: any[]; nextToken: string | null }) => p;
