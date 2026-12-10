# Project Management System (PMS) — Complete Architecture & Implementation Spec

## 1. Business Scenario & Core Requirements

This Project Management System (PMS) is designed for agencies and service teams handling international client engagements with bespoke project-based compensation and semi-annual financial auditing:

1. **Client-Centric Project Tracking:** Every project is registered under a normalized `Client` record so leadership can immediately view all projects awarded by a specific client, along with cumulative revenue, payouts, and profit margins.
2. **Manual Project Setup & FX Locking:** Although initial estimates use hourly calculations (`estimated_hours × hourly_client_rate`), the final quoted project cost and currency exchange rate are **manually entered during project setup** and locked on the project record to prevent historical profit distortion.
3. **Project-Specific Fixed Team Pay:** Employees do not earn a uniform global rate across projects. During project setup, each assigned team member receives a negotiated **Project Base Pay** (fixed lump sum) specific to that project.
4. **Last-Minute Client Changes (Variable Pay):** When a client requests last-minute changes, the request is isolated as a `ChangeRequest`. Only the subset of employees assigned to execute that change receive a separate differential payout (**Last-Minute Change Pay**), which can be a flat rush fee or an hourly rate.
5. **Unified Project Contributor & Payout Visibility:** On any project's detail page, managers can see every contributor (both core team members and specialists brought in solely for last-minute changes), itemized by `Project Base Pay`, `Last-Minute Change Pay`, and `Total Paid`.
6. **6-Month Audit & Profitability Engine:** Every assignment, change request, time log, and payout is recorded to generate 6-month audit reports evaluating **Client Profitability / Scope Creep** and **Employee Performance / ROI**.

---

## 2. End-to-End Lifecycle Phases

### Phase 1: Client Registration & Manual Project Setup
* Select an existing client from the `clients` master table (or create a new client profile) so all projects group under `client_id`.
* Enter `estimated_hours` and `hourly_client_rate` for baseline scoping.
* Manually input `manual_project_cost` (in the client's foreign currency, e.g., `USD`) and `manual_exchange_rate` (to the company's base reporting currency, e.g., `INR`).
* Lock `base_revenue_locked = manual_project_cost × manual_exchange_rate` at project creation.

### Phase 2: Core Team Allocation & Project-Specific Fixed Pay
* Assign core team members via `project_assignments`.
* Define each employee's bespoke `fixed_pay_amount` (in base currency) and `allocated_hours` for that specific project.
* Log `PROJECT_BASE_PAY` entries into the `payout_ledger`.

### Phase 3: Last-Minute Client Changes (Variable Pay)
* Create a `change_requests` record whenever a client requests mid-project or last-minute modifications.
* Mark whether the change is **Billable** (`is_billable = true` with `client_extra_fee`, converted using the project's `manual_exchange_rate`) or **Unbilled / Goodwill** (`0` added revenue).
* Assign **only the subset of employees** working on the change via `change_request_assignments` with their differential `extra_pay_amount` (`FLAT` or `HOURLY`), logging `LAST_MINUTE_CHANGE_PAY` in the `payout_ledger`.

### Phase 4: Unified Project Roster & Time Tracking
* Track daily hours in `time_logs` tagged with `work_type` (`BASELINE` vs. `CHANGE_REQUEST`).
* Merge `project_assignments` and `change_request_assignments` by `employee_id` on the project view so both core staff and variable-only specialists appear in one unified compensation table.

### Phase 5: 6-Month Audit Report
* Aggregate all projects, change requests, time logs, and payouts over a 6-month window (`H1` / `H2` or custom 180-day range) to produce:
  * **Client Audit:** Total revenue, total delivery cost, net profit, margin %, and unbilled change-request ratio.
  * **Employee Audit:** Base pay earned, last-minute change pay earned, total compensation, effective hourly cost, baseline estimation accuracy, and last-minute change count.

---

## 3. Complete Database Schema (`schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum ProjectStatus {
  PLANNING
  ACTIVE
  ON_HOLD
  COMPLETED
  CANCELLED
}

