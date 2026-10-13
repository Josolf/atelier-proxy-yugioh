import React, { useMemo } from "react";
import { compareDecks } from "../../deck-compare.mjs";
import { Dialog } from "../components";

type Deck = { name: string; entries: any[] };

// Side-by-side difference of two library decks (active copies, all sections).
export function CompareDialog({ a, b, onClose }: { a: Deck; b: Deck; onClose: () => void }) {
  const result = useMemo(() => compareDecks(a, b), [a, b]);
  const column = (title: string, rows: any[], render: (row: any) => React.ReactNode) => (
    <section className="compare-column" aria-label={title}>
      <h3>
        {title} <small>{rows.length} carte{rows.length > 1 ? "s" : ""}</small>
      </h3>
      {rows.length ? (
        <ul>
          {rows.map((row) => (
            <li key={row.name}>{render(row)}</li>
          ))}
        </ul>
      ) : (
        <p className="fine">Aucune.</p>
      )}
    </section>
  );
  return (
    <Dialog title={`Comparer « ${a.name} » et « ${b.name} »`} wide onClose={onClose}>
      <div className="dialog-content">
        <p className="fine">Exemplaires actifs, Main, Extra et Side réunis. Les cartes identiques sont reconnues quelle que soit leur illustration ou leur langue.</p>
        <div className="compare-grid">
          {column(`Seulement dans « ${a.name} »`, result.onlyA, (r) => (
            <>
              <strong>{r.quantity}×</strong> {r.name}
            </>
          ))}
          {column("En commun", result.common, (r) => (
            <>
              {r.name}{" "}
              <span className={r.a === r.b ? "compare-same" : "compare-diff"} title={`${r.a} dans « ${a.name} », ${r.b} dans « ${b.name} »`}>
                {r.a} / {r.b}
              </span>
            </>
          ))}
          {column(`Seulement dans « ${b.name} »`, result.onlyB, (r) => (
            <>
              <strong>{r.quantity}×</strong> {r.name}
            </>
          ))}
        </div>
      </div>
      <footer>
        <button className="button primary" onClick={onClose}>
          Fermer
        </button>
      </footer>
    </Dialog>
  );
}
