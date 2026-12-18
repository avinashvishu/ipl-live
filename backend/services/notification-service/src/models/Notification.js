import mongoose from 'mongoose';

const changeSchema = new mongoose.Schema(
  { field: String, label: String, value: mongoose.Schema.Types.Mixed, previous: mongoose.Schema.Types.Mixed },
  { _id: false },
);

/** One stored notification per subscriber per team change. Unread by default. */
const notificationSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    teamId: { type: String, required: true },
    teamShort: String,
    teamName: String,
    title: String,
    changes: [changeSchema],
    read: { type: Boolean, default: false },
    readAt: Date,
  },
  { timestamps: true },
);
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, read: 1 });

notificationSchema.methods.toPublic = function toPublic() {
  return {
    id: String(this._id),
    teamId: this.teamId,
    teamShort: this.teamShort,
    teamName: this.teamName,
    title: this.title,
    changes: this.changes.map((c) => ({ field: c.field, label: c.label, value: c.value, previous: c.previous })),
    read: this.read,
    createdAt: this.createdAt,
  };
};

export const Notification = mongoose.model('Notification', notificationSchema);