enum ChangePayModel {
  FLAT
  HOURLY
}

enum WorkType {
  BASELINE
  CHANGE_REQUEST
}

enum PayoutType {
  PROJECT_BASE_PAY
  LAST_MINUTE_CHANGE_PAY
}

enum PayoutStatus {
  PENDING
  APPROVED
  PAID
}

// 1. Master Client Directory (Groups all projects awarded by a specific client)
model Client {
  id              String    @id @default(uuid())
  clientName      String
  companyName     String?
  country         String
  defaultCurrency String    @default("USD")
  email           String?
  projects        Project[]
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  @@index([clientName])
}

// 2. Employee Directory
model Employee {
  id                     String                    @id @default(uuid())
  employeeCode           String                    @unique
  fullName               String
  role                   String
  department             String?
  isActive               Boolean                   @default(true)
  projectAssignments     ProjectAssignment[]
  changeRequestAssignees ChangeRequestAssignment[]
  timeLogs               TimeLog[]
  payouts                PayoutLedger[]
  createdAt              DateTime                  @default(now())
  updatedAt              DateTime                  @updatedAt
}

// 3. Projects (Tied to a Client, with manual setup cost & locked FX rate)
model Project {
  id                  String              @id @default(uuid())
  projectCode         String              @unique
  title               String
  clientId            String
  client              Client              @relation(fields: [clientId], references: [id], onDelete: Restrict)

  // Manual Setup Financials (Entered manually at project creation)
  currencyCode        String              // Client billing currency (e.g., USD, EUR)
  estimatedHours      Decimal             @db.Decimal(10, 2)
  hourlyClientRate    Decimal             @db.Decimal(12, 2)
  manualProjectCost   Decimal             @db.Decimal(14, 2) // Manual quoted total in client currency
  manualExchangeRate  Decimal             @db.Decimal(12, 4) // Manual FX rate to base currency
  baseRevenueLocked   Decimal             @db.Decimal(14, 2) // manualProjectCost * manualExchangeRate

  status              ProjectStatus       @default(PLANNING)
  startDate           DateTime
  endDate             DateTime?

  assignments         ProjectAssignment[]
  changeRequests      ChangeRequest[]
  timeLogs            TimeLog[]
  payouts             PayoutLedger[]
  createdAt           DateTime            @default(now())
  updatedAt           DateTime            @updatedAt

  @@index([clientId])
  @@index([status, startDate])
}

// 4. Core Team Assignments (Project-specific fixed pay set during project setup)
model ProjectAssignment {
  id             String       @id @default(uuid())
  projectId      String
  project        Project      @relation(fields: [projectId], references: [id], onDelete: Cascade)
  employeeId     String
  employee       Employee     @relation(fields: [employeeId], references: [id], onDelete: Restrict)

  assignedRole   String
  allocatedHours Decimal      @db.Decimal(10, 2)
  fixedPayAmount Decimal      @db.Decimal(14, 2) // Bespoke fixed pay for THIS project (base currency)
  payoutStatus   PayoutStatus @default(PENDING)
  assignedAt     DateTime     @default(now())

  @@unique([projectId, employeeId])
  @@index([employeeId])
}

// 5. Last-Minute Client Changes (Isolated from baseline scope)
model ChangeRequest {
  id                String                    @id @default(uuid())
  projectId         String
  project           Project                   @relation(fields: [projectId], references: [id], onDelete: Cascade)

  title             String
  description       String?
  isBillable        Boolean                   @default(true)
  clientExtraFee    Decimal                   @default(0) @db.Decimal(14, 2) // Client currency
  extraRevenueBase  Decimal                   @default(0) @db.Decimal(14, 2) // clientExtraFee * manualExchangeRate
  status            ProjectStatus             @default(ACTIVE)
  requestedAt       DateTime                  @default(now())
  completedAt       DateTime?

  assignees         ChangeRequestAssignment[]
  timeLogs          TimeLog[]
  payouts           PayoutLedger[]

  @@index([projectId])
}

