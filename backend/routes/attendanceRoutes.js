const express = require('express');
const Attendance = require('../models/Attendance');
const Student = require('../models/Student');
const Timetable = require('../models/Timetable');
const Note = require('../models/Note');
const Subject = require('../models/Subject');
const StudentQuery = require('../models/StudentQuery');
const { protect, requireAdmin } = require('../middleware/authMiddleware');
const { getLocalDateString, sortSlotsByTime, isValidDateFormat } = require('../utils/timeHelper');
const { isValidObjectId } = require('../utils/validationHelper');
const {
  buildSessionLookups,
  filterSessionsForStudents,
  computeStudentSummaries,
} = require('../utils/attendanceHelper');

const router = express.Router();

// Apply auth protection & Admin check to all faculty attendance management routes
router.use(protect);
router.use(requireAdmin);

/**
 * Shared validator & normalizer for attendance record arrays (deduplicates by studentId).
 */
const cleanAttendanceRecords = async (records) => {
  const dedupedById = new Map();
  for (const rec of records) {
    const idStr = rec && rec.studentId ? String(rec.studentId) : '';
    if (!isValidObjectId(idStr)) {
      return { error: 'Every attendance record must include a valid studentId' };
    }
    dedupedById.set(idStr, rec);
  }

  const studentIds = Array.from(dedupedById.keys());
  const studentDocs =
    studentIds.length > 0
      ? await Student.find({ _id: { $in: studentIds } }).select('rollNumber name').lean()
      : [];
  const studentMap = new Map(studentDocs.map((s) => [s._id.toString(), s]));

  const cleanedRecords = Array.from(dedupedById.entries()).map(([studentIdStr, rec]) => {
    const studentDoc = studentMap.get(studentIdStr);
    return {
      studentId: studentIdStr,
      rollNumber: rec.rollNumber || studentDoc?.rollNumber || 'UNKNOWN',
      name: rec.name || studentDoc?.name || 'Student',
      status: rec.status === 'Present' ? 'Present' : 'Absent',
    };
  });

  return { cleanedRecords };
};

/**
 * @route   GET /api/attendance
 * @desc    Fetch existing attendance for a specific date, subject, and semester
 * @access  Private
 */
router.get('/', async (req, res) => {
  try {
    const { date, subject, semester } = req.query;

    if (typeof date !== 'string' || !isValidDateFormat(date)) {
      return res.status(400).json({
        success: false,
        message: 'Query parameter "date" in YYYY-MM-DD format is required',
      });
    }

    const query = { date };
    if (typeof subject === 'string' && subject.trim() !== '') {
      query.subject = subject.trim();
    }
    if (typeof semester === 'string' && semester !== 'All') {
      query.semester = semester;
    }

    // If specific subject & semester requested, fetch single document efficiently
    if (typeof subject === 'string' && subject.trim() !== '' && typeof semester === 'string' && semester !== 'All') {
      const single = await Attendance.findOne({ date, subject: subject.trim(), semester }).lean();
      return res.status(200).json({
        success: true,
        data: single,
      });
    }

    const attendanceRecords = await Attendance.find(query).sort({ subject: 1 }).lean();

    return res.status(200).json({
      success: true,
      count: attendanceRecords.length,
      data: attendanceRecords,
    });
  } catch (error) {
    console.error('[Attendance GET Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch attendance records',
      error: error.message,
    });
  }
});

/**
 * @route   POST /api/attendance
 * @desc    Save or update (upsert) attendance for a batch of students on a selected date, subject, and semester
 * @access  Private
 */
router.post('/', async (req, res) => {
  try {
    const { date, subject, semester, records } = req.body || {};

    if (typeof date !== 'string' || typeof subject !== 'string' || !subject.trim() || !Array.isArray(records)) {
      return res.status(400).json({
        success: false,
        message: 'Date, subject, and records array are required',
      });
    }

    if (!isValidDateFormat(date)) {
      return res.status(400).json({
        success: false,
        message: 'Date must be a valid calendar date in YYYY-MM-DD format',
      });
    }

    const trimmedSubject = subject.trim();
    const targetSemester = typeof semester === 'string' && semester.trim() ? semester.trim() : 'Semester 1';

    const { error: recordError, cleanedRecords } = await cleanAttendanceRecords(records);
    if (recordError) {
      return res.status(400).json({
        success: false,
        message: recordError,
      });
    }

    // Upsert attendance record for this date + subject + semester
    const updatedAttendance = await Attendance.findOneAndUpdate(
      {
        date,
        subject: trimmedSubject,
        semester: targetSemester,
      },
      {
        date,
        subject: trimmedSubject,
        semester: targetSemester,
        records: cleanedRecords,
        updatedAt: new Date(),
      },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      }
    );

    return res.status(200).json({
      success: true,
      message: 'Attendance successfully saved',
      data: updatedAttendance,
    });
  } catch (error) {
    console.error('[Attendance POST Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to save attendance',
      error: error.message,
    });
  }
});

