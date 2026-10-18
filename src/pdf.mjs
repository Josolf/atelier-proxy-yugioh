import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  pushGraphicsState,
  popGraphicsState,
  rectangle,
  clip,
  endPath,
} from "pdf-lib";
import {
  printPages,
  CARD_BACK_KEY,
  expandDeck,
  cutMarks,
  edgeBleedPatches,
  trimCornerHints,
  stripCutLines,
  bleedRect,
  normalizePrintSettings,
} from "./domain.mjs";
import { embedCardImage } from './pdf-images.mjs';
import { registrationMarks } from './cut-files.mjs';
import {printableEntries} from './export-selection.mjs';
const mm = (n) => (n * 72) / 25.4;
export async function createPdf(entries, images, options = {}, onlyPage, shared) {
  const settings = normalizePrintSettings(options);
  const copies = expandDeck(printableEntries(entries));
  if (!copies.length) throw new Error("Ajoutez au moins une carte.");
  const total = Math.ceil(copies.length / 9);
  if (
    onlyPage != null &&
    (!Number.isInteger(onlyPage) || onlyPage < 0 || onlyPage >= total)
  )
    throw new Error("Numéro de planche invalide.");
  // options.sheets: physical sheets to keep (0-based), e.g. to reprint one sheet.
  const wanted = options.sheets ? new Set(options.sheets) : null;
  const keep = (sheet) => (onlyPage == null || sheet === onlyPage) && (!wanted || wanted.has(sheet));
  const selectedCopies = copies.filter((_, i) => keep(Math.floor(i / 9)));
  if (!selectedCopies.length) throw new Error("Aucune planche sélectionnée.");
  const doc = shared?.doc || await PDFDocument.create();
  doc.setTitle(options.name || "Mon deck - Proxies");
  doc.setCreator("Atelier Proxy");
  doc.setSubject("Proxies de test personnel - 59 x 86 mm - Imprimer a 100 %");
  const font = shared?.font || await doc.embedFont(StandardFonts.Helvetica);
  const embeds = new Map();
  const imageEmbeds = shared?.images || new Map();
  async function embed(image) {
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', image.bytes))).map(b => b.toString(16).padStart(2, '0')).join('');
    if (!imageEmbeds.has(hash)) imageEmbeds.set(hash, await embedCardImage(doc, image.bytes, settings.bleed > 0 && settings.bleedStyle === 'edge'));
    return imageEmbeds.get(hash);
  }
  for (const entry of selectedCopies) {
    if (embeds.has(entry.key)) continue;
    const image = images.get(entry.key);
    if (!image)
      throw new Error(`La carte « ${entry.card.name} » n’est pas prête.`);
    embeds.set(entry.key, await embed(image));
  }
  if (settings.duplex) {
    const back = images.get(CARD_BACK_KEY);
    if (!back) throw new Error("Le dos de carte n’est pas prêt.");
    embeds.set(CARD_BACK_KEY, await embed(back));
  }
  const pages = printPages(entries, settings);
  // onlyPage identifies a physical sheet: always keep its recto/verso together.
  for (const plan of pages) {
    if (!keep(plan.sheet)) continue;
    const page = doc.addPage([mm(210), mm(297)]);
    for (const { entry, rect: r } of plan.items) {
      const embedded = embeds.get(
        plan.side === "back" ? CARD_BACK_KEY : entry.key,
      );
      if (settings.bleed > 0 && settings.bleedStyle === "edge") {
        for (const { rect: d, source: s } of edgeBleedPatches(
          r,
          settings.bleed,
          plan.rotation,
        )) {
          const w = d.width / s.width,
            h = d.height / s.height;
          const x = d.x - s.x * w,
            y = 297 - (d.y - s.y * h) - h;
          page.pushOperators(
            pushGraphicsState(),
            rectangle(
              mm(d.x),
              mm(297 - d.y - d.height),
              mm(d.width),
              mm(d.height),
            ),
            clip(),
            endPath(),
          );
          const patch = await embedded.patch(s, plan.rotation);
          page.drawImage(patch.image, {
            x: mm(x + (plan.rotation ? 1 - patch.u : patch.u) * w),
            y: mm(y + (plan.rotation ? patch.v : 1 - patch.v - patch.height) * h),
            width: mm(w * patch.width),
            height: mm(h * patch.height),
            rotate: degrees(plan.rotation),
          });
          page.pushOperators(popGraphicsState());
        }
      } else if (settings.bleed > 0) {
        const b = bleedRect(r, settings.bleed);
        page.drawRectangle({
          x: mm(b.x),
          y: mm(297 - b.y - b.height),
          width: mm(b.width),
          height: mm(b.height),
          color: rgb(0, 0, 0),
        });
      }
      page.drawImage(
        embedded.image,
        {
          x: mm(r.x + (plan.rotation ? r.width : 0)),
          y: mm(297 - r.y - r.height + (plan.rotation ? r.height : 0)),
          width: mm(r.width),
          height: mm(r.height),
          rotate: degrees(plan.rotation),
        },
      );
      if (settings.marks) {
        for (const [x1, y1, x2, y2] of cutMarks(r, settings.bleed))
          page.drawLine({
            start: { x: mm(x1), y: mm(297 - y1) },
            end: { x: mm(x2), y: mm(297 - y2) },
            thickness: 0.25,
            color: rgb(0.42, 0.46, 0.5),
          });
      }
      if (settings.trimHints)
        for (const [x1, y1, x2, y2] of trimCornerHints(r))
          page.drawLine({
            start: { x: mm(x1), y: mm(297 - y1) },
            end: { x: mm(x2), y: mm(297 - y2) },
            thickness: mm(0.08),
            color: rgb(0.65, 0.65, 0.65),
          });
    }
    for (const [x1, y1, x2, y2] of stripCutLines(plan, settings))
      page.drawLine({
        start: { x: mm(x1), y: mm(297 - y1) },
        end: { x: mm(x2), y: mm(297 - y2) },
        thickness: mm(0.15),
        color: rgb(0.42, 0.46, 0.5),
      });
    // Cutting machines: their registration marks only, nothing else near the edges.
    if (options.machine) {
      if (options.registration && plan.side === "front") {
        const marks = registrationMarks();
        const box = (x, y, w, h) => page.drawRectangle({ x: mm(x), y: mm(297 - y - h), width: mm(w), height: mm(h), color: rgb(0, 0, 0) });
        box(marks.square.x, marks.square.y, marks.square.size, marks.square.size);
        for (const [x, y, w, h] of marks.bars) box(x, y, w, h);
      }
      continue;
    }
    page.drawText(
      `Atelier Proxy | 59 x 86 mm | 100 % | ${plan.sheet + 1 + (options.sheetOffset || 0)}/${options.totalSheets || total}${settings.duplex ? (plan.side === "back" ? " Verso" : " Recto") : ""}`,
      { x: mm(13.5), y: mm(7), size: 6, font, color: rgb(0.4, 0.44, 0.48) },
    );
    // A physical calibration line outside the cutting area.
    page.drawLine({
      start: { x: mm(146.5), y: mm(7) },
      end: { x: mm(196.5), y: mm(7) },
      thickness: 0.5,
    });
    for (const x of [146.5, 196.5])
      page.drawLine({
        start: { x: mm(x), y: mm(6) },
        end: { x: mm(x), y: mm(8) },
        thickness: 0.5,
      });
    page.drawText("50 mm", { x: mm(167), y: mm(9), size: 5, font });
  }
  if (!shared) return doc.save();
}