// 6. Selective Staffing & Differential Pay for Last-Minute Changes
model ChangeRequestAssignment {
  id              String         @id @default(uuid())
  changeRequestId String
  changeRequest   ChangeRequest  @relation(fields: [changeRequestId], references: [id], onDelete: Cascade)
  employeeId      String
  employee        Employee       @relation(fields: [employeeId], references: [id], onDelete: Restrict)

  payModel        ChangePayModel @default(FLAT)
  hoursWorked     Decimal        @default(0) @db.Decimal(10, 2)
  rateOrFlatFee   Decimal        @db.Decimal(14, 2)
  extraPayAmount  Decimal        @db.Decimal(14, 2) // Differential variable pay (base currency)
  payoutStatus    PayoutStatus   @default(PENDING)
  assignedAt      DateTime       @default(now())

  @@unique([changeRequestId, employeeId])
  @@index([employeeId])
}

// 7. Time Logs (Separates baseline work from last-minute change work)
model TimeLog {
  id              String         @id @default(uuid())
  projectId       String
  project         Project        @relation(fields: [projectId], references: [id], onDelete: Cascade)
  employeeId      String
  employee        Employee       @relation(fields: [employeeId], references: [id], onDelete: Restrict)
  changeRequestId String?
  changeRequest   ChangeRequest? @relation(fields: [changeRequestId], references: [id], onDelete: SetNull)

  workType        WorkType       @default(BASELINE)
  hoursLogged     Decimal        @db.Decimal(8, 2)
  loggedDate      DateTime

  @@index([projectId, employeeId])
  @@index([loggedDate])
}

// 8. Immutable Payout Ledger (Source of truth for 6-month financial audits)
model PayoutLedger {
  id              String         @id @default(uuid())
  employeeId      String
  employee        Employee       @relation(fields: [employeeId], references: [id], onDelete: Restrict)
  projectId       String
  project         Project        @relation(fields: [projectId], references: [id], onDelete: Restrict)
  changeRequestId String?
  changeRequest   ChangeRequest? @relation(fields: [changeRequestId], references: [id], onDelete: SetNull)

  payoutType      PayoutType     // PROJECT_BASE_PAY vs LAST_MINUTE_CHANGE_PAY
  amountBase      Decimal        @db.Decimal(14, 2)
  status          PayoutStatus   @default(PENDING)
  approvedAt      DateTime?
  paidAt          DateTime?
  createdAt       DateTime       @default(now())

  @@index([employeeId, paidAt])
  @@index([projectId])
}
```

---

## 4. Backend REST API Contract

### Clients & Client Project History
* `POST /api/clients` — Create a new international client (`clientName`, `companyName`, `country`, `defaultCurrency`).
* `GET /api/clients` — Search clients for project setup dropdowns.
* `GET /api/clients/:clientId/projects` — Retrieve all projects given by that specific client with aggregated revenue, payouts, and margin.

### Manual Project Setup & Fixed Team Pay
* `POST /api/projects` — Create a project under `clientId` with manual `estimatedHours`, `hourlyClientRate`, `manualProjectCost`, and `manualExchangeRate`, locking `baseRevenueLocked`.
* `POST /api/projects/:projectId/assignments` — Assign core team members with bespoke `fixedPayAmount` and `allocatedHours`, inserting `PROJECT_BASE_PAY` into `PayoutLedger`.
* `PATCH /api/projects/:projectId/assignments/:assignmentId` — Update fixed pay or payout status (`PENDING` $\rightarrow$ `APPROVED` $\rightarrow$ `PAID`).

### Last-Minute Client Changes & Differential Pay
* `POST /api/projects/:projectId/change-requests` — Record a last-minute client change (`title`, `isBillable`, `clientExtraFee`) and compute `extraRevenueBase = clientExtraFee × project.manualExchangeRate`.
* `POST /api/change-requests/:crId/assignments` — Assign **only the subset of employees** working on the change request with their differential `extraPayAmount` (`FLAT` or `HOURLY`) and insert `LAST_MINUTE_CHANGE_PAY` into `PayoutLedger`.
* `GET /api/projects/:projectId/change-requests` — List all change requests for a project with client fees and employee payouts.

### Unified Project Payouts & 6-Month Audit
* `GET /api/projects/:projectId/team-payouts` — Merge fixed base pay and variable change-request pay per employee for the project detail screen.
* `POST /api/time-logs` — Record employee hours tagged as `BASELINE` or `CHANGE_REQUEST`.
* `GET /api/audits/six-month?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD` — Generate the semi-annual **Client Profitability** and **Employee ROI** report.

---

## 5. TypeScript Service Implementation (`pms.service.ts`)

```typescript
import { PrismaClient, Prisma, ChangePayModel } from '@prisma/client';

