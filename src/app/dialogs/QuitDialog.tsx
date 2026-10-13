import React from "react";
import { Power } from "lucide-react";
import { Dialog } from "../components";

export function QuitDialog({ busy, onClose, onQuit }: { busy: string; onClose: () => void; onQuit: () => void }) {
  return (
    <Dialog title="Quitter Atelier Proxy ?" onClose={onClose}>
      <div className="dialog-content">
        <p>
          Le deck ouvert est enregistré, puis le serveur local s’arrête. Relancez
          l’application depuis le menu Démarrer pour la rouvrir.
        </p>
        <p className="fine">
          Sans fenêtre ouverte, le serveur s’arrête aussi de lui-même après
          30 minutes.
        </p>
      </div>
      <footer>
        <button className="button secondary" disabled={!!busy} onClick={onClose}>
          Annuler
        </button>
        <button className="button primary" disabled={!!busy} onClick={onQuit}>
          <Power size={16} />
          Quitter
        </button>
      </footer>
    </Dialog>
  );
}
