import React, { useEffect, useState } from "react";
import { cardFields, frameLabel } from "../domain.mjs";
import { chooseLanguage } from "../card-language.mjs";
import { ATTRIBUTE_LABELS } from "../deck-stats.mjs";
import { renderCard, type CardData } from "../render";
import { LoaderCircle } from "lucide-react";

// Large card with its important information and full French effect, shown on
// hover (deck browser, deck test). `image` skips composing when already rendered.
export function CardPreview({ card, artId, image, extra }: { card: CardData; artId: number; image?: string; extra?: React.ReactNode }) {
  const [rendered, setRendered] = useState(image || "");
  useEffect(() => {
    if (image) return setRendered(image);
    setRendered("");
    let active = true;
    const usable = card.translationError ? chooseLanguage(card, "en") : card;
    // The usual artwork, without the slower high-resolution lookup.
    renderCard({ key: `preview-${card.id}-${artId}`, card: usable, artId, quantity: 1, artSource: "original" })
      .then((r) => active && setRendered(r.url))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [card.id, artId, image]);
  let fields: any = null;
  try {
    fields = cardFields(card.translationError ? chooseLanguage(card, "en") : card);
  } catch {}
  const c: any = card;
  const frame = String(c.frameType || "").split("_")[0];
  const monster = !["spell", "trap"].includes(frame);
  return (
    <div className="card-preview">
      <div className="card-preview-image">
        {rendered ? (
          <img src={rendered} alt={card.name} />
        ) : (
          // Cached artwork at card proportions while the French card is composed.
          <div className="card-preview-pending" style={{ backgroundImage: `url(/api/images/${artId})` }} role="status">
            <span>
              <LoaderCircle className="spin" size={18} /> Composition de la carte…
            </span>
          </div>
        )}
      </div>
      <div className="card-preview-info">
        <h3>{card.name}</h3>
        {c.name_en && c.name_en !== card.name && <p className="card-preview-en">{c.name_en}</p>}
        <p className="card-preview-type">
          {frameLabel(c)}
          {fields?.typeAbility?.length ? ` · ${fields.typeAbility.join(" / ")}` : ""}
        </p>
        {monster && (
          <p className="card-preview-stats">
            {c.attribute && <span>{ATTRIBUTE_LABELS[c.attribute as keyof typeof ATTRIBUTE_LABELS] || c.attribute}</span>}
            {c.linkval != null ? <span>LIEN-{c.linkval}</span> : c.level != null && <span>{frame === "xyz" ? "Rang" : "Niveau"} {c.level}</span>}
            {c.scale != null && <span>Échelle {c.scale}</span>}
            <span>ATK {c.atk == null || c.atk < 0 ? "?" : c.atk}</span>
            {c.linkval == null && <span>DEF {c.def == null || c.def < 0 ? "?" : c.def}</span>}
          </p>
        )}
        {fields?.pendulumEffect && (
          <>
            <h4>Effet Pendule</h4>
            <p className="card-preview-text">{fields.pendulumEffect}</p>
          </>
        )}
        <h4>{fields?.pendulumEffect ? "Effet de Monstre" : frame === "normal" ? "Description" : "Effet"}</h4>
        <p className="card-preview-text">{fields?.effect || c.desc}</p>
        {card.translationError && <p className="fine">Texte français indisponible : anglais original.</p>}
        {extra}
      </div>
    </div>
  );
}
