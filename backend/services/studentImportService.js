import { Student } from '../models/Student.js';
import { Counter } from '../models/Counter.js';
import { RiskSnapshot } from '../models/RiskSnapshot.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { HEADER, parseStudentCsv } from '../utils/studentCsv.js';
import { logAuditEvent } from './auditLogService.js';

const fields = ['id', 'name', 'grade', 'attendance', 'gpa', 'area', 'gender', 'economicStatus',
  'parentEducation', 'distanceFromSchool', 'previousFailures', 'hasScholarship'];
const headers = HEADER.split(',').slice(0, fields.length);
const scholarshipValues = new Map([
  ['yes', true], ['true', true], ['1', true], ['no', false], ['false', false], ['0', false],
]);

function issueMessage({ kind, properties = {}, message }) {
  if (kind === 'required') return 'Required';
  if (kind === 'min') return `Must be at least ${properties.min}`;
  if (kind === 'max') return `Must be at most ${properties.max}`;
  if (kind === 'enum') return `Must be one of: ${properties.enumValues.join(', ')}`;
  return message;
}

export async function importStudents({ currentUser, text, dryRun }) {
  let records;
  try {
    records = parseStudentCsv(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new AppError(error.message, 400);
  }

  const [header, ...rows] = records;
  const names = header?.cells.map((cell) => cell.trim()) ?? [];
  const columns = headers.map((name) => names.indexOf(name));
  const missing = headers.filter((_, index) => columns[index] === -1);
  if (missing.length) throw new AppError(`Missing required CSV headers: ${missing.join(', ')}`, 400);
  if (rows.length > 2000) throw new AppError('CSV must contain at most 2,000 data rows', 400);

  const idCells = rows.map(({ cells }) => cells[columns[0]]?.trim());
  const ids = idCells.map((cell) => cell ? Number(cell) : null);
  const existing = await Student.find({ id: { $in: ids.filter(Number.isSafeInteger) } });
  const byId = new Map(existing.map((student) => [student.id, student]));
  const seen = new Set();
  const writes = [];
  const preview = [];
  const counts = { created: 0, updated: 0, unchanged: 0 };
  const errors = [];
  let errorCount = 0;

  function addError(row, field, message) {
    errorCount++;
    if (errors.length < 100) errors.push({ row, field: headers[fields.indexOf(field)] ?? field, message });
  }

  for (const [index, { cells, row }] of rows.entries()) {
    const id = ids[index];
    const previous = seen.has(id) ? undefined : byId.get(id);
    if (id !== null) {
      if (!Number.isSafeInteger(id)) addError(row, 'id', 'Enter a whole-number student ID');
      else if (seen.has(id)) addError(row, 'id', 'Duplicate student ID');
      else if (!previous) addError(row, 'id', 'Unknown student ID');
      seen.add(id);
    }

    const before = previous?.toObject();
    const student = previous ?? new Student({ id: 0 });
    for (const [offset, field] of fields.slice(1).entries()) {
      const value = cells[columns[offset + 1]]?.trim() ?? '';
      const path = Student.schema.path(field);
      if (field === 'hasScholarship') {
        if (!scholarshipValues.has(value.toLowerCase())) {
          addError(row, field, 'Enter yes, no, true, false, 1, or 0');
        } else student[field] = scholarshipValues.get(value.toLowerCase());
      } else if (path.instance === 'Number' && value && !Number.isFinite(Number(value))) {
        addError(row, field, 'Enter a finite number');
      } else {
        student[field] = path.enumValues?.length ? value.toLowerCase() : value;
      }
    }

    try {
      await student.validate();
    } catch (error) {
      if (error.name !== 'ValidationError') throw error;
      for (const issue of Object.values(error.errors)) addError(row, issue.path, issueMessage(issue));
      continue;
    }

    const changes = {};
    for (const field of [...fields.slice(1), 'riskScore', 'riskLevel']) {
      if (before?.[field] !== student[field]) changes[field] = { from: before?.[field] ?? null, to: student[field] };
    }

    if (previous && !Object.keys(changes).length) {
      counts.unchanged++;
      continue;
    }

    counts[previous ? 'updated' : 'created']++;
    writes.push({ student, snapshot: before?.riskScore !== student.riskScore });
    if (dryRun && preview.length < 50) preview.push({ id: id ?? 'new', name: student.name, changes });
  }

  if (errorCount) return { errors, errorCount };
  if (dryRun) return { dryRun, ...counts, preview };

  let nextId;
  if (counts.created) {
    const lastStudent = await Student.findOne().sort({ id: -1 }).select('id').lean();
    const key = 'student_id';
    await Counter.updateOne({ key }, { $max: { value: lastStudent?.id ?? 0 } }, { upsert: true });
    const counter = await Counter.findOneAndUpdate(
      { key }, { $inc: { value: counts.created } }, { returnDocument: 'after' },
    );
    nextId = counter.value - counts.created + 1;
  }

  await Student.bulkWrite(writes.map(({ student }) => {
    if (!student.isNew) return { updateOne: { filter: { _id: student._id }, update: student.$getChanges() } };
    student.id = nextId++;
    return { insertOne: { document: student.toObject() } };
  }));
  await RiskSnapshot.insertMany(writes.filter(({ snapshot }) => snapshot).map(({ student }) => ({
    student: student._id,
    studentId: student.id,
    riskScore: student.riskScore,
    riskLevel: student.riskLevel,
    attendance: student.attendance,
    gpa: student.gpa,
    reason: 'import',
  })));

  await logAuditEvent({ actor: currentUser, action: 'STUDENTS_IMPORTED', entityType: 'student', metadata: counts });
  return { dryRun, ...counts };
}
