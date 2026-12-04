import { useEffect, useState } from 'react';

/** Toast satu pesan; hilang otomatis setelah `ms` milidetik. */
export function useToast() {
  const [toastState, setToastState] = useState<{ msg: string; ms: number } | null>(null);
  const toastMsg = toastState?.msg ?? null;

  const showToast = (msg: string, ms = 3500) => {
    setToastState({ msg, ms });
  };

  useEffect(() => {
    if (!toastState) return;
    const timer = setTimeout(() => setToastState(null), toastState.ms);
    return () => clearTimeout(timer);
  }, [toastState]);

  return { toastMsg, showToast };
}