/**
 * @route   GET /api/attendance/summary
 * @desc    Calculate and return overall attendance percentage and stats per student
 * @access  Private
 */
router.get('/summary', async (req, res) => {
  try {
    const { semester, department, subject } = req.query;

    // Filter students
    const studentQuery = {};
    if (semester && semester !== 'All') studentQuery.semester = semester;
    if (department && department !== 'All') studentQuery.department = department;

    // Filter attendance sessions
    const attendanceQuery = {};
    if (semester && semester !== 'All') attendanceQuery.semester = semester;
    if (subject && subject !== 'All') attendanceQuery.subject = subject;

    const [students, sessions] = await Promise.all([
      Student.find(studentQuery)
        .select('name rollNumber department semester')
        .sort({ rollNumber: 1 })
        .lean(),
      Attendance.find(attendanceQuery)
        .select('semester records.studentId records.rollNumber records.status')
        .lean(),
    ]);

    let sessionLookups = buildSessionLookups(sessions);
    if (department && department !== 'All') {
      sessionLookups = filterSessionsForStudents(sessionLookups, students);
    }

    const studentStats = computeStudentSummaries(students, sessionLookups);

    return res.status(200).json({
      success: true,
      count: studentStats.length,
      data: studentStats,
      totalSessionsHeld: sessionLookups.length,
    });
  } catch (error) {
    console.error('[Attendance Summary Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to calculate attendance summary',
      error: error.message,
    });
  }
});

/**
 * @route   GET /api/attendance/dashboard-stats
 * @desc    Aggregate quick stats for the dashboard overview cards, watchlist, and recent notes
 * @access  Private
 */
router.get('/dashboard-stats', async (req, res) => {
  try {
    const today = new Date();
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const currentDay = days[today.getDay()];
    const todayDateString = getLocalDateString(today);

    const [
      allStudents,
      totalNotes,
      recentNotes,
      rawTodaysClasses,
      allSessions,
      totalSubjects,
      pendingQueries,
    ] = await Promise.all([
      Student.find({})
        .select('name rollNumber department semester')
        .sort({ rollNumber: 1 })
        .lean(),
      Note.countDocuments(),
      Note.find({})
        .sort({ createdAt: -1 })
        .limit(3)
        .select('title subject semester content resourceUrl createdAt')
        .lean(),
      Timetable.find({ dayOfWeek: currentDay }).lean(),
      Attendance.find({})
        .select('date subject semester createdAt records.studentId records.rollNumber records.status')
        .sort({ date: -1, createdAt: -1 })
        .lean(),
      Subject.countDocuments(),
      StudentQuery.countDocuments({ status: 'Pending' }),
    ]);

    const sortedTodaysClasses = sortSlotsByTime(rawTodaysClasses);
    const todaysAttendanceSessions = [];
    const todaysSessionKeys = new Set();
    let totalRecordsCount = 0;
    let totalPresentCount = 0;
    const recentSessions = [];

    for (let i = 0; i < allSessions.length; i += 1) {
      const sess = allSessions[i];
      if (sess.date === todayDateString) {
        todaysAttendanceSessions.push({
          _id: sess._id,
          date: sess.date,
          subject: sess.subject,
          semester: sess.semester,
        });
        todaysSessionKeys.add(
          `${String(sess.subject || '').trim().toLowerCase()}::${String(sess.semester || '').trim().toLowerCase()}`
        );
      }

      let sessionPresent = 0;
      const recs = sess.records || [];
      for (const rec of recs) {
        totalRecordsCount += 1;
        if (rec.status === 'Present') {
          totalPresentCount += 1;
          sessionPresent += 1;
        }
      }

      if (recentSessions.length < 4) {
        const sessionTotal = recs.length;
        recentSessions.push({
          _id: sess._id,
          date: sess.date,
          subject: sess.subject,
          semester: sess.semester,
          presentCount: sessionPresent,
          totalCount: sessionTotal,
          rate: sessionTotal > 0 ? Math.round((sessionPresent / sessionTotal) * 100) : 0,
        });
      }
    }

    const todaysClasses = sortedTodaysClasses.map((slot) => ({
      ...slot,
      isMarkedToday: todaysSessionKeys.has(
        `${String(slot.subject || '').trim().toLowerCase()}::${String(slot.semester || '').trim().toLowerCase()}`
      ),
    }));

    const averageAttendance =
      totalRecordsCount > 0
        ? Number(((totalPresentCount / totalRecordsCount) * 100).toFixed(1))
        : 0;

    const sessionLookups = buildSessionLookups(allSessions);
    const summaries = computeStudentSummaries(allStudents, sessionLookups);
    const evaluatedStudents = summaries.filter((s) => s.totalClasses > 0);
    const compliantCount = evaluatedStudents.filter((s) => s.percentage >= 75).length;
    const allDefaulters = evaluatedStudents.filter((s) => s.percentage < 75);
    const defaulterCount = allDefaulters.length;
    const complianceRate =
      evaluatedStudents.length > 0
        ? Number(((compliantCount / evaluatedStudents.length) * 100).toFixed(1))
        : 100;

    const defaulters = [...allDefaulters]
      .sort((a, b) => a.percentage - b.percentage)
      .slice(0, 5);

    const semesterMap = new Map();
    for (const s of summaries) {
      const sem = s.semester || 'Unassigned';
      if (!semesterMap.has(sem)) {
        semesterMap.set(sem, { semester: sem, studentCount: 0, evaluatedCount: 0, pctSum: 0, defaulters: 0 });
      }
      const entry = semesterMap.get(sem);
      entry.studentCount += 1;
      if (s.totalClasses > 0) {
        entry.evaluatedCount += 1;
        entry.pctSum += s.percentage;
        if (s.percentage < 75) {
          entry.defaulters += 1;
        }
      }
    }

    const semesterBreakdown = Array.from(semesterMap.values())
      .sort((a, b) => a.semester.localeCompare(b.semester, undefined, { numeric: true }))
      .map((item) => ({
        semester: item.semester,
        studentCount: item.studentCount,
        avgAttendance:
          item.evaluatedCount > 0 ? Number((item.pctSum / item.evaluatedCount).toFixed(1)) : 0,
        defaulters: item.defaulters,
      }));

    return res.status(200).json({
      success: true,
      stats: {
        totalStudents: allStudents.length,
        totalNotes,
        totalSubjects,
        pendingQueries,
        totalSessions: allSessions.length,
        compliantCount,
        defaulterCount,
        complianceRate,
        currentDay,
        todayDateString,
        todaysClassesCount: todaysClasses.length,
        todaysClasses,
        todaysAttendanceCount: todaysAttendanceSessions.length,
        todaysAttendanceSessions,
        averageAttendance,
      },
      defaulters,
      recentNotes,
      recentSessions,
      semesterBreakdown,
    });
  } catch (error) {
    console.error('[Dashboard Stats Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to generate dashboard statistics',
      error: error.message,
    });
  }
});

