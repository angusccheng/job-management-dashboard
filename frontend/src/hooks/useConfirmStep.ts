import { useEffect, useRef, useState } from "react";

/** State of a delete button and the confirm step that replaces it (see DeleteConfirm). */
export function useConfirmStep() {
  const [isConfirming, setIsConfirming] = useState(false);
  const wasConfirming = useRef(false);
  const deleteRef = useRef<HTMLButtonElement>(null);

  // The focused button disappears when the confirm step closes, so hand focus back to delete.
  useEffect(() => {
    if (wasConfirming.current && !isConfirming) {
      deleteRef.current?.focus();
    }
    wasConfirming.current = isConfirming;
  }, [isConfirming]);

  return { isConfirming, setIsConfirming, deleteRef };
}
