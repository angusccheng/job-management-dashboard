import type { ComponentProps } from "react";
import styles from "./Button.module.css";

/** A plain text button. See IconButton for icon-only ones. */
export function Button(props: ComponentProps<"button">) {
  return <button type="button" className={styles.button} {...props} />;
}
