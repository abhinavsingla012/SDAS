import { Student } from '../models/Student.js';
import { AppError } from '../middleware/errorMiddleware.js';

export async function findBulkStudents(studentIds) {
  const students = await Student.find({ id: { $in: studentIds } });
  const byId = new Map(students.map((student) => [student.id, student]));
  const missing = studentIds.filter((id) => !byId.has(id));
  if (missing.length) {
    throw new AppError(`Students not found: ${missing.join(', ')}`, 404);
  }
  return studentIds.map((id) => byId.get(id));
}
