import { useI18n } from "./i18n.js";
import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const variantClasses: Record<Variant, string> = {
  primary:   "bg-primary-hover text-white hover:bg-primary-pressed focus:ring-primary",
  secondary: "bg-primary-muted text-primary hover:bg-primary-hover hover:text-white focus:ring-primary",
  ghost:     "bg-transparent text-gray-600 hover:bg-gray-100 focus:ring-gray-400",
  danger:    "bg-danger text-white hover:bg-danger-hover focus:ring-danger",
};

const sizeClasses: Record<Size, string> = {
  sm: "min-h-9 px-3 py-1.5 text-xs",
  md: "min-h-11 px-5 py-2.5 text-sm",
  lg: "min-h-12 px-6 py-3 text-base",
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  children,
  className = "",
  ...props
}: ButtonProps) {
  const { t } = useI18n();
  return (
    <button
      disabled={disabled || loading}
      className={[
        "inline-flex items-center justify-center rounded-none font-medium",
        "focus:outline-none focus:ring-2 focus:ring-offset-2",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        "transition-colors duration-150",
        variantClasses[variant],
        sizeClasses[size],
        className,
      ].join(" ")}
      {...props}
    >
      {loading ? (
        <>
          <svg aria-hidden="true" className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" />
            <path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
          {t("table.loading")}
        </>
      ) : (
        children
      )}
    </button>
  );
}
