import type { ComponentProps } from "react";
import styles from "./Button.module.css";

interface ButtonProps extends ComponentProps<"button"> {
  variant: "primary" | "secondary" | "ghost" | "danger";
}

export function Button({ variant, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={styles.button} data-variant={variant} {...props} />;
}
