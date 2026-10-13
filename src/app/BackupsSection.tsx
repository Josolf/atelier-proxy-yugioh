import React, { useEffect, useState } from "react";
import { Archive, FolderOpen, LoaderCircle } from "lucide-react";
import { post } from "./api";

type Backup = { name: string; date: string; size: number; createdAt: string };

// Daily automatic backups of the whole library, shown at the end of "Mes decks".
export function BackupsSection({ busy }: { busy: string }) {
  const [backups, setBackups] = useState<Backup[] | null>(null);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    fetch("/api/backups")
      .then((r) => r.json())
      .then((v) => setBackups(v.backups || []))
      .catch(() => setBackups([]));
  }, []);
  async function backupNow() {
    setWorking(true);
    setMessage("");
    try {
      const result = await post("/api/backups/run");
      setBackups(result.backups);
      setMessage(result.created ? "Sauvegarde créée." : "Aucun deck à sauvegarder.");
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setWorking(false);
    }
  }
  const latest = backups?.[0];
  return (
    <section className="backups" aria-label="Sauvegardes automatiques">
      <div>
        <strong>
          <Archive size={16} /> Sauvegardes automatiques
        </strong>
        <p>
          {backups == null
            ? "Recherche des sauvegardes…"
            : latest
              ? `Dernière : ${new Date(latest.createdAt).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })} · ${backups.length} conservée${backups.length > 1 ? "s" : ""} (14 jours maximum)`
              : "Aucune sauvegarde pour l’instant. Elle est créée automatiquement chaque jour."}
        </p>
        <p className="fine">
          Pour restaurer, choisissez le fichier .atelier.zip avec « Importer un
          fichier ou un lien » : les decks sont ajoutés sans rien écraser.
        </p>
        {message && <p role="status">{message}</p>}
      </div>
      <div className="backups-actions">
        <button className="button secondary" disabled={!!busy || working} onClick={backupNow}>
          {working ? <LoaderCircle className="spin" size={16} /> : <Archive size={16} />}
          Sauvegarder maintenant
        </button>
        <button className="button secondary" disabled={!!busy} onClick={() => post("/api/backups/open").catch((e) => setMessage(e.message))}>
          <FolderOpen size={16} />
          Ouvrir le dossier
        </button>
      </div>
    </section>
  );
}
