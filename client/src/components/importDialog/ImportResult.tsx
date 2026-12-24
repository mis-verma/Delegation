import { ResultHero } from '../resultHero';

interface ImportResultProps {
  title: string;
  detail?: string;
  created: number;
  failed: readonly { key: string | number; label: string; message: string }[];
}

/** Last step of an import: how many were added, then each row that was not and why. */
export const ImportResult = ({ title, detail, created, failed }: ImportResultProps) => (
  <div className="flex flex-col gap-4">
    <ResultHero title={title} detail={detail} look={created > 0 ? 'done' : 'failed'} />
    {failed.length > 0 && (
      <div className="flex flex-col gap-2" role="alert">
        <p className="t-card font-display font-bold text-danger">{failed.length} could not be added</p>
        <ul className="flex flex-col gap-1.5">
          {failed.map((f) => (
            <li key={f.key} className="flex flex-wrap items-baseline gap-x-2 rounded-lg bg-danger/5 px-3 py-2 t-meta">
              <span className="font-display font-semibold text-text">{f.label}</span>
              <span className="min-w-0 text-danger">{f.message}</span>
            </li>
          ))}
        </ul>
      </div>
    )}
  </div>
);
