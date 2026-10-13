import {
  printPages,
  CARD_BACK_KEY,
  CARD_BACK_URL,
  cutMarks,
  edgeBleedPatches,
  trimCornerHints,
  stripCutLines,
  bleedRect,
  normalizePrintSettings,
} from "./domain.mjs";

export function createPrintDocument(
  entries,
  images,
  settings,
  standalone = false,
  sheets = null,
) {
  settings = normalizePrintSettings(settings);
  // `sheets`: physical sheets to print (0-based); null prints them all.
  const allPlans = printPages(entries, settings);
  const totalSheets = allPlans.reduce((n, plan) => Math.max(n, plan.sheet + 1), 0);
  const plans = allPlans.filter((plan) => !sheets || sheets.includes(plan.sheet));
  const pages = plans
    .map((plan, p) => {
      const cards = plan.items;
      // Use vector ink so the bleed prints even with background graphics disabled.
      const bleed =
        settings.bleed > 0 && settings.bleedStyle === "black"
          ? `<svg class="bleed-layer" viewBox="0 0 210 297" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${cards
              .map(({ rect }) => {
                const b = bleedRect(rect, settings.bleed);
                return `<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" fill="#000"/>`;
              })
              .join("")}</svg>`
          : "";
      const content = cards
        .map(({ entry, rect: r }, i) => {
          const image = images.get(
            plan.side === "back" ? CARD_BACK_KEY : entry.key,
          );
          if (!image)
            throw new Error(
              plan.side === "back"
                ? "Le dos de carte n’est pas prêt."
                : `La carte « ${entry.card.name} » n’est pas prête.`,
            );
          // Only the bundled back may use a local URL; no arbitrary HTML or URLs.
          const valid = standalone
            ? /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(image.url) ||
              (plan.side === "back" && image.url === CARD_BACK_URL)
            : image.url.startsWith("blob:") && !/["<>]/.test(image.url);
          if (!valid) throw new Error("Image de carte invalide.");
          // One SVG coordinate system avoids Chromium snapping individual HTML
          // images to whole screen pixels (~0.26 mm) at print time.
          const id = `card-${p}-${i}`;
          const edge =
            settings.bleedStyle === "edge"
              ? edgeBleedPatches(r, settings.bleed, plan.rotation)
                  .map(
                    ({ rect: d, source: s }) =>
                      `<svg class="edge-bleed" x="${d.x}" y="${d.y}" width="${d.width}" height="${d.height}" viewBox="${r.x + s.x * r.width} ${r.y + s.y * r.height} ${s.width * r.width} ${s.height * r.height}" preserveAspectRatio="none" overflow="hidden"><use href="#${id}"/></svg>`,
                  )
                  .join("")
              : "";
          return `${edge}<image id="${id}" class="card" x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" href="${image.url}" preserveAspectRatio="none"${plan.rotation ? ` transform="rotate(180 ${r.x + r.width / 2} ${r.y + r.height / 2})"` : ""} aria-label="Carte proxy"/>`;
        })
        .join("");
      const strips = `<svg class="cut-marks strip-lines" viewBox="0 0 210 297" xmlns="http://www.w3.org/2000/svg" style="stroke-width:.15">${stripCutLines(
        plan,
        settings,
      )
        .map(
          ([x1, y1, x2, y2]) =>
            `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`,
        )
        .join("")}</svg>`;
      const hints = settings.trimHints
        ? `<svg class="cut-marks trim-hints" viewBox="0 0 210 297" style="stroke:#a6a6a6;stroke-width:.08">${cards
            .flatMap(({ rect }) => trimCornerHints(rect))
            .map(
              ([x1, y1, x2, y2]) =>
                `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`,
            )
            .join("")}</svg>`
        : "";
      const marks = settings.marks
        ? `<svg class="cut-marks" viewBox="0 0 210 297" xmlns="http://www.w3.org/2000/svg">${cards
            .flatMap(({ rect }) => cutMarks(rect, settings.bleed))
            .map(
              ([x1, y1, x2, y2]) =>
                `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`,
            )
            .join("")}</svg>`
        : "";
      return `<section class="sheet">${bleed}<svg class="card-layer" viewBox="0 0 210 297" xmlns="http://www.w3.org/2000/svg">${content}</svg>${marks}${strips}${hints}<footer>Atelier Proxy · 59 × 86 mm · ${plan.sheet + 1}/${totalSheets}${settings.duplex ? (plan.side === "back" ? " · Verso" : " · Recto") : ""}</footer><div class="ruler">50 mm</div></section>`;
    })
    .join("");
  return `<!doctype html><html lang="fr"><head><title>Atelier Proxy</title><style>
    @page{size:A4 portrait;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0}
    .sheet{width:210mm;height:297mm;position:relative;break-after:page;overflow:hidden}.sheet:last-child{break-after:auto}
    .card-layer,.bleed-layer{position:absolute;inset:0;width:210mm;height:297mm;pointer-events:none}
    .cut-marks{position:absolute;inset:0;width:210mm;height:297mm;pointer-events:none;stroke:#6b7580;stroke-width:.088;fill:none}
    footer{position:absolute;left:13.5mm;bottom:7mm;font:6pt Arial;color:#6a7077}
    .ruler{position:absolute;left:146.5mm;bottom:7mm;width:50mm;border-bottom:.2mm solid black;text-align:center;font:5pt Arial;padding-bottom:1mm}
    .ruler:before,.ruler:after{content:'';position:absolute;bottom:-1mm;height:2mm;border-left:.2mm solid black}.ruler:before{left:0}.ruler:after{right:0}
    body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .print-tools{padding:18px;background:#eef3f8;font:15px Arial;color:#17334c;position:sticky;top:0;z-index:2}
    .print-tools button{padding:12px 18px;background:#245db8;color:white;border:0;border-radius:6px;font:inherit;cursor:pointer}
    .print-tools p{margin:10px 0 0}
    @media print{.print-tools{display:none}}
  </style></head><body>${standalone ? '<div class="print-tools"><button id="print-button">Choisir l’imprimante et les paramètres…</button><p>A4 portrait · Taille réelle / 100 % · Sans en-têtes ni pieds de page. Aucune feuille n’est imprimée avant votre confirmation.</p><p id="print-status">Préparation des images…</p></div>' : ""}${pages}${
    standalone
      ? `<script>
    const button = document.getElementById('print-button');
    button.disabled = true;
    Promise.all(Array.from(document.querySelectorAll('.card')).map(card => {
      const img = new Image();
      img.src = card.getAttribute('href');
      return img.decode();
    })).then(() => {
      button.disabled = false;
      document.getElementById('print-status').textContent = 'Si la fenêtre ne s’ouvre pas, cliquez sur le bouton ci-dessus ou utilisez Ctrl+P dans Chrome/Edge.';
      button.onclick = () => window.print();
      requestAnimationFrame(() => setTimeout(() => window.print(), 250));
    }).catch(() => { document.getElementById('print-status').textContent = 'Une image manque. Retournez à l’application pour recréer la planche.'; });
  </script>`
      : ""
  }${standalone && settings.duplex ? `<script>document.querySelector('.print-tools p').textContent += ' Recto-verso : retourner sur les bords ${settings.flip === "short" ? "courts" : "longs"}. Imprimer toutes les pages dans leur ordre. Tester une feuille et vérifier l’alignement par transparence avant la série.';</script>` : ""}</body></html>`;
}
