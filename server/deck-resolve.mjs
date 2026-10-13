import { validateSections, SECTIONS } from "../src/deck-transfer.mjs";
import { cardFields } from '../src/domain.mjs';
import { chooseLanguage, hasOfficialFrench } from '../src/card-language.mjs';

export async function resolveDeck(value, catalog) {
  if (value.missingLanguage != null && !['en','fr'].includes(value.missingLanguage)) throw Error('Langue invalide.');
  const deck = validateSections(value);
  const all = await catalog.get();
  const byId = new Map(all.map((c) => [c.id, c]));
  const arts = new Map();
  for (const c of all)
    for (const art of c.card_images || [])
      if (!arts.has(art.id)) arts.set(art.id, c);
  // Decks built before a card's release keep its temporary pre-release ID
  // (e.g. 101402092), which YGOPRODeck later replaces by the official password.
  for (const c of all)
    if (c.beta_id && !byId.has(c.beta_id) && !arts.has(c.beta_id))
      arts.set(c.beta_id, c);
  const requested = [...new Set(SECTIONS.flatMap((s) => deck[s]))];
  const unknown = requested.filter((id) => !byId.has(id) && !arts.has(id));
  if (unknown.length)
    throw Error(
      `Cartes introuvables : ${unknown.join(", ")}. Aucun deck importé. Actualisez le catalogue ou vérifiez le fichier.`,
    );
  const ids = [
    ...new Set(requested.map((id) => (byId.get(id) || arts.get(id)).id)),
  ];
  const translated = new Map(
    (await catalog.ids(ids)).data.map((c) => [c.id, value.missingLanguage === 'en' && !hasOfficialFrench(c) ? chooseLanguage(c,'en') : c]),
  );
  const unavailable = [];
  for (const id of ids) {
    const card = translated.get(id);
    if (!card) continue; // The missing-record error below includes the requested ID.
    try { cardFields(card); }
    catch (error) { unavailable.push(`${card.name_en || card.name} (${id}) : ${error.message}`); }
  }
  if (unavailable.length) throw Error(`Impossible de préparer certaines cartes en français : ${unavailable.join(' ; ')} Aucun deck importé. Les autres cartes ne sont pas supprimées. Une traduction française doit être disponible ou ajoutée explicitement pour ces cartes.`);
  const entries = [];
  for (const section of SECTIONS) {
    const groups = new Map();
    for (const id of deck[section]) {
      const c = translated.get((byId.get(id) || arts.get(id)).id);
      if (!c || !c.card_images?.length)
        throw Error(`Carte ${id} indisponible. Aucun deck importé.`);
      const artId = c.card_images.some((a) => a.id === id)
        ? id
        : c.card_images[0].id;
      const key = `${c.id}:${artId}`;
      if (groups.has(key)) groups.get(key).quantity++;
      else
        groups.set(key, {
          key: crypto.randomUUID(),
          card: c,
          quantity: 1,
          artId,
          section,
        });
    }
    entries.push(...groups.values());
  }
  return { version: 1, name: deck.name, entries };
}
