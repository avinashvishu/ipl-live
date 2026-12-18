// Usage: npm run seed            -> seed teams if the collection is empty
//        npm run seed -- --reset -> reset all teams to the default values
import mongoose from 'mongoose';
import { config, connectDb, createLogger } from '@ipl/shared';
import { resetToSeed, seedIfEmpty } from './seed.js';

const logger = createLogger('seed');
await connectDb(config.db.teams, logger);
if (process.argv.includes('--reset')) logger.info(`reset ${await resetToSeed()} team(s)`);
else logger.info((await seedIfEmpty(logger)) ? 'seeded' : 'teams already present – use --reset to restore defaults');
await mongoose.disconnect();
