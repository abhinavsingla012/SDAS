import mongoose from 'mongoose';
import { getNextSequence } from './Counter.js';
import './Student.js';
import './User.js';

const { Schema } = mongoose;

export const INTERVENTION_TYPES = ['counselling', 'parent_meeting', 'academic_support', 'financial_aid', 'mentorship'];

const interventionSchema = new Schema(
  {
    id: {
      type: Number,
      unique: true,
      index: true,
    },
    student: {
      type: Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
      index: true,
    },
    studentId: {
      type: Number,
      required: true,
      index: true,
    },
    studentName: {
      type: String,
      required: true,
      trim: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdById: {
      type: Number,
      default: null,
    },
    createdByName: {
      type: String,
      default: null,
      trim: true,
    },
    type: {
      type: String,
      required: true,
      enum: INTERVENTION_TYPES,
    },
    note: {
      type: String,
      required: true,
      trim: true,
    },
    followUpDate: { type: Date, default: null },
    followUpDoneAt: { type: Date, default: null },
    followUpNotifiedAt: { type: Date, default: null },
    date: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
  },
  {
    versionKey: false,
    timestamps: true,
  }
);

interventionSchema.index({ followUpDoneAt: 1, followUpDate: 1 });

interventionSchema.pre('save', async function assignNumericId() {
  if (!this.isNew || this.id) {
    return;
  }

  this.id = await getNextSequence('interventionId');
});

interventionSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret._id;
    return ret;
  },
});

export const Intervention = mongoose.model('Intervention', interventionSchema);
