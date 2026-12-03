const express = require('express');
const Student = require('../models/Student');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const StudentQuery = require('../models/StudentQuery');
const { protect, requireAdmin } = require('../middleware/authMiddleware');
const { escapeRegex } = require('../utils/regexHelper');
const { isValidObjectId } = require('../utils/validationHelper');

const router = express.Router();

// Strict Admin-only protection for student roster management
router.use(protect);
router.use(requireAdmin);

/**
 * @route   GET /api/students
 * @desc    Get all students with optional filters (semester, department, search)
 * @access  Private (Admin only)
 */
router.get('/', async (req, res) => {
  try {
    const { semester, department, search } = req.query;
    const filter = {};

    if (semester && semester !== 'All') {
      filter.semester = semester;
    }

    if (department && department !== 'All') {
      filter.department = department;
    }

    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [
        { name: searchRegex },
        { firstName: searchRegex },
        { lastName: searchRegex },
        { rollNumber: searchRegex },
        { email: searchRegex },
        { registrationId: searchRegex },
        { dob: searchRegex },
      ];
    }

    const students = await Student.find(filter).sort({ rollNumber: 1 }).lean();
    return res.status(200).json({
      success: true,
      count: students.length,
      data: students,
    });
  } catch (error) {
    console.error('[Student GET Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch students',
      error: error.message,
    });
  }
});

/**
 * @route   GET /api/students/:id
 * @desc    Get single student details by ID
 * @access  Private (Admin only)
 */
router.get('/:id', async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid student ID',
      });
    }

    const student = await Student.findById(req.params.id).lean();
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student record not found',
      });
    }
    return res.status(200).json({
      success: true,
      data: student,
    });
  } catch (error) {
    console.error('[Student GET Single Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch student details',
      error: error.message,
    });
  }
});

/**
 * @route   POST /api/students
 * @desc    Add a new student & automatically provision student portal login account
 * @access  Private (Admin only)
 */
router.post('/', async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      name,
      dob,
      rollNumber,
      department,
      semester,
      email,
      password,
      phone,
      guardianName,
      guardianPhone,
      gender,
      bloodGroup,
      address,
    } = req.body;

    const cleanFirst = (firstName || (name ? name.split(' ')[0] : '')).trim();
    const cleanLast = (lastName || (name ? name.split(' ').slice(1).join(' ') : '')).trim();
    const fullName = `${cleanFirst} ${cleanLast}`.trim() || (name ? name.trim() : '');

    if (!cleanFirst && !fullName) {
      return res.status(400).json({
        success: false,
        message: 'Student first name and roll number are required',
      });
    }

    if (!rollNumber) {
      return res.status(400).json({
        success: false,
        message: 'Roll number is required',
      });
    }

    const trimmedRoll = rollNumber.trim().toUpperCase();
    const studentEmail = email
      ? email.trim().toLowerCase()
      : `${trimmedRoll.toLowerCase().replace(/[^a-z0-9]/g, '')}@snitn.edu`;

    // Extract birth year from dob (e.g. "2004-05-12" -> "2004")
    let birthYear = '';
    if (dob) {
      const match = String(dob).match(/\b(19\d{2}|20\d{2})\b/);
      if (match) birthYear = match[1];
    }

    // Default password: student's first name + birth year
    let studentPassword;
    if (password && password.trim()) {
      if (password.trim().length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Password must be at least 6 characters long',
        });
      }
      studentPassword = password.trim();
    } else if (cleanFirst && birthYear) {
      studentPassword = `${cleanFirst}${birthYear}`;
    } else if (cleanFirst) {
      studentPassword = `${cleanFirst}2026`;
    } else {
      studentPassword = 'student123';
    }

    // 1. Check if rollNumber already exists
    const existingStudent = await Student.findOne({ rollNumber: trimmedRoll });
    if (existingStudent) {
      return res.status(400).json({
        success: false,
        message: `Student with roll number "${trimmedRoll}" already exists`,
      });
    }

    // 2. Check if email already exists in Student profiles or User accounts
    const [existingStudentEmail, existingUser] = await Promise.all([
      Student.findOne({ email: studentEmail }),
      User.findOne({ email: studentEmail }),
    ]);
    if (existingStudentEmail || existingUser) {
      return res.status(400).json({
        success: false,
        message: `An account or student profile with email "${studentEmail}" already exists. Please choose a different email.`,
      });
    }

    // Generate unique Registration ID
    const registrationId = `STU-${trimmedRoll.replace(/[^A-Za-z0-9]/g, '')}`;

    // 3. Pre-link Student profile and User login account, and save in parallel
    const student = new Student({
      name: fullName,
      firstName: cleanFirst,
      lastName: cleanLast,
      dob: dob ? String(dob).trim() : '',
      rollNumber: trimmedRoll,
      department: department ? department.trim() : 'Computer Science & Engineering',
      semester: semester ? semester.trim() : 'Semester 1',
      email: studentEmail,
      registrationId,
      phone: phone ? String(phone).trim() : '',
      guardianName: guardianName ? String(guardianName).trim() : '',
      guardianPhone: guardianPhone ? String(guardianPhone).trim() : '',
      gender: gender ? String(gender).trim() : '',
      bloodGroup: bloodGroup ? String(bloodGroup).trim() : '',
      address: address ? String(address).trim() : '',
    });

    const studentUser = new User({
      email: studentEmail,
      password: studentPassword,
      name: fullName,
      role: 'student',
      studentId: student._id,
    });

    student.userId = studentUser._id;

    try {
      await Promise.all([student.save(), studentUser.save()]);
    } catch (saveErr) {
      // Clean up partial writes if either save failed
      await Promise.allSettled([
        Student.findByIdAndDelete(student._id),
        User.findByIdAndDelete(studentUser._id),
      ]);
      throw saveErr;
    }

    return res.status(201).json({
      success: true,
      message: `Student registered successfully with login email: ${studentEmail}`,
      data: student,
      loginDetails: {
        email: studentEmail,
        defaultPassword: studentPassword,
        registrationId,
      },
    });
  } catch (error) {
    console.error('[Student POST Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create student and login account',
      error: error.message,
    });
  }
});

