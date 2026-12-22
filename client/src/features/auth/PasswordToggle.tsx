import { Eye, EyeOff } from 'lucide-react';

interface PasswordToggleProps {
  shown: boolean;
  onToggle: () => void;
}

export const PasswordToggle = ({ shown, onToggle }: PasswordToggleProps) => {
  const Icon = shown ? EyeOff : Eye;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? 'Hide password' : 'Show password'}
      aria-pressed={shown}
      className="flex h-11 w-9 cursor-pointer items-center justify-center rounded-md text-text-light outline-none transition-colors duration-150 ease-out hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-fine:size-7"
    >
      <Icon size={16} aria-hidden="true" />
    </button>
  );
};
