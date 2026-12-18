// Change a team directly in MongoDB – subscribers are still notified (change streams).
// Run:  mongosh "mongodb://localhost:27017/ipl_teams?directConnection=true" scripts/mongosh-update-team.js
// or with Docker:  docker compose exec -T mongo mongosh ipl_teams < scripts/mongosh-update-team.js

// One update that changes several fields -> ONE grouped notification per subscriber.
db.teams.updateOne(
  { short: 'CSK' },
  { $set: { captain: 'MS Dhoni', headCoach: 'Stephen Fleming', titles: 6 } },
);

// Single-field change -> "Wins updated" notification.
db.teams.updateOne({ short: 'MI' }, { $inc: { wins: 1, points: 2 } });

printjson(db.teams.find({ short: { $in: ['CSK', 'MI'] } }, { _id: 0, short: 1, captain: 1, titles: 1, wins: 1, points: 1 }).toArray());
