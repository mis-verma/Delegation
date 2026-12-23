import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '../../components';
import { approveRun } from './decisionRequests';
import { runPaced } from './pacedRun';
import type { ChecklistSection } from './checklistSections';
import type { useDeferredDecisions } from './useDeferredDecisions';
import type { useRefreshAfterDecision } from './useRefreshAfterDecision';

export interface BulkProgress {
  done: number;
  total: number;
}

interface Options extends Pick<ReturnType<typeof useDeferredDecisions>, 'hold' | 'release'> {
  refresh: ReturnType<typeof useRefreshAfterDecision>;
  onStart?: (ids: string[]) => void;
}

export const useBulkApprove = ({ hold, release, refresh, onStart }: Options) => {
  const confirm = useConfirm();
  const [bulk, setBulk] = useState<BulkProgress | null>(null);

  const approveMany = useCallback(async (ids: string[], ask: { title: string; description: string }) => {
    if (ids.length === 0) return;
    const ok = await confirm({ ...ask, confirmLabel: `Approve ${ids.length}` });
    if (!ok) return;
    hold(ids);
    onStart?.(ids);
    setBulk({ done: 0, total: ids.length });
    const { ok: saved, failed } = await runPaced(ids, (id) => approveRun(id)({ keepalive: false }), (done) => setBulk({ done, total: ids.length }));
    try { await refresh(saved.map((id) => ({ id, kind: 'checklist' as const }))); } catch { }
    release(ids);
    setBulk(null);
    if (failed.length === 0) toast.success(`Approved ${saved.length} ${saved.length === 1 ? 'checklist' : 'checklists'}`);
    else toast.error(`Approved ${saved.length} of ${ids.length}. ${failed.length} could not be saved and are back in the list.`);
  }, [confirm, hold, release, refresh, onStart]);

  const approveClean = useCallback((ids: string[], filtersActive: boolean, section?: ChecklistSection) => {
    const from = section ? ` from ${[section.label, section.detail].filter(Boolean).join(', ')}` : '';
    return approveMany(ids, {
      title: `Approve ${ids.length} ${ids.length === 1 ? 'checklist' : 'checklists'} with no issues${from}?`,
      description: `${filtersActive ? 'These are the ones with no issues in your current view. ' : ''}Each one is fully compliant, has its photos and was never sent back. They are approved right away.`,
    });
  }, [approveMany]);

  return { bulk, approveMany, approveClean };
};
