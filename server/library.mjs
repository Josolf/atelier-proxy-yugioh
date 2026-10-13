import {
  mkdir,
  readFile,
  readdir,
  writeFile,
  rename,
  unlink,
} from "node:fs/promises";
import path from "node:path";
import {
  expandDeck,
  cardFields,
  normalizePrintSettings,
} from "../src/domain.mjs";

export function validateDeck(data) {
  if (
    !data ||
    typeof data.name !== "string" ||
    data.name.length > 80 ||
    !Array.isArray(data.entries) ||
    data.entries.length > 180
  )
    throw Object.assign(new Error("Deck invalide."), { status: 400 });
  expandDeck(data.entries);
  const keys = new Set();
  for (const entry of data.entries) {
    if (entry.section != null && !['main','extra','side'].includes(entry.section)) throw new Error('Section de carte invalide.');
    if (typeof entry.key !== "string" || keys.has(entry.key))
      throw new Error("Identifiant de carte invalide.");
    keys.add(entry.key);
    cardFields(entry.card);
    if (!entry.card.card_images?.some((i) => i.id === entry.artId))
      throw new Error("Illustration invalide.");
    if (
      entry.customArt &&
      (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(
        entry.customArt,
      ) ||
        entry.customArt.length > 14000000)
    )
      throw new Error("Image personnelle invalide.");
    if (
      entry.crop &&
      (!Number.isFinite(entry.crop.zoom) ||
        entry.crop.zoom < 1 ||
        entry.crop.zoom > 3 ||
        !Number.isFinite(entry.crop.x) ||
        entry.crop.x < 0 ||
        entry.crop.x > 100 ||
        !Number.isFinite(entry.crop.y) ||
        entry.crop.y < 0 ||
        entry.crop.y > 100)
    )
      throw new Error("Recadrage invalide.");
  }
  const s = data.settings || {};
  return {
    version: 1,
    name: data.name,
    entries: data.entries,
    settings: normalizePrintSettings(s),
  };
}

export function deckLibrary(directory) {
  let queue = Promise.resolve();
  const file = (id) => {
    if (!/^[0-9a-f-]{36}$/.test(id))
      throw Object.assign(new Error("Deck introuvable."), { status: 404 });
    return path.join(directory, `${id}.json`);
  };
  const read = async (id) => {
    try {
      return JSON.parse(await readFile(file(id), "utf8"));
    } catch (e) {
      if (e.code === "ENOENT")
        throw Object.assign(new Error("Ce deck n’existe plus sur ce PC (supprimé ou déplacé). Ouvrez « Mes decks » pour en choisir un autre."), { status: 404 });
      throw e;
    }
  };
  return {
    read,
    importMany(decks) {
      const job=queue.then(async()=>{
        if(!Array.isArray(decks)||!decks.length||decks.length>100)throw Error('Partage invalide (1 à 100 decks).');
        const values=decks.map(data=>({...validateDeck(data),id:crypto.randomUUID(),revision:1,updatedAt:new Date().toISOString()}));
        await mkdir(directory,{recursive:true});
        const committed=[],temps=[];
        try {
          for(const value of values){const temp=file(value.id)+'.import.tmp';temps.push(temp);await writeFile(temp,JSON.stringify(value),{flag:'wx'});}
          for(let i=0;i<values.length;i++){const target=file(values[i].id);await rename(temps[i],target);committed.push(target);}
          return values;
        }catch(error){
          await Promise.all([...committed,...temps].map(f=>unlink(f).catch(()=>{})));
          throw error;
        }
      });
      queue=job.catch(()=>{});return job;
    },
    remove(id, revision) {
      const job = queue.then(async () => {
        const previous = await read(id);
        if (previous.revision !== revision)
          throw Object.assign(
            new Error(
              "Ce deck a été modifié dans une autre fenêtre. Rouvrez la bibliothèque avant de le supprimer.",
            ),
            { status: 409 },
          );
        await unlink(file(id));
        return { deleted: id };
      });
      queue = job.catch(() => {});
      return job;
    },
    async list() {
      await mkdir(directory, { recursive: true });
      const results = [];
      for (const name of await readdir(directory)) {
        if (!/^[0-9a-f-]{36}\.json$/.test(name)) continue;
        const d = await read(name.slice(0, -5));
        results.push({
          id: d.id,
          revision: d.revision,
          name: d.name,
          updatedAt: d.updatedAt,
          count: d.entries.reduce((n, e) => n + e.quantity, 0),
        });
      }
      return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    write(id, data, revision) {
      const job = queue.then(async () => {
        const value = validateDeck(data);
        await mkdir(directory, { recursive: true });
        const previous = id ? await read(id) : null;
        if (previous && previous.revision !== revision)
          throw Object.assign(
            new Error(
              "Ce deck a été modifié dans une autre fenêtre. Utilisez le partage du deck pour sauvegarder votre version, puis rechargez pour éviter de remplacer ses changements.",
            ),
            { status: 409 },
          );
        const deck = {
          ...value,
          id: id || crypto.randomUUID(),
          revision: (previous?.revision || 0) + 1,
          updatedAt: new Date().toISOString(),
        };
        const target = file(deck.id),
          temp = `${target}.${crypto.randomUUID()}.tmp`;
        await writeFile(temp, JSON.stringify(deck));
        await rename(temp, target);
        return deck;
      });
      queue = job.catch(() => {});
      return job;
    },
  };
}
