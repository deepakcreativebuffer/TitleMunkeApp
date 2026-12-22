import { logAudit } from '../../src/services/audit';
import { createAuditLog } from '../../src/api/userAdmin.api';

const state: any = { user: { user: null } };
jest.mock('../../src/store', () => ({ store: { getState: () => state } }));
jest.mock('../../src/api/userAdmin.api', () => ({
  createAuditLog: jest.fn(() => Promise.resolve()),
}));

beforeEach(() => jest.clearAllMocks());

it('writes the same payload as the web handleCreateAuditLog', () => {
  state.user.user = { sub: 'u1', email: 'a@b.com', groups: ['agent'] };
  logAudit('SEARCH', { address: '1 Main St, PA' });
  expect(createAuditLog).toHaveBeenCalledWith({
    userId: 'u1',
    email: 'a@b.com',
    log_action: 'SEARCH',
    detail: JSON.stringify({ address: '1 Main St, PA' }),
    isAgent: true,
    userType: 'agent',
  });
});

it('marks brokers as non-agent', () => {
  state.user.user = { sub: 'b1', email: 'b@b.com', groups: ['broker'] };
  logAudit('AGENT_CREATE', { detail: 'Broker has created the agent' });
  expect((createAuditLog as jest.Mock).mock.calls[0][0]).toMatchObject({
    isAgent: false,
    userType: 'broker',
  });
});

it('does nothing when signed out', () => {
  state.user.user = null;
  logAudit('SEARCH', {});
  expect(createAuditLog).not.toHaveBeenCalled();
});
