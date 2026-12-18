import { FIELD_LABEL, TEAM_FIELD_KEYS } from '@ipl/shared';
import { Subscription } from './models/Subscription.js';
import { Notification } from './models/Notification.js';
import { hub } from './hub.js';

export const titleFor = (changes) =>
  changes.length === 1 ? `${changes[0].label} updated` : `${changes.length} fields updated`;

/**
 * Called for every change event on the teams collection (API update, script or mongosh).
 * 1. Keep only the tracked team fields that changed.
 * 2. For every subscriber, keep only the fields they follow (field-level subscriptions).
 * 3. Store ONE grouped notification per subscriber and push it over their open WebSockets.
 */
export async function handleTeamChange(evt, logger) {
  if (!['update', 'replace'].includes(evt.operationType)) return;
  const team = evt.fullDocument;
  if (!team) return;

  const changes = Object.entries(evt.updatedFields)
    .filter(([field]) => TEAM_FIELD_KEYS.includes(field))
    .map(([field, value]) => ({
      field,
      label: FIELD_LABEL[field],
      value,
      previous: evt.before ? evt.before[field] : undefined,
    }))
    .filter((c) => c.previous === undefined || JSON.stringify(c.previous) !== JSON.stringify(c.value));
  if (!changes.length) return;

  const teamId = String(team._id);
  // Keep the denormalised team name / short code on subscriptions fresh.
  if (changes.some((c) => c.field === 'name' || c.field === 'short')) {
    await Subscription.updateMany({ teamId }, { teamName: team.name, teamShort: team.short });
  }

  const subs = await Subscription.find({ teamId }).lean();
  const docs = [];
  for (const sub of subs) {
    const relevant = sub.fields.length ? changes.filter((c) => sub.fields.includes(c.field)) : changes;
    if (!relevant.length) continue; // field-level filter: user doesn't follow any changed field
    docs.push({
      userId: sub.userId,
      teamId,
      teamShort: team.short,
      teamName: team.name,
      title: titleFor(relevant),
      changes: relevant,
    });
  }
  if (!docs.length) return;

  const saved = await Notification.insertMany(docs);
  let delivered = 0;
  for (const n of saved) {
    if (hub.sendToUser(n.userId, { type: 'notification', notification: n.toPublic() })) delivered += 1;
  }
  logger?.info(`${team.short}: [${changes.map((c) => c.field).join(', ')}] -> ${saved.length} stored, ${delivered} delivered live`);
}
