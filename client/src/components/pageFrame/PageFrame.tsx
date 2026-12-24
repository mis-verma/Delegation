import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { playOwnSlide } from '../../lib/pageSlide';

interface PageFrameProps {
  className?: string;
  children: ReactNode;
}

/** Holds one page. Give it the pathname as its key: it slides in on a phone and fades up from 768px. */
export const PageFrame = ({ className, children }: PageFrameProps) => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => playOwnSlide(ref.current), []);

  return (
    <div
      ref={ref}
      className={cn('md:animate-in md:fade-in md:slide-in-from-bottom-2 md:duration-200 md:ease-[cubic-bezier(0.22,1,0.36,1)] md:motion-reduce:animate-none', className)}
    >
      {children}
    </div>
  );
};
