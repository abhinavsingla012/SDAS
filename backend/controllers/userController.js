import { assignStudentToCounselor, assignStudentsToCounselor, listStaff, createStaff } from '../services/userService.js';
import { sendSuccess } from '../utils/response.js';

export async function addStaff(req, res, next) {
  try {
    const staff = await createStaff({
      currentUser: req.user,
      payload: req.body,
    });
    return sendSuccess(req, res, { data: staff, message: 'Staff member created successfully' });
  } catch (error) {
    next(error);
  }
}

export async function getStaff(req, res, next) {
  try {
    const staff = await listStaff();
    return sendSuccess(req, res, { data: staff, message: 'staff fetched' });
  } catch (error) {
    next(error);
  }
}

export async function assignStudent(req, res, next) {
  try {
    const result = await assignStudentToCounselor({
      currentUser: req.user,
      studentId: req.body.studentId,
      counselorId: req.body.counselorId,
      io: req.app.get('io'),
    });

    return sendSuccess(req, res, {
      data: {
        previousCounselorId: result.previousCounselorId,
        student: result.student,
      },
      message: 'assignment updated successfully',
    });
  } catch (error) {
    next(error);
  }
}

export async function assignStudents(req, res) {
  const data = await assignStudentsToCounselor({
    currentUser: req.user,
    payload: req.body,
    io: req.app.get('io'),
  });
  return sendSuccess(req, res, { statusCode: 200, data });
}
