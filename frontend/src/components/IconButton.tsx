import { LoaderCircle, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import styles from "./IconButton.module.css";

interface IconButtonProps extends Omit<ComponentProps<"button">, "children" | "aria-label"> {
  icon: LucideIcon;
  /** Accessible name. */
  label: string;
  /** Short visible hint on hover and keyboard focus. */
  tooltip?: string;
  /** Below for buttons at the top of the page, where there is no room above. */
  tooltipSide?: "top" | "bottom";
  variant?: "plain" | "primary" | "delete";
  /** Replaces the icon with a spinner. Does not disable the button. */
  isLoading?: boolean;
}

export function IconButton({
  icon,
  label,
  tooltip,
  tooltipSide = "top",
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
        <span className={styles.tooltip} data-side={tooltipSide} aria-hidden="true">
          {tooltip}
        </span>
      )}
    </span>
  );
}
