import { pathToFileURL } from 'node:url';
import './config/env.js';
import { connectDB, disconnectDB } from './utils/db.js';
import { Student } from './models/Student.js';
import { calculateRiskScore, getRiskLevel } from './domain/risk.js';

// The schema computes riskScore and riskLevel on validate, so students written
// without validation (raw inserts, imports) never got them. This recomputes the
// stored values; it only writes when apply is true.
export async function backfillRiskScores({ apply = false } = {}) {
  const students = await Student.find().lean();
  const updates = [];

  for (const student of students) {
    const riskScore = calculateRiskScore(student);
    const riskLevel = getRiskLevel(riskScore);
    if (student.riskScore !== riskScore || student.riskLevel !== riskLevel) {
      updates.push({ updateOne: { filter: { _id: student._id }, update: { $set: { riskScore, riskLevel } } } });
    }
  }

  if (apply && updates.length) await Student.bulkWrite(updates);
  return { checked: students.length, outdated: updates.length, updated: apply ? updates.length : 0 };
}

async function main() {
  const apply = process.argv.includes('--apply');
  const connection = await connectDB();
  console.log(`Database: ${connection.name} on ${connection.host}`);

  try {
    const { checked, outdated, updated } = await backfillRiskScores({ apply });
    console.log(`Checked ${checked} students; ${outdated} had a missing or stale risk score; updated ${updated}.`);
    if (!apply && outdated) console.log('Dry run, nothing written. Run again with --apply to update them.');
  } finally {
    await disconnectDB();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
