import { expandDeck } from './domain.mjs';
import {printableEntries} from './export-selection.mjs';
import { createPdf } from './pdf.mjs';
import { PDFDocument, StandardFonts } from 'pdf-lib';

// Namespace keys: duplicated decks may share entry IDs but have different art.
export function combinedSheets(decks) {
  const copies = decks.flatMap((deck, index) =>
    expandDeck(printableEntries(deck.entries)).map((entry) => ({
      ...entry, key: `deck-${index}:${entry.key}`, quantity: 1,
    })),
  );
  if (!copies.length) throw new Error('Les decks sélectionnés sont vides.');
  const sheets = [];
  for (let i = 0; i < copies.length; i += 9) sheets.push(copies.slice(i, i + 9));
  return sheets;
}

export async function createCombinedPdf(decks, options, prepare) {
  const sheets = combinedSheets(decks);
  const result = await PDFDocument.create();
  result.setTitle(options.name || 'Plusieurs decks');
  result.setCreator('Atelier Proxy');
  const shared = { doc: result, images: new Map(), font: await result.embedFont(StandardFonts.Helvetica) };
  for (let i = 0; i < sheets.length; i++) {
    const entries = sheets[i];
    const images = await prepare(entries, i, sheets.length);
    await createPdf(entries, images, { ...options, sheetOffset: i, totalSheets: sheets.length }, undefined, shared);
  }
  return result.save();
}
