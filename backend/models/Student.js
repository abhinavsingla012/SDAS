import mongoose from 'mongoose';
import './User.js';
import { calculateRiskScore, getRiskLevel, RISK_LEVELS } from '../domain/risk.js';

export const ENROLLMENT_STATUSES = ['enrolled', 'dropped_out', 'transferred', 'graduated'];
export const ENROLLED_FILTER = { $in: ['enrolled', null] };

const { Schema } = mongoose;

const studentSchema = new Schema(
  {
    id: {
      type: Number,
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    grade: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
      validate: { validator: Number.isInteger, message: 'Must be a whole number' },
    },
    attendance: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    gpa: {
      type: Number,
      required: true,
      min: 0,
      max: 10,
    },
    area: {
      type: String,
      required: true,
      enum: ['rural', 'semi-urban', 'urban'],
    },
    gender: {
      type: String,
      required: true,
      enum: ['male', 'female'],
    },
    economicStatus: {
      type: String,
      required: true,
      enum: ['low', 'mid', 'high'],
    },
    parentEducation: {
      type: String,
      required: true,
      enum: ['none', 'primary', 'secondary', 'graduate'],
    },
    distanceFromSchool: {
      type: Number,
      required: true,
      min: 0,
    },
    previousFailures: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isInteger, message: 'Must be a whole number' },
    },
    hasScholarship: {
      type: Boolean,
      default: false,
    },
    interventions: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Intervention' }],
      default: [],
    },
    assignedCounselor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignedCounselorId: {
      type: Number,
      default: null,
    },
    enrollmentStatus: {
      type: String,
      enum: ENROLLMENT_STATUSES,
      default: 'enrolled',
      index: true,
    },
    statusChangedAt: { type: Date, default: null },
    riskScoreAtExit: { type: Number, min: 0, max: 100, default: null },
    riskLevelAtExit: { type: String, enum: RISK_LEVELS, default: null },
    // Derived from the fields above on every validate. Stored so the API can
    // filter, sort and aggregate by risk instead of computing it in the browser.
    riskScore: {
      type: Number,
      min: 0,
      max: 100,
      index: true,
    },
    riskLevel: {
      type: String,
      enum: RISK_LEVELS,
      index: true,
    },
  },
  {
    versionKey: false,
    timestamps: true,
  }
);

studentSchema.pre('validate', function computeRisk() {
  this.riskScore = calculateRiskScore(this);
  this.riskLevel = getRiskLevel(this.riskScore);
});

studentSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret._id;
    return ret;
  },
});

export const Student = mongoose.model('Student', studentSchema);
