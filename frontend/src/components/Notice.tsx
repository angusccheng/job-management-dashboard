import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./Notice.module.css";

interface NoticeProps {
  icon: LucideIcon;
  title: string;
  /** "h1" when the notice is the whole page. */
  titleAs?: "p" | "h1";
  children: ReactNode;
  action?: ReactNode;
}

/** A centered message for when there is nothing else to show: an empty list, or a 404 page. */
export function Notice({ icon: Icon, title, titleAs: Title = "p", children, action }: NoticeProps) {
  return (
    <div className={styles.notice}>
      <Icon size={28} strokeWidth={1.5} aria-hidden="true" />
      <Title className={styles.title}>{title}</Title>
      <p>{children}</p>
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
