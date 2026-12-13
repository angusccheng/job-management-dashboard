import type { ComponentProps } from "react";
import { Link, type LinkProps } from "react-router";
import styles from "./Button.module.css";

/** A plain text button. See IconButton for icon-only ones. */
export function Button(props: ComponentProps<"button">) {
  return <button type="button" className={styles.button} {...props} />;
}

/** A link that looks like a Button. */
export function ButtonLink(props: LinkProps) {
  return <Link className={styles.button} {...props} />;
}
