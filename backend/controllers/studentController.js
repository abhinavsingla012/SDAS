import { importStudents } from '../services/studentImportService.js';
import { getRiskHistory, getStudentById, getStudentsForExport, listStudents, updateStudent, updateStudentStatus } from '../services/studentService.js';
import { rosterCsv } from '../utils/studentCsv.js';
import { sendSuccess } from '../utils/response.js';

export async function patchStudent(req, res, next) {
  try {
    const student = await updateStudent({
      currentUser: req.user,
      id: Number(req.params.id),
      payload: req.body,
      io: req.app.get('io'),
    });
    return sendSuccess(req, res, { data: student, message: 'student updated successfully' });
  } catch (error) {
    next(error);
  }
}

export async function getStudents(req, res, next) {
  try {
    const { items, meta } = await listStudents({
      currentUser: req.user,
      query: req.query,
    });
    return sendSuccess(req, res, { data: items, meta, message: 'students fetched' });
  } catch (error) {
    next(error);
  }
}

export async function exportStudents(req, res) {
  const students = await getStudentsForExport({ currentUser: req.user, query: req.query });
  const date = new Date().toISOString().slice(0, 10);
  res.set('Content-Disposition', `attachment; filename="students-${date}.csv"`);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  return res.send(rosterCsv(students));
}

export async function getStudent(req, res, next) {
  try {
    const student = await getStudentById({ currentUser: req.user, id: Number(req.params.id) });
    return sendSuccess(req, res, { data: student, message: 'student fetched' });
  } catch (error) {
    next(error);
  }
}

export async function getStudentRiskHistory(req, res, next) {
  try {
    const history = await getRiskHistory({ currentUser: req.user, id: Number(req.params.id) });
    return sendSuccess(req, res, { data: history, message: 'risk history fetched' });
  } catch (error) {
    next(error);
  }
}

export async function patchStudentStatus(req, res) {
  const student = await updateStudentStatus({
    currentUser: req.user,
    id: Number(req.params.id),
    status: req.body.status,
    date: req.body.date,
  });
  return sendSuccess(req, res, { data: student, message: 'student status updated' });
}

export async function postStudentImport(req, res) {
  if (!req.is('text/csv')) return res.status(415).json({ error: 'Send CSV with Content-Type: text/csv' });
  const { dryRun = 'true' } = req.query;
  if (dryRun !== 'true' && dryRun !== 'false') {
    return res.status(400).json({ error: 'dryRun must be true or false' });
  }
  const data = await importStudents({ currentUser: req.user, text: req.body ?? '', dryRun: dryRun === 'true' });
  if (data.errorCount) return res.status(400).json({ error: 'CSV contains invalid rows', ...data });
  return sendSuccess(req, res, { data, message: dryRun === 'true' ? 'student import previewed' : 'students imported' });
}
