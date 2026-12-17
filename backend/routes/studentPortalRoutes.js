const express = require('express');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Timetable = require('../models/Timetable');
const Note = require('../models/Note');
const StudentQuery = require('../models/StudentQuery');
const { protect, requireStudent } = require('../middleware/authMiddleware');
const { sortSlotsByTime } = require('../utils/timeHelper');
const { escapeRegex } = require('../utils/regexHelper');
const { getStudentProfile } = require('../utils/studentHelper');
const { computeSingleStudentAttendance } = require('../utils/attendanceHelper');

const router = express.Router();

// Strict protection: Only authenticated students can access these routes
router.use(protect);
router.use(requireStudent);

const buildStudentAttendanceQuery = (student) => {
  const orConditions = [{ 'records.studentId': student._id }];
  const semClean = (student.semester || '').trim();
  if (semClean) {
    orConditions.push({ semester: semClean });
  }
  const rollUpper = (student.rollNumber || '').trim().toUpperCase();
  if (rollUpper) {
    orConditions.push({ 'records.rollNumber': rollUpper });
  }
  return { $or: orConditions };
};

const formatStudentProfilePayload = (student, reqUser) => ({
  _id: student._id,
  name: student.name,
  firstName: student.firstName || '',
  lastName: student.lastName || '',
  email: student.email || reqUser?.email || '',
  rollNumber: student.rollNumber,
  registrationId: student.registrationId || `STU-${student.rollNumber}`,
  department: student.department || 'Computer Science & Engineering',
  semester: student.semester || 'Semester 1',
  dob: student.dob || '',
  phone: student.phone || '',
  gender: student.gender || '',
  address: student.address || '',
  guardianName: student.guardianName || '',
  guardianPhone: student.guardianPhone || '',
  bloodGroup: student.bloodGroup || '',
  createdAt: student.createdAt,
});

/**
 * @route   GET /api/student-portal/overview
 * @desc    Single-request bootstrap payload for Student Portal (dashboard, profile, attendance, timetable, notes, queries)
 * @access  Private (Student only)
 */
router.get('/overview', async (req, res) => {
  try {
    const student = await getStudentProfile(req.user);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student profile not linked to this account',
      });
    }

    const today = new Date();
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const currentDay = days[today.getDay()];

    const [sessions, rawTimetable, notes, queries] = await Promise.all([
      Attendance.find(buildStudentAttendanceQuery(student))
        .select('date subject semester records.studentId records.rollNumber records.status')
        .sort({ date: -1, createdAt: -1 })
        .lean(),
      Timetable.find({ semester: student.semester }).lean(),
      Note.find({
        semester: { $in: [student.semester, 'All', 'All Semesters'] },
      })
        .sort({ createdAt: -1 })
        .lean(),
      StudentQuery.find({
        $or: [
          { studentId: student._id },
          { rollNumber: student.rollNumber },
          { userId: req.user._id },
        ],
      })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const attendanceSummary = computeSingleStudentAttendance(student, sessions);
    const timetable = sortSlotsByTime(rawTimetable);
    const todaysClasses = timetable.filter((slot) => slot.dayOfWeek === currentDay);
    const profile = formatStudentProfilePayload(student, req.user);

    return res.status(200).json({
      success: true,
      data: {
        dashboard: {
          student: {
            _id: profile._id,
            name: profile.name,
            rollNumber: profile.rollNumber,
            department: profile.department,
            semester: profile.semester,
            email: profile.email,
            registrationId: profile.registrationId,
          },
          currentDay,
          attendanceStats: attendanceSummary.attendanceStats,
          todaysClasses,
          recentNotes: notes.slice(0, 3),
        },
        profile,
        attendance: {
          overall: attendanceSummary.overall,
          subjectWise: attendanceSummary.subjectWise,
          history: attendanceSummary.history,
        },
        timetable,
        notes,
        queries,
      },
    });
  } catch (error) {
    console.error('[Student Overview Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load student portal overview',
      error: error.message,
    });
  }
});

