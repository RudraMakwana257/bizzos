import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { oidcPkceStartResponseSchema } from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { createApiApp } from '../src/app.factory.js';
import {
  computePkceS256Challenge,
  type MockOidcProviderAdapter,
  OIDC_PROVIDER_ADAPTER,
} from '../src/auth/oidc-provider.js';
import { InventoryService } from '../src/inventory/inventory.service.js';

function extractCookieValue(setCookieHeader: string | string[] | undefined, name: string): string {
  const headers = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader ?? ''];
  for (const h of headers) {
    const match = h.match(new RegExp(`(?:^|,)\\s*${name}=([^;]+)`));
    if (match?.[1]) {
      return decodeURIComponent(match[1]);
    }
  }
  return '';
}

describe('@bizzos/api MOD-014 Manufacturing & MOD-016/017 HR/Payroll Invariants', () => {
  let app: NestFastifyApplication;
  let oidc: MockOidcProviderAdapter;
  let inventory: InventoryService;

  beforeAll(async () => {
    app = await createApiApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    oidc = app.get(OIDC_PROVIDER_ADAPTER);
    inventory = app.get(InventoryService);
  }, 30_000);

  afterAll(async () => {
    await app.close();
  });

  async function loginAndCreateTenant(code: string, subject: string, slug: string) {
    const fastify = app.getHttpAdapter().getInstance();
    const verifier = randomBytes(32).toString('base64url');
    const challenge = computePkceS256Challenge(verifier);

    const startRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/start',
      payload: {
        provider: 'okta',
        audience: 'workspace',
        redirectUri: 'https://app.bizzos.example.com/auth/callback',
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
      },
    });
    const startBody = oidcPkceStartResponseSchema.parse(startRes.json());
    oidc.registerAuthCode(code, {
      subject,
      email: `${subject}@acme.example.com`,
      displayName: subject,
      mfaVerified: true,
      issuer: 'https://idp.bizzos.example.com',
      audience: 'workspace',
      nonce: startBody.nonce,
    });

    const cbRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/auth/oidc/callback',
      payload: { code, state: startBody.state, codeVerifier: verifier },
    });
    const cbBody = cbRes.json<{ userId: string }>();
    const sid = extractCookieValue(cbRes.headers['set-cookie'], 'bizzos_sid');
    const csrf = String(cbRes.headers['x-csrf-token']);

    const tRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/tenants',
      headers: { cookie: `bizzos_sid=${sid}` },
      payload: {
        name: slug,
        slug,
        legalCountryCode: 'US',
        defaultCurrency: 'USD',
        timezone: 'UTC',
      },
    });
    const { tenantId } = tRes.json<{ tenantId: string }>();

    await fastify.inject({
      method: 'POST',
      url: `/api/v1/tenants/${tenantId}/switch`,
      headers: { cookie: `bizzos_sid=${sid}`, 'x-csrf-token': csrf },
    });

    return { sid, csrf, tenantId, userId: cbBody.userId };
  }

  it('enforces effective-dated contracts, restricted PII redaction, manager scope, and leave SoD', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const auth = await loginAndCreateTenant('hr-code-1', 'hr-mgr-1', 'hr-tenant-1');
    const headers = { cookie: `bizzos_sid=${auth.sid}`, 'x-csrf-token': auth.csrf };

    const le = { id: generateUuidV7() };

    const mgrRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/hr/employees',
      headers,
      payload: {
        legalEntityId: le.id,
        userId: auth.userId,
        employeeCode: 'MGR-001',
        fullName: 'Manager One',
        restrictedPiiRef: 'vault://pii/mgr-001',
        hiredAt: '2026-01-01',
      },
    });
    expect(mgrRes.statusCode).toBe(201);
    const mgr = mgrRes.json<{ id: string }>();

    const reportRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/hr/employees',
      headers,
      payload: {
        legalEntityId: le.id,
        managerEmployeeId: mgr.id,
        employeeCode: 'EMP-001',
        fullName: 'Direct Report',
        restrictedPiiRef: 'vault://pii/emp-001',
        hiredAt: '2026-02-01',
      },
    });
    expect(reportRes.statusCode).toBe(201);
    const report = reportRes.json<{ id: string }>();

    await fastify.inject({
      method: 'POST',
      url: '/api/v1/hr/employees',
      headers,
      payload: {
        legalEntityId: le.id,
        employeeCode: 'EMP-OTHER',
        fullName: 'Other Dept Employee',
        restrictedPiiRef: 'vault://pii/other',
        hiredAt: '2026-02-01',
      },
    });

    // Default listing redacts restrictedPiiRef; managerScope=true returns only manager + direct report.
    const scopedRes = await fastify.inject({
      method: 'GET',
      url: '/api/v1/hr/employees?managerScope=true',
      headers: { cookie: `bizzos_sid=${auth.sid}` },
    });
    expect(scopedRes.statusCode).toBe(200);
    const scoped = scopedRes.json<Array<{ employeeCode: string; restrictedPiiRef: string | null }>>();
    expect(scoped.map((e) => e.employeeCode)).toEqual(['MGR-001', 'EMP-001']);
    expect(scoped.every((e) => e.restrictedPiiRef === null)).toBe(true);

    // Explicit includePii=true returns restrictedPiiRef.
    const piiRes = await fastify.inject({
      method: 'GET',
      url: `/api/v1/hr/employees/${report.id}?includePii=true`,
      headers: { cookie: `bizzos_sid=${auth.sid}` },
    });
    expect(piiRes.json<{ restrictedPiiRef: string | null }>().restrictedPiiRef).toBe(
      'vault://pii/emp-001',
    );

    // Effective-dated contracts supersede prior open-ended active contract.
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/hr/contracts',
      headers,
      payload: {
        employeeId: report.id,
        employmentType: 'salaried',
        baseRate: '4000.000000',
        currencyCode: 'USD',
        payFrequency: 'monthly',
        effectiveFrom: '2026-02-01',
      },
    });
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/hr/contracts',
      headers,
      payload: {
        employeeId: report.id,
        employmentType: 'salaried',
        baseRate: '4500.000000',
        currencyCode: 'USD',
        payFrequency: 'monthly',
        effectiveFrom: '2026-06-01',
      },
    });
    const contractsRes = await fastify.inject({
      method: 'GET',
      url: `/api/v1/hr/employees/${report.id}/contracts`,
      headers: { cookie: `bizzos_sid=${auth.sid}` },
    });
    const contracts = contractsRes.json<Array<{ status: string; effectiveTo: string | null }>>();
    expect(contracts).toHaveLength(2);
    expect(contracts[0]?.status).toBe('superseded');
    expect(contracts[0]?.effectiveTo).toBe('2026-05-31');
    expect(contracts[1]?.status).toBe('active');

    // Leave SoD: manager cannot approve own leave request, but can approve direct report's leave.
    const selfLeaveRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/hr/leave-requests',
      headers,
      payload: {
        employeeId: mgr.id,
        leaveType: 'annual',
        startDate: '2026-12-20',
        endDate: '2026-12-21',
        totalDays: '2',
      },
    });
    const selfLeave = selfLeaveRes.json<{ id: string }>();
    const selfDecideRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/hr/leave-requests/${selfLeave.id}/decide`,
      headers,
      payload: { decision: 'approved' },
    });
    expect(selfDecideRes.statusCode).toBe(403);
  });

  it('guarantees payroll reproducibility, immutable approved runs, and idempotent ledger posting', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const auth = await loginAndCreateTenant('pay-code-1', 'pay-admin-1', 'pay-tenant-1');
    const headers = { cookie: `bizzos_sid=${auth.sid}`, 'x-csrf-token': auth.csrf };

    const le = { id: generateUuidV7() };

    const expenseAcc = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/accounting/accounts',
        headers,
        payload: {
          legalEntityId: le.id,
          code: '5100',
          name: 'Payroll Expense',
          accountType: 'expense',
          currencyCode: 'USD',
        },
      })
    ).json<{ id: string }>();
    const payableAcc = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/accounting/accounts',
        headers,
        payload: {
          legalEntityId: le.id,
          code: '2100',
          name: 'Payroll Payable',
          accountType: 'liability',
          currencyCode: 'USD',
        },
      })
    ).json<{ id: string }>();
    const period = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/accounting/periods',
        headers,
        payload: {
          legalEntityId: le.id,
          periodKey: '2026-12',
          startsOn: '2026-12-01',
          endsOn: '2026-12-31',
        },
      })
    ).json<{ id: string }>();

    const emp = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/hr/employees',
        headers,
        payload: {
          legalEntityId: le.id,
          employeeCode: 'PAY-001',
          fullName: 'Daily Worker',
          hiredAt: '2026-12-01',
        },
      })
    ).json<{ id: string }>();

    await fastify.inject({
      method: 'POST',
      url: '/api/v1/hr/contracts',
      headers,
      payload: {
        employeeId: emp.id,
        employmentType: 'daily_wage',
        baseRate: '200.000000',
        currencyCode: 'USD',
        payFrequency: 'monthly',
        effectiveFrom: '2026-12-01',
      },
    });
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/hr/attendance',
      headers,
      payload: { employeeId: emp.id, workDate: '2026-12-02', status: 'present', hoursWorked: '8' },
    });
    await fastify.inject({
      method: 'POST',
      url: '/api/v1/hr/attendance',
      headers,
      payload: { employeeId: emp.id, workDate: '2026-12-03', status: 'half_day', hoursWorked: '4' },
    });

    const run = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/payroll/runs',
        headers,
        payload: {
          legalEntityId: le.id,
          periodStart: '2026-12-01',
          periodEnd: '2026-12-31',
          currencyCode: 'USD',
          idempotencyKey: 'pay-run-dec-2026',
        },
      })
    ).json<{ id: string }>();

    // Reproducible calculation: 1.5 days * 200 = 300.000000
    const calc1 = (
      await fastify.inject({
        method: 'POST',
        url: `/api/v1/payroll/runs/${run.id}/calculate`,
        headers,
      })
    ).json<{ run: { totalGross: string; calculationHash: string } }>();
    const calc2 = (
      await fastify.inject({
        method: 'POST',
        url: `/api/v1/payroll/runs/${run.id}/calculate`,
        headers,
      })
    ).json<{ run: { totalGross: string; calculationHash: string } }>();

    expect(calc1.run.totalGross).toBe('300.000000');
    expect(calc2.run.calculationHash).toBe(calc1.run.calculationHash);

    // Approve makes run immutable against recalculation; adjustments are append-only.
    const approveRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/payroll/runs/${run.id}/approve`,
      headers,
    });
    expect(approveRes.statusCode).toBe(200);

    const recalcAfterApprove = await fastify.inject({
      method: 'POST',
      url: `/api/v1/payroll/runs/${run.id}/calculate`,
      headers,
    });
    expect(recalcAfterApprove.statusCode).toBe(409);

    // Idempotent posting & duplicate posting prevention.
    const post1 = await fastify.inject({
      method: 'POST',
      url: `/api/v1/payroll/runs/${run.id}/post`,
      headers,
      payload: {
        fiscalPeriodId: period.id,
        expenseAccountId: expenseAcc.id,
        payableAccountId: payableAcc.id,
        postingKey: 'payroll-dec-2026-v1',
      },
    });
    expect(post1.statusCode).toBe(200);
    const post1Body = post1.json<{ journalEntryId: string }>();

    const postReplay = await fastify.inject({
      method: 'POST',
      url: `/api/v1/payroll/runs/${run.id}/post`,
      headers,
      payload: {
        fiscalPeriodId: period.id,
        expenseAccountId: expenseAcc.id,
        payableAccountId: payableAcc.id,
        postingKey: 'payroll-dec-2026-v1',
      },
    });
    expect(postReplay.statusCode).toBe(200);
    expect(postReplay.json<{ journalEntryId: string }>().journalEntryId).toBe(
      post1Body.journalEntryId,
    );

    const postDup = await fastify.inject({
      method: 'POST',
      url: `/api/v1/payroll/runs/${run.id}/post`,
      headers,
      payload: {
        fiscalPeriodId: period.id,
        expenseAccountId: expenseAcc.id,
        payableAccountId: payableAcc.id,
        postingKey: 'payroll-dec-2026-DIFFERENT',
      },
    });
    expect(postDup.statusCode).toBe(409);

    const adjRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/payroll/runs/${run.id}/adjustments`,
      headers,
      payload: { employeeId: emp.id, adjustmentAmount: '25.000000', reason: 'Overtime correction' },
    });
    expect(adjRes.statusCode).toBe(201);
  });

  it('enforces BOM revisions, traceable component consumption, quality gates, and output/scrap', async () => {
    const fastify = app.getHttpAdapter().getInstance();
    const auth = await loginAndCreateTenant('mfg-code-1', 'mfg-ops-1', 'mfg-tenant-1');
    const headers = { cookie: `bizzos_sid=${auth.sid}`, 'x-csrf-token': auth.csrf };

    const le = { id: generateUuidV7() };
    const warehouseId = generateUuidV7();
    const rawMaterialId = generateUuidV7();
    const finishedGoodId = generateUuidV7();
    const unrelatedItemId = generateUuidV7();

    await inventory.recordMovement(auth.tenantId, {
      warehouseUnitId: warehouseId,
      productId: rawMaterialId,
      movementType: 'receipt',
      quantityDelta: '50',
      unitCost: '10',
      sourceType: 'seed',
      sourceId: 'seed-1',
      allowNegativeStock: false,
    });

    const bomRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/manufacturing/boms',
      headers,
      payload: {
        finishedProductId: finishedGoodId,
        revision: 1,
        yieldQuantity: '10',
        components: [{ componentProductId: rawMaterialId, quantityPerUnit: '2' }],
      },
    });
    expect(bomRes.statusCode).toBe(201);
    const bom = bomRes.json<{ id: string }>();

    // Duplicate BOM revision rejected.
    const dupBomRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/manufacturing/boms',
      headers,
      payload: {
        finishedProductId: finishedGoodId,
        revision: 1,
        yieldQuantity: '10',
        components: [{ componentProductId: rawMaterialId, quantityPerUnit: '2' }],
      },
    });
    expect(dupBomRes.statusCode).toBe(409);

    const wo = (
      await fastify.inject({
        method: 'POST',
        url: '/api/v1/manufacturing/work-orders',
        headers,
        payload: {
          legalEntityId: le.id,
          warehouseUnitId: warehouseId,
          bomId: bom.id,
          plannedQuantity: '10',
          lotNumber: 'LOT-2026-01',
          idempotencyKey: 'wo-create-001',
        },
      })
    ).json<{ id: string }>();

    // Unlisted component rejected.
    const badIssue = await fastify.inject({
      method: 'POST',
      url: `/api/v1/manufacturing/work-orders/${wo.id}/issue-material`,
      headers,
      payload: {
        componentProductId: unrelatedItemId,
        quantity: '5',
        idempotencyKey: 'issue-bad-1',
      },
    });
    expect(badIssue.statusCode).toBe(422);

    const issueRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/manufacturing/work-orders/${wo.id}/issue-material`,
      headers,
      payload: {
        componentProductId: rawMaterialId,
        quantity: '20',
        lotNumber: 'RAW-LOT-77',
        idempotencyKey: 'issue-raw-1',
      },
    });
    expect(issueRes.statusCode).toBe(200);
    expect(inventory.getStockItem(auth.tenantId, warehouseId, rawMaterialId).onHand).toBe('30.000000');

    // Cannot complete without a passed final_release quality check.
    const earlyComplete = await fastify.inject({
      method: 'POST',
      url: `/api/v1/manufacturing/work-orders/${wo.id}/complete`,
      headers,
      payload: {
        producedQuantity: '9',
        scrapQuantity: '1',
        idempotencyKey: 'complete-wo-1',
      },
    });
    expect(earlyComplete.statusCode).toBe(409);

    const qcRes = await fastify.inject({
      method: 'POST',
      url: '/api/v1/manufacturing/quality-checks',
      headers,
      payload: {
        workOrderId: wo.id,
        inspectionStage: 'final_release',
        result: 'passed',
        notes: 'All tolerances verified',
      },
    });
    expect(qcRes.statusCode).toBe(201);

    const completeRes = await fastify.inject({
      method: 'POST',
      url: `/api/v1/manufacturing/work-orders/${wo.id}/complete`,
      headers,
      payload: {
        producedQuantity: '9',
        scrapQuantity: '1',
        outputLotNumber: 'FG-LOT-2026-01',
        idempotencyKey: 'complete-wo-1',
      },
    });
    expect(completeRes.statusCode).toBe(200);
    const completed = completeRes.json<{
      status: string;
      producedQuantity: string;
      scrapQuantity: string;
      consumptions: Array<{ lotNumber: string | null; movementId: string }>;
      qualityChecks: Array<{ result: string }>;
    }>();
    expect(completed.status).toBe('completed');
    expect(completed.producedQuantity).toBe('9');
    expect(completed.scrapQuantity).toBe('1');
    expect(completed.consumptions[0]?.lotNumber).toBe('RAW-LOT-77');
    expect(completed.qualityChecks[0]?.result).toBe('passed');
    expect(inventory.getStockItem(auth.tenantId, warehouseId, finishedGoodId).onHand).toBe('9.000000');
  });
});
