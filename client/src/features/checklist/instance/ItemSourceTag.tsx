import { useContext } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { ItemSourceContext } from './itemSource';

export const ItemSourceTag = () => {
  const source = useContext(ItemSourceContext);
  if (!source) return null;
  return (
    <span className="flex min-w-0 items-start gap-1.5 t-meta font-display font-medium text-text-muted">
      <ClipboardCheck className="size-3.5 shrink-0 translate-y-px" aria-hidden />
      <span className="min-w-0 break-words leading-snug">
        <span className="sr-only">From </span>
        <span className="font-semibold text-text-secondary">{source.title}</span>
        {source.detail && ` · ${source.detail}`}
      </span>
    </span>
  );
};
