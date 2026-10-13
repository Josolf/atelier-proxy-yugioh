import { createHash } from 'node:crypto';

// Reviewed translations for personal proxies, NOT official French wording/names.
// Match the exact English effect (ignoring whitespace) so an erratum cannot reuse
// an obsolete translation. Official/API/community French always takes priority.
const translations = new Map([
  [27118421, {
    sourceHash: 'ca550b479662d694eeea66eeae2f954a420113ca39b4ccffb0a798b34523c811',
    name: 'Dragon Fusion Venin Affamé, Quatre Dragons Célestes',
    desc: '2 monstres TÉNÈBRES sur le Terrain\n(Cette carte est toujours traitée comme une carte "Prédaplante".)\nSi cette carte est Invoquée Spécialement : vous pouvez cibler 1 autre monstre face recto sur le Terrain ; son ATK devient 0, annulez ses effets, et aussi, il devient TÉNÈBRES. Lorsque votre adversaire active une carte ou un effet (Effet Rapide) : vous pouvez Invoquer par Fusion 1 Monstre Fusion TÉNÈBRES depuis votre Extra Deck, en utilisant des monstres TÉNÈBRES sur les Terrains, dont cette carte. Vous ne pouvez utiliser chaque effet de "Dragon Fusion Venin Affamé, Quatre Dragons Célestes" qu\'une fois par tour.',
  }],
  [82370493, {
    sourceHash: 'b9afbe45b9fc2374f2918878924ea2cb4ab742cef0898d59287a2c5aa8099c7d',
    name: 'Daredevil Prédaplante',
    desc: '1 monstre "Prédaplante" + 1 monstre de Niveau 1\nDoit d\'abord être soit Invoquée par Fusion, soit Invoquée Spécialement (depuis votre Extra Deck) en Sacrifiant 1 monstre sur l\'un des Terrains avec un Compteur Prédateur et 1 monstre "Prédaplante" que vous contrôlez. Durant la Main Phase, si cette carte a été Invoquée Spécialement ce tour (Effet Rapide) : vous pouvez cibler un nombre de Magies/Pièges sur le Terrain, inférieur ou égal au nombre de monstres avec un Compteur Prédateur ; détruisez-les. Vous ne pouvez utiliser cet effet de "Daredevil Prédaplante" qu\'une fois par tour.',
  }],
]);

export function provisionalFrench(card) {
  const text = translations.get(card.id);
  if (!text || typeof card.desc !== 'string') return null;
  const fingerprint = createHash('sha256').update(card.desc.replace(/\s+/g, ' ').trim()).digest('hex');
  if (fingerprint !== text.sourceHash) return null;
  return {
    id: card.id, name: text.name, desc: text.desc,
    textSource: 'Atelier Proxy · traduction FR provisoire',
    textSourceUrl: card.ygoprodeck_url,
    translationNotice: 'Nom et effet traduits pour les tests personnels ; formulation française non officielle. Vérifiez les effets avant utilisation.',
  };
}
