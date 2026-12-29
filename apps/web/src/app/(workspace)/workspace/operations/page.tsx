'use client';

import { useState, type SyntheticEvent } from 'react';
import type { ProjectTaskStatus } from '@bizzos/contracts';
import {
  Banner,
  Button,
  Input,
  KanbanBoard,
  ModeGate,
  Select,
  Table,
  type KanbanCardItem,
  type KanbanColumn,
} from '@bizzos/ui';
import {
  approveAndBillTimeEntry,
  computeBillableTimeTotal,
  moveKanbanTask,
  validateNewProject,
  validateNewTask,
  validateTimeEntry,
  type OpsViewerRole,
  type ProjectRecord,
  type TimeEntryRecord,
} from './operations-logic';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const EMPLOYEE_ID = '0193a8b2-4100-7000-8000-000000000002';

const KANBAN_COLUMNS: readonly KanbanColumn[] = [
  { id: 'todo', title: 'To Do' },
  { id: 'in_progress', title: 'In Progress' },
  { id: 'done', title: 'Done' },
];

const INITIAL_PROJECTS: readonly ProjectRecord[] = [
  {
    id: '0193a8b2-6100-7000-8000-000000000001',
    code: 'PRJ-2026-01',
    name: 'Warehouse Automation Rollout',
    billingRate: '1800.00',
    currencyCode: 'INR',
  },
];

const INITIAL_TASKS: readonly KanbanCardItem[] = [
  {
    id: 'tsk-1',
    title: 'Calibrate barcode scanners',
    columnId: 'todo',
    owner: 'Rohan Mehta',
    dueDate: '2026-12-27',
  },
  {
    id: 'tsk-2',
    title: 'Configure dock staging SOP',
    columnId: 'in_progress',
    owner: 'Neha Joshi',
    dueDate: '2026-12-26',
  },
];

const INITIAL_TIME_ENTRIES: readonly TimeEntryRecord[] = [
  {
    id: 'te-1',
    projectId: INITIAL_PROJECTS[0]?.id ?? '',
    employeeName: 'Rohan Mehta',
    workDate: '2026-12-23',
    hours: '4.5',
    billable: true,
    status: 'submitted',
    idempotencyKey: 'te-2026-12-23-rohan-1',
  },
];

