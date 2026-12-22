import type { ReactNode } from 'react';
import { AuthBackground } from './AuthBackground';

interface AuthShellProps {
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
}

export const AuthShell = ({ title, subtitle, children }: AuthShellProps) => (
  <div className="mx-auto flex h-full w-full max-w-6xl flex-col items-center justify-center gap-6 px-4 py-2 sm:px-6 lg:flex-row lg:gap-12 lg:px-8">
    <div className="hidden flex-col items-start justify-center text-left lg:flex lg:w-1/2">
      <AuthBackground />
    </div>

    <div className="flex w-full max-w-sm justify-center sm:max-w-md lg:w-1/2">
      <section aria-labelledby="auth-title" className="flex w-full flex-col gap-4 rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <header className="flex flex-col gap-1 border-b border-border/60 pb-3">
          <h1 id="auth-title" className="t-section font-display font-bold text-text">{title}</h1>
          <p className="text-sm font-display text-text-secondary">{subtitle}</p>
        </header>
        {children}
      </section>
    </div>
  </div>
);
