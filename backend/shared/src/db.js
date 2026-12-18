import mongoose from 'mongoose';
import { config } from './config.js';

/**
 * Connects to MongoDB using the shared cluster URI but a service-specific database.
 * Each microservice owns its own database (ipl_auth, ipl_teams, ...).
 */
export async function connectDb(dbName, logger) {
  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(config.mongoUri, { dbName, serverSelectionTimeoutMS: 10000 });
  logger?.info(`MongoDB connected (db: ${dbName})`);
  return conn.connection;
}

/** True when the server supports change streams (replica set or sharded cluster). */
export async function supportsChangeStreams(connection) {
  try {
    const hello = await connection.db.admin().command({ hello: 1 });
    return Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    return false;
  }
}
