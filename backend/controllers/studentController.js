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
