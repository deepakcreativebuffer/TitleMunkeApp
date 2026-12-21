import {useCallback, useMemo, useState} from 'react';
import {deleteUser, restoreUser} from '../api/userAdmin.api';
import {errorMessage, notify} from '../utils/notify';

// Single-user soft delete / restore, the web's per-row Trash / Restore action
// (useDeleteUser / useRestoreUser): DELETE /delete-user and PUT /undelete-user,
// both with { userId, email, userType }. A deleted user keeps status DELETED
// and can be restored, so deactivate = delete and activate = restore.

export type ManagedUserType = 'admin' | 'organisation' | 'broker' | 'agent';
export type ManagedUser = {id: string; email: string; name?: string};

const LABEL: Record<ManagedUserType, string> = {
  admin: 'admin',
  organisation: 'organization',
  broker: 'broker',
  agent: 'agent',
};

export const isDeletedStatus = (status?: string) =>
  String(status ?? '').toUpperCase() === 'DELETED';

export const useDeleteRestoreUser = (onDone: () => void) => {
  const [pending, setPending] = useState<{
    mode: 'delete' | 'restore';
    user: ManagedUser;
    userType: ManagedUserType;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const askDelete = useCallback(
    (user: ManagedUser, userType: ManagedUserType) =>
      setPending({mode: 'delete', user, userType}),
    [],
  );
  const askRestore = useCallback(
    (user: ManagedUser, userType: ManagedUserType) =>
      setPending({mode: 'restore', user, userType}),
    [],
  );

  const confirm = useCallback(async () => {
    if (!pending) {
      return;
    }
    const {mode, user, userType} = pending;
    setBusy(true);
    try {
      const body = {userId: user.id, email: user.email, userType};
      if (mode === 'delete') {
        await deleteUser(body);
      } else {
        await restoreUser(body);
      }
      setPending(null);
      notify(
        mode === 'delete'
          ? 'Record deleted successfully.'
          : 'Record restored successfully.',
      );
      onDone();
    } catch (e) {
      notify(
        errorMessage(
          e,
          mode === 'delete' ? 'Could not delete this user.' : 'Could not restore this user.',
        ),
        mode === 'delete' ? 'Delete failed' : 'Restore failed',
      );
    } finally {
      setBusy(false);
    }
  }, [pending, onDone]);

  // Props for <ConfirmModal />.
  const modalProps = useMemo(() => {
    const who = pending?.user.name?.trim() || `this ${LABEL[pending?.userType ?? 'agent']}`;
    const kind = LABEL[pending?.userType ?? 'agent'];
    const Kind = kind.charAt(0).toUpperCase() + kind.slice(1);
    const isDelete = pending?.mode !== 'restore';
    return {
      visible: !!pending,
      title: isDelete ? `Delete ${Kind}` : `Restore ${Kind}`,
      message: isDelete
        ? `Are you sure you want to delete ${who}? They will lose access, and you can restore them later from the Deleted filter.`
        : `Are you sure you want to restore ${who}? They will be able to sign in again.`,
      confirmLabel: isDelete ? 'Delete' : 'Restore',
      danger: isDelete,
      loading: busy,
      onConfirm: confirm,
      onCancel: () => (busy ? null : setPending(null)),
    };
  }, [pending, busy, confirm]);

  return {askDelete, askRestore, modalProps};
};
