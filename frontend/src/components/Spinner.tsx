import { LoaderCircle } from "lucide-react";
import styles from "./Spinner.module.css";

interface SpinnerProps {
  size?: number;
  className?: string;
}

/** A turning circle for work in progress. Decorative: say it in words too, e.g. with aria-busy. */
export function Spinner({ size = 16, className }: SpinnerProps) {
  return (
    <LoaderCircle
      className={className ? `${styles.spinner} ${className}` : styles.spinner}
      size={size}
      aria-hidden="true"
    />
  );
}
