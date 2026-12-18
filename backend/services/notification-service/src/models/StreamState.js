import mongoose from 'mongoose';

/** Persists the change stream resume token so no team change is missed across restarts. */
const streamStateSchema = new mongoose.Schema({
  _id: String,
  token: mongoose.Schema.Types.Mixed,
  updatedAt: Date,
});

export const StreamState = mongoose.model('StreamState', streamStateSchema);

export const resumeStore = (key) => ({
  load: async () => (await StreamState.findById(key).lean())?.token || null,
  save: async (token) => StreamState.updateOne({ _id: key }, { token, updatedAt: new Date() }, { upsert: true }),
});
