import { forwardRef, type ReactNode, type InputHTMLAttributes } from "react";
import { AlertCircle, type LucideIcon } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: ReactNode;
  error?: string;
  suffix?: ReactNode;
  /** Sits inside the field, at its start. */
  icon?: LucideIcon;
  iconClassName?: string;
  containerClassName?: string;
  labelClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      id,
      className,
      suffix,
      icon: Icon,
      iconClassName,
      containerClassName,
      labelClassName,
      ...props
    },
    ref
  ) => {
    const errorId = error && id ? `${id}-error` : undefined;

    return (
      <div className={cn("group/input flex flex-col gap-1.5 w-full", containerClassName)}>
        {label && (
          <label
            htmlFor={id}
            className={cn(
              "flex items-center gap-1.5 t-label",
              labelClassName
            )}
          >
            {label}
          </label>
        )}

        <div className="relative flex items-center group">
          {Icon && (
            <Icon
              aria-hidden
              className={cn("pointer-events-none absolute left-3 size-4 text-text-light transition-colors duration-150 group-focus-within:text-primary-600 dark:group-focus-within:text-primary-300", iconClassName)}
            />
          )}
          <input
            id={id}
            ref={ref}
            aria-invalid={!!error}
            aria-describedby={errorId}
            className={cn(
              "field-box",
              Icon && "pl-9",
              suffix && "pr-11",
              className
            )}
            {...props}
          />

          {suffix && (
            <div className={cn(
              "absolute right-3 flex items-center justify-center transition-colors duration-200",
              "text-text-light group-focus-within:text-primary-600",
              error && "text-danger group-focus-within:text-danger"
            )}>
              {suffix}
            </div>
          )}
        </div>

        {error && (
          <p
            id={errorId}
            role="alert"
            className="flex items-center gap-1.5 text-sm font-medium text-danger animate-in slide-in-from-top-1 fade-in duration-200"
          >
            <AlertCircle className="size-4 shrink-0" />
            {error}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";