/**
 * @route   GET /api/student-portal/dashboard
 * @desc    Get student's personal dashboard overview, live attendance score, and today's classes
 * @access  Private (Student only)
 */
router.get('/dashboard', async (req, res) => {
  try {
    const student = await getStudentProfile(req.user);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student profile not linked to this account',
      });
    }

    const today = new Date();
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const currentDay = days[today.getDay()];

    const [sessions, rawTodaysClasses, recentNotes] = await Promise.all([
      Attendance.find(buildStudentAttendanceQuery(student))
        .select('semester records.studentId records.rollNumber records.status')
        .lean(),
      Timetable.find({
        semester: student.semester,
        dayOfWeek: currentDay,
      }).lean(),
      Note.find({
        semester: { $in: [student.semester, 'All', 'All Semesters'] },
      })
        .sort({ createdAt: -1 })
        .limit(3)
        .lean(),
    ]);

    const { attendanceStats } = computeSingleStudentAttendance(student, sessions);
    const todaysClasses = sortSlotsByTime(rawTodaysClasses);

    return res.status(200).json({
      success: true,
      data: {
        student: {
          _id: student._id,
          name: student.name,
          rollNumber: student.rollNumber,
          department: student.department,
          semester: student.semester,
          email: student.email || req.user.email,
          registrationId: student.registrationId || `STU-${student.rollNumber}`,
        },
        currentDay,
        attendanceStats,
        todaysClasses,
        recentNotes,
      },
    });
  } catch (error) {
    console.error('[Student Dashboard Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load student dashboard',
      error: error.message,
    });
  }
});

/**
 * @route   GET /api/student-portal/attendance
 * @desc    Get detailed subject-wise and date-wise attendance records strictly for this student
 * @access  Private (Student only)
 */
router.get('/attendance', async (req, res) => {
  try {
    const student = await getStudentProfile(req.user);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student profile not found',
      });
    }

    const sessions = await Attendance.find(buildStudentAttendanceQuery(student))
      .select('date subject semester records.studentId records.rollNumber records.status')
      .sort({
        date: -1,
        createdAt: -1,
      })
      .lean();

    const { overall, subjectWise, history } = computeSingleStudentAttendance(student, sessions);

    return res.status(200).json({
      success: true,
      data: {
        overall,
        subjectWise,
        history,
      },
    });
  } catch (error) {
    console.error('[Student Attendance Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch personal attendance data',
      error: error.message,
    });
  }
});

/**
 * @route   GET /api/student-portal/timetable
 * @desc    Get timetable schedule strictly assigned to student's semester
 * @access  Private (Student only)
 */
router.get('/timetable', async (req, res) => {
  try {
    const student = await getStudentProfile(req.user);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student profile not found',
      });
    }

    const { dayOfWeek } = req.query;
    const filter = { semester: student.semester };

    if (dayOfWeek && dayOfWeek !== 'All') {
      filter.dayOfWeek = dayOfWeek;
    }

    const rawSchedule = await Timetable.find(filter).lean();
    const schedule = sortSlotsByTime(rawSchedule);

    return res.status(200).json({
      success: true,
      count: schedule.length,
      studentSemester: student.semester,
      data: schedule,
    });
  } catch (error) {
    console.error('[Student Timetable Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch class schedule',
      error: error.message,
    });
  }
});

/**
 * @route   GET /api/student-portal/notes
 * @desc    Get lecture notes and study material assigned to student's semester
 * @access  Private (Student only)
 */
router.get('/notes', async (req, res) => {
  try {
    const student = await getStudentProfile(req.user);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student profile not found',
      });
    }

    const { search, subject } = req.query;
    const filter = {
      semester: { $in: [student.semester, 'All', 'All Semesters'] },
    };

    if (subject && subject !== 'All') {
      filter.subject = subject;
    }

    if (search && typeof search === 'string' && search.trim() !== '') {
      const searchRegex = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [
        { title: searchRegex },
        { content: searchRegex },
        { subject: searchRegex },
      ];
    }

    const notes = await Note.find(filter).sort({ createdAt: -1 }).lean();

    return res.status(200).json({
      success: true,
      count: notes.length,
      studentSemester: student.semester,
      data: notes,
    });
  } catch (error) {
    console.error('[Student Notes Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch course study materials',
      error: error.message,
    });
  }
});

