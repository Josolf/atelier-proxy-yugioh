import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { normalizePrintSettings } from "./domain.mjs";

const mm = (n) => (n * 72) / 25.4;
// Targets in front-page coordinates (mm from the top-left corner of the A4 sheet).
export const CALIBRATION_TARGETS = [
  [105, 148.5],
  [35, 45],
  [175, 45],
  [35, 252],
  [175, 252],
];
// Same physical spot on the back, with the user's current correction applied:
// the sheet is turned over its long or short edge, exactly like card backs.
export function backTarget([x, y], options) {
  const s = normalizePrintSettings(options);
  return [
    (s.flip === "long" ? 210 - x : x) + s.backOffsetX,
    (s.flip === "short" ? 297 - y : y) + s.backOffsetY,
  ];
}

// Two-page duplex test sheet: crosses on the front, graduated scales on the
// back. Seen through the light from the back, the front cross reads directly
// as the millimetres to add to the current back offset.
export async function createCalibrationPdf(options = {}) {
  const s = normalizePrintSettings(options);
  const doc = await PDFDocument.create();
  doc.setTitle("Atelier Proxy - calibration recto-verso");
  doc.setCreator("Atelier Proxy");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const ink = rgb(0.1, 0.12, 0.15);
  const line = (page, x1, y1, x2, y2, thickness = 0.12) =>
    page.drawLine({ start: { x: mm(x1), y: mm(297 - y1) }, end: { x: mm(x2), y: mm(297 - y2) }, thickness: mm(thickness), color: ink });
  const text = (page, value, x, y, size = 7) =>
    page.drawText(value, { x: mm(x), y: mm(297 - y), size, font, color: ink });
  const flip = s.flip === "short" ? "bords courts" : "bords longs";

  const front = doc.addPage([mm(210), mm(297)]);
  text(front, "Atelier Proxy - calibration recto-verso - RECTO", 15, 14, 10);
  text(front, `Imprimez les 2 pages en recto-verso, retournement sur les ${flip}, echelle 100 % / taille reelle.`, 15, 20);
  text(front, "Puis regardez le VERSO par transparence (fenetre, lampe) et suivez les consignes imprimees au verso.", 15, 24.5);
  for (const [x, y] of CALIBRATION_TARGETS) {
    line(front, x - 14, y, x + 14, y);
    line(front, x, y - 14, x, y + 14);
  }

  const back = doc.addPage([mm(210), mm(297)]);
  text(back, "Atelier Proxy - calibration recto-verso - VERSO", 15, 14, 10);
  text(back, "Par transparence, lisez ou passe la croix du recto sur chaque graduation (1 trait = 0,5 mm).", 15, 20);
  text(back, `Ajoutez ces valeurs aux reglages actuels : horizontal ${s.backOffsetX} mm, vertical ${s.backOffsetY} mm.`, 15, 24.5);
  text(back, "Exemple : croix du recto sur +1 horizontal -> reglage horizontal = actuel + 1. Croix au centre : rien a changer.", 15, 29);
  for (const target of CALIBRATION_TARGETS) {
    const [x, y] = backTarget(target, s);
    // Short centre cross, then scales from -5 to +5 mm along both axes.
    line(back, x - 2, y, x + 2, y, 0.08);
    line(back, x, y - 2, x, y + 2, 0.08);
    for (let i = -10; i <= 10; i++) {
      const d = i / 2, long = i % 2 === 0;
      line(back, x + d, y + 6, x + d, y + (long ? 9 : 7.5), 0.08);
      line(back, x + 6, y + d, x + (long ? 9 : 7.5), y + d, 0.08);
      if (long && i % 4 === 0 && i) {
        text(back, `${d > 0 ? "+" : ""}${d}`, x + d - 1.2, y + 11.5, 5);
        text(back, `${d > 0 ? "+" : ""}${d}`, x + 10, y + d + 0.8, 5);
      }
    }
    line(back, x - 5, y + 6, x + 5, y + 6, 0.08);
    line(back, x + 6, y - 5, x + 6, y + 5, 0.08);
    text(back, "H", x - 6.5, y + 9, 5);
    text(back, "V", x + 5.2, y - 6, 5);
  }
  return doc.save();
}
