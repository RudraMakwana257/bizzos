import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  AttendanceStatus,
  CreateEmployeeRequest,
  CreateEmploymentContractRequest,
  CreateLeaveRequest,
  DecideLeaveRequest,
  EmploymentContractStatus,
  EmploymentType,
  LeaveRequestStatus,
  LeaveType,
  RecordAttendanceRequest,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export interface EmployeeRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly legalEntityId: string;
  readonly operationalUnitId: string | null;
  readonly managerEmployeeId: string | null;
  readonly userId: string | null;
  readonly employeeCode: string;
  readonly fullName: string;
  readonly workEmail: string | null;
  readonly restrictedPiiRef: string | null;
  readonly hiredAt: string;
  terminatedAt: string | null;
}

export interface EmploymentContractRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly employeeId: string;
  readonly employmentType: EmploymentType;
  readonly baseRate: string;
  readonly currencyCode: string;
  readonly payFrequency: 'monthly' | 'biweekly' | 'weekly' | 'daily';
  readonly effectiveFrom: string;
  effectiveTo: string | null;
  status: EmploymentContractStatus;
}

export interface AttendanceRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly employeeId: string;
  readonly workDate: string;
  readonly status: AttendanceStatus;
  readonly hoursWorked: string;
  readonly overtimeHours: string;
  readonly timezone: string;
}

export interface LeaveRequestRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly employeeId: string;
  readonly leaveType: LeaveType;
  readonly startDate: string;
  readonly endDate: string;
  readonly totalDays: string;
  readonly reason: string | null;
  status: LeaveRequestStatus;
  decidedByUserId: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
}

