import { useState, type FormEvent } from 'react';
import { MailCheck } from 'lucide-react';
import { Button, Input, Switch } from '../../components';
import { useResendLoginCodeMutation, useVerifyLoginCodeMutation } from './hooks';

const CODE_LENGTH = 6;

interface LoginCodeStepProps {
  challenge: string;
  emailHint: string;
  onBack: () => void;
}

export const LoginCodeStep = ({ challenge, emailHint, onBack }: LoginCodeStepProps) => {
  const [code, setCode] = useState('');
  const [remember, setRemember] = useState(true);
  const verify = useVerifyLoginCodeMutation();
  const resend = useResendLoginCodeMutation();
  const ready = code.length === CODE_LENGTH;

  const send = (value: string) => {
    if (!verify.isPending) verify.mutate({ challenge, code: value, rememberDevice: remember });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) send(code);
  };

  const type = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(next);
    if (next.length === CODE_LENGTH && next !== code) send(next);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      <div className="flex items-start gap-3 rounded-xl border border-primary-500/30 bg-primary-500/10 p-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-800 text-white" aria-hidden="true">
          <MailCheck size={18} strokeWidth={2.25} />
        </span>
        <p className="t-meta font-display font-medium text-text-secondary leading-relaxed">
          We sent a 6-digit code to <span className="font-semibold text-text">{emailHint}</span>. It works for 10 minutes.
        </p>
      </div>

      <Input
        id="login-code"
        label="Sign-in code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="123456"
        value={code}
        onChange={(e) => type(e.target.value)}
        autoFocus
      />

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <label htmlFor="trust-device" className="t-label">Skip this code on this device for 30 days</label>
        <Switch id="trust-device" checked={remember} onChange={setRemember} />
      </div>

      {verify.isError && (
        <p role="alert" className="t-meta text-danger text-center">
          {verify.error instanceof Error ? verify.error.message : "That code didn't work. Try again."}
        </p>
      )}

      <Button type="submit" variant="primary" size="md" isLoading={verify.isPending} disabled={!ready} className="w-full font-medium text-sm">
        Verify and sign in
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <button type="button" onClick={onBack} className="inline-flex min-h-11 items-center font-display t-meta text-text-muted hover:text-text transition-colors cursor-pointer">
          Use a different account
        </button>
        <button
          type="button"
          onClick={() => resend.mutate(challenge)}
          disabled={resend.isPending}
          className="inline-flex min-h-11 items-center font-display t-meta text-primary-600 hover:text-primary-500 transition-colors cursor-pointer disabled:opacity-50"
        >
          Send a new code
        </button>
      </div>
    </form>
  );
};