const prisma = new PrismaClient();

export interface CreateProjectInput {
  clientId: string;
  projectCode: string;
  title: string;
  currencyCode: string;
  estimatedHours: number;
  hourlyClientRate: number;
  manualProjectCost: number;   // Manually entered during project setup
  manualExchangeRate: number;  // Manually entered during project setup
  startDate: string;
}

/**
 * Phase 1: Create project under a specific client with manual cost & locked FX rate
 */
export async function createProjectWithManualSetup(input: CreateProjectInput) {
  const manualCost = new Prisma.Decimal(input.manualProjectCost);
  const manualFx = new Prisma.Decimal(input.manualExchangeRate);
  const baseRevenueLocked = manualCost.mul(manualFx).toDecimalPlaces(2);

  return prisma.project.create({
    data: {
      clientId: input.clientId,
      projectCode: input.projectCode,
      title: input.title,
      currencyCode: input.currencyCode,
      estimatedHours: new Prisma.Decimal(input.estimatedHours),
      hourlyClientRate: new Prisma.Decimal(input.hourlyClientRate),
      manualProjectCost: manualCost,
      manualExchangeRate: manualFx,
      baseRevenueLocked,
      startDate: new Date(input.startDate),
    },
    include: { client: true },
  });
}

/**
 * Phase 3: Assign subset of employees to a last-minute Change Request with differential pay
 */
export async function assignEmployeeToChangeRequest(params: {
  changeRequestId: string;
  employeeId: string;
  payModel: ChangePayModel;
  hoursWorked?: number;
  rateOrFlatFee: number;
}) {
  const cr = await prisma.changeRequest.findUniqueOrThrow({
    where: { id: params.changeRequestId },
  });

  const hours = new Prisma.Decimal(params.hoursWorked ?? 0);
  const rate = new Prisma.Decimal(params.rateOrFlatFee);
  const extraPayAmount =
    params.payModel === 'HOURLY'
      ? hours.mul(rate).toDecimalPlaces(2)
      : rate.toDecimalPlaces(2);

  return prisma.$transaction(async (tx) => {
    const assignment = await tx.changeRequestAssignment.create({
      data: {
        changeRequestId: params.changeRequestId,
        employeeId: params.employeeId,
        payModel: params.payModel,
        hoursWorked: hours,
        rateOrFlatFee: rate,
        extraPayAmount,
      },
    });

    await tx.payoutLedger.create({
      data: {
        employeeId: params.employeeId,
        projectId: cr.projectId,
        changeRequestId: cr.id,
        payoutType: 'LAST_MINUTE_CHANGE_PAY',
        amountBase: extraPayAmount,
      },
    });

    return assignment;
  });
}

/**
 * Phase 4: Unified Project View (Core Fixed Pay + Last-Minute Change Variable Pay)
 */
