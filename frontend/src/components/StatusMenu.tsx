import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { JOB_STATUSES, STATUS_LABELS, type StatusType } from "../types/job.ts";
import { StatusBadge } from "./StatusBadge.tsx";
import { StatusIcon } from "./StatusIcon.tsx";
import styles from "./StatusMenu.module.css";

interface StatusMenuProps {
  jobName: string;
  status: StatusType;
  /** A change to this job is being saved. */
  isPending: boolean;
  onChange: (status: StatusType) => void;
}

/**
 * The status pill, which opens a menu for changing the status. Nothing is saved until an item is
 * chosen, so moving through the menu with the keyboard never creates history entries.
 */
export function StatusMenu({ jobName, status, isPending, onChange }: StatusMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closedByScroll = useRef(false);
  const opensOnTap = useRef(false);
  const badgeId = useId();

  // Close when the row scrolls out of view. The virtualizer unmounts rows only some way past the
  // edge of the window, so until then the menu would float over unrelated rows.
  useEffect(() => {
    if (!isOpen || !triggerRef.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry && !entry.isIntersecting) {
        closedByScroll.current = true;
        setIsOpen(false);
      }
    });
    observer.observe(triggerRef.current);
    return () => observer.disconnect();
  }, [isOpen]);

  function handleCloseAutoFocus(event: Event) {
    // By default Radix focuses the trigger, which would scroll the page back to it.
    if (closedByScroll.current) {
      closedByScroll.current = false;
      event.preventDefault();
      triggerRef.current?.focus({ preventScroll: true });
    }
  }

  return (
    // modal={false}: a modal menu would lock page scrolling while it is open.
    <DropdownMenu.Root
      modal={false}
      open={isOpen}
      onOpenChange={(open) => setIsOpen(open && !isPending)}
    >
      <DropdownMenu.Trigger
        ref={triggerRef}
        className={styles.trigger}
        aria-label={`Status for ${jobName}`}
        // The label replaces the pill's text for screen readers, so add the status back.
        aria-describedby={badgeId}
        // Not `disabled`, which would drop keyboard focus each time a change is saved.
        aria-disabled={isPending}
        // "true" until the server has answered, although the pill already shows the new status.
        aria-busy={isPending}
        // Radix opens on pointer down, so scrolling with a finger that starts on the pill would
        // open the menu. For touch, wait for the tap to finish. If the menu is open already, Radix
        // closes it on pointer down and the tap must not open it again.
        onPointerDown={(event) => {
          const isTouch = event.pointerType === "touch";
          opensOnTap.current = isTouch && !isOpen;
          if (isTouch) event.preventDefault();
        }}
        onClick={() => {
          if (opensOnTap.current) setIsOpen(!isPending);
          opensOnTap.current = false;
        }}
      >
        <StatusBadge id={badgeId} status={status}>
          <ChevronDown size={14} aria-hidden="true" />
        </StatusBadge>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className={styles.menu}
          align="start"
          sideOffset={6}
          collisionPadding={8}
          onCloseAutoFocus={handleCloseAutoFocus}
        >
          <DropdownMenu.RadioGroup value={status}>
            {JOB_STATUSES.map((option) => (
              <DropdownMenu.RadioItem
                key={option}
                value={option}
                className={styles.item}
                onSelect={() => {
                  // Choosing the current status changes nothing, so it just closes the menu.
                  if (option !== status) onChange(option);
                }}
              >
                <StatusIcon status={option} />
                {STATUS_LABELS[option]}
                <DropdownMenu.ItemIndicator className={styles.check}>
                  <Check size={16} aria-hidden="true" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
