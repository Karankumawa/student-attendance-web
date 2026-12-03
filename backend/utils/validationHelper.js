const mongoose = require('mongoose');

/**
 * Validate whether a string is a valid MongoDB ObjectId.
 */
const isValidObjectId = (id) => {
  if (!id || typeof id !== 'string') return false;
  return /^[a-fA-F0-9]{24}$/.test(id) && mongoose.Types.ObjectId.isValid(id);
};

module.exports = {
  isValidObjectId,
};