/**
 * @route   PUT /api/students/:id
 * @desc    Update student details & sync login account
 * @access  Private (Admin only)
 */
router.put('/:id', async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid student ID',
      });
    }

    const {
      firstName,
      lastName,
      name,
      dob,
      rollNumber,
      department,
      semester,
      email,
      password,
      phone,
      guardianName,
      guardianPhone,
      gender,
      bloodGroup,
      address,
    } = req.body;
    const student = await Student.findById(req.params.id);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found',
      });
    }

    const prevName = student.name;
    const prevRoll = student.rollNumber;
    const prevDept = student.department;
    const prevSem = student.semester;
    const prevEmail = student.email;
    const prevPhone = student.phone;

    if (rollNumber) {
      const trimmedRoll = rollNumber.trim().toUpperCase();
      if (trimmedRoll !== student.rollNumber) {
        const duplicate = await Student.findOne({ rollNumber: trimmedRoll });
        if (duplicate) {
          return res.status(400).json({
            success: false,
            message: `Roll number "${trimmedRoll}" is already assigned to another student`,
          });
        }
        student.rollNumber = trimmedRoll;
        student.registrationId = `STU-${trimmedRoll.replace(/[^A-Za-z0-9]/g, '')}`;
      }
    }

    if (dob !== undefined) student.dob = String(dob).trim();
    if (phone !== undefined) student.phone = String(phone).trim();
    if (guardianName !== undefined) student.guardianName = String(guardianName).trim();
    if (guardianPhone !== undefined) student.guardianPhone = String(guardianPhone).trim();
    if (gender !== undefined) student.gender = String(gender).trim();
    if (bloodGroup !== undefined) student.bloodGroup = String(bloodGroup).trim();
    if (address !== undefined) student.address = String(address).trim();

    // Synchronize name, firstName, and lastName reliably
    if (name && firstName === undefined && lastName === undefined) {
      student.name = name.trim();
      const parts = student.name.split(' ');
      student.firstName = parts[0] || '';
      student.lastName = parts.slice(1).join(' ') || '';
    } else {
      if (firstName !== undefined) student.firstName = firstName.trim();
      if (lastName !== undefined) student.lastName = lastName.trim();
      if (student.firstName || student.lastName) {
        student.name = `${student.firstName || ''} ${student.lastName || ''}`.trim();
      } else if (name) {
        student.name = name.trim();
        const parts = student.name.split(' ');
        student.firstName = parts[0] || '';
        student.lastName = parts.slice(1).join(' ') || '';
      }
    }

    if (department) student.department = department.trim();
    if (semester) student.semester = semester.trim();

    if (email) {
      const newEmail = email.trim().toLowerCase();
      if (newEmail !== student.email) {
        const [duplicateStudent, duplicateUser] = await Promise.all([
          Student.findOne({ _id: { $ne: student._id }, email: newEmail }),
          User.findOne({ email: newEmail }),
        ]);
        if (
          duplicateStudent ||
          (duplicateUser && duplicateUser.studentId?.toString() !== student._id.toString())
        ) {
          return res.status(400).json({
            success: false,
            message: `Email "${newEmail}" is already in use by another student or user`,
          });
        }
        student.email = newEmail;
      }
    }

    if (password && password.trim() && password.trim().length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long',
      });
    }

    await student.save();

    const syncTasks = [];
    if (student.name !== prevName || student.rollNumber !== prevRoll) {
      // Synchronize student's updated name & roll number across existing attendance records
      syncTasks.push(
        Attendance.updateMany(
          { 'records.studentId': student._id },
          {
            $set: {
              'records.$[elem].name': student.name,
              'records.$[elem].rollNumber': student.rollNumber,
            },
          },
          { arrayFilters: [{ 'elem.studentId': student._id }] }
        )
      );
    }

    if (
      student.name !== prevName ||
      student.rollNumber !== prevRoll ||
      student.department !== prevDept ||
      student.semester !== prevSem ||
      student.email !== prevEmail ||
      student.phone !== prevPhone
    ) {
      // Synchronize student's updated details across their submitted queries
      syncTasks.push(
        StudentQuery.updateMany(
          { studentId: student._id },
          {
            $set: {
              studentName: student.name,
              rollNumber: student.rollNumber,
              department: student.department,
              semester: student.semester,
              email: student.email,
              phone: student.phone,
            },
          }
        )
      );
    }

    if (syncTasks.length > 0) {
      await Promise.all(syncTasks);
    }

    // Update associated User account if exists
    let studentUser = await User.findOne({
      $or: [{ studentId: student._id }, { _id: student.userId }, { email: student.email }],
    });
    if (studentUser) {
      studentUser.name = student.name;
      if (student.email) studentUser.email = student.email;
      if (password && password.trim().length >= 6) {
        studentUser.password = password.trim();
      }
      await studentUser.save();
      if (!student.userId || student.userId.toString() !== studentUser._id.toString()) {
        student.userId = studentUser._id;
        await student.save();
      }
    } else if (student.email) {
      // Create user account if missing
      studentUser = new User({
        email: student.email,
        password: password && password.trim() ? password.trim() : 'student123',
        name: student.name,
        role: 'student',
        studentId: student._id,
      });
      await studentUser.save();
      student.userId = studentUser._id;
      await student.save();
    }

    return res.status(200).json({
      success: true,
      message: 'Student and credentials updated successfully',
      data: student,
    });
  } catch (error) {
    console.error('[Student PUT Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update student',
      error: error.message,
    });
  }
});

