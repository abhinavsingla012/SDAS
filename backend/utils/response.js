export function sendSuccess(req, res, { statusCode = 200, data, meta, message = 'success' }) {
  const payload = { status: 'success', message, data };
  if (meta) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}
