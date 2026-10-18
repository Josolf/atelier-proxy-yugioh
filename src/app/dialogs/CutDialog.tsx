import React, { useState } from "react";
import { Scissors, LoaderCircle } from "lucide-react";
import { MACHINES } from "../../cut-files.mjs";
import { Dialog } from "../components";
import { useStoredState } from "../useStoredState";

const DETAILS: Record<string, { files: string; how: string }> = {
  silhouette: {
    files: "PDF avec repères d’enregistrement Type 1 · tracés DXF (Studio Basic) et SVG",
    how: "La machine lit les repères imprimés, puis découpe les tracés ouverts dans Silhouette Studio.",
  },
  scanncut: {
    files: "PDF des planches · tracés SVG pour CanvasWorkspace",
    how: "La machine numérise la feuille sur son tapis ; superposez les tracés avant de découper.",
  },
  cricut: {
    files: "Une image PNG par carte, coins arrondis et fond transparent, quantité dans le nom",
    how: "Design Space ajoute ses propres repères et découpe le contour de chaque image (Imprimer puis découper).",
  },
  other: {
    files: "PDF des planches · tracés SVG et DXF en millimètres",
    how: "Pour tout autre logiciel : les tracés sont à la position exacte des cartes sur la page A4.",
  },
};

// Files for cutting machines, built from the current deck, export selection,
// sheet range and print settings (resolution, bleed, spacing).
export function CutDialog({ busy, cards, sheets, onExport, onClose }: { busy: string; cards: number; sheets: number; onExport: (machine: string) => void; onClose: () => void }) {
  const [machine, setMachine] = useStoredState("atelier.cutMachine", "silhouette");
  const [working, setWorking] = useState(false);
  return (
    <Dialog title="Fichiers pour machine de découpe" wide onClose={onClose}>
      <div className="dialog-content cut-dialog">
        <p>
          Choisissez votre machine : Atelier Proxy prépare les fichiers adaptés à sa méthode d’alignement, avec un guide pas à pas. {cards} carte{cards > 1 ? "s" : ""} sur {sheets} planche{sheets > 1 ? "s" : ""} (sélection d’export et « Planches à imprimer » appliquées).
        </p>
        <div className="cut-machines" role="radiogroup" aria-label="Machine de découpe">
          {Object.entries(MACHINES).map(([key, m]) => (
            <label key={key} className={`cut-machine ${machine === key ? "active" : ""}`}>
              <input type="radio" name="machine" value={key} checked={machine === key} onChange={() => setMachine(key)} />
              <span>
                <strong>{m.label}</strong>
                <small>{DETAILS[key].files}</small>
                <small className="fine">{DETAILS[key].how}</small>
              </span>
            </label>
          ))}
        </div>
        <p className="fine">
          Les repères de coupe, micro-repères et lignes de massicot sont retirés de ces planches pour ne pas gêner la machine ; le recto-verso n’est pas proposé (la découpe se fait au recto). Le fond perdu choisi est conservé : il absorbe un léger décalage de découpe. Testez toujours une première planche.
        </p>
      </div>
      <footer>
        <button className="button secondary" onClick={onClose}>
          Fermer
        </button>
        <button
          className="button primary"
          disabled={!!busy || working || !cards}
          onClick={async () => {
            setWorking(true);
            try {
              await onExport(machine);
            } finally {
              setWorking(false);
            }
          }}
        >
          {working ? <LoaderCircle className="spin" size={16} /> : <Scissors size={16} />}
          Créer le ZIP pour {MACHINES[machine as keyof typeof MACHINES]?.label.split(" (")[0]}
        </button>
      </footer>
    </Dialog>
  );
}