export async function getProjectTeamAndPayouts(projectId: string) {
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    include: {
      client: true,
      assignments: { include: { employee: true } },
      changeRequests: {
        include: {
          assignees: { include: { employee: true } },
        },
      },
      timeLogs: true,
    },
  });

  type ContributorRow = {
    employeeId: string;
    employeeCode: string;
    fullName: string;
    involvement: 'CORE_ONLY' | 'CORE_AND_VARIABLE' | 'VARIABLE_ONLY';
    baseHours: number;
    changeRequestHours: number;
    projectBasePay: number;
    lastMinuteChangePay: number;
    totalPaid: number;
    changeBreakdown: Array<{
      changeRequestId: string;
      changeTitle: string;
      payModel: string;
      extraPayAmount: number;
      payoutStatus: string;
    }>;
  };

  const contributorMap = new Map<string, ContributorRow>();

  // 1. Seed core project team (Fixed Pay)
  for (const assign of project.assignments) {
    contributorMap.set(assign.employeeId, {
      employeeId: assign.employeeId,
      employeeCode: assign.employee.employeeCode,
      fullName: assign.employee.fullName,
      involvement: 'CORE_ONLY',
      baseHours: 0,
      changeRequestHours: 0,
      projectBasePay: Number(assign.fixedPayAmount),
      lastMinuteChangePay: 0,
      totalPaid: Number(assign.fixedPayAmount),
      changeBreakdown: [],
    });
  }

  // 2. Merge last-minute change request assignees (Variable Pay)
  for (const cr of project.changeRequests) {
    for (const crAssign of cr.assignees) {
      const extraPay = Number(crAssign.extraPayAmount);
      const existing = contributorMap.get(crAssign.employeeId);

      if (existing) {
        existing.involvement = 'CORE_AND_VARIABLE';
        existing.lastMinuteChangePay += extraPay;
        existing.totalPaid += extraPay;
        existing.changeBreakdown.push({
          changeRequestId: cr.id,
          changeTitle: cr.title,
          payModel: crAssign.payModel,
          extraPayAmount: extraPay,
          payoutStatus: crAssign.payoutStatus,
        });
      } else {
        contributorMap.set(crAssign.employeeId, {
          employeeId: crAssign.employeeId,
          employeeCode: crAssign.employee.employeeCode,
          fullName: crAssign.employee.fullName,
          involvement: 'VARIABLE_ONLY',
          baseHours: 0,
          changeRequestHours: 0,
          projectBasePay: 0,
          lastMinuteChangePay: extraPay,
          totalPaid: extraPay,
          changeBreakdown: [
            {
              changeRequestId: cr.id,
              changeTitle: cr.title,
              payModel: crAssign.payModel,
              extraPayAmount: extraPay,
              payoutStatus: crAssign.payoutStatus,
            },
          ],
        });
      }
    }
  }

  // 3. Attach logged hours (Baseline vs. Change Request)
  for (const log of project.timeLogs) {
    const row = contributorMap.get(log.employeeId);
    if (!row) continue;
    if (log.workType === 'BASELINE') {
      row.baseHours += Number(log.hoursLogged);
    } else {
      row.changeRequestHours += Number(log.hoursLogged);
    }
  }

  const contributors = Array.from(contributorMap.values());
  const totalBaseRevenue = Number(project.baseRevenueLocked);
  const totalCrRevenue = project.changeRequests.reduce(
    (sum, cr) => sum + (cr.isBillable ? Number(cr.extraRevenueBase) : 0),
    0
  );
  const totalProjectRevenue = totalBaseRevenue + totalCrRevenue;
  const totalTeamPayout = contributors.reduce((sum, c) => sum + c.totalPaid, 0);
  const netProfit = totalProjectRevenue - totalTeamPayout;

  return {
    projectId: project.id,
    projectCode: project.projectCode,
    title: project.title,
    client: project.client,
    financialSummary: {
      currencyCode: project.currencyCode,
      manualExchangeRate: Number(project.manualExchangeRate),
      totalProjectRevenue,
      totalTeamPayout,
      netProfit,
      marginPercent:
        totalProjectRevenue > 0
          ? Number(((netProfit / totalProjectRevenue) * 100).toFixed(2))
          : 0,
    },
    contributors,
  };
}

