import { useEffect, useRef, type ReactNode } from 'react';

interface BuilderStepFrameProps {
  stepIndex: number;
  stepCount: number;
  title: string;
  children: ReactNode;
}

/** The step row already names the step on screen, so its heading is for screen readers and keyboard focus only. */
export const BuilderStepFrame = ({ stepIndex, stepCount, title, children }: BuilderStepFrameProps) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = document.activeElement;
    if (!active || active === document.body || frameRef.current?.contains(active)) return;
    headingRef.current?.focus({ preventScroll: true });
  }, [stepIndex]);

  return (
    <div ref={frameRef} className="@container/step flex min-w-0 flex-col">
      <h2 ref={headingRef} tabIndex={-1} className="sr-only">Step {stepIndex + 1} of {stepCount}: {title}</h2>
      {children}
    </div>
  );
};
