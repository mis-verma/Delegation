import type { ChecklistInstanceItemSubmission } from '../../../api/checklistInstances';
import { PhotoStrip } from './PhotoStrip';
import { isPhoto } from './reportPhotos';
import { ReportBadge, type BadgeTone } from './ReportBadge';

const resultOf = ({ isDone, isNotApplicable, accessories, excused }: ChecklistInstanceItemSubmission): { label: string; tone: BadgeTone; missing: string[] } => {
  if (isNotApplicable) return { label: 'N/A', tone: 'muted', missing: [] };
  if (!isDone) return { label: 'Not finished', tone: 'muted', missing: [] };
  const missing = accessories.filter((a) => !a.checked).map((a) => a.name);
  if (missing.length === 0) return { label: 'All good', tone: 'good', missing };
  return excused ? { label: 'Reason accepted', tone: 'info', missing } : { label: `${missing.length} missing`, tone: 'bad', missing };
};

/** Each person a team check looked at, such as their uniform, with their own photos. */
export const PeopleChecked = ({ people }: { people: readonly ChecklistInstanceItemSubmission[] }) => (
  <ul aria-label="People checked" className="flex flex-col divide-y divide-border/50 rounded-lg border border-border/60 px-3">
    {people.map((person) => {
      const name = [person.userId.firstName, person.userId.lastName].filter(Boolean).join(' ');
      const { label, tone, missing } = resultOf(person);
      const details = [person.userId.occupation, person.dressType?.name].filter(Boolean).join(' · ');
      const proofs = person.proofs ?? [];
      return (
        <li key={person.id} className="flex flex-col gap-1.5 py-2 break-inside-avoid">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <p className="min-w-0 t-card font-display font-semibold text-text">
              {name}
              {details && <span className="font-medium text-text-muted"> · {details}</span>}
            </p>
            <ReportBadge tone={tone} label={label} />
          </div>
          {missing.length > 0 && <p className="t-meta text-text-secondary"><span className="font-semibold">Missing: </span>{missing.join(', ')}</p>}
          {person.remarks && <p className="t-meta text-text-secondary"><span className="font-semibold">Remarks: </span>{person.remarks}</p>}
          <PhotoStrip photos={person.images.filter(isPhoto)} about={name} />
          {proofs.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="t-meta font-semibold text-text-secondary">Proof{proofs.some((p) => !isPhoto(p)) && ' (a PDF is attached too, open it in the app)'}</p>
              <PhotoStrip photos={proofs.filter(isPhoto)} about={`proof from ${name}`} />
            </div>
          )}
        </li>
      );
    })}
  </ul>
);
