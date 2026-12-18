import { config, HttpError } from '@ipl/shared';

/** Service-to-service call: ask team-service whether a team exists (by id or short code). */
export async function fetchTeam(idOrShort) {
  let res;
  try {
    res = await fetch(`${config.urls.team}/api/teams/${encodeURIComponent(idOrShort)}`);
  } catch {
    throw new HttpError(503, 'Team service unavailable');
  }
  if (res.status === 404) throw new HttpError(404, 'Team not found');
  if (!res.ok) throw new HttpError(502, 'Team service error');
  return (await res.json()).team;
}
