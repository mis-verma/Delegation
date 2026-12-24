import { useState } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { getInitials } from '../../lib/getInitials';
import { SIZE_CLASS } from './avatarSize';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: keyof typeof SIZE_CLASS;
  className?: string;
  online?: boolean;
}

const DOT_SIZE_CLASS: Record<keyof typeof SIZE_CLASS, string> = {
  xs: 'size-1.5',
  sm: 'size-2',
  md: 'size-2.5',
  lg: 'size-3',
  xl: 'size-3.5',
};

const IMG_PX: Record<keyof typeof SIZE_CLASS, number> = { xs: 20, sm: 32, md: 40, lg: 48, xl: 80 };

export const Avatar = ({ name, src, size = 'md', className, online }: AvatarProps) => {
  // A photo that fails to load (deleted file, bad path) falls back to initials instead of the browser's broken-image icon.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const image = src && src !== failedSrc ? (
    <img
      src={src}
      alt={name}
      onError={() => setFailedSrc(src)}
      width={IMG_PX[size]}
      height={IMG_PX[size]}
      loading="lazy"
      decoding="async"
      className={cn(
        'rounded-full object-cover shrink-0 ring-1 ring-primary-500/10',
        SIZE_CLASS[size],
        className
      )}
    />
  ) : (
    <div
      className={cn(
        'flex items-center justify-center rounded-full bg-primary-800 text-white font-display font-bold shrink-0 ring-1 ring-primary-500/10',
        SIZE_CLASS[size],
        className
      )}
    >
      {getInitials(name)}
    </div>
  );

  if (online === undefined) return image;

  return (
    <span className="relative inline-flex shrink-0">
      {image}
      <span
        aria-label={online ? 'Active now' : 'Not active'}
        className={cn(
          'absolute bottom-0 right-0 rounded-full ring-2 ring-surface',
          DOT_SIZE_CLASS[size],
          online ? 'bg-success' : 'bg-text-light',
        )}
      />
    </span>
  );
};
