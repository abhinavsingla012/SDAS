export const HEADER = 'ID,Name,Grade,Attendance (%),GPA,Area,Gender,Economic status,Parent education,Distance from school (km),Previous failures,Scholarship,Risk score,Risk level,Assigned counselor';

export function csvCell(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^'*[=+@\t\r-]/.test(text)) text = "'" + text;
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

export function parseStudentCsv(text) {
  const records = [];
  let cells = [];
  let cell = '';
  let quoted = false;
  let closed = false;
  let line = 1;
  let row = 1;

  function endCell() {
    cells.push(cell.replace(/^'(?='*[=+@\t\r-])/, ''));
    cell = '';
    closed = false;
  }

  function endRow() {
    endCell();
    if (cells.length > 1 || cells[0].trim()) records.push({ row, cells });
    cells = [];
    row = line + 1;
  }

  function invalidQuote() {
    throw new SyntaxError(`Invalid CSV quoting on line ${line}`);
  }

  text = text.replace(/^\uFEFF/, '');
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') {
        quoted = false;
        closed = true;
      } else {
        cell += char;
        if (char === '\n') line++;
      }
    } else if (char === ',') {
      endCell();
    } else if (char === '\n' || char === '\r' && text[index + 1] === '\n') {
      if (char === '\r') index++;
      endRow();
      line++;
    } else if (closed) {
      invalidQuote();
    } else if (char === '"') {
      if (cell) invalidQuote();
      quoted = true;
    } else {
      cell += char;
    }
  }
  if (quoted) invalidQuote();
  endRow();
  return records;
}
