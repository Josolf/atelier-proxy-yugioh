import React, { useEffect, useState } from "react";
import { Smartphone, LoaderCircle, Power, ShieldCheck } from "lucide-react";
import { Dialog } from "../components";
import { post } from "../api";
import { QrCode } from "../QrCode";

type Lan = { enabled: boolean; port: number; pin: string; url: string; addresses: string[]; startedAt: string | null };

// Phone access ("À la table"): enabled here only, read-only, stops with the app.
export function LanDialog({ deckId, deckName, onClose }: { deckId: string; deckName: string; onClose: () => void }) {
  const [lan, setLan] = useState<Lan | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [forDeck, setForDeck] = useState(true);
  useEffect(() => {
    fetch("/api/lan").then((r) => r.json()).then(setLan).catch(() => setError("État indisponible."));
  }, []);
  async function toggle(enabled: boolean) {
    setWorking(true);
    setError("");
    try {
      setLan(await post("/api/lan", { enabled }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setWorking(false);
    }
  }
  const link = lan?.url ? lan.url + (forDeck && deckId ? `&deck=${deckId}` : "") : "";
  const manual = lan?.addresses[0] ? `http://${lan.addresses[0]}:${lan.port}` : "";
  return (
    <Dialog title="Accès depuis le téléphone" wide onClose={onClose}>
      <div className="dialog-content lan-dialog">
        {!lan ? (
          <p role="status"><LoaderCircle className="spin" size={14} /> Chargement…</p>
        ) : !lan.enabled ? (
          <>
            <p>
              Consultez vos decks à la table sur votre téléphone : textes français en grand, liste des cartes, main de départ à piocher. Le téléphone doit être connecté au <strong>même réseau Wi-Fi</strong> que ce PC.
            </p>
            <ul className="lan-points">
              <li><ShieldCheck size={15} /> Lecture seule : rien ne peut être modifié ou supprimé depuis le téléphone.</li>
              <li><ShieldCheck size={15} /> Protégé par un code secret (dans le QR code) ou un PIN à 6 chiffres.</li>
              <li><ShieldCheck size={15} /> S’arrête quand vous le désactivez ou quittez Atelier Proxy.</li>
            </ul>
            <p className="fine">
              À la première activation, Windows peut demander d’autoriser Node.js sur le réseau : acceptez pour les réseaux <strong>privés</strong> uniquement (votre box), pas les réseaux publics.
            </p>
            <button className="button primary" disabled={working} onClick={() => toggle(true)}>
              {working ? <LoaderCircle className="spin" size={16} /> : <Smartphone size={16} />}
              Activer l’accès téléphone
            </button>
          </>
        ) : !lan.addresses.length ? (
          <p className="notice error">Aucune connexion réseau détectée sur ce PC. Connectez-le au Wi-Fi ou au câble de votre box, puis réessayez.</p>
        ) : (
          <div className="lan-active">
            <div className="lan-qr">
              <QrCode value={link} label={`QR code de connexion${forDeck && deckId ? ` au deck ${deckName}` : ""}`} />
              {deckId && (
                <label className="checkbox">
                  <input type="checkbox" checked={forDeck} onChange={(e) => setForDeck(e.target.checked)} />
                  <span>Ouvrir directement « {deckName} »</span>
                </label>
              )}
            </div>
            <div className="lan-info">
              <h3>Scannez avec l’appareil photo du téléphone</h3>
              <p>Le QR code connecte le téléphone automatiquement (12 heures).</p>
              <h4>Ou saisissez à la main</h4>
              <p>
                Adresse : <strong className="lan-address">{manual}</strong>
                <br />
                Code : <strong className="lan-pin">{lan.pin.replace(/(\d{3})(\d{3})/, "$1 $2")}</strong>
              </p>
              {lan.addresses.length > 1 && <p className="fine">Autres adresses de ce PC : {lan.addresses.slice(1).map((a) => `http://${a}:${lan.port}`).join(" · ")}</p>}
              <p className="fine">La page ne s’ouvre pas ? Vérifiez que le téléphone est sur le même Wi-Fi (pas en 4G/5G) et que Windows autorise Node.js sur les réseaux privés.</p>
              <button className="button secondary" disabled={working} onClick={() => toggle(false)}>
                <Power size={16} />
                Désactiver l’accès téléphone
              </button>
            </div>
          </div>
        )}
        {error && <p className="notice error" role="alert">{error}</p>}
      </div>
      <footer>
        <button className="button primary" onClick={onClose}>
          Fermer
        </button>
      </footer>
    </Dialog>
  );
}
