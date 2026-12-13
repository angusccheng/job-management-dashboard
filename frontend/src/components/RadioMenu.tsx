import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check } from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./RadioMenu.module.css";

interface RadioMenuOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface RadioMenuProps<T extends string>
  extends Omit<ComponentProps<"button">, "ref" | "value" | "onSelect" | "children"> {
  options: readonly RadioMenuOption<T>[];
  value: T;
  /** Called for a different option only. Choosing the current one just closes the menu. */
  onSelect: (value: T) => void;
  align?: "start" | "end";
  /** Keeps the menu closed without disabling the button, which would drop keyboard focus. */
  isBlocked?: boolean;
  /** Contents of the button that opens the menu. Other props go to that button. */
  children: ReactNode;
}

/**
 * A button that opens a menu for choosing one of several options. Nothing happens until an item is
 * chosen, so moving through the menu with the keyboard has no effect by itself.
 */
export function RadioMenu<T extends string>({
  options,
  value,
  onSelect,
  align = "start",
  isBlocked = false,
  children,
  ...buttonProps
}: RadioMenuProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closedByScroll = useRef(false);
  const opensOnTap = useRef(false);

  // Close when the button scrolls out of view. The virtualizer unmounts rows only some way past the
  // edge of the window, so until then a row's menu would float over unrelated rows. A button under
  // the sticky header is out of view too. Its height is read in pixels, the only unit allowed here.
  useEffect(() => {
    if (!isOpen || !triggerRef.current) return;
    const header = document.querySelector("[data-sticky-header]");
    const headerHeight = Math.round(header?.getBoundingClientRect().height ?? 0);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry && !entry.isIntersecting) {
          closedByScroll.current = true;
          setIsOpen(false);
        }
      },
      { rootMargin: `-${headerHeight}px 0px 0px 0px` },
    );
    observer.observe(triggerRef.current);
    return () => observer.disconnect();
  }, [isOpen]);

  function handleCloseAutoFocus(event: Event) {
    // Radix focuses the trigger in a timer after the menu has gone. If focus has moved on by
    // then, the user (or a script) put it there on purpose, so leave it.
    if (document.activeElement && document.activeElement !== document.body) {
      closedByScroll.current = false;
      event.preventDefault();
      return;
    }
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
      onOpenChange={(open) => setIsOpen(open && !isBlocked)}
    >
      <DropdownMenu.Trigger
        {...buttonProps}
        ref={triggerRef}
        // Radix opens on pointer down, so scrolling with a finger that starts on the button would
        // open the menu. For touch, wait for the tap to finish. If the menu is open already, Radix
        // closes it on pointer down and the tap must not open it again.
        onPointerDown={(event) => {
          const isTouch = event.pointerType === "touch";
          opensOnTap.current = isTouch && !isOpen;
          if (isTouch) event.preventDefault();
        }}
        onClick={() => {
          if (opensOnTap.current) setIsOpen(!isBlocked);
          opensOnTap.current = false;
        }}
      >
        {children}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className={styles.menu}
          align={align}
          sideOffset={6}
          collisionPadding={8}
          onCloseAutoFocus={handleCloseAutoFocus}
        >
          <DropdownMenu.RadioGroup value={value}>
            {options.map((option) => (
              <DropdownMenu.RadioItem
                key={option.value}
                value={option.value}
                className={styles.item}
                onSelect={() => {
                  if (option.value !== value) onSelect(option.value);
                }}
              >
                {option.icon}
                {option.label}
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
