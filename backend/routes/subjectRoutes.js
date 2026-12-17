const express = require('express');
const Subject = require('../models/Subject');
const { protect, requireAdmin } = require('../middleware/authMiddleware');
const { escapeRegex } = require('../utils/regexHelper');
const { isValidObjectId } = require('../utils/validationHelper');

const router = express.Router();

// All subject routes require authenticated user
router.use(protect);

/**
 * @route   GET /api/subjects
 * @desc    Fetch all subjects/courses from database with optional filters
 * @access  Private (Admin & Students)
 */
router.get('/', async (req, res) => {
  try {
    const { semester, department, academicYear, search } = req.query;
    const query = {};

    if (semester && semester !== 'All') {
      query.semester = semester;
    }
    if (department && department !== 'All') {
      query.department = department;
    }
    if (academicYear && academicYear !== 'All') {
      query.academicYear = academicYear;
    }
    if (search && search.trim() !== '') {
      const reg = new RegExp(escapeRegex(search.trim()), 'i');
      query.$or = [{ name: reg }, { code: reg }, { description: reg }];
    }

    const subjects = await Subject.find(query).sort({ semester: 1, name: 1 }).lean();

    return res.status(200).json({
      success: true,
      count: subjects.length,
      data: subjects,
    });
  } catch (error) {
    console.error('[Subject GET Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch subjects from database',
      error: error.message,
    });
  }
});

/**
 * @route   GET /api/subjects/:id
 * @desc    Get single subject by ID
 * @access  Private
 */
router.get('/:id', async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid subject ID',
      });
    }

    const subject = await Subject.findById(req.params.id).lean();
    if (!subject) {
      return res.status(404).json({
        success: false,
        message: 'Subject not found in database',
      });
    }

    return res.status(200).json({
      success: true,
      data: subject,
    });
  } catch (error) {
    console.error('[Subject GET by ID Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve subject',
      error: error.message,
    });
  }
});

/**
 * @route   POST /api/subjects
 * @desc    Add a new subject/course to database
 * @access  Private (Admin only)
 */
router.post('/', requireAdmin, async (req, res) => {
  try {
    const { name, code, department, semester, academicYear, credits, description } = req.body || {};

    if (typeof name !== 'string' || name.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Subject/Course name is required',
      });
    }

    const trimmedName = name.trim();
    const targetSemester = typeof semester === 'string' && semester.trim() ? semester.trim() : 'Semester 1';
    const targetDept = typeof department === 'string' && department.trim() ? department.trim() : 'Computer Science & Engineering';

    // Check for duplicate in same department & semester
    const duplicate = await Subject.findOne({
      name: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
      semester: targetSemester,
      department: targetDept,
    })
      .select('_id')
      .lean();

    if (duplicate) {
      return res.status(400).json({
        success: false,
        message: `Subject "${trimmedName}" already exists for ${targetSemester} (${targetDept})`,
      });
    }

    const parsedCredits = credits !== undefined ? Number(credits) : 3;
    if (!Number.isFinite(parsedCredits) || parsedCredits < 1 || parsedCredits > 10) {
      return res.status(400).json({
        success: false,
        message: 'Credits must be a number between 1 and 10',
      });
    }

    const newSubject = new Subject({
      name: trimmedName,
      code: typeof code === 'string' ? code.trim().toUpperCase() : '',
      department: targetDept,
      semester: targetSemester,
      academicYear:
        typeof academicYear === 'string' && academicYear.trim()
          ? academicYear.trim()
          : new Date().getFullYear().toString(),
      credits: parsedCredits,
      description: typeof description === 'string' ? description.trim() : '',
    });

    await newSubject.save();

    return res.status(201).json({
      success: true,
      message: `Course "${trimmedName}" added successfully to database!`,
      data: newSubject,
    });
  } catch (error) {
    console.error('[Subject POST Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to add subject to database',
      error: error.message,
    });
  }
});

/**
 * @route   PUT /api/subjects/:id
 * @desc    Edit/modify an existing subject/course in database
 * @access  Private (Admin only)
 */
router.put('/:id', requireAdmin, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid subject ID',
      });
    }

    const { name, code, department, semester, academicYear, credits, description } = req.body || {};
    const subject = await Subject.findById(req.params.id);

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: 'Subject not found in database',
      });
    }

    if (name !== undefined && (typeof name !== 'string' || name.trim() === '')) {
      return res.status(400).json({
        success: false,
        message: 'Subject/Course name cannot be empty',
      });
    }

    const targetName = typeof name === 'string' ? name.trim() : subject.name;
    const targetSemester = typeof semester === 'string' && semester.trim() ? semester.trim() : subject.semester;
    const targetDept = typeof department === 'string' && department.trim() ? department.trim() : subject.department;

    if (
      targetName !== subject.name ||
      targetSemester !== subject.semester ||
      targetDept !== subject.department
    ) {
      // Duplicate check (excluding itself)
      const duplicate = await Subject.findOne({
        _id: { $ne: subject._id },
        name: new RegExp(`^${escapeRegex(targetName)}$`, 'i'),
        semester: targetSemester,
        department: targetDept,
      })
        .select('_id')
        .lean();

      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: `Another course with name "${targetName}" already exists in ${targetSemester} (${targetDept})`,
        });
      }
    }

    subject.name = targetName;
    subject.semester = targetSemester;
    subject.department = targetDept;

    if (code !== undefined) subject.code = typeof code === 'string' ? code.trim().toUpperCase() : '';
    if (academicYear !== undefined && typeof academicYear === 'string') {
      subject.academicYear = academicYear.trim();
    }
    if (credits !== undefined) {
      const parsedCredits = Number(credits);
      if (!Number.isFinite(parsedCredits) || parsedCredits < 1 || parsedCredits > 10) {
        return res.status(400).json({
          success: false,
          message: 'Credits must be a number between 1 and 10',
        });
      }
      subject.credits = parsedCredits;
    }
    if (description !== undefined) {
      subject.description = typeof description === 'string' ? description.trim() : '';
    }

    await subject.save();

    return res.status(200).json({
      success: true,
      message: `Subject "${subject.name}" updated successfully in database!`,
      data: subject,
    });
  } catch (error) {
    console.error('[Subject PUT Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update subject in database',
      error: error.message,
    });
  }
});

/**
 * @route   DELETE /api/subjects/:id
 * @desc    Remove/delete a subject from database
 * @access  Private (Admin only)
 */
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid subject ID',
      });
    }

    const subject = await Subject.findByIdAndDelete(req.params.id);

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: 'Subject not found in database',
      });
    }

    return res.status(200).json({
      success: true,
      message: `Subject "${subject.name}" removed successfully from database!`,
    });
  } catch (error) {
    console.error('[Subject DELETE Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to remove subject from database',
      error: error.message,
    });
  }
});

module.exports = router;
