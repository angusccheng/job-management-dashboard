/**
 * Keeps `<html data-pointer>` set while the last input was a mouse or touch press, not a key.
 *
 * Browsers normally show `:focus-visible` only for keyboard use, but they cannot tell when a
 * script moves focus, as the status menu does. Its styles use this attribute to decide.
 */
export function trackPointerInput(): void {
  const root = document.documentElement;
  window.addEventListener("pointerdown", () => root.setAttribute("data-pointer", ""), true);
  window.addEventListener("keydown", () => root.removeAttribute("data-pointer"), true);
}
