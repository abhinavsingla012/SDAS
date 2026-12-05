import mongoose from 'mongoose';
import { RISK_LEVELS } from '../domain/risk.js';

const { Schema } = mongoose;

// One row each time a student's risk score changes. This is the real history
// behind the risk trend chart.
const riskSnapshotSchema = new Schema(
  {
    student: {
      type: Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
    },
    studentId: {
      type: Number,
      required: true,
    },
    riskScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    riskLevel: {
      type: String,
      required: true,
      enum: RISK_LEVELS,
    },
    attendance: Number,
    gpa: Number,
    reason: {
      type: String,
      enum: ['seed', 'metrics_update', 'import'],
      required: true,
    },
    recordedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { versionKey: false }
);

riskSnapshotSchema.index({ studentId: 1, recordedAt: 1 });

riskSnapshotSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret._id;
    return ret;
  },
});

export const RiskSnapshot = mongoose.model('RiskSnapshot', riskSnapshotSchema);
