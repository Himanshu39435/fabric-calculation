import { z } from 'zod';
import { HttpError } from '../middleware/error.js';

export function parse(schema, data) {
  const r = schema.safeParse(data ?? {});
  if (r.success) return r.data;
  const issue = r.error.issues[0];
  const field = issue.path.join('.');
  throw new HttpError(400, field ? `${field}: ${issue.message}` : issue.message);
}

export const id = z.coerce.number().int().positive().max(2147483647);
export const date = z.iso.date('Use the date format YYYY-MM-DD');
export const name = z.string().trim().min(2, 'At least 2 characters').max(60);
export const username = z.string().trim().min(3, 'At least 3 characters').max(30)
  .regex(/^[A-Za-z0-9@._-]+$/, 'Only letters, numbers, @, dot, dash and underscore')
  .refine((v) => /[A-Za-z]/.test(v), 'Include at least one letter');
export const mobile = z.string().trim().regex(/^\d{10,15}$/, 'Enter 10 to 15 digits')
  .or(z.literal('')).optional().transform((v) => v || null);
export const password = z.string().min(8, 'At least 8 characters')
  .refine((v) => Buffer.byteLength(v) <= 72, 'Password is too long')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Use both letters and numbers');
export const twoDecimals = (max) => z.coerce.number().positive('Must be greater than 0').max(max)
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'Maximum 2 decimal places');

export const filters = z.object({
  from: date.optional(),
  to: date.optional(),
  design: id.optional(),
  employee: id.optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
