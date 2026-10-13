import { useState } from "react";

// Per-window display preference (sort order, theme…). Storage may be blocked or
// empty: the default value is then used and the interface keeps working.
export function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key);
      if (!saved) return initial;
      const value = JSON.parse(saved);
      return initial && typeof initial === "object" ? { ...initial, ...value } : value;
    } catch {
      return initial;
    }
  });
  function update(next: T) {
    setValue(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  }
  return [value, update] as const;
}
