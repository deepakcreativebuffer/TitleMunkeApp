import {
  extractPaHistoryPage,
  fetchPaHistoryPage,
  historyOwnerParams,
  isNewYorkRecord,
} from '../../src/utils/searchHistory';
import {
  getAgentSearches,
  listSearchHistories,
} from '../../src/api/userAdmin.api';

jest.mock('../../src/api/userAdmin.api', () => ({
  getAgentSearches: jest.fn(),
  listSearchHistories: jest.fn(),
}));

const agentMock = getAgentSearches as jest.Mock;
const listMock = listSearchHistories as jest.Mock;

beforeEach(() => jest.clearAllMocks());

describe('isNewYorkRecord', () => {
  it('flags NY addresses and borough rows', () => {
    expect(isNewYorkRecord({ address: '1 Main St, Albany, NY 12207' })).toBe(true);
    expect(isNewYorkRecord({ address: '5 Ave, Brooklyn' })).toBe(true);
    expect(isNewYorkRecord({ address: 'x', boro: '1' })).toBe(true);
  });
  it('keeps PA rows', () => {
    expect(isNewYorkRecord({ address: '10 Market St, Philadelphia, PA' })).toBe(false);
    expect(isNewYorkRecord(null)).toBe(false);
  });
});

describe('historyOwnerParams', () => {
  it('adds brokerId only for brokers', () => {
    expect(historyOwnerParams('broker', 'b1')).toEqual({
      userType: 'broker',
      userId: 'b1',
      brokerId: 'b1',
    });
    expect(historyOwnerParams('admin', 'a1')).toEqual({
      userType: 'admin',
      userId: 'a1',
    });
  });
  it('spells organisation the backend way', () => {
    expect(historyOwnerParams('Organization', 'o1').userType).toBe('organisation');
  });
  it('omits userId when missing', () => {
    expect(historyOwnerParams(null, null)).toEqual({ userType: '' });
  });
});

describe('extractPaHistoryPage', () => {
  it('reads the GraphQL-ish shape and drops NY rows', () => {
    const res = {
      data: {
        listSearchHistories: {
          items: [{ address: 'Pittsburgh, PA' }, { address: 'Queens' }],
          nextToken: 'n1',
        },
      },
    };
    expect(extractPaHistoryPage(res)).toEqual({
      items: [{ address: 'Pittsburgh, PA' }],
      nextToken: 'n1',
    });
  });
  it('accepts a bare array', () => {
    expect(extractPaHistoryPage([{ address: 'Erie, PA' }])).toEqual({
      items: [{ address: 'Erie, PA' }],
      nextToken: null,
    });
  });
});

describe('fetchPaHistoryPage', () => {
  it('agents: loads /get-agent-searches, newest first, offset paging', async () => {
    agentMock.mockResolvedValue([
      { id: 1, address: 'A, PA', createdAt: '2026-01-01' },
      { id: 2, address: 'B, PA', createdAt: '2026-03-01' },
      { id: 3, address: 'Bronx', createdAt: '2026-04-01' },
      { id: 4, address: 'C, PA', createdAt: '2026-02-01' },
    ]);
    const p1 = await fetchPaHistoryPage('agent', 'u1', { limit: 2 });
    expect(agentMock).toHaveBeenCalledWith('u1', undefined, undefined);
    expect(listMock).not.toHaveBeenCalled();
    expect(p1.items.map(i => i.id)).toEqual([2, 4]);
    expect(p1.nextToken).toBe('2');

    const p2 = await fetchPaHistoryPage('agent', 'u1', {
      limit: 2,
      nextToken: p1.nextToken,
    });
    expect(p2.items.map(i => i.id)).toEqual([1]);
    expect(p2.nextToken).toBeNull();
  });

  it('agents without a user id get an empty page', async () => {
    expect(await fetchPaHistoryPage('agent', null, { limit: 5 })).toEqual({
      items: [],
      nextToken: null,
    });
    expect(agentMock).not.toHaveBeenCalled();
  });

  it('other roles: /list-search-histories with owner params and filters', async () => {
    listMock.mockResolvedValue({
      data: { listSearchHistories: { items: [{ address: 'York, PA' }], nextToken: null } },
    });
    const page = await fetchPaHistoryPage('broker', 'b1', {
      limit: 10,
      nextToken: 't0',
      fromDatetime: '2026-01-01',
    });
    expect(listMock).toHaveBeenCalledWith({
      userType: 'broker',
      userId: 'b1',
      brokerId: 'b1',
      limit: 10,
      fromDatetime: '2026-01-01',
      nextToken: 't0',
    });
    expect(page.items).toHaveLength(1);
  });
});
