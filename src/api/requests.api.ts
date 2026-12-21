import api from './api';

// Join/leave request actions the Requests screen needs beyond the list +
// approve/reject/withdraw calls in userAdmin.api.ts. Same endpoints and bodies
// as the web (service/userAdmin.js).

// "My Requests" → Retry (web buildRetryPayload): re-sends the request to the
// same broker (agent) or organisation (broker).
export const retryJoinRequest = (data: {
  requestId: string | number;
  userType: 'broker' | 'organisation';
  userId: string | number;
  message?: string;
}) =>
  api.post('/add-request-to-join-user', {
    actionType: 'retry',
    requestId: data.requestId,
    userType: data.userType,
    userId: data.userId,
    ...(data.message ? { message: data.message } : {}),
  }) as unknown as Promise<any>;

// "My Requests" → Bulk Delete (web requestBulkDelete).
export const deleteBulkRequests = (
  requestsToDelete: { userType: string; userId: number; requestId: number }[],
) =>
  api.post('/delete-bulk-requests', {
    requestsToDelete,
  }) as unknown as Promise<any>;
