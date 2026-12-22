import { Camera } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PhotoStatusIconProps {
  count: number;
}

export const PhotoStatusIcon = ({ count }: PhotoStatusIconProps) => {
  const done = count > 0;
  const label = done ? `Photo added${count > 1 ? ` (${count})` : ''}` : 'Photo needed';
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        'relative flex size-6 shrink-0 items-center justify-center rounded-md text-white',
        done ? 'bg-success' : 'bg-danger',
      )}
    >
      <Camera size={14} strokeWidth={2.5} aria-hidden />
      {count > 1 && (
        <span aria-hidden className="absolute -right-1 -top-1 min-w-4 rounded-full bg-success px-1 text-center t-meta font-display font-semibold leading-4 text-white tabular-nums">
          {count}
        </span>
      )}
    </span>
  );
};
