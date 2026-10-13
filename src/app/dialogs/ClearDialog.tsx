import React from "react";
import { Dialog } from "../components";

export function ClearDialog({ count, onClose, onConfirm }: { count: number; onClose: () => void; onConfirm: () => void }) {
  return (
        <Dialog title="Vider ce deck ?" onClose={onClose}>
          <div className="dialog-content">
            <p>
              Les {count} cartes seront retirées de l’atelier. Vous pouvez
              conserver une sauvegarde JSON avec le bouton de téléchargement du
              deck.
            </p>
          </div>
          <footer>
            <button
              className="button secondary"
              onClick={onClose}
            >
              Garder le deck
            </button>
            <button
              className="button danger"
              onClick={onConfirm}
            >
              Vider le deck
            </button>
          </footer>
        </Dialog>
  );
}
