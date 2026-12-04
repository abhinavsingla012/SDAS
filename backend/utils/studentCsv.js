const HEADER = 'ID,Name,Grade,Attendance (%),GPA,Area,Gender,Economic status,Parent education,Distance from school (km),Previous failures,Scholarship,Risk score,Risk level,Assigned counselor';

export function csvCell(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^[=+@\t\r-]/.test(text)) text = "'" + text;
  return /[,"\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function rosterCsv(students) {
  const rows = students.map((student) => [
    student.id,
    student.name,
    student.grade,
    student.attendance,
    student.gpa,
    student.area,
    student.gender,
    student.economicStatus,
    student.parentEducation,
    student.distanceFromSchool,
    student.previousFailures,
    student.hasScholarship ? 'yes' : 'no',
    student.riskScore,
    student.riskLevel,
    student.assignedCounselor?.name,
  ].map(csvCell).join(','));

  return '\uFEFF' + [HEADER, ...rows].join('\r\n') + '\r\n';
}
