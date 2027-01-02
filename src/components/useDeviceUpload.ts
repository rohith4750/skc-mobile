import { useCallback, useEffect, useState } from 'react';
import { DeviceRecordKind, useImportDeviceRecordsMutation } from '../services/sharedRecordsApi';
import { uploadDeviceRecords } from '../utils/deviceRecords';
import { useToast } from './Toast';

const ALL_KINDS: DeviceRecordKind[] = ['vessels', 'feedback', 'packages', 'prep'];

/**
 * Sends records that are still only on this phone to the server.
 * `failed` stays true while some could not be sent; they are kept and tried again next time.
 */
export const useDeviceUpload = (kind: DeviceRecordKind | 'all', enabled = true) => {
  const { showToast } = useToast();
  const [importRecords] = useImportDeviceRecordsMutation();
  const [failed, setFailed] = useState(false);

  const run = useCallback(async () => {
    const results = await Promise.allSettled(
      (kind === 'all' ? ALL_KINDS : [kind]).map((k) =>
        uploadDeviceRecords(k, (sendKind, records) => importRecords({ kind: sendKind, records }).unwrap())
      )
    );
    setFailed(results.some((r) => r.status === 'rejected'));
    const rejected = results.reduce((sum, r) => sum + (r.status === 'fulfilled' ? r.value : 0), 0);
    if (rejected > 0) showToast(`${rejected} old ${rejected === 1 ? 'record' : 'records'} could not be moved to the shared list`, 'error');
  }, [kind, importRecords, showToast]);

  useEffect(() => {
    if (enabled) run();
  }, [enabled, run]);

  return { failed, retry: run };
};
