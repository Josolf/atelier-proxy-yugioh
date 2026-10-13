import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, PDFName, decodePDFRawStream } from "pdf-lib";
import { createPdf as pdf } from "../src/pdf.mjs";
import { createPrintDocument as print } from "../src/print.mjs";
// These regression cases explicitly exercise the existing black-bleed mode.
const createPdf = (entries, images, options = {}, page) =>
  pdf(
    entries,
    images,
    { bleedStyle: "black", trimHints: false, ...options },
    page,
  );
const createPrintDocument = (entries, images, options = {}, standalone) =>
  print(
    entries,
    images,
    { bleedStyle: "black", trimHints: false, ...options },
    standalone,
  );
import { CARD_BACK_KEY, printPages } from "../src/domain.mjs";
const png = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8XcAAAAASUVORK5CYII=",
    "base64",
  ),
);
const entries = [
  { key: "a", quantity: 9, card: { name: "A" } },
  { key: "b", quantity: 1, card: { name: "B" } },
];
const a = { bytes: png, url: "blob:http://localhost/a" },
  b = { bytes: png, url: "blob:http://localhost/b" };
test("Duplex : PDF alterné, paires individuelles et erreurs de dos manquant", async () => {
  const images = new Map([
    ["a", a],
    ["b", b],
    [CARD_BACK_KEY, a],
  ]);
  for (const flip of ["long", "short"])
    for (const bleed of [0, 0.5, 1]) {
      const options = { duplex: true, flip, bleed };
      const pdf = await PDFDocument.load(
        await createPdf(entries, images, options),
      );
      assert.equal(pdf.getPageCount(), 4);
      const split = await PDFDocument.load(
        await createPdf(
          entries,
          new Map([
            ["b", b],
            [CARD_BACK_KEY, a],
          ]),
          options,
          1,
        ),
      );
      assert.equal(split.getPageCount(), 2);
      const html = createPrintDocument(entries, images, options);
      assert.equal((html.match(/class="sheet"/g) || []).length, 4);
      assert.equal((html.match(/<image /g) || []).length, 20);
      assert.equal(
        (html.match(/transform="rotate\(180/g) || []).length,
        flip === "short" ? 10 : 0,
      );
      const plans = printPages(entries, options);
      const sheets = html.split('<section class="sheet">').slice(1);
      for (let p = 0; p < plans.length; p++) {
        for (const { rect: r } of plans[p].items)
          assert.ok(
            sheets[p].includes(`x="${r.x}" y="${r.y}" width="59" height="86"`),
          );
      }
    }
  images.delete(CARD_BACK_KEY);
  await assert.rejects(
    () => createPdf(entries, images, { duplex: true }),
    /dos de carte/,
  );
  assert.throws(
    () => createPrintDocument(entries, images, { duplex: true }),
    /dos de carte/,
  );
});
test("PDF : le fond perdu ne change jamais la matrice 59 x 86 mm des images", async () => {
  for (const bleed of [0, 0.5, 1]) {
    const pdf = await PDFDocument.load(
      await createPdf(
        entries,
        new Map([
          ["a", a],
          ["b", b],
        ]),
        { bleed, gap: 2 },
      ),
    );
    for (const [i, page] of pdf.getPages().entries()) {
      const streams = page.node.Contents();
      const content = Array.from({ length: streams.size() }, (_, j) =>
        Buffer.from(decodePDFRawStream(streams.lookup(j)).decode()).toString(),
      ).join("\n");
      const matrix = `${(59 * 72) / 25.4} 0 0 ${(86 * 72) / 25.4} 0 0 cm`;
      assert.equal(content.split(matrix).length - 1, i === 0 ? 9 : 1);
      assert.equal(
        (content.match(/0 0 0 rg/g) || []).length,
        // One additional black fill belongs to the "50 mm" ruler caption.
        1 + (bleed ? (i === 0 ? 9 : 1) : 0),
      );
    }
  }
});
test("Impression : fond perdu vectoriel, quantité, désactivation et repères décalés", () => {
  for (const bleed of [0, 0.5, 1]) {
    const html = createPrintDocument(
      entries,
      new Map([
        ["a", a],
        ["b", b],
      ]),
      { bleed, gap: 3 },
    );
    assert.equal((html.match(/<rect /g) || []).length, bleed ? 10 : 0);
    if (bleed)
      assert.ok(
        html.includes(
          `width="${59 + 2 * bleed}" height="${86 + 2 * bleed}" fill="#000"`,
        ),
      );
    assert.match(html, /width="59" height="86"/);
  }
  const html = createPrintDocument(
    entries,
    new Map([
      ["a", a],
      ["b", b],
    ]),
    { bleed: 1, marks: false },
  );
  assert.equal((html.match(/<line /g) || []).length, 0);
  assert.equal((html.match(/<rect /g) || []).length, 10);
});
test("PDF : pagination et dimensions exactes A4", async () => {
  const pdf = await PDFDocument.load(
    await createPdf(
      entries,
      new Map([
        ["a", a],
        ["b", b],
      ]),
    ),
  );
  assert.equal(pdf.getPageCount(), 2);
  for (const p of pdf.getPages()) {
    assert.ok(Math.abs((p.getWidth() * 25.4) / 72 - 210) < 1e-6);
    assert.ok(Math.abs((p.getHeight() * 25.4) / 72 - 297) < 1e-6);
  }
});
test("PDF séparé : n’embarque que les illustrations de sa page", async () => {
  const pdf = await PDFDocument.load(
    await createPdf(entries, new Map([["b", b]]), {}, 1),
  );
  assert.equal(pdf.getPageCount(), 1);
  const images = pdf.getPage(0).node.Resources().lookup(PDFName.of("XObject"));
  assert.equal(images.keys().length, 1);
  await assert.rejects(() => createPdf(entries, new Map(), {}, 2));
});
test("Impression et aperçu : mêmes quantités, repères et taille physique", () => {
  const html = createPrintDocument(
    entries,
    new Map([
      ["a", a],
      ["b", b],
    ]),
    { gap: 3, marks: true },
  );
  assert.equal((html.match(/class="sheet"/g) || []).length, 2);
  assert.equal((html.match(/aria-label="Carte proxy"/g) || []).length, 10);
  assert.equal((html.match(/<line /g) || []).length, 80);
  assert.match(html, /width="59" height="86"/);
  assert.match(html, /@page\{size:A4 portrait;margin:0\}/);
  assert.throws(() => createPrintDocument(entries, new Map(), { gap: 3 }));
});
