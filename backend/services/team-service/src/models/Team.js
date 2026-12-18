import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    short: { type: String, required: true, unique: true, uppercase: true, trim: true },
    captain: { type: String, required: true, trim: true },
    headCoach: { type: String, required: true, trim: true },
    homeGround: { type: String, required: true, trim: true },
    titles: { type: Number, default: 0, min: 0 },
    wins: { type: Number, default: 0, min: 0 },
    losses: { type: Number, default: 0, min: 0 },
    points: { type: Number, default: 0, min: 0 },
    color: { type: String, default: '#1f2937' }, // UI accent only – not a notifiable field
  },
  { timestamps: true, collection: 'teams' },
);

teamSchema.methods.toPublic = function toPublic() {
  const { _id, __v, ...rest } = this.toObject();
  return { id: String(_id), ...rest };
};

export const Team = mongoose.model('Team', teamSchema);
