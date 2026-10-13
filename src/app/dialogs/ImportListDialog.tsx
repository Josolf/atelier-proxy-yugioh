import React from "react";
import { Plus } from "lucide-react";

import { Dialog } from "../components";

export function ImportListDialog({ busy, setDialog, importText, setImportText, importErrors, importList }: any) {
  return (
        <Dialog
          title="Coller une liste de cartes"
          onClose={() => {
            if (!busy) setDialog(null);
          }}
        >
          <div className="dialog-content">
            <p>
              Une carte par ligne, avec son nom français exact ou son numéro.
              Indiquez la quantité au début. Les titres « Main Deck », « Extra
              Deck » et « Side Deck » placent les lignes suivantes dans cette section.
            </p>
            <label className="sr-only" htmlFor="deck-list">
              Liste de cartes
            </label>
            <textarea
              id="deck-list"
              value={importText}
              disabled={!!busy}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={
                "2x Floraison de Cendres et Joyeux Printemps\n1x Dragon Blanc aux Yeux Bleus"
              }
              rows={9}
            />
            <p className="fine">
              La liste est ajoutée au deck actuel. Les cartes non trouvées
              restent dans le champ pour correction.
            </p>
            {importErrors.map((e, i) => (
              <p className="error" role="alert" key={i}>
                {e}
              </p>
            ))}
          </div>
          <footer>
            <button
              className="button secondary"
              disabled={!!busy}
              onClick={() => setDialog(null)}
            >
              Annuler
            </button>
            <button
              className="button primary"
              disabled={!!busy || !importText.trim()}
              onClick={importList}
            >
              <Plus size={16} />
              Ajouter la liste
            </button>
          </footer>
        </Dialog>
  );
}
