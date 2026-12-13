import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import styles from "./IconButton.module.css";
import { Spinner } from "./Spinner.tsx";

interface IconButtonProps extends Omit<ComponentProps<"button">, "children" | "aria-label"> {
  icon: LucideIcon;
  /** Accessible name. */
  label: string;
  /** Short visible hint on hover and keyboard focus. */
  tooltip?: string;
  variant?: "plain" | "delete";
  /** Replaces the icon with a spinner. Does not disable the button. */
  isLoading?: boolean;
}

export function IconButton({
  icon: Icon,
  label,
  tooltip,
  variant = "plain",
  isLoading = false,
  ...props
}: IconButtonProps) {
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
        {isLoading ? <Spinner size={18} /> : <Icon size={18} aria-hidden="true" />}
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