export default function OperationsPage() {
  const [role, setRole] = useState<OpsViewerRole>('ops_manager');
  const [projects, setProjects] = useState<readonly ProjectRecord[]>(INITIAL_PROJECTS);
  const [tasks, setTasks] = useState<readonly KanbanCardItem[]>(INITIAL_TASKS);
  const [timeEntries, setTimeEntries] = useState<readonly TimeEntryRecord[]>(INITIAL_TIME_ENTRIES);

  const [projectCode, setProjectCode] = useState('');
  const [projectName, setProjectName] = useState('');
  const [billingRate, setBillingRate] = useState('1800.00');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState('2026-12-30');

  const [hours, setHours] = useState('2.5');
  const [workDate, setWorkDate] = useState('2026-12-24');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activeProject = projects[0];
  const billableTotal = activeProject
    ? computeBillableTimeTotal(timeEntries, activeProject.billingRate, activeProject.currencyCode)
    : null;

  function handleMoveCard(cardId: string, targetColumnId: string): void {
    const result = moveKanbanTask(tasks, cardId, targetColumnId as ProjectTaskStatus);
    if (!result.ok || !result.next) {
      setError(result.error ?? 'Unable to move task.');
      return;
    }
    setError(null);
    setTasks(result.next);
    setNotice(`Moved task ${cardId} to ${targetColumnId}.`);
  }

  function handleAddTask(e: SyntheticEvent): void {
    e.preventDefault();
    if (!activeProject) return;
    const parsed = validateNewTask({
      projectId: activeProject.id,
      assigneeEmployeeId: EMPLOYEE_ID,
      title: taskTitle,
      dueDate: taskDue || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check task title.');
      return;
    }
    setError(null);
    setTasks((prev) => [
      ...prev,
      {
        id: `tsk-${String(prev.length + 1)}`,
        title: parsed.data.title,
        columnId: 'todo',
        owner: 'Rohan Mehta',
        ...(parsed.data.dueDate ? { dueDate: parsed.data.dueDate } : {}),
      },
    ]);
    setTaskTitle('');
    setNotice(`Added task "${parsed.data.title}".`);
  }

  function handleLogTime(e: SyntheticEvent): void {
    e.preventDefault();
    if (!activeProject) return;
    const key = `te-${workDate}-${String(timeEntries.length + 1)}-key`;
    const existingKeys = new Set(timeEntries.map((t) => t.idempotencyKey));
    const check = validateTimeEntry(
      {
        projectId: activeProject.id,
        employeeId: EMPLOYEE_ID,
        workDate,
        hours,
        billable: true,
        idempotencyKey: key,
      },
      existingKeys,
    );
    if (!check.ok) {
      setError(check.error ?? 'Invalid time entry.');
      return;
    }
    setError(null);
    setTimeEntries((prev) => [
      {
        id: `te-${String(prev.length + 1)}`,
        projectId: activeProject.id,
        employeeName: 'Rohan Mehta',
        workDate,
        hours,
        billable: true,
        status: 'submitted',
        idempotencyKey: key,
      },
      ...prev,
    ]);
    setNotice(`Logged ${hours} billable hours for ${workDate}.`);
  }

  function handleTimeAction(entry: TimeEntryRecord, action: 'approve' | 'bill'): void {
    const result = approveAndBillTimeEntry(entry, role, action);
    if (!result.ok || !result.next) {
      setError(result.error ?? 'Action failed.');
      return;
    }
    const nextEntry = result.next;
    setError(null);
    setTimeEntries((prev) => prev.map((item) => (item.id === entry.id ? nextEntry : item)));
    setNotice(`Time entry ${nextEntry.id} is now ${nextEntry.status}.`);
  }

  function handleAddProject(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = validateNewProject({
      legalEntityId: LEGAL_ENTITY_ID,
      code: projectCode,
      name: projectName,
      billingRate,
      currencyCode: 'INR',
      startDate: '2026-12-25',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check project code and name.');
      return;
    }
    const seq = String(projects.length + 1).padStart(4, '0');
    setError(null);
    setProjects((prev) => [
      {
        id: `0193a8b2-6100-7000-8000-00000000${seq}`,
        code: parsed.data.code,
        name: parsed.data.name,
        billingRate: parsed.data.billingRate ?? '0.00',
        currencyCode: parsed.data.currencyCode ?? 'INR',
      },
      ...prev,
    ]);
    setProjectCode('');
    setProjectName('');
    setNotice(`Created project ${parsed.data.code} — ${parsed.data.name}.`);
  }

  return (
    <div className="space-y-8" data-testid="operations-page">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            Operations &amp; Projects
          </h1>
          <p className="text-sm text-slate-600">
            Project task board, auditable status transitions, and billable time approvals.
          </p>
        </div>
        <div className="w-56">
          <Select
            label="Role scope"
            value={role}
            onChange={(e) => {
              setRole(e.target.value as OpsViewerRole);
              setError(null);
            }}
            options={[
              { value: 'ops_manager', label: 'Operations Manager' },
              { value: 'contributor', label: 'Contributor' },
            ]}
          />
        </div>
      </header>

      {error ? <Banner variant="error" title="Action blocked" description={error} /> : null}
      {notice ? <Banner variant="success" title="Updated" description={notice} /> : null}

      <section aria-label="Project Kanban" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-950">
            {activeProject ? `${activeProject.code} · ${activeProject.name}` : 'Tasks'}
          </h2>
          {billableTotal ? (
            <span className="font-mono text-sm font-medium tabular-nums text-slate-900">
              Approved billable: {billableTotal}
            </span>
          ) : null}
        </div>

        <KanbanBoard columns={KANBAN_COLUMNS} items={tasks} onMoveCard={handleMoveCard} />

        <form
          onSubmit={handleAddTask}
          className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-5 sm:grid-cols-3"
        >
          <Input
            label="Task title"
            value={taskTitle}
            onChange={(e) => {
              setTaskTitle(e.target.value);
            }}
            placeholder="Verify safety interlocks"
            required
          />
          <Input
            label="Due date"
            value={taskDue}
            onChange={(e) => {
              setTaskDue(e.target.value);
            }}
          />
          <div className="flex items-end">
            <Button type="submit" size="sm">
              Add task
            </Button>
          </div>
        </form>
      </section>

      <ModeGate minMode="professional">
        <section aria-label="Time tracking and billing" className="space-y-4">
          <h2 className="text-base font-semibold text-slate-950">Time Entries &amp; Billing</h2>
          <Table
            caption="Project time entries"
            rows={timeEntries}
            rowKey={(t) => t.id}
            columns={[
              { key: 'emp', header: 'Team Member', renderCell: (t) => t.employeeName },
              { key: 'date', header: 'Date', renderCell: (t) => t.workDate },
              { key: 'hours', header: 'Hours', align: 'right', renderCell: (t) => t.hours },
              { key: 'status', header: 'Status', renderCell: (t) => t.status },
              {
                key: 'actions',
                header: 'Approval',
                align: 'right',
                renderCell: (t) => (
                  <div className="flex justify-end gap-2">
                    {t.status === 'submitted' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          handleTimeAction(t, 'approve');
                        }}
                      >
                        Approve
                      </Button>
                    ) : null}
                    {t.status === 'approved' ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          handleTimeAction(t, 'bill');
                        }}
                      >
                        Mark billed
                      </Button>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />

          <form
            onSubmit={handleLogTime}
            className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-5 sm:grid-cols-3"
          >
            <Input
              label="Work date"
              value={workDate}
              onChange={(e) => {
                setWorkDate(e.target.value);
              }}
              required
            />
            <Input
              label="Billable hours"
              value={hours}
              onChange={(e) => {
                setHours(e.target.value);
              }}
              required
            />
            <div className="flex items-end">
              <Button type="submit" variant="secondary" size="sm">
                Log time entry
              </Button>
            </div>
          </form>
        </section>
      </ModeGate>

      <ModeGate minMode="enterprise">
        <section aria-label="New project" className="space-y-4">
          <h2 className="text-base font-semibold text-slate-950">Create Project</h2>
          <form
            onSubmit={handleAddProject}
            className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-5 sm:grid-cols-4"
          >
            <Input
              label="Project code"
              value={projectCode}
              onChange={(e) => {
                setProjectCode(e.target.value);
              }}
              placeholder="PRJ-2026-02"
              required
            />
            <Input
              label="Project name"
              value={projectName}
              onChange={(e) => {
                setProjectName(e.target.value);
              }}
              placeholder="Cold Chain Expansion"
              required
            />
            <Input
              label="Hourly rate (INR)"
              value={billingRate}
              onChange={(e) => {
                setBillingRate(e.target.value);
              }}
              required
            />
            <div className="flex items-end">
              <Button type="submit" variant="secondary" size="sm">
                Create project
              </Button>
            </div>
          </form>
        </section>
      </ModeGate>
    </div>
  );
}
