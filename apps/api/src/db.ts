// MongoDB: every store (accounts, orders, products, reviews, activity, blog) lives here when MONGODB_URI is set.
// Without it the API falls back to the JSON files in data/ (handy for local tests).
//
// Each store keeps its list in memory (fast, synchronous reads) and writes changes through to its collection.
// Only documents that changed since the last save are written.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MongoClient, type AnyBulkWriteOperation, type Document } from "mongodb";
import { config } from "./config.js";

export const mongoConfigured = Boolean(config.mongoUri);
export const mongo = mongoConfigured ? new MongoClient(config.mongoUri, { serverSelectionTimeoutMS: 15_000 }) : null;
export const db = mongo?.db(config.mongoDb) ?? null;

export async function connectDb() {
  if (!mongo) return console.log("MONGODB_URI not set: using JSON files in data/.");
  await mongo.connect();
  await mongo.db("admin").command({ ping: 1 });
  console.log(`MongoDB connected (database "${config.mongoDb}").`);
}

type Item = { id: string };

// A collection mirrored by an in-memory array. `_order` keeps the array's order across restarts:
// with `reorderable` it is the position (the admin can reorder products); otherwise items are only
// appended, so each keeps the number it got when first saved and trimming the front rewrites nothing.
export function mongoStore<T extends Item>(name: string, legacyFile: string, { reorderable = false } = {}) {
  const col = db?.collection<Document>(name);
  let saved = new Map<string, string>(); // id -> JSON last written
  const seq = new Map<string, number>(); // id -> _order
  let nextSeq = 0;
  const orderOf = (v: T, i: number) => {
    if (reorderable) return i;
    let n = seq.get(v.id);
    if (n === undefined) seq.set(v.id, (n = nextSeq++));
    return n;
  };
  let queue: Promise<unknown> = Promise.resolve();

  return {
    enabled: Boolean(col),

    // Loads the collection. The first time, an empty collection is filled from the old JSON file.
    async load(): Promise<T[] | null> {
      if (!col) return null;
      let docs = await col.find({}).sort({ _order: 1 }).toArray();
      if (docs.length === 0) {
        const file = resolve(legacyFile);
        const old = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T[]) : [];
        if (Array.isArray(old) && old.length) {
          await col.insertMany(old.map((v, i) => ({ ...v, _id: v.id, _order: i }) as Document));
          console.log(`MongoDB: imported ${old.length} ${name} from ${legacyFile}.`);
          docs = await col.find({}).sort({ _order: 1 }).toArray();
        }
      }
      const items = docs.map(({ _id, _order, ...rest }) => rest as unknown as T);
      docs.forEach((d, i) => seq.set(String(d._id), Number(d._order ?? i)));
      nextSeq = Math.max(-1, ...seq.values()) + 1;
      saved = new Map(items.map((v, i) => [v.id, JSON.stringify([orderOf(v, i), v])]));
      return items;
    },

    // Writes what changed. Saves run one after another so they never overtake each other.
    save(items: T[]) {
      if (!col) return;
      const order = items.map(orderOf);
      const next = new Map(items.map((v, i) => [v.id, JSON.stringify([order[i], v])]));
      const ops: AnyBulkWriteOperation<Document>[] = [];
      items.forEach((v, i) => {
        if (saved.get(v.id) !== next.get(v.id)) ops.push({ replaceOne: { filter: { _id: v.id as never }, replacement: { ...structuredClone(v), _order: order[i] } as Document, upsert: true } });
      });
      for (const id of saved.keys()) if (!next.has(id)) { ops.push({ deleteOne: { filter: { _id: id as never } } }); seq.delete(id); }
      saved = next;
      if (!ops.length) return;
      queue = queue.then(() => col.bulkWrite(ops, { ordered: true })).catch((err) => console.error(`MongoDB: could not save ${name}:`, err));
    },
  };
}
