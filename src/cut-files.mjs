import { CARD_CORNER_RADIUS_MM } from "./domain.mjs";

// Cut paths for cutting machines, in millimetres on the A4 sheet (origin at the
// top-left corner), one rounded 59 x 86 mm rectangle per printed card.
export const MACHINES = {
  silhouette: { label: "Silhouette (Cameo, Portrait)", registration: true },
  scanncut: { label: "Brother ScanNCut", registration: false },
  cricut: { label: "Cricut (Print Then Cut)", registration: false, images: true },
  other: { label: "Autre machine ou logiciel", registration: false },
};
// Silhouette "Type 1" registration marks: square top-left, L marks in the three
// other corners. Values to enter in Silhouette Studio's registration panel.
export const SILHOUETTE_MARKS = { inset: 5, length: 15, thickness: 0.5, square: 5 };
export function registrationMarks(m = SILHOUETTE_MARKS) {
  const { inset: i, length: l, thickness: t, square: q } = m;
  const right = 210 - i, bottom = 297 - i;
  return {
    square: { x: i, y: i, size: q },
    // [x, y, width, height] filled bars.
    bars: [
      [right - l, i, l, t], [right - t, i, t, l], // top-right L
      [i, bottom - t, l, t], [i, bottom - l, t, l], // bottom-left L
      [right - l, bottom - t, l, t], [right - t, bottom - l, t, l], // bottom-right L
    ],
  };
}

export function cutSvg(rects, radius = CARD_CORNER_RADIUS_MM) {
  const shapes = rects
    .map((r) => `  <rect x="${r.x.toFixed(3)}" y="${r.y.toFixed(3)}" width="${r.width}" height="${r.height}" rx="${radius}" ry="${radius}"/>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Atelier Proxy : tracés de découpe 59 x 86 mm, page A4, coordonnées en mm. -->
<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297">
<g fill="none" stroke="#ff0000" stroke-width="0.1">
${shapes}
</g>
</svg>
`;
}

// DXF R12 (lines and arcs only): readable by Silhouette Studio Basic Edition.
// DXF has its Y axis pointing up, so y is mirrored on the A4 height.
export function cutDxf(rects, radius = CARD_CORNER_RADIUS_MM) {
  const out = ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "4", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES"];
  const f = (n) => n.toFixed(4);
  const line = (x1, y1, x2, y2) => out.push("0", "LINE", "8", "CUT", "10", f(x1), "20", f(297 - y1), "30", "0", "11", f(x2), "21", f(297 - y2), "31", "0");
  // Angles are counter-clockwise in DXF space (after the Y mirror).
  const arc = (cx, cy, start, end) => out.push("0", "ARC", "8", "CUT", "10", f(cx), "20", f(297 - cy), "30", "0", "40", f(radius), "50", String(start), "51", String(end));
  for (const { x, y, width: w, height: h } of rects) {
    const r = radius;
    line(x + r, y, x + w - r, y);
    line(x + w, y + r, x + w, y + h - r);
    line(x + w - r, y + h, x + r, y + h);
    line(x, y + h - r, x, y + r);
    arc(x + w - r, y + r, 0, 90); // top-right
    arc(x + r, y + r, 90, 180); // top-left
    arc(x + r, y + h - r, 180, 270); // bottom-left
    arc(x + w - r, y + h - r, 270, 360); // bottom-right
  }
  out.push("0", "ENDSEC", "0", "EOF");
  return out.join("\r\n") + "\r\n";
}

const SAFE = (name) => name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").replace(/\s+/g, " ").trim().slice(0, 60) || "carte";
export const cricutFileName = (index, quantity, name) => `${String(index + 1).padStart(3, "0")} - ${quantity}x - ${SAFE(name)}.png`;

export function machineGuide(machine, info) {
  const common = `Atelier Proxy - découpe automatique de proxies 59 x 86 mm (coins R${CARD_CORNER_RADIUS_MM}).\n${info.cards} carte(s), ${info.sheets} planche(s) A4. Imprimez toujours à 100 % / taille réelle, sans ajustement à la page.\nTestez d'abord une seule planche : l'alignement dépend de la machine et de son calibrage.\n\n`;
  if (machine === "silhouette")
    return common + `SILHOUETTE STUDIO (Cameo, Portrait)
1. Imprimez "planches-silhouette.pdf" (repères d'enregistrement inclus).
2. Dans Silhouette Studio : Fichier > Ouvrir "decoupe-9-cartes.dxf" (édition Basic) ou le .svg (édition Designer et plus).
   Pour la dernière planche incomplète, utilisez "decoupe-derniere-planche" si ce fichier est présent.
3. Page : A4 portrait. Vérifiez que les tracés rouges sont centrés comme sur le PDF (première carte : X ${info.left} mm, Y ${info.top} mm).
4. Panneau Repères d'enregistrement : Type 1, épaisseur ${SILHOUETTE_MARKS.thickness} mm, longueur ${SILHOUETTE_MARKS.length} mm, marge ${SILHOUETTE_MARKS.inset} mm.
   Ne réimprimez pas depuis Studio : la planche imprimée par Atelier Proxy contient déjà ces repères.
5. Placez la feuille sur le tapis (coin du carré en haut à gauche), chargez, lancez la détection des repères puis la découpe.
   Papier cartonné 250-300 g/m2 : réglez lame et pression selon le matériau, avec un essai.
`;
  if (machine === "scanncut")
    return common + `BROTHER SCANNCUT
1. Imprimez "planches.pdf".
2. CanvasWorkspace : importez "decoupe-9-cartes.svg" (ou "decoupe-derniere-planche.svg") ; les tracés sont à leur position sur la page A4.
3. Placez la feuille sur le tapis, numérisez-la avec la machine (fonction Numériser / Direct Cut) et superposez les tracés sur les cartes numérisées avant de découper.
`;
  if (machine === "cricut")
    return common + `CRICUT DESIGN SPACE (Imprimer puis découper)
1. Téléversez chaque image PNG du dossier "cartes" comme image "Imprimer puis découper" (le fond est déjà transparent, coins arrondis compris).
2. Réglez chaque image à 5,9 cm x 8,6 cm (verrou des proportions activé) et la quantité indiquée dans son nom de fichier.
3. Design Space ajoute ses propres repères et limite la zone imprimable (environ 17 x 23,5 cm) : il répartit les cartes sur plusieurs feuilles.
4. Activez le fond perdu de Design Space pour éviter un liseré blanc, puis imprimez et découpez.
`;
  return common + `AUTRE MACHINE OU LOGICIEL
- "planches.pdf" : planches à imprimer (sans repères de machine).
- "decoupe-9-cartes.svg" / ".dxf" : tracés de découpe en millimètres, à leur position sur la page A4 (origine en haut à gauche pour le SVG, en bas à gauche pour le DXF).
Alignez les tracés sur les cartes imprimées avec la méthode de votre machine (repères, caméra, numérisation).
`;
}
