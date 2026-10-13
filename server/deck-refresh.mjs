import { expandDeck, cardFields } from "../src/domain.mjs";
import { hasOfficialFrench, chooseLanguage } from "../src/card-language.mjs";
import {chooseTextSource} from '../src/card-language.mjs';

export async function refreshDeckTexts(entries, catalog) {
  if (!Array.isArray(entries) || entries.length > 180)
    throw Error("Deck invalide.");
  expandDeck(entries);
  const status = await catalog.refresh(true);
  const cards = new Map(
    (
      await catalog.ids([...new Set(entries.map((e) => e.card.id))], {
        retryFrench: true,
      })
    ).data.map((c) => [c.id, c]),
  );
  let updated = 0,
    official = 0;
  const warnings = [];
  const manualSources=new Map();
  if(catalog.textSources)for(const id of new Set(entries.filter(e=>e.card.textChoice&&e.card.textChoice!=='auto').map(e=>e.card.id))){
    try{manualSources.set(id,await catalog.textSources(id));}catch{}
  }
  if (status.error)
    warnings.push("Actualisation des sources impossible : " + status.error);
  warnings.push(...(status.warnings || []));
  const result = entries.map((entry) => {
    const fresh = cards.get(entry.card.id);
    if (!fresh) {
      warnings.push(
        `${entry.card.name} : absente du catalogue, carte conservée.`,
      );
      return entry;
    }
    let card;
    try {
      if(entry.card.textChoice&&entry.card.textChoice!=='auto') {
        const source=manualSources.get(entry.card.id)?.sources.find(s=>s.key===entry.card.textChoice);
        if(!source){warnings.push(`${entry.card.name} : source choisie indisponible, texte conservé.`);return entry;}
        card=chooseTextSource(fresh,source,entry.card.textChoice);
      }
      else if (hasOfficialFrench(fresh)) card = fresh;
      else if (hasOfficialFrench(entry.card))
        return entry; // Never downgrade known official French.
      else if (entry.card.languageChoice === "en")
        card = chooseLanguage(fresh, "en");
      else if (!fresh.translationError) card = fresh;
      else {
        // Hydrate legacy decks with the English option without losing their FR text.
        card = { ...entry.card, englishText: fresh.englishText };
        warnings.push(
          `${entry.card.name} : pas encore de nouveau texte français, version conservée.`,
        );
      }
      // Refresh only textual data. Keep the selected illustration and all geometry.
      card = { ...card, card_images: entry.card.card_images };
      cardFields(card);
      if (JSON.stringify(card) !== JSON.stringify(entry.card)) updated++;
      if (hasOfficialFrench(card) && !hasOfficialFrench(entry.card)) official++;
      return { ...entry, card };
    } catch (error) {
      warnings.push(`${entry.card.name} : ${error.message} Version conservée.`);
      return entry;
    }
  });
  return {
    entries: result,
    updated,
    official,
    warnings: [...new Set(warnings)],
  };
}