/**
 * @route   PUT /api/student-portal/change-password
 * @route   POST /api/student-portal/change-password
 * @desc    Allow student to change their password securely
 * @access  Private (Student only)
 */
const handleStudentChangePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required',
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters long',
      });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User account not found',
      });
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect',
      });
    }

    user.password = newPassword;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password changed successfully! Please use your new password for future logins.',
    });
  } catch (error) {
    console.error('[Change Password Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to change password',
      error: error.message,
    });
  }
};

router.put('/change-password', handleStudentChangePassword);
router.post('/change-password', handleStudentChangePassword);

/**
 * @route   GET /api/student-portal/profile
 * @desc    Fetch complete personal profile of the logged-in student
 * @access  Private (Student only)
 */
router.get('/profile', async (req, res) => {
  try {
    const student = await getStudentProfile(req.user);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student profile not found',
      });
    }

    return res.status(200).json({
      success: true,
      data: formatStudentProfilePayload(student, req.user),
    });
  } catch (error) {
    console.error('[Student Profile GET Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch student profile',
      error: error.message,
    });
  }
});

/**
 * @route   PUT /api/student-portal/profile
 * @desc    Disabled: Students are not allowed to directly modify profile details
 * @access  Private (Student only)
 */
router.put('/profile', async (req, res) => {
  return res.status(403).json({
    success: false,
    message: 'Profile editing is strictly restricted. Students cannot directly modify profile records. Please submit a Profile Change Query to the college administration.',
  });
});

/**
 * @route   POST /api/student-portal/queries
 * @desc    Submit a profile change query or direct message to administration
 * @access  Private (Student only)
 */
router.post('/queries', async (req, res) => {
  try {
    const student = await getStudentProfile(req.user);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student profile not linked to this account',
      });
    }

    const { fieldToChange, requestedChange, reason, message } = req.body || {};

    if (typeof fieldToChange !== 'string' || !fieldToChange.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please specify which field or detail you want to change',
      });
    }

    if (typeof requestedChange !== 'string' || !requestedChange.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please specify what you want to change (new value / requested change)',
      });
    }

    if (typeof reason !== 'string' || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a reason why you need this change',
      });
    }

    const newQuery = new StudentQuery({
      studentId: student._id,
      userId: req.user._id,
      studentName: student.name,
      rollNumber: student.rollNumber,
      department: student.department || '',
      semester: student.semester || '',
      email: student.email || req.user.email || '',
      phone: student.phone || '',
      fieldToChange: fieldToChange.trim(),
      requestedChange: requestedChange.trim(),
      reason: reason.trim(),
      message: typeof message === 'string' ? message.trim() : '',
      status: 'Pending',
    });

    await newQuery.save();

    return res.status(201).json({
      success: true,
      message: 'Your query has been sent to the college administration successfully!',
      data: newQuery,
    });
  } catch (error) {
    console.error('[Student Portal Query POST Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to submit profile query',
      error: error.message,
    });
  }
});

/**
 * @route   GET /api/student-portal/queries
 * @desc    Get all queries submitted by the logged-in student (Student can only view)
 * @access  Private (Student only)
 */
router.get('/queries', async (req, res) => {
  try {
    const student = await getStudentProfile(req.user);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student profile not found',
      });
    }

    const queries = await StudentQuery.find({
      $or: [
        { studentId: student._id },
        { rollNumber: student.rollNumber },
        { userId: req.user._id },
      ],
    }).sort({
      createdAt: -1,
    }).lean();

    return res.status(200).json({
      success: true,
      count: queries.length,
      data: queries,
    });
  } catch (error) {
    console.error('[Student Portal Query GET Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch your profile queries',
      error: error.message,
    });
  }
});

module.exports = router;
