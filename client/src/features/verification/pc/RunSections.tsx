import { Button } from '../../../components';
import { useIsPhone } from '../../../lib/useMediaQuery';
import { PhoneListSection } from '../../tasks/phone/PhoneListRow';
import { SECTION_SIZE } from '../cardGrid';
import type { SendBackPayload } from '../correctionItems';
import type { RunWork } from '../review/checklistGroups';
import type { RunSection } from './pcQueue';
import { RunCard } from './RunCard';
import { SectionTitle } from './SectionTitle';
import { TextButton } from './TextButton';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

interface RunSectionsProps {
  sections: readonly RunSection[];
  now: number;
  busy: boolean;
  onOpen: (work: RunWork) => void;
  onApprove: (work: RunWork) => void;
  onSendBack: (work: RunWork, payload: SendBackPayload) => void;
  onApproveReady: (work: readonly RunWork[]) => void;
}

/** The waiting checklists under their day or team. "Ready" ones have nothing wrong and can go through together. */
export const RunSections = ({ sections, now, busy, onOpen, onApprove, onSendBack, onApproveReady }: RunSectionsProps) => {
  const isPhone = useIsPhone();
  const [full, setFull] = useKeptOnBack<ReadonlySet<string>>('full-sections', () => new Set());
  return sections.map(({ key, title, runs }) => {
    const ready = runs.filter((w) => w.row.risk.clean);
    const shown = full.has(key) ? runs : runs.slice(0, SECTION_SIZE);
    const hidden = runs.length - shown.length;
    const approveReady = ready.length > 0 && <TextButton disabled={busy} onClick={() => onApproveReady(ready)}>Approve {ready.length} ready</TextButton>;
    const cards = shown.map((w) => <RunCard key={w.id} work={w} now={now} onOpen={onOpen} onApprove={onApprove} onSendBack={onSendBack} />);
    return (
      <div key={key} className="flex flex-col gap-3">
        {isPhone ? <PhoneListSection title={title} count={runs.length} aside={approveReady}>{cards}</PhoneListSection> : (
          <section aria-label={title} className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <SectionTitle title={title} count={runs.length} />
              {approveReady}
            </div>
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{cards}</ul>
          </section>
        )}
        {hidden > 0 && <Button variant="outline" size="sm" className="self-center" onClick={() => setFull((prev) => new Set(prev).add(key))}>Show {hidden} more</Button>}
      </div>
    );
  });
};
