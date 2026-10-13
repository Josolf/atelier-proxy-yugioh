import test from 'node:test';
import assert from 'node:assert/strict';
import { combinedSheets, createCombinedPdf } from '../src/multi-deck.mjs';
import { PDFDocument } from 'pdf-lib';
import { CARD_BACK_KEY } from '../src/domain.mjs';
const entry = (name, quantity) => ({ key: 'same', card: { name }, quantity, artId: name });
test('Multi-deck: page partagée, ordre, quantités et illustrations distinctes', () => {
  const decks = [{ entries: [entry('A', 7)] }, { entries: [entry('B', 5)] }];
  const sheets = combinedSheets(decks);
  assert.deepEqual(sheets.map(s => s.length), [9, 3]);
  assert.deepEqual(sheets[0].map(e => e.card.name), [...Array(7).fill('A'), 'B', 'B']);
  assert.notEqual(sheets[0][0].key, sheets[0][7].key);
  assert.equal(decks[0].entries[0].quantity, 7);
  assert.equal(sheets[0][7].artId, 'B');
});
test('Multi-deck: plus de 180 cartes et decks vides', () => {
  const decks = Array.from({length: 25}, () => ({entries: [entry('A', 9)]}));
  assert.equal(combinedSheets(decks).length, 25);
  assert.throws(() => combinedSheets([{entries: []}]), /vides/);
});
test('Multi-deck: PDF unique, recto-verso et page incomplète', async () => {
  const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
  const decks = [{entries: [entry('A', 7)]}, {entries: [entry('B', 5)]}];
  for (const duplex of [false, true]) {
    const output = await createCombinedPdf(decks, {duplex}, async entries => {
      const map = new Map(entries.map(e => [e.key, {bytes}]));
      map.set(CARD_BACK_KEY, {bytes});
      return map;
    });
    const doc = await PDFDocument.load(output);
    assert.equal(doc.getPageCount(), duplex ? 4 : 2);
    assert.ok(Math.abs(doc.getPage(0).getWidth() - 210 * 72 / 25.4) < .001);
  }
});
