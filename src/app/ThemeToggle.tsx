import React, { useEffect } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useStoredState } from "./useStoredState";

const ORDER = ["auto", "light", "dark"] as const;
type Theme = (typeof ORDER)[number];
const LABELS: Record<Theme, string> = {
  auto: "Thème : automatique (comme Windows)",
  light: "Thème : clair",
  dark: "Thème : sombre",
};

// Cycles automatic → light → dark. index.html applies the saved choice before
// the first paint; the A4 preview always stays white like real paper.
export function ThemeToggle() {
  const [theme, setTheme] = useStoredState<Theme>("atelier.theme", "auto");
  useEffect(() => {
    if (theme === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);
  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  const next = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
  return (
    <button className="icon-button" title={`${LABELS[theme]} · cliquer pour passer en ${LABELS[next].replace("Thème : ", "")}`} aria-label={LABELS[theme]} onClick={() => setTheme(next)}>
      <Icon size={18} />
    </button>
  );
}