/**
 * @route   DELETE /api/students/:id
 * @desc    Delete a student & their associated login account and attendance entries
 * @access  Private (Admin only)
 */
router.delete('/:id', async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid student ID',
      });
    }

    const student = await Student.findById(req.params.id);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found',
      });
    }

    // Delete Student profile, linked User login account, queries, and attendance entries in parallel
    await Promise.all([
      Student.findByIdAndDelete(req.params.id),
      User.deleteMany({
        $or: [
          { studentId: student._id },
          ...(student.userId ? [{ _id: student.userId }] : []),
          ...(student.email ? [{ email: student.email }] : []),
        ],
      }),
      StudentQuery.deleteMany({
        $or: [
          { studentId: student._id },
          { rollNumber: student.rollNumber },
        ],
      }),
      Attendance.updateMany(
        {
          $or: [
            { 'records.studentId': student._id },
            { 'records.rollNumber': student.rollNumber },
          ],
        },
        {
          $pull: {
            records: {
              $or: [
                { studentId: student._id },
                { rollNumber: student.rollNumber },
              ],
            },
          },
        }
      ),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Student and login account deleted successfully',
      deletedId: req.params.id,
    });
  } catch (error) {
    console.error('[Student DELETE Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete student',
      error: error.message,
    });
  }
});

module.exports = router;
