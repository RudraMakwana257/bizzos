import { UUID_V7_REGEX } from '@bizzos/domain-kernel';
import { z } from 'zod';

const uuidV7 = z.string().regex(UUID_V7_REGEX, 'Must be a valid UUIDv7');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be an ISO date YYYY-MM-DD');
const nonNegativeDecimal = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Must be a non-negative decimal string');
const positiveDecimal = z
  .string()
  .regex(/^(?!0+(\.0+)?$)\d+(\.\d{1,6})?$/, 'Must be a positive decimal string');
const currencyCode = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/, 'Must be a 3-letter ISO currency code');

export const employmentTypeSchema = z.enum(['salaried', 'daily_wage', 'contractor']);
export type EmploymentType = z.infer<typeof employmentTypeSchema>;

export const employmentContractStatusSchema = z.enum(['draft', 'active', 'superseded', 'ended']);
export type EmploymentContractStatus = z.infer<typeof employmentContractStatusSchema>;

export const createEmployeeRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  operationalUnitId: uuidV7.nullable().optional(),
  managerEmployeeId: uuidV7.nullable().optional(),
  userId: uuidV7.nullable().optional(),
  employeeCode: z.string().trim().min(1).max(60),
  fullName: z.string().trim().min(1).max(160),
  workEmail: z.string().trim().email().max(180).nullable().optional(),
  restrictedPiiRef: z.string().trim().min(1).max(200).nullable().optional(),
  hiredAt: isoDate,
});
export type CreateEmployeeRequest = z.infer<typeof createEmployeeRequestSchema>;

export const createEmploymentContractRequestSchema = z.strictObject({
  employeeId: uuidV7,
  employmentType: employmentTypeSchema,
  baseRate: nonNegativeDecimal,
  currencyCode,
  payFrequency: z.enum(['monthly', 'biweekly', 'weekly', 'daily']),
  effectiveFrom: isoDate,
  effectiveTo: isoDate.nullable().optional(),
});
export type CreateEmploymentContractRequest = z.infer<typeof createEmploymentContractRequestSchema>;

export const attendanceStatusSchema = z.enum(['present', 'absent', 'half_day', 'leave', 'holiday']);
export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;

export const recordAttendanceRequestSchema = z.strictObject({
  employeeId: uuidV7,
  workDate: isoDate,
  status: attendanceStatusSchema,
  hoursWorked: nonNegativeDecimal.optional(),
  overtimeHours: nonNegativeDecimal.optional(),
  timezone: z.string().trim().min(1).max(64).default('UTC'),
});
export type RecordAttendanceRequest = z.infer<typeof recordAttendanceRequestSchema>;

export const leaveTypeSchema = z.enum(['annual', 'sick', 'unpaid', 'parental', 'other']);
export type LeaveType = z.infer<typeof leaveTypeSchema>;

export const leaveRequestStatusSchema = z.enum(['pending', 'approved', 'rejected', 'canceled']);
export type LeaveRequestStatus = z.infer<typeof leaveRequestStatusSchema>;

export const createLeaveRequestSchema = z.strictObject({
  employeeId: uuidV7,
  leaveType: leaveTypeSchema,
  startDate: isoDate,
  endDate: isoDate,
  totalDays: positiveDecimal,
  reason: z.string().trim().max(500).optional(),
});
export type CreateLeaveRequest = z.infer<typeof createLeaveRequestSchema>;

export const decideLeaveRequestSchema = z.strictObject({
  decision: z.enum(['approved', 'rejected']),
  note: z.string().trim().max(500).optional(),
});
export type DecideLeaveRequest = z.infer<typeof decideLeaveRequestSchema>;

export const payrollRunStatusSchema = z.enum([
  'draft',
  'calculated',
  'approved',
  'posted',
  'reversed',
]);
export type PayrollRunStatus = z.infer<typeof payrollRunStatusSchema>;

export const createPayrollRunRequestSchema = z.strictObject({
  legalEntityId: uuidV7,
  periodStart: isoDate,
  periodEnd: isoDate,
  currencyCode,
  idempotencyKey: z.string().trim().min(8).max(128),
});
export type CreatePayrollRunRequest = z.infer<typeof createPayrollRunRequestSchema>;

export const postPayrollRunRequestSchema = z.strictObject({
  fiscalPeriodId: uuidV7,
  expenseAccountId: uuidV7,
  payableAccountId: uuidV7,
  postingKey: z.string().trim().min(4).max(128),
});
export type PostPayrollRunRequest = z.infer<typeof postPayrollRunRequestSchema>;

export const payslipStatusSchema = z.enum(['calculated', 'approved', 'paid', 'adjusted']);
export type PayslipStatus = z.infer<typeof payslipStatusSchema>;

export const payrollAdjustmentRequestSchema = z.strictObject({
  employeeId: uuidV7,
  adjustmentAmount: z
    .string()
    .regex(/^-?\d+(\.\d{1,6})?$/, 'Must be a signed decimal string'),
  reason: z.string().trim().min(3).max(400),
});
export type PayrollAdjustmentRequest = z.infer<typeof payrollAdjustmentRequestSchema>;
