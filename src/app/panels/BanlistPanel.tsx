import React from "react";
import { RotateCcw, CalendarClock, PencilLine } from "lucide-react";
import { STATUS_LABELS } from "../../deck-restrictions.mjs";
import type { Entry } from "../../render";
import { OptionHelp } from "../components";

const day = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("fr-FR");

// Current TCG list, and a preview of the next one: official once Konami
// publishes it, otherwise the changes noted from announcements.
export function BanlistPanel({ banlist, projected, banView, setBanView, changes, entries, banBusy, updateBanlist, onEditAnnounced }: any) {
  const changed = (entries as Entry[]).filter((e) => changes.has(e.key));
  const nextLabel = projected?.source === "official" ? `Prochaine liste · ${day(projected.effectiveDate)}` : "Changements annoncés";
  return (
    <div className="banlist-panel">
      <span>
        <strong>Banlist TCG Advanced</strong>
        {banlist?.available ? ` · en vigueur le ${day(banlist.effectiveDate)}` : " · statut indisponible"}
      </span>
      <button className="button secondary" onClick={updateBanlist} disabled={banBusy} aria-label="Actualiser la banlist">
        <RotateCcw size={14} className={banBusy ? "spin" : ""} />
        {banBusy ? "Vérification…" : "Actualiser la banlist"}
      </button>
      <button className="button secondary" disabled={!banlist?.available} onClick={onEditAnnounced}>
        <PencilLine size={14} />
        Changements annoncés
      </button>
      <small>⊘ interdite · 1 limitée · 2 semi-limitée. Main + Extra + Side cumulés. Indicateurs non imprimés ; absence de logo ≠ garantie de légalité du deck.</small>
      {banlist?.checkedAt && (
        <small>
          Dernière vérification réussie : {new Date(banlist.checkedAt).toLocaleString("fr-FR")}.{" "}
          <a href={banlist.sourceUrl} target="_blank" rel="noreferrer">
            Source Konami
          </a>
        </small>
      )}
      {banlist?.error && (
        <small role="alert">
          {banlist.error} {banlist.available ? "Dernière liste enregistrée conservée." : "Aucun statut de restriction ne peut être confirmé."}
        </small>
      )}
      {banlist?.upcomingError && <small role="alert">{banlist.upcomingError}</small>}
      {projected && (
        <div className={`banlist-preview ${banView === "next" ? "active" : ""}`}>
          <CalendarClock size={16} aria-hidden="true" />
          <div>
            <div className="segmented banlist-switch" role="group" aria-label="Banlist affichée">
              <button aria-pressed={banView !== "next"} onClick={() => setBanView("current")}>
                En vigueur · {day(banlist.effectiveDate)}
              </button>
              <button aria-pressed={banView === "next"} onClick={() => setBanView("next")}>
                {nextLabel}
              </button>

            </div>
            <OptionHelp name="Prochaine banlist">
              {projected.source === "official"
                ? "Liste publiée par Konami avec une date future. Elle sera appliquée automatiquement ce jour-là ; d’ici là, elle sert d’aperçu pour éviter d’imprimer des cartes qui deviendront inutiles."
                : "Changements que vous avez notés à partir des annonces, appliqués sur la liste en vigueur. Non officiels : vérifiez-les à la publication de la liste. Ils sont ignorés dès que Konami publie la prochaine liste."}
            </OptionHelp>
            {changed.length ? (
              <p>
                <strong>
                  {changed.length} carte{changed.length > 1 ? "s" : ""} de ce deck change{changed.length > 1 ? "nt" : ""} de statut
                </strong>
                {projected.source === "announced" ? " (annonces non officielles)" : ""} :{" "}
                {changed.map((e, i) => {
                  const c = changes.get(e.key);
                  return (
                    <span key={e.key} className={c.stricter ? "ban-change stricter" : "ban-change"}>
                      {i ? " · " : ""}
                      {e.card.name} : {STATUS_LABELS[c.from]} → {STATUS_LABELS[c.to]}
                    </span>
                  );
                })}
                . Vérifiez les quantités avant d’imprimer.
              </p>
            ) : (
              <p>Aucune carte de ce deck ne change de statut.</p>
            )}
            {projected.source === "official" && projected.ignoredAnnouncements > 0 && (
              <p className="fine">
                La liste officielle est publiée : vos {projected.ignoredAnnouncements} changement(s) annoncé(s) sont ignorés. Vous pouvez les effacer.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
