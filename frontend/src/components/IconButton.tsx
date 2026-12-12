import { LoaderCircle, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import styles from "./IconButton.module.css";

interface IconButtonProps extends Omit<ComponentProps<"button">, "children" | "aria-label"> {
  icon: LucideIcon;
  /** Accessible name. */
  label: string;
  /** Short visible hint on hover and keyboard focus. */
  tooltip?: string;
  variant?: "plain" | "primary" | "delete" | "danger";
  /** Replaces the icon with a spinner. Does not disable the button. */
  isLoading?: boolean;
}

export function IconButton({
  icon,
  label,
  tooltip,
  variant = "plain",
  isLoading = false,
  ...props
}: IconButtonProps) {
  const Icon = isLoading ? LoaderCircle : icon;
  return (
    <span className={styles.wrapper}>
      <button
        type="button"
        {...props}
        className={styles.button}
        data-variant={variant}
        aria-label={label}
        aria-busy={isLoading}
      >
        <Icon className={isLoading ? styles.spinner : undefined} size={18} aria-hidden="true" />
      </button>
      {/* Hidden from screen readers, because the label already says it. */}
      {tooltip && (
        <span className={styles.tooltip} aria-hidden="true">
          {tooltip}
        </span>
      )}
    </span>
  );
}
