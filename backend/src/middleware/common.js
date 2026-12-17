const multer = require('multer');
const { ZodError } = require('zod');
const mongoose = require('mongoose');
const { ApiError } = require('../utils/helpers');

/** Validate req.body / req.query with a Zod schema; replaces them with parsed values. */
const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(ApiError.badRequest(details[0]?.message || 'Validation failed', details));
  }
  req[source] = result.data;
  next();
};

/** Reject malformed ObjectIds in route params before hitting the DB. */
const validateObjectId = (...params) => (req, _res, next) => {
  for (const p of params) {
    if (!mongoose.isValidObjectId(req.params[p])) return next(ApiError.badRequest(`Invalid ${p}`));
  }
  next();
};

// Memory storage -> streamed straight to Cloudinary, nothing written to disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.mimetype)) {
      return cb(ApiError.badRequest('Only JPG, PNG or WEBP images are allowed'));
    }
    cb(null, true);
  },
});

const notFound = (req, _res, next) => next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, _req, res, _next) => {
  let status = err.status || 500;
  let message = err.message || 'Server error';
  let details = err.details;

  if (err instanceof ZodError) { status = 400; message = 'Validation failed'; }
  else if (err instanceof multer.MulterError) { status = 400; message = err.message; }
  else if (err.name === 'ValidationError') {
    status = 400;
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    message = details[0]?.message || 'Validation failed';
  } else if (err.code === 11000) {
    status = 409;
    message = `${Object.keys(err.keyPattern || {})[0] || 'Value'} already exists`;
  } else if (err.name === 'CastError') { status = 400; message = `Invalid ${err.path}`; }

  if (status >= 500) console.error(err);
  res.status(status).json({ success: false, message: status >= 500 && process.env.NODE_ENV === 'production' ? 'Server error' : message, details });
};

module.exports = { validate, validateObjectId, upload, notFound, errorHandler };