/**
 * Phase 5: 6-Month Audit Report Generator (Client Profitability + Employee ROI)
 */
export async function generateSixMonthAuditReport(startDate: Date, endDate: Date) {
  const projects = await prisma.project.findMany({
    where: {
      startDate: { lte: endDate },
      OR: [{ endDate: null }, { endDate: { gte: startDate } }],
    },
    include: {
      client: true,
      assignments: { include: { employee: true } },
      changeRequests: { include: { assignees: { include: { employee: true } } } },
      timeLogs: {
        where: { loggedDate: { gte: startDate, lte: endDate } },
      },
    },
  });

  const clientAuditMap = new Map<
    string,
    {
      clientId: string;
      clientName: string;
      projectsCount: number;
      totalRevenueBase: number;
      totalBasePayouts: number;
      totalChangePayouts: number;
      totalChangeRequests: number;
      unbilledChangeRequests: number;
    }
  >();

  const employeeAuditMap = new Map<
    string,
    {
      employeeId: string;
      fullName: string;
      projectsWorked: Set<string>;
      basePayEarned: number;
      changeRequestPayEarned: number;
      allocatedBaseHours: number;
      actualBaseHours: number;
      changeRequestHours: number;
      changeRequestsHandled: number;
    }
  >();

  for (const proj of projects) {
    const crRevenue = proj.changeRequests.reduce(
      (s, cr) => s + (cr.isBillable ? Number(cr.extraRevenueBase) : 0),
      0
    );
    const basePayouts = proj.assignments.reduce((s, a) => s + Number(a.fixedPayAmount), 0);
    const crPayouts = proj.changeRequests.reduce(
      (s, cr) => s + cr.assignees.reduce((as, a) => as + Number(a.extraPayAmount), 0),
      0
    );

    const cEntry = clientAuditMap.get(proj.clientId) ?? {
      clientId: proj.clientId,
      clientName: proj.client.clientName,
      projectsCount: 0,
      totalRevenueBase: 0,
      totalBasePayouts: 0,
      totalChangePayouts: 0,
      totalChangeRequests: 0,
      unbilledChangeRequests: 0,
    };
    cEntry.projectsCount += 1;
    cEntry.totalRevenueBase += Number(proj.baseRevenueLocked) + crRevenue;
    cEntry.totalBasePayouts += basePayouts;
    cEntry.totalChangePayouts += crPayouts;
    cEntry.totalChangeRequests += proj.changeRequests.length;
    cEntry.unbilledChangeRequests += proj.changeRequests.filter((cr) => !cr.isBillable).length;
    clientAuditMap.set(proj.clientId, cEntry);

    for (const assign of proj.assignments) {
      const eEntry = employeeAuditMap.get(assign.employeeId) ?? {
        employeeId: assign.employeeId,
        fullName: assign.employee.fullName,
        projectsWorked: new Set<string>(),
        basePayEarned: 0,
        changeRequestPayEarned: 0,
        allocatedBaseHours: 0,
        actualBaseHours: 0,
        changeRequestHours: 0,
        changeRequestsHandled: 0,
      };
      eEntry.projectsWorked.add(proj.id);
      eEntry.basePayEarned += Number(assign.fixedPayAmount);
      eEntry.allocatedBaseHours += Number(assign.allocatedHours);
      employeeAuditMap.set(assign.employeeId, eEntry);
    }

    for (const cr of proj.changeRequests) {
      for (const crAssign of cr.assignees) {
        const eEntry = employeeAuditMap.get(crAssign.employeeId) ?? {
          employeeId: crAssign.employeeId,
          fullName: crAssign.employee.fullName,
          projectsWorked: new Set<string>(),
          basePayEarned: 0,
          changeRequestPayEarned: 0,
          allocatedBaseHours: 0,
          actualBaseHours: 0,
          changeRequestHours: 0,
          changeRequestsHandled: 0,
        };
        eEntry.projectsWorked.add(proj.id);
        eEntry.changeRequestPayEarned += Number(crAssign.extraPayAmount);
        eEntry.changeRequestsHandled += 1;
        employeeAuditMap.set(crAssign.employeeId, eEntry);
      }
    }

    for (const log of proj.timeLogs) {
      const eEntry = employeeAuditMap.get(log.employeeId);
      if (!eEntry) continue;
      if (log.workType === 'BASELINE') {
        eEntry.actualBaseHours += Number(log.hoursLogged);
      } else {
        eEntry.changeRequestHours += Number(log.hoursLogged);
      }
    }
  }

  const clientReport = Array.from(clientAuditMap.values()).map((c) => {
    const totalCost = c.totalBasePayouts + c.totalChangePayouts;
    const netProfit = c.totalRevenueBase - totalCost;
    return {
      ...c,
      totalCost,
      netProfit,
      profitMarginPercent:
        c.totalRevenueBase > 0
          ? Number(((netProfit / c.totalRevenueBase) * 100).toFixed(2))
          : 0,
      unbilledChangeRatioPercent:
        c.totalChangeRequests > 0
          ? Number(((c.unbilledChangeRequests / c.totalChangeRequests) * 100).toFixed(2))
          : 0,
    };
  });

  const employeeReport = Array.from(employeeAuditMap.values()).map((e) => {
    const totalEarned = e.basePayEarned + e.changeRequestPayEarned;
    const totalHours = e.actualBaseHours + e.changeRequestHours;
    return {
      employeeId: e.employeeId,
      fullName: e.fullName,
      projectsCount: e.projectsWorked.size,
      basePayEarned: e.basePayEarned,
      changeRequestPayEarned: e.changeRequestPayEarned,
      totalEarned,
      totalHours,
      effectiveHourlyCost: totalHours > 0 ? Number((totalEarned / totalHours).toFixed(2)) : 0,
      estimationAccuracyRatio:
        e.actualBaseHours > 0
          ? Number((e.allocatedBaseHours / e.actualBaseHours).toFixed(2))
          : null,
      changeRequestsHandled: e.changeRequestsHandled,
    };
  });

  return {
    auditWindow: { startDate, endDate },
    clientReport: clientReport.sort((a, b) => b.netProfit - a.netProfit),
    employeeReport: employeeReport.sort((a, b) => b.totalEarned - a.totalEarned),
  };
}
```

---

## 6. Key Financial Formulas for 6-Month Audits

* **Total Client Revenue (Base Currency):**
  $$\text{Revenue} = \sum (\text{Manual Project Cost} \times \text{Manual FX Rate}) + \sum (\text{Billable CR Fees} \times \text{Manual FX Rate})$$
* **Total Project Delivery Cost:**
  $$\text{Cost} = \sum \text{Project Base Pays} + \sum \text{Last-Minute Change Pays}$$
* **Net Profit & Margin %:**
  $$\text{Net Profit} = \text{Revenue} - \text{Cost}, \quad \text{Margin \%} = \left(\frac{\text{Net Profit}}{\text{Revenue}}\right) \times 100$$
* **Employee Effective Hourly Cost:**
  $$\text{Effective Hourly Cost} = \frac{\text{Project Base Pay} + \text{Last-Minute Change Pay}}{\text{Baseline Hours} + \text{Change Request Hours}}$$
* **Baseline Estimation Accuracy Ratio:**
  $$\text{Accuracy Ratio} = \frac{\text{Allocated Baseline Hours}}{\text{Actual Baseline Hours}}$$