/**
 * Pure cricket scoring engine used by the simulator.
 * nextBall(match, outcome) -> object of fields to $set (a partial update – one ball at a time).
 */
import { SQUADS } from './squads.js';
import { oversText } from './scorecard.js';

export const OUTCOMES = ['•', '1', '2', '3', '4', '6', 'W', 'Wd', 'Nb'];
const WEIGHTS = { '•': 32, 1: 34, 2: 8, 3: 1, 4: 11, 6: 6, W: 4.5, Wd: 3, Nb: 0.8 };

export function randomOutcome() {
  const total = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (const [k, w] of Object.entries(WEIGHTS)) {
    r -= w;
    if (r <= 0) return k;
  }
  return '•';
}

const legalCount = (over) => over.filter((b) => b !== 'Wd' && b !== 'Nb').length;
const squad = (short) => SQUADS[short]?.players || Array.from({ length: 11 }, (_, i) => `${short} Player ${i + 1}`);
const bowlersOf = (short) => squad(short).slice(-5);

function pickBowler(bowlingShort, figures, previous) {
  const options = bowlersOf(bowlingShort).filter((n) => n !== previous && (figures[n]?.balls || 0) < 24);
  const pool = options.length ? options : bowlersOf(bowlingShort).filter((n) => n !== previous);
  // Prefer whoever has bowled least, so overs are spread around.
  pool.sort((a, b) => (figures[a]?.balls || 0) - (figures[b]?.balls || 0));
  const name = pool[0];
  return { name, balls: figures[name]?.balls || 0, runs: figures[name]?.runs || 0, wickets: figures[name]?.wickets || 0 };
}

export function openingState(batting, bowling) {
  const order = squad(batting.short);
  const bowler = pickBowler(bowling.short, {}, null);
  return {
    battingTeam: batting,
    bowlingTeam: bowling,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    batters: [
      { name: order[0], runs: 0, balls: 0, fours: 0, sixes: 0, onStrike: true },
      { name: order[1], runs: 0, balls: 0, fours: 0, sixes: 0, onStrike: false },
    ],
    nextBatter: 2,
    bowler,
    bowlers: {},
    thisOver: [],
  };
}

export function newMatchDoc(teamA, teamB, totalOvers = 20) {
  return {
    status: 'live',
    teamA,
    teamB,
    innings: 1,
    totalOvers,
    target: null,
    firstInnings: null,
    result: '',
    lastEvent: `${teamA.short} won the toss and chose to bat`,
    ...openingState(teamA, teamB),
  };
}

/** Starts the second innings after the innings break. */
export function startSecondInnings(m) {
  return {
    status: 'live',
    innings: 2,
    target: m.runs + 1,
    firstInnings: { team: m.battingTeam.short, runs: m.runs, wickets: m.wickets, overs: oversText(m.legalBalls) },
    lastEvent: `${m.bowlingTeam.short} need ${m.runs + 1} to win`,
    ...openingState(m.bowlingTeam, m.battingTeam),
  };
}

export function nextBall(m, outcome = randomOutcome()) {
  if (m.status === 'completed') return null;
  if (m.status === 'innings-break') return startSecondInnings(m);

  const batters = m.batters.map((b) => ({ ...b }));
  const bowlers = { ...(m.bowlers || {}) };
  let bowler = { ...m.bowler };
  let thisOver = [...m.thisOver];

  // New over? The previous over's balls stay visible until the first ball of the next one.
  if (legalCount(thisOver) === 6) {
    thisOver = [];
    bowler = pickBowler(m.bowlingTeam.short, bowlers, bowler.name);
  }

  const striker = batters.find((b) => b.onStrike) || batters[0];
  let { runs, wickets, legalBalls, nextBatter } = m;
  let lastEvent = '';

  if (outcome === 'Wd' || outcome === 'Nb') {
    runs += 1;
    bowler.runs += 1;
    if (outcome === 'Nb') striker.balls += 1;
    lastEvent = outcome === 'Wd' ? `Wide from ${bowler.name}` : `No ball from ${bowler.name}`;
  } else if (outcome === 'W') {
    legalBalls += 1;
    striker.balls += 1;
    bowler.balls += 1;
    bowler.wickets += 1;
    wickets += 1;
    lastEvent = `WICKET! ${striker.name} ${striker.runs}(${striker.balls}) b ${bowler.name}`;
    const order = squad(m.battingTeam.short);
    if (wickets < 10 && nextBatter < order.length) {
      const idx = batters.indexOf(striker);
      batters[idx] = { name: order[nextBatter], runs: 0, balls: 0, fours: 0, sixes: 0, onStrike: true };
      nextBatter += 1;
    }
  } else {
    const r = outcome === '•' ? 0 : Number(outcome);
    legalBalls += 1;
    runs += r;
    striker.runs += r;
    striker.balls += 1;
    bowler.runs += r;
    bowler.balls += 1;
    if (r === 4) striker.fours = (striker.fours || 0) + 1;
    if (r === 6) striker.sixes = (striker.sixes || 0) + 1;
    lastEvent = r === 0 ? `Dot ball, ${bowler.name} to ${striker.name}` : r === 4 ? `FOUR! ${striker.name}` : r === 6 ? `SIX! ${striker.name}` : `${r} run${r > 1 ? 's' : ''} to ${striker.name}`;
    if (r % 2 === 1) batters.forEach((b) => { b.onStrike = !b.onStrike; });
  }

  thisOver.push(outcome);
  bowlers[bowler.name] = { balls: bowler.balls, runs: bowler.runs, wickets: bowler.wickets };
  // End of over: batters swap ends.
  if (legalCount(thisOver) === 6 && outcome !== 'Wd' && outcome !== 'Nb') batters.forEach((b) => { b.onStrike = !b.onStrike; });

  const update = { runs, wickets, legalBalls, nextBatter, batters, bowler, bowlers, thisOver, lastEvent };

  const inningsOver = wickets >= 10 || legalBalls >= m.totalOvers * 6;
  if (m.innings === 2 && runs >= m.target) {
    Object.assign(update, {
      status: 'completed',
      completedAt: new Date(),
      result: `${m.battingTeam.name} won by ${10 - wickets} wicket${10 - wickets === 1 ? '' : 's'}`,
    });
  } else if (inningsOver && m.innings === 2) {
    const margin = m.target - 1 - runs;
    Object.assign(update, {
      status: 'completed',
      completedAt: new Date(),
      result: margin === 0 ? 'Match tied' : `${m.bowlingTeam.name} won by ${margin} run${margin === 1 ? '' : 's'}`,
    });
  } else if (inningsOver) {
    Object.assign(update, { status: 'innings-break', lastEvent: `Innings break – ${m.bowlingTeam.short} need ${runs + 1} to win` });
  }
  return update;
}
