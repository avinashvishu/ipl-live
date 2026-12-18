import mongoose from 'mongoose';

/**
 * A user following a team. `fields` empty = notify about every field ("Everything"),
 * otherwise only changes to the listed fields notify the user (field-level subscription).
 */
const subscriptionSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    teamId: { type: String, required: true, index: true },
    teamShort: { type: String, required: true },
    teamName: { type: String, required: true },
    fields: { type: [String], default: [] },
  },
  { timestamps: true },
);
subscriptionSchema.index({ userId: 1, teamId: 1 }, { unique: true });

subscriptionSchema.methods.toPublic = function toPublic() {
  return {
    id: String(this._id),
    teamId: this.teamId,
    teamShort: this.teamShort,
    teamName: this.teamName,
    fields: this.fields,
    everything: this.fields.length === 0,
    createdAt: this.createdAt,
  };
};

export const Subscription = mongoose.model('Subscription', subscriptionSchema);
