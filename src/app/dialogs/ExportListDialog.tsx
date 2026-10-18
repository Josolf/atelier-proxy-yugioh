import React, { useMemo, useState } from "react";
import { Copy, Download, Check } from "lucide-react";
import { deckToText, deckToYdk, deckToYdke } from "../../deck-export.mjs";
import type { Entry } from "../../render";
import { Dialog } from "../components";
import { download, fileName } from "../api";
import { QrCode } from "../QrCode";

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Older embedded browsers: fall back to a temporary selection.
    const area = document.createElement("textarea");
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

// Plain decklists for other tools: text (re-importable through "Coller une
// liste", sections included), .ydk file and ydke:// link.
export function ExportListDialog({ name, entries, selectionActive, onClose }: { name: string; entries: Entry[]; selectionActive: boolean; onClose: () => void }) {
  const text = useMemo(() => deckToText(entries), [entries]);
  const [copied, setCopied] = useState("");
  async function copyValue(kind: string, value: string) {
    await copy(value);
    setCopied(kind);
    setTimeout(() => setCopied(""), 2500);
  }
  const done = (kind: string) => (copied === kind ? <Check size={16} /> : <Copy size={16} />);
  return (
    <Dialog title="Exporter la liste du deck" wide onClose={onClose}>
      <div className="dialog-content export-list">
        <p>
          Liste lisible par la plupart des deckbuilders. Le texte se réimporte ici avec « Coller une liste de cartes », sections comprises.
          {selectionActive && " La sélection d’export personnalisée est appliquée."}
        </p>
        <label className="sr-only" htmlFor="deck-list-export">
          Liste du deck
        </label>
        <textarea id="deck-list-export" readOnly value={text} rows={12} onFocus={(e) => e.currentTarget.select()} />
        <div className="export-list-actions">
          <button className="button primary" onClick={() => copyValue("text", text)}>
            {done("text")}
            {copied === "text" ? "Texte copié" : "Copier le texte"}
          </button>
          <button className="button secondary" onClick={() => download(new Blob([text + "\n"], { type: "text/plain;charset=utf-8" }), `${fileName(name)}.txt`)}>
            <Download size={16} />
            Fichier texte
          </button>
          <button className="button secondary" onClick={() => download(new Blob([deckToYdk(entries)], { type: "text/plain" }), `${fileName(name)}.ydk`)}>
            <Download size={16} />
            Fichier .ydk
          </button>
          <button className="button secondary" onClick={() => copyValue("ydke", deckToYdke(entries))}>
            {done("ydke")}
            {copied === "ydke" ? "Lien copié" : "Copier le lien ydke://"}
          </button>
        </div>
        <details className="export-qr">
          <summary>QR code du lien ydke://</summary>
          <div>
            <QrCode value={deckToYdke(entries)} label="QR code du lien ydke:// du deck" size={240} />
            <p className="fine">Scannez-le avec un téléphone pour récupérer le lien ydke:// et l’ouvrir ou le coller dans une autre application de duel.</p>
          </div>
        </details>
        <p className="fine">
          Les fichiers .ydk et les liens ydke:// conservent l’illustration choisie lorsqu’elle a un numéro officiel. Les images personnelles et les recadrages restent dans le partage .atelier.zip.
        </p>
      </div>
      <footer>
        <button className="button secondary" onClick={onClose}>
          Fermer
        </button>
      </footer>
    </Dialog>
  );
}
