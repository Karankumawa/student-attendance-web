const Student = require('../models/Student');
const User = require('../models/User');

/**
 * Resolve the Student document linked to an authenticated req.user object.
 * Uses req.user fields directly when available to avoid redundant User queries.
 */
const getStudentProfile = async (userOrId, studentIdArg) => {
  const isUserObj = userOrId && typeof userOrId === 'object' && userOrId._id;
  const userId = isUserObj ? userOrId._id : userOrId;
  const studentId = isUserObj ? userOrId.studentId : studentIdArg;

  if (studentId) {
    const student = await Student.findById(studentId).lean();
    if (student) return student;
  }

  const byUser = await Student.findOne({ userId }).lean();
  if (byUser) return byUser;

  if (isUserObj && userOrId.email) {
    const byEmail = await Student.findOne({ email: userOrId.email }).lean();
    if (byEmail) return byEmail;
  }

  if (!isUserObj) {
    const user = await User.findById(userId).select('studentId email').lean();
    if (user) {
      if (user.studentId) {
        const byUserStudentId = await Student.findById(user.studentId).lean();
        if (byUserStudentId) return byUserStudentId;
      }
      if (user.email) {
        return Student.findOne({ email: user.email }).lean();
      }
    }
  }

  return null;
};

module.exports = {
  getStudentProfile,
};
