function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, _req, res, _next) {
  if (err && err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      success: false,
      message: messages[0] || 'Validation failed.',
      errors: messages,
    });
  }

  if (err && err.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'A record with this unique value already exists.',
    });
  }

  if (err && err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid identifier format.',
    });
  }

  const statusCode = err && err.statusCode ? err.statusCode : 500;
  const safeMessage =
    statusCode < 500 && err && err.message
      ? err.message
      : 'An unexpected server error occurred. Please try again.';

  if (process.env.NODE_ENV !== 'test' && statusCode >= 500) {
    console.error('[LIFEOS Finance Error]', err && err.message ? err.message : err);
  }

  return res.status(statusCode).json({
    success: false,
    message: safeMessage,
  });
}

module.exports = { notFoundHandler, errorHandler };
