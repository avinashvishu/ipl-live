import { Team } from './models/Team.js';
import { TEAMS } from './seedData.js';

/** Inserts the 10 teams when the collection is empty. */
export async function seedIfEmpty(logger) {
  if ((await Team.estimatedDocumentCount()) > 0) return false;
  await Team.insertMany(TEAMS);
  logger?.info(`seeded ${TEAMS.length} teams`);
  return true;
}

/**
 * Resets every team back to the seed values using $set on the existing documents
 * (so _ids – and therefore user subscriptions – are preserved).
 * Each team that actually changes produces one grouped notification for its subscribers.
 */
export async function resetToSeed() {
  let changed = 0;
  for (const t of TEAMS) {
    const res = await Team.updateOne({ short: t.short }, { $set: t }, { upsert: true });
    if (res.modifiedCount || res.upsertedCount) changed += 1;
  }
  return changed;
}
