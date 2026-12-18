/**
 * watchCollection – "subscribe" to every change in a MongoDB collection.
 *
 * Uses MongoDB change streams when the server is a replica set (recommended – this also captures
 * changes made directly in mongosh or by scripts). When change streams are not available
 * (standalone mongod) it falls back to polling the collection and diffing snapshots, which
 * produces the same event shape, so callers never need to care which mode is active.
 *
 * onChange receives: { operationType, documentKey: { _id }, fullDocument, before, updatedFields, removedFields }
 *   - updatedFields: object of top-level field -> new value
 *   - before: the document before the change when available (pre-images / snapshot)
 */
import { supportsChangeStreams } from './db.js';

const isEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function topLevel(updatedFields = {}, fullDocument) {
  // "batters.0.runs" -> "batters"; read the full top-level value from the post-image.
  const out = {};
  for (const path of Object.keys(updatedFields)) {
    const key = path.split('.')[0];
    out[key] = fullDocument ? fullDocument[key] : updatedFields[path];
  }
  return out;
}

export async function watchCollection({
  connection,
  dbName,
  collection,
  onChange,
  logger,
  resumeStore, // optional { load(): Promise<token|null>, save(token): Promise<void> }
  pollIntervalMs = 1500,
}) {
  const coll = connection.client.db(dbName).collection(collection);
  const useStreams = await supportsChangeStreams(connection);

  if (useStreams) {
    let stopped = false;
    let stream;
    const open = async () => {
      const resumeAfter = resumeStore ? await resumeStore.load() : null;
      const options = { fullDocument: 'updateLookup', fullDocumentBeforeChange: 'whenAvailable' };
      if (resumeAfter) options.resumeAfter = resumeAfter;
      stream = coll.watch([{ $match: { operationType: { $in: ['insert', 'update', 'replace', 'delete'] } } }], options);
      logger?.info(`change stream open on ${dbName}.${collection}${resumeAfter ? ' (resumed)' : ''}`);
      stream.on('change', async (ev) => {
        try {
          const evt = {
            operationType: ev.operationType,
            documentKey: ev.documentKey,
            fullDocument: ev.fullDocument || null,
            before: ev.fullDocumentBeforeChange || null,
            updatedFields: {},
            removedFields: [],
          };
          if (ev.operationType === 'update') {
            evt.updatedFields = topLevel(ev.updateDescription?.updatedFields, ev.fullDocument);
            evt.removedFields = ev.updateDescription?.removedFields || [];
          } else if (ev.operationType === 'replace' || ev.operationType === 'insert') {
            const { _id, ...rest } = ev.fullDocument || {};
            if (evt.before) {
              for (const [k, v] of Object.entries(rest)) if (!isEqual(v, evt.before[k])) evt.updatedFields[k] = v;
            } else {
              evt.updatedFields = rest;
            }
          }
          await onChange(evt);
          if (resumeStore) await resumeStore.save(ev._id);
        } catch (err) {
          logger?.error('change handler failed', err);
        }
      });
      stream.on('error', async (err) => {
        logger?.warn(`change stream error on ${collection}: ${err.message}; reopening in 2s`);
        try { await stream.close(); } catch { /* ignore */ }
        if (err.codeName === 'ChangeStreamHistoryLost' && resumeStore) await resumeStore.save(null);
        if (!stopped) setTimeout(open, 2000);
      });
    };
    await open();
    return { mode: 'change-stream', stop: async () => { stopped = true; await stream?.close(); } };
  }

  // ---- Polling fallback ----
  logger?.warn(`change streams unavailable – polling ${dbName}.${collection} every ${pollIntervalMs}ms`);
  const snapshot = new Map();
  for (const doc of await coll.find().toArray()) snapshot.set(String(doc._id), doc);
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const docs = await coll.find().toArray();
      const seen = new Set();
      for (const doc of docs) {
        const id = String(doc._id);
        seen.add(id);
        const prev = snapshot.get(id);
        snapshot.set(id, doc);
        if (!prev) {
          const { _id, ...rest } = doc;
          await onChange({ operationType: 'insert', documentKey: { _id: doc._id }, fullDocument: doc, before: null, updatedFields: rest, removedFields: [] });
          continue;
        }
        const updatedFields = {};
        for (const [k, v] of Object.entries(doc)) if (!isEqual(v, prev[k])) updatedFields[k] = v;
        if (Object.keys(updatedFields).length) {
          await onChange({ operationType: 'update', documentKey: { _id: doc._id }, fullDocument: doc, before: prev, updatedFields, removedFields: [] });
        }
      }
      for (const [id, prev] of snapshot) {
        if (!seen.has(id)) {
          snapshot.delete(id);
          await onChange({ operationType: 'delete', documentKey: { _id: prev._id }, fullDocument: null, before: prev, updatedFields: {}, removedFields: [] });
        }
      }
    } catch (err) {
      logger?.error('poll failed', err);
    } finally {
      running = false;
    }
  }, pollIntervalMs);
  return { mode: 'polling', stop: async () => clearInterval(timer) };
}
