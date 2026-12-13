import { z } from 'zod';

const password = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128)
  .regex(/[a-z]/, 'Password needs a lowercase letter')
  .regex(/[A-Z]/, 'Password needs an uppercase letter')
  .regex(/[0-9]/, 'Password needs a digit');

export const registerBody = z.object({
  orgName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  password,
});

export const loginBody = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});

const role = z.enum(['admin', 'member']);

export const addMemberBody = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password,
  role: role.default('member'),
});

export const updateMemberBody = z.object({ role });

export const memberParams = z.object({ id: z.string().uuid() });

export const changePasswordBody = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: password,
  })
  .refine((b) => b.currentPassword !== b.newPassword, {
    message: 'New password must be different from the current one',
    path: ['newPassword'],
  });

export const createProjectBody = z.object({
  name: z.string().trim().min(1).max(100),
});

const eventSchema = z.object({
  name: z.string().trim().min(1).max(100),
  userRef: z.string().trim().min(1).max(200).optional(),
  properties: z.record(z.string(), z.unknown()).optional(),
  occurredAt: z.coerce.date().optional(),
});

export const ingestBody = z.object({
  events: z.array(eventSchema).min(1).max(500),
});

const dateRange = z
  .object({
    projectId: z.string().uuid(),
    from: z.coerce.date().default(() => new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)),
    to: z.coerce.date().default(() => new Date()),
  })
  .refine((r) => r.from < r.to, { message: 'from must be before to', path: ['from'] })
  .refine((r) => r.to.getTime() - r.from.getTime() <= 366 * 24 * 60 * 60 * 1000, {
    message: 'Range cannot exceed 366 days',
    path: ['to'],
  });

export const summaryQuery = dateRange;

export const timeseriesQuery = dateRange.and(
  z.object({ interval: z.enum(['hour', 'day']).default('day') }),
);
