/** Converts a stored match document into the message pushed over the live-score WebSocket. */
export const oversText = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;
const round = (n, d = 2) => Number(n.toFixed(d));

export function toScorecard(m) {
  if (!m) return null;
  const ballsLeft = m.totalOvers * 6 - m.legalBalls;
  const runsNeeded = m.target ? Math.max(m.target - m.runs, 0) : null;
  const b = m.bowler;
  return {
    id: String(m._id),
    status: m.status,
    title: `${m.teamA.name} v ${m.teamB.name}`,
    innings: m.innings,
    battingTeam: m.battingTeam,
    bowlingTeam: m.bowlingTeam,
    runs: m.runs,
    wickets: m.wickets,
    overs: oversText(m.legalBalls),
    totalOvers: m.totalOvers,
    runRate: m.legalBalls ? round((m.runs * 6) / m.legalBalls) : 0,
    target: m.target,
    runsNeeded,
    ballsLeft,
    requiredRunRate: m.target && ballsLeft > 0 ? round((runsNeeded * 6) / ballsLeft) : null,
    firstInnings: m.firstInnings,
    batters: (m.batters || []).map((x) => ({
      name: x.name,
      runs: x.runs,
      balls: x.balls,
      fours: x.fours || 0,
      sixes: x.sixes || 0,
      strikeRate: x.balls ? round((x.runs * 100) / x.balls, 1) : 0,
      onStrike: Boolean(x.onStrike),
    })),
    bowler: b
      ? { name: b.name, overs: oversText(b.balls), runs: b.runs, wickets: b.wickets, economy: b.balls ? round((b.runs * 6) / b.balls, 1) : 0 }
      : null,
    thisOver: m.thisOver || [],
    overNumber: (m.thisOver || []).filter((x) => x !== 'Wd' && x !== 'Nb').length === 6 ? Math.floor(m.legalBalls / 6) : Math.floor(m.legalBalls / 6) + 1,
    thisOverRuns: (m.thisOver || []).reduce((sum, ball) => sum + ballRuns(ball), 0),
    lastEvent: m.lastEvent,
    result: m.result,
    updatedAt: m.updatedAt,
  };
}

export function ballRuns(ball) {
  if (ball === 'W' || ball === '•') return 0;
  if (ball === 'Wd' || ball === 'Nb') return 1;
  return Number(ball) || 0;
}
