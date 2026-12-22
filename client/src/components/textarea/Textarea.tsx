import React from "react";
import { AlertCircle, CheckCircle2, type LucideIcon } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: React.ReactNode;
  error?: string;
  success?: string;
  icon?: LucideIcon;
  iconClassName?: string;
  containerClassName?: string;
  labelClassName?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      label,
      error,
      success,
      id,
      className,
      rows = 4,
      icon: Icon,
      iconClassName,
      containerClassName,
      labelClassName,
      ...props
    },
    ref
  ) => {
    const messageId = (error || success) && id ? `${id}-message` : undefined;
    const isError = !!error;
    const isSuccess = !error && !!success;

    return (
      <div className={cn("group/field flex flex-col gap-1.5 w-full", containerClassName)}>
        <label
          htmlFor={id}
          className={cn(
            "flex items-center gap-1.5 t-label",
            labelClassName
          )}
        >
          {Icon && (
            <Icon
              className={cn("size-4 text-text-light group-focus-within/field:text-primary-500 transition-colors", iconClassName)}
            />
          )}
          {label}
        </label>

        <textarea
          id={id}
          ref={ref}
          rows={rows}
          aria-invalid={isError}
          aria-describedby={messageId}
          className={cn(
            "field-box min-h-28 resize-y",
            isSuccess && "border-success",
            className
          )}
          {...props}
        />

        {(isError || isSuccess) && (
          <p
            id={messageId}
            role="alert"
            className={cn(
              "flex items-center gap-1.5 text-sm font-medium animate-in slide-in-from-top-1 fade-in duration-200",
              isError ? "text-danger" : "text-success"
            )}
          >
            {isError ? (
              <AlertCircle className="size-4 shrink-0" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0" />
            )}
            {error || success}
          </p>
        )}
      </div>
    );
  }
);

Textarea.displayName = "Textarea";