import React, { useMemo, useState } from "react";
import { deckStats, openingOdds, drawProbability, ATTRIBUTE_LABELS } from "../../deck-stats.mjs";
import type { Entry } from "../../render";
import { OptionHelp } from "../components";

const percent = (value: number) => `${Math.round(value * 100)} %`;

// Single-series horizontal bars: one hue, value labels in ink, hover title.
function Bars({ title, rows, total, label }: { title: string; rows: [string | number, number][]; total: number; label: (key: any) => string }) {
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <section className="stats-card">
      <h3>{title}</h3>
      {rows.length ? (
        <ul className="stats-bars">
          {rows.map(([key, n]) => (
            <li key={key} title={`${label(key)} : ${n} carte${n > 1 ? "s" : ""} (${percent(n / total)})`}>
              <span className="stats-bar-label">{label(key)}</span>
              <span className="stats-bar-track">
                <span className="stats-bar" style={{ width: `${(n / max) * 100}%` }} />
              </span>
              <span className="stats-bar-value">{n}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="fine">Aucun monstre dans le Main Deck.</p>
      )}
    </section>
  );
}

export function StatsView({ entries }: { entries: Entry[] }) {
  const stats = useMemo(() => deckStats(entries), [entries]);
  const odds = useMemo(() => openingOdds(entries), [entries]);
  const [copies, setCopies] = useState(3);
  if (!stats.size)
    return <p className="fine stats-empty">Ajoutez des cartes actives au Main Deck pour afficher ses statistiques.</p>;
  const tiles = [
    ["Monstres", stats.kinds.monster],
    ["Magies", stats.kinds.spell],
    ["Pièges", stats.kinds.trap],
  ] as const;
  return (
    <div className="stats-view">
      <div className="stats-tiles">
        <div className="stats-tile">
          <strong>{stats.size}</strong>
          <span>cartes dans le Main Deck</span>
          <small>Extra {stats.extra} · Side {stats.side}</small>
        </div>
        {tiles.map(([label, n]) => (
          <div className="stats-tile" key={label}>
            <strong>{n}</strong>
            <span>{label}</span>
            <small>{percent(n / stats.size)} du Main</small>
          </div>
        ))}
      </div>
      <div className="stats-grid">
        <Bars title="Niveaux et rangs des monstres" rows={stats.levels} total={stats.kinds.monster || 1} label={(n) => `Niveau ${n}`} />
        <Bars title="Attributs des monstres" rows={stats.attributes} total={stats.kinds.monster || 1} label={(a) => ATTRIBUTE_LABELS[a as keyof typeof ATTRIBUTE_LABELS] || a} />
      </div>
      <section className="stats-card">
        <h3>
          Probabilités à l’ouverture{" "}
          <OptionHelp name="Probabilités à l’ouverture">
            Chance d’avoir au moins un exemplaire en main de départ : 5 cartes si vous commencez, 6 si vous jouez en second. Calcul hypergéométrique sur les cartes actives du Main Deck.
          </OptionHelp>
        </h3>
        <p className="stats-calculator">
          Une carte à
          <select aria-label="Nombre d’exemplaires" value={copies} onChange={(e) => setCopies(Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6, 9].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          exemplaire{copies > 1 ? "s" : ""} sur {stats.size} : <strong>{percent(drawProbability(stats.size, copies, 5))}</strong> en premier,{" "}
          <strong>{percent(drawProbability(stats.size, copies, 6))}</strong> en second.
        </p>
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">Carte</th>
              <th scope="col">Exemplaires</th>
              <th scope="col">En premier (5)</th>
              <th scope="col">En second (6)</th>
            </tr>
          </thead>
          <tbody>
            {odds.map((row) => (
              <tr key={row.name}>
                <th scope="row">{row.name}</th>
                <td>{row.copies}</td>
                <td>
                  <span className="odds-cell" title={`${row.name} : ${percent(row.first)} en commençant`}>
                    <span className="odds-track"><span className="odds-bar" style={{ width: `${row.first * 100}%` }} /></span>
                    {percent(row.first)}
                  </span>
                </td>
                <td>
                  <span className="odds-cell" title={`${row.name} : ${percent(row.second)} en second`}>
                    <span className="odds-track"><span className="odds-bar" style={{ width: `${row.second * 100}%` }} /></span>
                    {percent(row.second)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
