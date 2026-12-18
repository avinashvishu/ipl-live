import mongoose from 'mongoose';

/** Persisted simulator settings so a restart keeps the admin's choice (running / paused / speed). */
const schema = new mongoose.Schema({ _id: String, running: Boolean, intervalMs: Number }, { collection: 'simulator_state' });
export const SimulatorState = mongoose.model('SimulatorState', schema);
