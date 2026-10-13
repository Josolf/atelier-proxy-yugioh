import JSZip from "jszip";
export const SECTIONS = ["main", "extra", "side"];
export function sectionOf(entry) {
  return SECTIONS.includes(entry.section)
    ? entry.section
    : /Fusion|Synchro|XYZ|Link/i.test(entry.card?.type || "")
      ? "extra"
      : "main";
}
export async function packDecks(decks) {
  if (!Array.isArray(decks) || !decks.length || decks.length > 100)
    throw Error("Choisissez entre 1 et 100 decks.");
  const zip = new JSZip(),
    images = new Map();
  let imageBytes = 0;
  const payload = {
    format: "atelier-proxy-decks",
    version: 1,
    decks: decks.map((d) => ({
      version: 1,
      name: d.name,
      settings: d.settings,
      entries: d.entries.map((e) => {
        const { key, customArt, ...entry } = e;
        const value = { ...entry, section: sectionOf(e) };
        if (customArt) {
          if (
            !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(
              customArt,
            )
          )
            throw Error("Illustration personnelle invalide.");
          if (!images.has(customArt)) {
            const size = (customArt.split(",")[1].length * 3) / 4;
            if (size > 10 * 1024 * 1024)
              throw Error("Une illustration personnelle dépasse 10 Mo.");
            imageBytes += size;
            const ext = customArt.match(/^data:image\/([^;]+)/)[1];
            const file = `images/${images.size + 1}.${ext}`;
            zip.file(file, customArt.split(",")[1], { base64: true });
            images.set(customArt, file);
          }
          value.customArtFile = images.get(customArt);
        }
        return value;
      }),
    })),
  };
  const manifest = JSON.stringify(payload),
    manifestBytes = new TextEncoder().encode(manifest).length;
  if (
    manifestBytes > 10 * 1024 * 1024 ||
    manifestBytes + imageBytes > 100 * 1024 * 1024 ||
    images.size > 998
  )
    throw Error("Partage trop volumineux. Exportez moins de decks à la fois.");
  zip.file("decks.json", manifest);
  return zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}
export async function unpackDecks(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  const files = Object.values(zip.files).filter((f) => !f.dir);
  if (
    files.length > 1000 ||
    files.reduce((n, f) => n + (f._data?.uncompressedSize || 0), 0) >
      100 * 1024 * 1024
  )
    throw Error("Archive trop volumineuse une fois décompressée.");
  const manifest = zip.file("decks.json");
  if (!manifest || manifest._data.uncompressedSize > 10 * 1024 * 1024)
    throw Error("Ce ZIP n’est pas un fichier de partage Atelier Proxy valide.");
  const data = JSON.parse(await manifest.async("string"));
  if (
    data.format !== "atelier-proxy-decks" ||
    data.version !== 1 ||
    !Array.isArray(data.decks) ||
    !data.decks.length ||
    data.decks.length > 100
  )
    throw Error("Format ou version du partage non reconnu.");
  const images = new Map();
  for (const deck of data.decks) {
    if (!Array.isArray(deck.entries) || deck.entries.length > 180)
      throw Error("Deck invalide dans le partage.");
    for (const entry of deck.entries) {
      entry.key = crypto.randomUUID();
      if (entry.customArtFile) {
        const name = entry.customArtFile;
        if (!/^images\/\d+\.(png|jpeg|webp)$/.test(name))
          throw Error("Chemin d’illustration invalide.");
        const image = zip.file(name);
        if (!image || image._data.uncompressedSize > 10 * 1024 * 1024)
          throw Error("Illustration absente ou trop volumineuse.");
        if (!images.has(name))
          images.set(
            name,
            `data:image/${name.split(".").pop()};base64,${await image.async("base64")}`,
          );
        entry.customArt = images.get(name);
        delete entry.customArtFile;
      }
    }
  }
  return data.decks;
}
export function validateSections(deck) {
  const result = { name: String(deck.name || "Deck importé").slice(0, 80) };
  for (const section of SECTIONS) {
    const ids = deck[section];
    if (
      !Array.isArray(ids) ||
      ids.length > 180 ||
      ids.some((n) => !Number.isSafeInteger(n) || n < 1 || n > 0xffffffff)
    )
      throw Error(`Section ${section} absente ou invalide.`);
    result[section] = ids;
  }
  if (SECTIONS.reduce((n, s) => n + result[s].length, 0) > 180)
    throw Error("Le deck dépasse 180 cartes.");
  return result;
}
export function parseYdk(text, name = "Deck YDK") {
  const deck = { name, main: [], extra: [], side: [] };
  let section;
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line === "#main") section = "main";
    else if (line === "#extra") section = "extra";
    else if (line === "!side") section = "side";
    else if (line.startsWith("#")) continue;
    else if (section && /^\d+$/.test(line)) deck[section].push(Number(line));
    else
      throw Error(
        "Fichier YDK invalide. Les sections #main, #extra et !side sont attendues.",
      );
  }
  if (!section) throw Error("Aucune section YDK trouvée.");
  return validateSections(deck);
}
export function parseYdke(text) {
  const parts = text
    .trim()
    .match(/^ydke:\/\/([A-Za-z0-9+/=]*)!([A-Za-z0-9+/=]*)!([A-Za-z0-9+/=]*)!$/);
  if (!parts) throw Error("Lien YDKe invalide.");
  const deck = { name: "Deck YDKe" };
  SECTIONS.forEach((section, i) => {
    const str = atob(parts[i + 1]);
    if (str.length % 4) throw Error("Lien YDKe incomplet.");
    const view = new DataView(
      Uint8Array.from(str, (c) => c.charCodeAt(0)).buffer,
    );
    deck[section] = Array.from({ length: str.length / 4 }, (_, n) =>
      view.getUint32(n * 4, true),
    );
  });
  return validateSections(deck);
}
