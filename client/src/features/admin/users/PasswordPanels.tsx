import { useState } from 'react';
import { ChevronRight, Copy, Eye, EyeOff, KeyRound, Wand2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Input, ResultHero } from '../../../components';
import { MenuActionContent } from '../../../components/dropdown/MenuActionContent';
import { useResetUserPasswordMutation } from '../hook';
import { MIN_PASSWORD_LENGTH, copyText, generatePassword } from './passwordTools';

export const PasswordVisibilityToggle = ({ shown, onToggle }: { shown: boolean; onToggle: () => void }) => (
  <button
    type="button"
    onClick={onToggle}
    className="flex items-center justify-center size-8 pointer-coarse:size-11 -mr-2 rounded-md text-text-light hover:text-text transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50"
    aria-label={shown ? 'Hide password' : 'Show password'}
  >
    {shown ? <EyeOff size={16} /> : <Eye size={16} />}
  </button>
);

interface PasswordSharedPanelProps {
  password: string;
  email?: string;
  codeSent?: boolean;
  onDone: () => void;
}

export const PasswordSharedPanel = ({ password, email, codeSent = false, onDone }: PasswordSharedPanelProps) => (
  <div className="flex flex-col gap-4 duration-200 ease-out animate-in fade-in slide-in-from-bottom-2">
    <ResultHero title="Temporary password ready" detail={email} className="pt-4 pb-0" />
    <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-hover/50 py-2 pl-4 pr-2">
      <code className="min-w-0 flex-1 break-all font-mono text-base font-semibold text-text select-all">{password}</code>
      <Button type="button" variant="outline" size="sm" onClick={() => copyText(password)}>
        <Copy aria-hidden />
        Copy
      </Button>
    </div>
    <div className="flex flex-col gap-2 text-sm leading-relaxed text-text-secondary">
      {codeSent && (
        <p>
          We also emailed {email ?? 'them'} a 6-digit code. They can use it on the sign-in page under "Have a code? Set password" instead of this password.
        </p>
      )}
      <p>Share it now: you will not see it again after you close this. They choose their own password the first time they sign in.</p>
    </div>
    <Button type="button" variant="primary" size="sm" onClick={onDone} className="w-full sm:w-auto sm:self-end">Done</Button>
  </div>
);

interface ResetPasswordSectionProps {
  userId: string;
  email?: string;
  defaultExpanded?: boolean;
  onFinished?: () => void;
}

const PANEL = 'flex flex-col gap-3 duration-200 ease-out animate-in fade-in slide-in-from-top-1';

export const ResetPasswordSection = ({ userId, email, defaultExpanded = false, onFinished }: ResetPasswordSectionProps) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [manual, setManual] = useState(false);
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedPassword, setSavedPassword] = useState<string | null>(null);
  const resetMutation = useResetUserPasswordMutation();

  const collapse = () => {
    setPassword('');
    setError(null);
    setShown(false);
    setSavedPassword(null);
    setManual(false);
    setExpanded(defaultExpanded);
    onFinished?.();
  };

  const handleReset = () => {
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters`);
      return;
    }
    resetMutation.mutate({ id: userId, password }, { onSuccess: () => { setSavedPassword(password); setPassword(''); } });
  };

  const createTemporary = () => {
    const generated = generatePassword();
    resetMutation.mutate({ id: userId, password: generated }, { onSuccess: () => setSavedPassword(generated) });
  };

  const generate = () => {
    setPassword(generatePassword());
    setShown(true);
    setError(null);
  };

  if (savedPassword) {
    return <PasswordSharedPanel password={savedPassword} email={email} onDone={collapse} />;
  }

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="flex min-h-14 w-full shrink-0 cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2 outline-none transition-[border-color,scale] duration-150 ease-out hover:border-border-hover active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40"
      >
        <MenuActionContent size="sheet" icon={KeyRound} tone="bg-primary-600" label="Reset password" hint="Make a temporary one to share" />
        <ChevronRight className="size-4 shrink-0 text-text-muted" aria-hidden />
      </button>
    );
  }

  if (!manual) {
    return (
      <div className={cn(PANEL, !defaultExpanded && 'rounded-xl border border-border p-4')}>
        <p className="text-sm font-display text-text-secondary leading-relaxed">
          Make a temporary password and share it with them. They will be asked to choose their own the first time they sign in, so nobody else ever knows it.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="primary" size="sm" onClick={createTemporary} isLoading={resetMutation.isPending}>
            <Wand2 aria-hidden />
            Create temporary password
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setManual(true)} disabled={resetMutation.isPending}>
            Type one myself
          </Button>
          <span className="flex-1" />
          <Button type="button" variant="ghost" size="sm" onClick={collapse} disabled={resetMutation.isPending}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      className={cn(PANEL, !defaultExpanded && 'rounded-xl border border-border p-4')}
      onSubmit={(e) => { e.preventDefault(); handleReset(); }}
      noValidate
    >
      <Input
        id={`reset-password-${userId}`}
        label="Temporary password"
        type={shown ? 'text' : 'password'}
        placeholder={`At least ${MIN_PASSWORD_LENGTH} characters, a capital letter and a number`}
        icon={KeyRound}
        value={password}
        onChange={(e) => { setPassword(e.target.value); setError(null); }}
        error={error ?? undefined}
        autoComplete="new-password"
        autoFocus={expanded && !defaultExpanded}
        suffix={<PasswordVisibilityToggle shown={shown} onToggle={() => setShown((v) => !v)} />}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={generate} disabled={resetMutation.isPending}>
          <Wand2 aria-hidden />
          Generate
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => copyText(password)} disabled={!password || resetMutation.isPending}>
          <Copy aria-hidden />
          Copy
        </Button>
        <span className="flex-1" />
        <Button type="button" variant="ghost" size="sm" onClick={collapse} disabled={resetMutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm" isLoading={resetMutation.isPending}>
          Set temporary password
        </Button>
      </div>
    </form>
  );
};
