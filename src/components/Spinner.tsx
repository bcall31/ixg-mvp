"use client";

import { cn } from "@/lib/cn";

const sizeClasses = {
  sm: "h-5 w-5 border-2",
  md: "h-8 w-8 border-2",
  lg: "h-12 w-12 border-[3px]",
};

interface SpinnerProps {
  /** Size of the spinner */
  size?: keyof typeof sizeClasses;
  /** Optional label for screen readers */
  label?: string;
  className?: string;
}

/**
 * Custom CSS-only spinner using brand color. Use inside .app-theme for provider colors.
 */
export function Spinner({ size = "md", label = "Loading", className }: SpinnerProps) {
  return (
    <div
      className={cn(
        "inline-block animate-spin rounded-full border-slate-200 border-t-brand",
        sizeClasses[size],
        className
      )}
      role="status"
      aria-label={label}
    >
      <span className="sr-only">{label}</span>
    </div>
  );
}

interface SpinnerScreenProps extends SpinnerProps {
  /** Optional short message below the spinner */
  message?: string;
}

/**
 * Full-screen centered loading state with spinner and optional message.
 */
export function SpinnerScreen({ message, size = "lg", ...spinnerProps }: SpinnerScreenProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50">
      <Spinner size={size} {...spinnerProps} />
      {message && (
        <p className="text-sm font-medium text-slate-600" aria-live="polite">
          {message}
        </p>
      )}
    </div>
  );
}