/**
 * @route   GET /api/attendance/history
 * @desc    Fetch recent attendance sessions list
 * @access  Private
 */
router.get('/history', async (req, res) => {
  try {
    const { semester, subject, limit } = req.query;
    const filter = {};
    if (semester && semester !== 'All') filter.semester = semester;
    if (subject && subject !== 'All') filter.subject = subject;

    const parsedLimit = parseInt(limit, 10);
    const safeLimit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 200) : 30;

    const [sessions, totalCount] = await Promise.all([
      Attendance.find(filter).sort({ date: -1, createdAt: -1 }).limit(safeLimit).lean(),
      Attendance.countDocuments(filter),
    ]);
    return res.status(200).json({
      success: true,
      count: sessions.length,
      totalCount,
      data: sessions,
    });
  } catch (error) {
    console.error('[Attendance History Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch attendance history',
      error: error.message,
    });
  }
});

/**
 * @route   PUT /api/attendance/:id
 * @desc    Update attendance records for an existing session by ID
 * @access  Private (Admin only)
 */
router.put('/:id', async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid attendance session ID',
      });
    }

    const { records } = req.body || {};
    if (!Array.isArray(records)) {
      return res.status(400).json({
        success: false,
        message: 'Records array is required',
      });
    }

    const session = await Attendance.findById(req.params.id);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Attendance session not found',
      });
    }

    const { error: recordError, cleanedRecords } = await cleanAttendanceRecords(records);
    if (recordError) {
      return res.status(400).json({
        success: false,
        message: recordError,
      });
    }

    session.records = cleanedRecords;
    session.updatedAt = new Date();
    await session.save();

    return res.status(200).json({
      success: true,
      message: 'Attendance session records updated successfully',
      data: session,
    });
  } catch (error) {
    console.error('[Attendance PUT Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update attendance session',
      error: error.message,
    });
  }
});

/**
 * @route   DELETE /api/attendance/:id
 * @desc    Delete an attendance session
 * @access  Private
 */
router.delete('/:id', async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid attendance session ID',
      });
    }

    const session = await Attendance.findByIdAndDelete(req.params.id);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Attendance session not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Attendance session deleted successfully',
      deletedId: req.params.id,
    });
  } catch (error) {
    console.error('[Attendance DELETE Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete attendance session',
      error: error.message,
    });
  }
});

module.exports = router;