function dayBeforeIso(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class HrService {
  private readonly employees = new Map<string, EmployeeRecord>();
  private readonly contracts = new Map<string, EmploymentContractRecord>();
  private readonly attendance = new Map<string, AttendanceRecord>();
  private readonly leaveRequests = new Map<string, LeaveRequestRecord>();

  private redactEmployee(emp: EmployeeRecord, includeRestrictedPii: boolean): EmployeeRecord {
    return includeRestrictedPii ? emp : { ...emp, restrictedPiiRef: null };
  }

  createEmployee(tenantId: string, input: CreateEmployeeRequest): EmployeeRecord {
    for (const emp of this.employees.values()) {
      if (emp.tenantId === tenantId && emp.employeeCode === input.employeeCode) {
        throw new ConflictException(`Employee code "${input.employeeCode}" already exists`);
      }
    }
    if (input.managerEmployeeId) {
      const manager = this.employees.get(`${tenantId}:${input.managerEmployeeId}`);
      if (!manager) {
        throw new NotFoundException(`Manager employee ${input.managerEmployeeId} not found`);
      }
    }

    const employee: EmployeeRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      operationalUnitId: input.operationalUnitId ?? null,
      managerEmployeeId: input.managerEmployeeId ?? null,
      userId: input.userId ?? null,
      employeeCode: input.employeeCode,
      fullName: input.fullName,
      workEmail: input.workEmail ?? null,
      restrictedPiiRef: input.restrictedPiiRef ?? null,
      hiredAt: input.hiredAt,
      terminatedAt: null,
    };
    this.employees.set(`${tenantId}:${employee.id}`, employee);
    return employee;
  }

  getEmployee(
    tenantId: string,
    employeeId: string,
    options: { includeRestrictedPii?: boolean } = {},
  ): EmployeeRecord {
    const emp = this.employees.get(`${tenantId}:${employeeId}`);
    if (!emp) {
      throw new NotFoundException(`Employee ${employeeId} not found`);
    }
    return this.redactEmployee(emp, options.includeRestrictedPii ?? false);
  }

  listEmployees(
    tenantId: string,
    options: { includeRestrictedPii?: boolean; managerUserId?: string } = {},
  ): EmployeeRecord[] {
    const includePii = options.includeRestrictedPii ?? false;
    const all = [...this.employees.values()].filter((e) => e.tenantId === tenantId);

    if (!options.managerUserId) {
      return all.map((e) => this.redactEmployee(e, includePii));
    }

    const manager = all.find((e) => e.userId === options.managerUserId);
    if (!manager) {
      return [];
    }
    return all
      .filter((e) => e.id === manager.id || e.managerEmployeeId === manager.id)
      .map((e) => this.redactEmployee(e, includePii));
  }

  listEmployeesForLegalEntity(tenantId: string, legalEntityId: string): EmployeeRecord[] {
    return [...this.employees.values()].filter(
      (e) => e.tenantId === tenantId && e.legalEntityId === legalEntityId && e.terminatedAt === null,
    );
  }

  createEmploymentContract(
    tenantId: string,
    input: CreateEmploymentContractRequest,
  ): EmploymentContractRecord {
    this.getEmployee(tenantId, input.employeeId);
    if (input.effectiveTo && input.effectiveTo < input.effectiveFrom) {
      throw new UnprocessableEntityException('Contract effectiveTo must be >= effectiveFrom');
    }

    for (const existing of this.contracts.values()) {
      if (
        existing.tenantId === tenantId &&
        existing.employeeId === input.employeeId &&
        existing.status === 'active'
      ) {
        if (input.effectiveFrom <= existing.effectiveFrom) {
          throw new ConflictException(
            `New contract effectiveFrom (${input.effectiveFrom}) must be after active contract effectiveFrom (${existing.effectiveFrom})`,
          );
        }
        // Supersede prior open-ended or overlapping active contract cleanly.
        if (existing.effectiveTo === null || existing.effectiveTo >= input.effectiveFrom) {
          existing.effectiveTo = dayBeforeIso(input.effectiveFrom);
        }
        existing.status = 'superseded';
      }
    }

    const contract: EmploymentContractRecord = {
      tenantId,
      id: generateUuidV7(),
      employeeId: input.employeeId,
      employmentType: input.employmentType,
      baseRate: input.baseRate,
      currencyCode: input.currencyCode,
      payFrequency: input.payFrequency,
      effectiveFrom: input.effectiveFrom,
      effectiveTo: input.effectiveTo ?? null,
      status: 'active',
    };
    this.contracts.set(`${tenantId}:${contract.id}`, contract);
    return contract;
  }

  listContractsForEmployee(tenantId: string, employeeId: string): EmploymentContractRecord[] {
    this.getEmployee(tenantId, employeeId);
    return [...this.contracts.values()]
      .filter((c) => c.tenantId === tenantId && c.employeeId === employeeId)
      .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  }

  getEffectiveContract(
    tenantId: string,
    employeeId: string,
    onDate: string,
  ): EmploymentContractRecord | null {
    const candidates = [...this.contracts.values()]
      .filter(
        (c) =>
          c.tenantId === tenantId &&
          c.employeeId === employeeId &&
          (c.status === 'active' || c.status === 'superseded') &&
          c.effectiveFrom <= onDate &&
          (c.effectiveTo === null || c.effectiveTo >= onDate),
      )
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
    return candidates[0] ?? null;
  }

  recordAttendance(tenantId: string, input: RecordAttendanceRequest): AttendanceRecord {
    this.getEmployee(tenantId, input.employeeId);
    const key = `${tenantId}:${input.employeeId}:${input.workDate}`;
    if (this.attendance.has(key)) {
      throw new ConflictException(
        `Attendance already recorded for employee ${input.employeeId} on ${input.workDate}`,
      );
    }
    const record: AttendanceRecord = {
      tenantId,
      id: generateUuidV7(),
      employeeId: input.employeeId,
      workDate: input.workDate,
      status: input.status,
      hoursWorked: input.hoursWorked ?? '0.000000',
      overtimeHours: input.overtimeHours ?? '0.000000',
      timezone: input.timezone,
    };
    this.attendance.set(key, record);
    return record;
  }

  listAttendanceInPeriod(
    tenantId: string,
    employeeId: string,
    periodStart: string,
    periodEnd: string,
  ): AttendanceRecord[] {
    return [...this.attendance.values()].filter(
      (a) =>
        a.tenantId === tenantId &&
        a.employeeId === employeeId &&
        a.workDate >= periodStart &&
        a.workDate <= periodEnd,
    );
  }

  createLeaveRequest(tenantId: string, input: CreateLeaveRequest): LeaveRequestRecord {
    this.getEmployee(tenantId, input.employeeId);
    if (input.endDate < input.startDate) {
      throw new UnprocessableEntityException('Leave endDate must be >= startDate');
    }
    const leave: LeaveRequestRecord = {
      tenantId,
      id: generateUuidV7(),
      employeeId: input.employeeId,
      leaveType: input.leaveType,
      startDate: input.startDate,
      endDate: input.endDate,
      totalDays: input.totalDays,
      reason: input.reason ?? null,
      status: 'pending',
      decidedByUserId: null,
      decidedAt: null,
      decisionNote: null,
    };
    this.leaveRequests.set(`${tenantId}:${leave.id}`, leave);
    return leave;
  }

  decideLeaveRequest(
    tenantId: string,
    leaveId: string,
    approverUserId: string,
    input: DecideLeaveRequest,
  ): LeaveRequestRecord {
    const leave = this.leaveRequests.get(`${tenantId}:${leaveId}`);
    if (!leave) {
      throw new NotFoundException(`Leave request ${leaveId} not found`);
    }
    if (leave.status !== 'pending') {
      throw new ConflictException(`Leave request ${leaveId} is already ${leave.status}`);
    }
    const employee = this.employees.get(`${tenantId}:${leave.employeeId}`);
    if (employee?.userId && employee.userId === approverUserId) {
      throw new ForbiddenException('Employees cannot approve or reject their own leave request');
    }

    leave.status = input.decision;
    leave.decidedByUserId = approverUserId;
    leave.decidedAt = new Date().toISOString();
    leave.decisionNote = input.note ?? null;
    return leave;
  }
}
