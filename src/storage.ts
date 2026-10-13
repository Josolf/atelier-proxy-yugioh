import { openDB } from "idb";
import { normalizePrintSettings } from "./domain.mjs";
const database = openDB("atelier-proxy-v1", 1, {
  upgrade(db) {
    db.createObjectStore("workspace");
  },
});
const revisions = new Map<string, number>();
const signatures = new Map<string, string>();
const signature = (data: any) =>
  JSON.stringify([data.name, data.entries, data.settings]);
let queue: Promise<any> = Promise.resolve();
async function request(url: string, options?: RequestInit, track = true) {
  const response = await fetch(url, options);
  const value = await response.json();
  if (!response.ok)
    throw Object.assign(
      new Error(value.error || "La bibliothèque est indisponible."),
      { status: response.status },
    );
  if (track && value.id) {
    revisions.set(value.id, value.revision);
    signatures.set(value.id, signature(value));
  }
  return value;
}
const json = (data: any) => ({
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});
function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const job = queue.then(fn);
  queue = job.catch(() => {});
  return job;
}
export const listDecks = () => request("/api/decks");
export const importDecks = (decks: any[]) => serialized(async()=>{
  const values=await request('/api/decks/import',{method:'POST',...json({decks})});
  for(const value of values){revisions.set(value.id,value.revision);signatures.set(value.id,signature(value));}
  const last=values[values.length-1];
  await (await database).put('workspace',{...last,deckId:last.id},'deck');
  return values.map((value:any)=>({...value,deckId:value.id}));
});
export const renameDeck = (id: string, name: string, revision: number) =>
  serialized(async () => {
    const current = await request(`/api/decks/${id}`, undefined, false);
    return request(`/api/decks/${id}`, {
      method: "PUT",
      ...json({ ...current, name, revision }),
    });
  });
export const deleteDeck = (id: string, revision: number) =>
  serialized(async () => {
    await request(`/api/decks/${id}`, {
      method: "DELETE",
      ...json({ revision }),
    });
    revisions.delete(id);
    signatures.delete(id);
    const db = await database;
    const saved = await db.get("workspace", "deck");
    if (saved?.deckId === id) await db.delete("workspace", "deck");
  });
export async function loadDeck(id: string) {
  const value = await request(`/api/decks/${id}`);
  return { ...value, deckId: value.id };
}
export const createDeck = (data: any) =>
  serialized(async () => {
    const value = await request("/api/decks", {
      method: "POST",
      ...json(data),
    });
    const result = { ...value, deckId: value.id };
    await (await database).put("workspace", result, "deck");
    return result;
  });
export async function loadWorkspace() {
  const saved = await (await database).get("workspace", "deck");
  if (saved?.deckId) {
    try {
      return await loadDeck(saved.deckId);
    } catch (e: any) {
      if (e.status !== 404) throw e;
    }
  } else if (saved) return createDeck(saved);
  const decks = await listDecks();
  if (decks.length) return loadDeck(decks[0].id);
  return createDeck({
    name: "Mon deck de test",
    entries: [],
    settings: normalizePrintSettings(),
  });
}
export const saveWorkspace = (data: any) =>
  serialized(async () => {
    if (signatures.get(data.deckId) === signature(data)) {
      await (await database).put("workspace", data, "deck");
      return data;
    }
    let value;
    try {
      value = await request(`/api/decks/${data.deckId}`, {
        method: "PUT",
        ...json({ ...data, revision: revisions.get(data.deckId) }),
      });
    } catch (e: any) {
      if (e.status !== 404) throw e;
      // The deck file disappeared (deleted or moved): keep the open work as a new deck.
      value = await request("/api/decks", { method: "POST", ...json({ name: data.name, entries: data.entries, settings: data.settings }) });
      value.recreated = true;
    }
    await (
      await database
    ).put("workspace", { ...value, deckId: value.id }, "deck");
    return value;
  });
