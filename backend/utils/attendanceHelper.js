/**
 * Shared attendance indexing & statistics helpers.
 */

/**
 * Build O(1) lookup structures for attendance sessions.
 */
const buildSessionLookups = (sessions = []) => {
  return sessions.map((session) => {
    const statusByStudentId = new Map();
    const statusByRoll = new Map();
    const sessionSem = (session.semester || '').trim().toLowerCase();

    for (const rec of session.records || []) {
      if (rec.studentId) statusByStudentId.set(String(rec.studentId), rec.status);
      if (rec.rollNumber) statusByRoll.set(String(rec.rollNumber).toUpperCase(), rec.status);
    }

    return {
      date: session.date,
      subject: session.subject,
      semester: session.semester,
      sessionSem,
      statusByStudentId,
      statusByRoll,
      raw: session,
    };
  });
};

/**
 * Filter sessions to only those relevant to a provided list of students
 * (used when department filtering is applied, since Attendance documents are scoped by semester).
 */
const filterSessionsForStudents = (sessionLookups, students) => {
  if (!students || students.length === 0) return [];
  const studentIdSet = new Set(students.map((s) => String(s._id)));
  const rollSet = new Set(students.map((s) => (s.rollNumber || '').toUpperCase()).filter(Boolean));
  const semSet = new Set(students.map((s) => (s.semester || '').trim().toLowerCase()).filter(Boolean));

  return sessionLookups.filter((sess) => {
    if (sess.sessionSem && semSet.has(sess.sessionSem)) return true;
    for (const sid of studentIdSet) {
      if (sess.statusByStudentId.has(sid)) return true;
    }
    for (const roll of rollSet) {
      if (sess.statusByRoll.has(roll)) return true;
    }
    return false;
  });
};

/**
 * Compute cumulative attendance stats for an array of students given pre-indexed sessions.
 */
const computeStudentSummaries = (students, sessionLookups) => {
  return students.map((student) => {
    let totalClasses = 0;
    let attendedClasses = 0;
    const studentIdStr = String(student._id);
    const studentRollUpper = (student.rollNumber || '').toUpperCase();
    const studentSem = (student.semester || '').trim().toLowerCase();

    for (const sess of sessionLookups) {
      const isSameSemester = Boolean(sess.sessionSem && studentSem && sess.sessionSem === studentSem);
      const status =
        sess.statusByStudentId.get(studentIdStr) ||
        sess.statusByRoll.get(studentRollUpper);

      if (isSameSemester || status !== undefined) {
        totalClasses += 1;
        if (status === 'Present') {
          attendedClasses += 1;
        }
      }
    }

    const percentage =
      totalClasses > 0
        ? Number(((attendedClasses / totalClasses) * 100).toFixed(1))
        : 0;

    let category = 'Good';
    if (totalClasses === 0) {
      category = 'No Classes Held';
    } else if (percentage < 60) {
      category = 'Defaulter';
    } else if (percentage < 75) {
      category = 'Average';
    }

    return {
      _id: student._id,
      name: student.name,
      rollNumber: student.rollNumber,
      department: student.department,
      semester: student.semester,
      totalClasses,
      attendedClasses,
      absentClasses: totalClasses - attendedClasses,
      percentage,
      category,
    };
  });
};

/**
 * Compute a single student's dashboard stats, subject-wise breakdown, and session history
 * in a single pass over their attendance sessions.
 */
const computeSingleStudentAttendance = (student, sessions = []) => {
  let totalClasses = 0;
  let attendedClasses = 0;
  const subjectMap = {};
  const personalHistory = [];

  const studentIdStr = String(student._id);
  const studentRollUpper = (student.rollNumber || '').toUpperCase();
  const studentSem = (student.semester || '').trim().toLowerCase();

  for (const session of sessions) {
    const isSameSemester = Boolean(
      session.semester &&
        studentSem &&
        session.semester.trim().toLowerCase() === studentSem
    );

    let myRecord = null;
    for (const rec of session.records || []) {
      if (
        (rec.studentId && String(rec.studentId) === studentIdStr) ||
        (rec.rollNumber && String(rec.rollNumber).toUpperCase() === studentRollUpper)
      ) {
        myRecord = rec;
        break;
      }
    }

    if (isSameSemester || myRecord) {
      totalClasses += 1;
      const status = myRecord ? myRecord.status : 'Absent';
      const isPresent = status === 'Present';
      if (isPresent) attendedClasses += 1;

      if (!subjectMap[session.subject]) {
        subjectMap[session.subject] = { total: 0, attended: 0 };
      }
      subjectMap[session.subject].total += 1;
      if (isPresent) {
        subjectMap[session.subject].attended += 1;
      }

      personalHistory.push({
        sessionId: session._id,
        date: session.date,
        subject: session.subject,
        semester: session.semester,
        status,
      });
    }
  }

  const overallPercentage =
    totalClasses > 0 ? Number(((attendedClasses / totalClasses) * 100).toFixed(1)) : 0;

  let academicStanding = 'No Classes Yet';
  let overallStatus = 'No Classes Yet';
  if (totalClasses > 0) {
    if (overallPercentage >= 75) {
      academicStanding = 'Good';
      overallStatus = 'Eligible (Good)';
    } else if (overallPercentage >= 60) {
      academicStanding = 'Warning';
      overallStatus = 'Warning Zone';
    } else {
      academicStanding = 'Defaulter';
      overallStatus = 'Defaulter (Short Attendance)';
    }
  }

  const subjectWise = Object.keys(subjectMap).map((subj) => {
    const stat = subjectMap[subj];
    const pct = stat.total > 0 ? Number(((stat.attended / stat.total) * 100).toFixed(1)) : 0;
    return {
      subject: subj,
      totalClasses: stat.total,
      attendedClasses: stat.attended,
      absentClasses: stat.total - stat.attended,
      percentage: pct,
      status:
        stat.total === 0
          ? 'No Classes Yet'
          : pct >= 75
          ? 'Good'
          : pct >= 60
          ? 'Warning'
          : 'Defaulter',
    };
  });

  return {
    attendanceStats: {
      totalClasses,
      attendedClasses,
      absentClasses: totalClasses - attendedClasses,
      percentage: overallPercentage,
      academicStanding,
    },
    overall: {
      totalClasses,
      attendedClasses,
      absentClasses: totalClasses - attendedClasses,
      percentage: overallPercentage,
      status: overallStatus,
    },
    subjectWise,
    history: personalHistory,
  };
};

module.exports = {
  buildSessionLookups,
  filterSessionsForStudents,
  computeStudentSummaries,
  computeSingleStudentAttendance,
};
