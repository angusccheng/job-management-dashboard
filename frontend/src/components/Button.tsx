import type { ComponentProps } from "react";
import { Link, type LinkProps } from "react-router";
import styles from "./Button.module.css";

interface ButtonProps extends ComponentProps<"button"> {
  variant?: "plain" | "danger";
}

/** A text button. See IconButton for icon-only ones. */
export function Button({ variant = "plain", ...props }: ButtonProps) {
  return <button type="button" className={styles.button} data-variant={variant} {...props} />;
}

/** A link that looks like a Button. */
export function ButtonLink(props: LinkProps) {
  return <Link className={styles.button} {...props} />;
}
