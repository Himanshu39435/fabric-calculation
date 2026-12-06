export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function errorHandler(err, req, res, _next) {
  if (res.headersSent) return res.destroy();
  if (err.code === '23505') return res.status(409).json({ error: 'That value is already in use' });
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong. Please try again.' : err.message });
}
