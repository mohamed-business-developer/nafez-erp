import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding Nafez Venture ERP database...");

  // Clear existing data in dependency-safe order
  await prisma.notification.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.payrollCostRecharge.deleteMany();
  await prisma.employmentAssignment.deleteMany();
  await prisma.ventureKpiUpdate.deleteMany();
  await prisma.stageGateReview.deleteMany();
  await prisma.ideationThesis.deleteMany();
  await prisma.treasuryAccount.deleteMany();
  await prisma.documentItem.deleteMany();
  await prisma.onboardingTask.deleteMany();
  await prisma.leaveRequest.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.payrollItem.deleteMany();
  await prisma.payrollRun.deleteMany();
  await prisma.revenueInvoice.deleteMany();
  await prisma.expenseRequest.deleteMany();
  await prisma.sharedServiceRequest.deleteMany();
  await prisma.capTableEntry.deleteMany();
  await prisma.ventureMilestone.deleteMany();
  await prisma.allocation.deleteMany();
  await prisma.venture.deleteMany();
  await prisma.costCenter.deleteMany();
  await prisma.exchangeRate.deleteMany();
  await prisma.featureFlag.deleteMany();
  await prisma.legalEntity.deleteMany();
  await prisma.user.deleteMany();

  // 0a. Legal Entities (Multi-Entity Day-1 Configuration)
  const hqEntity = await prisma.legalEntity.create({
    data: {
      code: "NAFEZ-HQ-EG",
      name: "Nafez HQ LLC",
      nameAr: "شركة Nafez HQ (ذ.م.م — مصر)",
      entityType: "HQ_OPERATING",
      jurisdiction: "EGYPT",
      taxRegNo: "714-892-310",
      functionalCurrency: "EGP",
      reportingCurrency: "USD",
      active: true,
    },
  });

  const mizanSpv = await prisma.legalEntity.create({
    data: {
      code: "VNT-MIZAN-EG",
      name: "Mizan Supply LLC (Spin-Out Entity)",
      nameAr: "شركة Mizan Supply (كيان منبثق مستقل)",
      entityType: "VENTURE_SPV",
      jurisdiction: "EGYPT",
      taxRegNo: "802-441-190",
      functionalCurrency: "EGP",
      reportingCurrency: "USD",
      active: true,
    },
  });

  // 0b. Venture Builder Operational Feature Policies
  await prisma.featureFlag.createMany({
    data: [
      {
        key: "INTERCOMPANY_INVOICING",
        enabled: false,
        label: "Intercompany Service Invoicing (Equity-Only Mode)",
        labelAr: "الفوترة البينية مع شركات الاستوديو (نموذج الحصص فقط)",
        description:
          "Studio operates purely on 20%-40% equity conversion from actual-cost HQ payroll recharges & direct spend (transfer-pricing safe).",
        descriptionAr:
          "يعمل Nafez Studio بنظام تحويل تكلفة البناء الفعلية إلى حصص (20%–40%) فقط بدون فواتير خدمات شهرية بين شركات المجموعة.",
      },
      {
        key: "ETA_LIVE_SUBMIT",
        enabled: false,
        label: "Egypt ETA Direct SDK Submission",
        labelAr: "الربط المباشر مع منظومة الفاتورة الإلكترونية (ETA)",
        description:
          "Using external CPA General Ledger CSV fallback (/api/export/gl) until accountant confirms direct ETA e-invoicing dispatch.",
        descriptionAr:
          "يتم استخدام تصدير قيود الأستاذ العام (GL Export) للمحاسب الخارجي كخيار افتراضي لحين تأكيد المحاسب للربط المباشر مع ETA.",
      },
    ],
  });

  // 0c. Exchange Rates (USD Base; EGP 1 = 0.02 USD => 50 EGP/USD)
  await prisma.exchangeRate.createMany({
    data: [
      { currency: "USD", rateToUsd: 1 },
      { currency: "EGP", rateToUsd: 0.02 },
      { currency: "SAR", rateToUsd: 0.2667 },
      { currency: "AED", rateToUsd: 0.2723 },
      { currency: "EUR", rateToUsd: 1.08 },
    ],
  });

  const passwordHash = await bcrypt.hash("nafez123", 10);

  // 1. Users
  const founder = await prisma.user.create({
    data: {
      email: "founder@nafez.vc",
      passwordHash,
      name: "Karim Mansour",
      nameAr: "كريم منصور",
      title: "Managing Partner & Co-Founder",
      titleAr: "الشريك الإداري والمؤسس",
      role: "FOUNDER",
      arm: "CORE",
      employmentType: "FULL_TIME",
      monthlyCost: 6500,
      leaveBalanceDays: 24,
      onboarded: true,
    },
  });

  const financeLead = await prisma.user.create({
    data: {
      email: "finance@nafez.vc",
      passwordHash,
      name: "Nourhan Adel",
      nameAr: "نورهان عادل",
      title: "Head of Finance & Operations",
      titleAr: "مديرة المالية والعمليات",
      role: "FINANCE_OPS",
      arm: "CORE",
      employmentType: "FULL_TIME",
      monthlyCost: 3400,
      leaveBalanceDays: 19,
      onboarded: true,
    },
  });

  const studioLead = await prisma.user.create({
    data: {
      email: "studio@nafez.vc",
      passwordHash,
      name: "Omar El-Sayed",
      nameAr: "عمر السيد",
      title: "Head of Nafez Studio",
      titleAr: "مدير Nafez Studio",
      role: "STUDIO_LEAD",
      arm: "STUDIO",
      employmentType: "FULL_TIME",
      monthlyCost: 4800,
      leaveBalanceDays: 21,
      onboarded: true,
    },
  });

  const devLead = await prisma.user.create({
    data: {
      email: "dev@nafez.vc",
      passwordHash,
      name: "Youssef Tarek",
      nameAr: "يوسف طارق",
      title: "Staff Product Engineer",
      titleAr: "مهندس برمجيات أول",
      role: "TEAM_MEMBER",
      arm: "STUDIO",
      employmentType: "FULL_TIME",
      monthlyCost: 3200,
      leaveBalanceDays: 18,
      onboarded: true,
    },
  });

  const designer = await prisma.user.create({
    data: {
      email: "design@nafez.vc",
      passwordHash,
      name: "Hana Mostafa",
      nameAr: "هنا مصطفى",
      title: "Lead Product Designer",
      titleAr: "مصممة منتجات أولى",
      role: "TEAM_MEMBER",
      arm: "SHARED",
      employmentType: "FULL_TIME",
      monthlyCost: 2600,
      leaveBalanceDays: 21,
      onboarded: true,
    },
  });

  const eir = await prisma.user.create({
    data: {
      email: "eir@nafez.vc",
      passwordHash,
      name: "Ziad Nabil",
      nameAr: "زياد نبيل",
      title: "Entrepreneur in Residence (Khatwa)",
      titleAr: "رائد أعمال مقيم (Khatwa Pay)",
      role: "VENTURE_FOUNDER",
      arm: "STUDIO",
      employmentType: "EIR",
      monthlyCost: 2200,
      leaveBalanceDays: 15,
      onboarded: false,
    },
  });

  // 1b. Centralized Employment Assignments (Nafez HQ LLC pays all core staff & EIRs)
  const coreStaffForEntity = [
    founder,
    financeLead,
    studioLead,
    devLead,
    designer,
    eir,
  ];
  await prisma.employmentAssignment.createMany({
    data: coreStaffForEntity.map((u) => ({
      userId: u.id,
      legalEntityId: hqEntity.id,
      effectiveFrom: new Date("2026-01-01"),
      monthlyCostUsd: u.monthlyCost,
      monthlyCostEgp: u.monthlyCost * 50,
      transferReason: "INITIAL_HIRE",
      notes: "Centrally employed and paid via Nafez HQ (LLC — Egypt)",
    })),
  });

  // 2. Cost Centers
  const ccHq = await prisma.costCenter.create({
    data: {
      code: "HQ-CORE",
      name: "Nafez HQ & Operations",
      nameAr: "Nafez HQ — الإدارة والعمليات",
      type: "HQ",
      monthlyBudget: 18000,
      entityId: hqEntity.id,
    },
  });

  const ccStudio = await prisma.costCenter.create({
    data: {
      code: "STD-GENERAL",
      name: "Nafez Studio Overhead",
      nameAr: "Nafez Studio — المصروفات العامة",
      type: "STUDIO",
      monthlyBudget: 14000,
      entityId: hqEntity.id,
    },
  });

  const ccV1 = await prisma.costCenter.create({
    data: {
      code: "VNT-KHATWA",
      name: "Venture: Khatwa Pay",
      nameAr: "مشروع: Khatwa Pay",
      type: "VENTURE",
      monthlyBudget: 12000,
      entityId: hqEntity.id,
    },
  });

  const ccV2 = await prisma.costCenter.create({
    data: {
      code: "VNT-RASED",
      name: "Venture: Rased AI",
      nameAr: "مشروع: Rased AI",
      type: "VENTURE",
      monthlyBudget: 8500,
      entityId: hqEntity.id,
    },
  });

  const ccV3 = await prisma.costCenter.create({
    data: {
      code: "VNT-MIZAN",
      name: "Venture: Mizan Supply",
      nameAr: "مشروع: Mizan Supply",
      type: "VENTURE",
      monthlyBudget: 15000,
      entityId: mizanSpv.id,
    },
  });

  const ccV4 = await prisma.costCenter.create({
    data: {
      code: "VNT-QAFILA",
      name: "Venture: Qafila Cold-Chain",
      nameAr: "مشروع: Qafila Cold-Chain",
      type: "VENTURE",
      monthlyBudget: 5000,
      entityId: hqEntity.id,
    },
  });

  // 2b. HQ Operating Treasury Accounts (EGP & USD Cash Liquidity for Studio Runway)
  await prisma.treasuryAccount.createMany({
    data: [
      {
        name: "Nafez HQ EGP Operating Account",
        nameAr: "حساب التشغيل الرئيسي بالجنيه (Nafez HQ)",
        accountType: "BANK_EGP",
        currency: "EGP",
        balance: 9250000,
        institution: "CIB Egypt",
        legalEntityId: hqEntity.id,
      },
      {
        name: "Nafez HQ USD Reserve Account",
        nameAr: "حساب الاحتياطي الدولاري (Nafez HQ)",
        accountType: "BANK_USD",
        currency: "USD",
        balance: 145000,
        institution: "CIB / Mercury USD",
        legalEntityId: hqEntity.id,
      },
      {
        name: "Studio Field & Petty Cash Box",
        nameAr: "عهدة النثرية والتجارب الميدانية",
        accountType: "SAFE_CASH",
        currency: "EGP",
        balance: 150000,
        institution: "Maadi HQ Vault",
        legalEntityId: hqEntity.id,
      },
    ],
  });

  // 3. Studio Ventures
  const vKhatwa = await prisma.venture.create({
    data: {
      name: "Khatwa Pay",
      nameAr: "Khatwa Pay",
      slug: "khatwa-pay",
      sector: "FinTech / B2B Payments",
      stage: "MVP_BUILD",
      healthStatus: "YELLOW",
      stageGateScore: 84,
      thesis:
        "Automated B2B invoice factoring & embedded treasury for MENA SMEs.",
      allocatedBudget: 45000,
      buildBudgetCapUsd: 50000,
      studioEquityPct: 28,
      sweatEquityValue: 85000,
      billingModel: "EQUITY_ONLY",
      operatingEntityId: hqEntity.id,
      killOrGoNotes:
        "GO: 14 LOIs signed with wholesale distributors in Cairo & Riyadh.",
      targetLaunch: "Q1 2027",
      leadId: eir.id,
      costCenterId: ccV1.id,
    },
  });

  await prisma.user.update({
    where: { id: eir.id },
    data: { ventureId: vKhatwa.id },
  });

  const vRased = await prisma.venture.create({
    data: {
      name: "Rased AI",
      nameAr: "Rased AI",
      slug: "rased-ai",
      sector: "Vertical AI / Compliance",
      stage: "VALIDATION",
      healthStatus: "GREEN",
      stageGateScore: 76,
      thesis:
        "Arabic-first AI compliance copilot for financial & tax audits.",
      allocatedBudget: 20000,
      buildBudgetCapUsd: 25000,
      studioEquityPct: 35,
      sweatEquityValue: 35000,
      billingModel: "EQUITY_ONLY",
      operatingEntityId: hqEntity.id,
      killOrGoNotes: "Validation interviews running with 8 accounting firms.",
      targetLaunch: "Q2 2027",
      leadId: studioLead.id,
      costCenterId: ccV2.id,
    },
  });

  const vMizan = await prisma.venture.create({
    data: {
      name: "Mizan Supply",
      nameAr: "Mizan Supply",
      slug: "mizan-supply",
      sector: "B2B Commerce / Procurement",
      stage: "GRADUATED",
      healthStatus: "GREEN",
      stageGateScore: 92,
      thesis:
        "Consolidated F&B raw material procurement & credit platform.",
      allocatedBudget: 75000,
      buildBudgetCapUsd: 80000,
      studioEquityPct: 22,
      sweatEquityValue: 140000,
      billingModel: "EQUITY_ONLY",
      operatingEntityId: hqEntity.id,
      spvEntityId: mizanSpv.id,
      spinOutEffectiveDate: new Date("2026-11-01"),
      killOrGoNotes:
        "Spun out into Mizan Supply LLC; build costs converted to 22% Studio equity.",
      targetLaunch: "Launched",
      leadId: studioLead.id,
      costCenterId: ccV3.id,
    },
  });

  const vQafila = await prisma.venture.create({
    data: {
      name: "Qafila Cold-Chain",
      nameAr: "Qafila Cold-Chain",
      slug: "qafila-cold-chain",
      sector: "Logistics / AgriTech",
      stage: "IDEA",
      healthStatus: "GREEN",
      stageGateScore: 58,
      thesis:
        "IoT-monitored cold-chain aggregation for pharma & fresh produce.",
      allocatedBudget: 8000,
      buildBudgetCapUsd: 10000,
      studioEquityPct: 40,
      sweatEquityValue: 10000,
      billingModel: "EQUITY_ONLY",
      operatingEntityId: hqEntity.id,
      killOrGoNotes: "Initial thesis memo under partner review.",
      targetLaunch: "Q3 2027",
      leadId: studioLead.id,
      costCenterId: ccV4.id,
    },
  });

  // 3a. Ideation Funnel Proposals (Pre-Cost-Center Theses), Stage-Gate Reviews & Traction KPIs
  await prisma.ideationThesis.createMany({
    data: [
      {
        title: "Automated Medical Claim Denials Engine",
        titleAr: "محرك أتمتة تسوية مطالبات التأمين الطبي",
        sector: "HealthTech / AI",
        problemStatement:
          "Private Egyptian hospitals lose 11–14% of claim revenue to coding errors and delayed insurer reconciliation.",
        targetSegment: "Mid-to-large private hospital chains & TPA brokers",
        unfairAdvantage: "Direct integration with local HIS exports + Arabic clinical coding rules.",
        validationScore: 84,
        status: "TESTING",
        authorId: studioLead.id,
      },
      {
        title: "Bonded Micro-Warehouse Fulfillment OS",
        titleAr: "نظام تشغيل المستودعات الجمركية المصغرة للتجارة الإلكترونية",
        sector: "Supply Chain / SaaS",
        problemStatement:
          "Cross-border D2C merchants lack flexible SKU-level customs clearance and COD reconciliation.",
        targetSegment: "Cross-border e-commerce brands in Egypt & KSA",
        unfairAdvantage: "Built-in logistics playbook transferred from Mizan Supply pod.",
        validationScore: 66,
        status: "DRAFT",
        authorId: founder.id,
      },
      {
        title: "Group-Buying Consumer Fashion Feed",
        titleAr: "تطبيق شراء جماعي للأزياء الاستهلاكية",
        sector: "B2C Consumer",
        problemStatement:
          "Social group-buying discounts for retail apparel.",
        targetSegment: "Gen-Z social shoppers",
        unfairAdvantage: "Low margin + high CAC — rejected at ideation filter.",
        validationScore: 28,
        status: "KILLED",
        killReason: "Unit economics negative under paid acquisition; outside B2B studio thesis.",
        authorId: studioLead.id,
      },
    ],
  });

  await prisma.stageGateReview.createMany({
    data: [
      {
        ventureId: vKhatwa.id,
        fromStage: "VALIDATION",
        toStage: "MVP_BUILD",
        decision: "GO",
        customerEvidenceScore: 86,
        eirReady: true,
        notes: "14 distributor LOIs verified + Ziad Nabil onboarded as Venture CEO (28% Studio Equity locked).",
        reviewerId: founder.id,
      },
      {
        ventureId: vRased.id,
        fromStage: "IDEA",
        toStage: "VALIDATION",
        decision: "GO",
        customerEvidenceScore: 76,
        eirReady: false,
        notes: "Strong demand across 8 audit firms; approved for $20k pilot budget while sourcing EIR.",
        reviewerId: studioLead.id,
      },
      {
        ventureId: vMizan.id,
        fromStage: "MVP_BUILD",
        toStage: "SPIN_OUT",
        decision: "GO",
        customerEvidenceScore: 92,
        eirReady: true,
        notes: "Mizan Supply LLC incorporated; 22% Studio equity minted & build costs settled.",
        reviewerId: founder.id,
      },
    ],
  });

  await prisma.ventureKpiUpdate.createMany({
    data: [
      {
        ventureId: vMizan.id,
        periodLabel: "2026-11",
        mrrUsd: 18500,
        monthlyBurnUsd: 11200,
        runwayMonths: 14,
        activeUsers: 142,
        healthStatus: "GREEN",
        notes: "Post-spin-out month 1 exceeded F&B distributor procurement targets.",
        reporterId: studioLead.id,
      },
      {
        ventureId: vKhatwa.id,
        periodLabel: "2026-11",
        mrrUsd: 2400,
        monthlyBurnUsd: 7800,
        runwayMonths: 6,
        activeUsers: 19,
        healthStatus: "YELLOW",
        notes: "Waiting on PSP production sandbox clearance before onboarding next 8 distributors.",
        reporterId: eir.id,
      },
    ],
  });

  // 3b. Venture Milestones & Cap Table Entries
  await prisma.ventureMilestone.createMany({
    data: [
      {
        ventureId: vKhatwa.id,
        title: "Integrate CBE/InstaPay Settlement Webhook",
        titleAr: "ربط بوابة التسوية البنكية والمدفوعات",
        metricTarget: "100% automated reconciliation",
        status: "COMPLETED",
        progressPct: 100,
        dueDate: new Date("2026-12-10"),
        ownerId: devLead.id,
      },
      {
        ventureId: vKhatwa.id,
        title: "Onboard First 10 SME Wholesale Distributors",
        titleAr: "تشغيل أول 10 موزعي جملة في المرحلة التجريبية",
        metricTarget: "$150k monthly invoice volume",
        status: "IN_PROGRESS",
        progressPct: 65,
        dueDate: new Date("2027-01-30"),
        ownerId: eir.id,
      },
      {
        ventureId: vRased.id,
        title: "Complete 15 Tax Audit Discovery Pilots",
        titleAr: "إتمام 15 تجربة اكتشاف مع مكاتب المحاسبة",
        metricTarget: "5 paid pilot LOIs",
        status: "IN_PROGRESS",
        progressPct: 50,
        dueDate: new Date("2027-01-20"),
        ownerId: studioLead.id,
      },
      {
        ventureId: vMizan.id,
        title: "Hit $50k Monthly GMV & Spin-Out Audit",
        titleAr: "تحقيق 50 ألف دولار حجم تعاملات شهري",
        metricTarget: "$50k GMV",
        status: "COMPLETED",
        progressPct: 100,
        dueDate: new Date("2026-11-15"),
        ownerId: studioLead.id,
      },
    ],
  });

  await prisma.capTableEntry.createMany({
    data: [
      {
        ventureId: vKhatwa.id,
        holderName: "Ziad Nabil (Venture CEO / EIR)",
        holderType: "FOUNDER",
        shares: 5700000,
        ownershipPct: 57,
        roundLabel: "Pre-Incorporation",
      },
      {
        ventureId: vKhatwa.id,
        holderName: "Nafez Venture (Studio Sweat Equity)",
        holderType: "NAFEZ_STUDIO",
        shares: 2800000,
        ownershipPct: 28,
        roundLabel: "Studio Build",
      },
      {
        ventureId: vKhatwa.id,
        holderName: "Employee Option Pool (ESOP)",
        holderType: "ESOP",
        shares: 1500000,
        ownershipPct: 15,
        roundLabel: "Pre-Incorporation",
      },
      {
        ventureId: vMizan.id,
        holderName: "Mizan Founding Team",
        holderType: "FOUNDER",
        shares: 5100000,
        ownershipPct: 51,
        roundLabel: "Pre-Seed",
      },
      {
        ventureId: vMizan.id,
        holderName: "Nafez Studio",
        holderType: "NAFEZ_STUDIO",
        shares: 2200000,
        ownershipPct: 22,
        roundLabel: "Spin-out",
      },
      {
        ventureId: vMizan.id,
        holderName: "MENA Pre-Seed Angel Syndicate",
        holderType: "ANGEL",
        shares: 1500000,
        ownershipPct: 15,
        roundLabel: "Pre-Seed",
      },
      {
        ventureId: vMizan.id,
        holderName: "ESOP Pool",
        holderType: "ESOP",
        shares: 1200000,
        ownershipPct: 12,
        roundLabel: "Pre-Seed",
      },
    ],
  });

  // 4. Resource Allocations
  await prisma.allocation.createMany({
    data: [
      {
        userId: devLead.id,
        ventureId: vKhatwa.id,
        periodLabel: "2026-12",
        percentage: 60,
        roleOnVenture: "Lead Backend & Payments",
      },
      {
        userId: devLead.id,
        ventureId: vRased.id,
        periodLabel: "2026-12",
        percentage: 30,
        roleOnVenture: "LLM Prototype",
      },
      {
        userId: designer.id,
        ventureId: vKhatwa.id,
        periodLabel: "2026-12",
        percentage: 50,
        roleOnVenture: "Product Design & Design System",
      },
      {
        userId: designer.id,
        ventureId: vRased.id,
        periodLabel: "2026-12",
        percentage: 25,
        roleOnVenture: "Discovery Prototypes",
      },
      {
        userId: studioLead.id,
        ventureId: vRased.id,
        periodLabel: "2026-12",
        percentage: 40,
        roleOnVenture: "Venture Sponsor",
      },
      {
        userId: studioLead.id,
        ventureId: vQafila.id,
        periodLabel: "2026-12",
        percentage: 20,
        roleOnVenture: "Thesis Validation",
      },
      {
        userId: eir.id,
        ventureId: vKhatwa.id,
        periodLabel: "2026-12",
        percentage: 100,
        roleOnVenture: "Venture CEO / EIR",
      },
    ],
  });

  // 5. Shared Service Requests (with Pod Assignee & SLA Tracking)
  await prisma.sharedServiceRequest.createMany({
    data: [
      {
        ventureId: vKhatwa.id,
        requesterId: eir.id,
        assigneeId: financeLead.id,
        category: "LEGAL",
        title: "Incorporation & Founders SHA Draft",
        description:
          "Prepare Egyptian SPV / ADGM holding structure and IP assignment.",
        priority: "HIGH",
        status: "IN_PROGRESS",
        estimatedHours: 12,
        slaDueDate: new Date("2026-12-30"),
      },
      {
        ventureId: vKhatwa.id,
        requesterId: eir.id,
        assigneeId: designer.id,
        category: "BRANDING",
        title: "Brand Identity & Pitch Deck Template",
        description: "Arabic/English visual system for merchant & partner pitch.",
        priority: "MEDIUM",
        status: "OPEN",
        estimatedHours: 16,
        slaDueDate: new Date("2027-01-05"),
      },
      {
        ventureId: vRased.id,
        requesterId: studioLead.id,
        assigneeId: devLead.id,
        category: "TECH",
        title: "SOC2 & Data Privacy Baseline Setup",
        description: "Cloud VPC isolation before pilot with audit firms.",
        priority: "HIGH",
        status: "OPEN",
        estimatedHours: 10,
        slaDueDate: new Date("2027-01-02"),
      },
    ],
  });

  // 6. Expense Requests (Multi-Currency: USD, EGP, SAR)
  await prisma.expenseRequest.createMany({
    data: [
      {
        title: "AWS Cloud & GPU Inference Sandbox",
        description: "December staging & LLM inference clusters for Rased AI.",
        amount: 1450,
        currency: "USD",
        category: "INFRA",
        status: "PENDING",
        receiptRef: "INV-AWS-2026-12",
        submitterId: devLead.id,
        costCenterId: ccV2.id,
      },
      {
        title: "ADGM Pre-Incorporation Legal Retainer",
        description: "First tranche for Khatwa Pay spin-out entity setup.",
        amount: 3200,
        currency: "USD",
        category: "LEGAL",
        status: "PENDING",
        receiptRef: "LEG-2026-884",
        submitterId: studioLead.id,
        costCenterId: ccV1.id,
      },
      {
        title: "Cairo Maadi HQ Office Rent (EGP)",
        description: "December HQ office lease & utilities in Maadi, Cairo.",
        amount: 140000,
        currency: "EGP",
        category: "OFFICE",
        status: "PAID",
        receiptRef: "OFF-2026-12",
        submitterId: financeLead.id,
        costCenterId: ccHq.id,
        approvedById: founder.id,
        approvedAt: new Date("2026-12-03T10:00:00Z"),
      },
      {
        title: "Khatwa Pay PSP & Banking Sandbox Licensing (SAR)",
        description: "Regional B2B payments compliance & partner integration workshop.",
        amount: 4500,
        currency: "SAR",
        category: "LEGAL",
        status: "APPROVED",
        receiptRef: "VNT-PSP-Q4",
        submitterId: devLead.id,
        costCenterId: ccV1.id,
        approvedById: founder.id,
        approvedAt: new Date("2026-12-10T14:30:00Z"),
      },
      {
        title: "User Research Incentives (15 SME CFOs)",
        description:
          "Gift vouchers for Khatwa Pay discovery & prototype testing.",
        amount: 37500,
        currency: "EGP",
        category: "MARKETING",
        status: "APPROVED",
        receiptRef: "MKT-RES-119",
        submitterId: designer.id,
        costCenterId: ccV1.id,
        approvedById: financeLead.id,
        approvedAt: new Date("2026-12-12T09:15:00Z"),
      },
      {
        title: "Nafez Studio Demo Day Venue",
        description: "Quarterly founder & angel showcase in Cairo.",
        amount: 2100,
        currency: "USD",
        category: "MARKETING",
        status: "PAID",
        receiptRef: "STD-EVT-04",
        submitterId: studioLead.id,
        costCenterId: ccStudio.id,
        approvedById: founder.id,
        approvedAt: new Date("2026-12-05T11:20:00Z"),
      },
    ],
  });

  // 6b. Monthly Payroll Run (2026-11 Paid by Nafez HQ LLC)
  const novPayroll = await prisma.payrollRun.create({
    data: {
      periodLabel: "2026-11",
      entityId: hqEntity.id,
      status: "PAID",
      fxUsdToEgp: 50,
      totalBaseUsd: 21700,
      totalBonusUsd: 1200,
      totalDeductionsUsd: 350,
      totalNetUsd: 22550,
      totalNetEgp: 22550 * 50,
      notes: "Paid centrally by Nafez HQ (LLC) in EGP; recharged at actual cost per allocation",
      approvedById: founder.id,
      paidAt: new Date("2026-11-30T15:00:00Z"),
      items: {
        create: [
          {
            userId: founder.id,
            arm: "CORE",
            baseSalary: 6500,
            bonus: 0,
            deductions: 0,
            netPay: 6500,
          },
          {
            userId: financeLead.id,
            arm: "CORE",
            baseSalary: 3400,
            bonus: 400,
            deductions: 0,
            netPay: 3800,
            notes: "Q4 Audit Bonus",
          },
          {
            userId: studioLead.id,
            arm: "STUDIO",
            baseSalary: 4800,
            bonus: 0,
            deductions: 0,
            netPay: 4800,
          },
          {
            userId: devLead.id,
            arm: "STUDIO",
            baseSalary: 3200,
            bonus: 800,
            deductions: 0,
            netPay: 4000,
            notes: "Khatwa MVP Milestone Bonus",
          },
          {
            userId: designer.id,
            arm: "SHARED",
            baseSalary: 2600,
            bonus: 0,
            deductions: 350,
            netPay: 2250,
            notes: "Equipment installment",
          },
          {
            userId: eir.id,
            arm: "STUDIO",
            baseSalary: 1200,
            bonus: 0,
            deductions: 0,
            netPay: 1200,
          },
        ],
      },
    },
    include: { items: true },
  });

  const novItemByUser = new Map(novPayroll.items.map((i) => [i.userId, i]));
  const devItemNov = novItemByUser.get(devLead.id);
  const designerItemNov = novItemByUser.get(designer.id);
  const eirItemNov = novItemByUser.get(eir.id);
  if (devItemNov && designerItemNov && eirItemNov) {
    await prisma.payrollCostRecharge.createMany({
      data: [
        {
          payrollRunId: novPayroll.id,
          payrollItemId: devItemNov.id,
          ventureId: vKhatwa.id,
          costCenterId: ccV1.id,
          userId: devLead.id,
          periodLabel: "2026-11",
          allocationPct: 60,
          rechargedUsd: 2400,
          rechargedEgp: 120000,
        },
        {
          payrollRunId: novPayroll.id,
          payrollItemId: devItemNov.id,
          ventureId: vRased.id,
          costCenterId: ccV2.id,
          userId: devLead.id,
          periodLabel: "2026-11",
          allocationPct: 30,
          rechargedUsd: 1200,
          rechargedEgp: 60000,
        },
        {
          payrollRunId: novPayroll.id,
          payrollItemId: designerItemNov.id,
          ventureId: vKhatwa.id,
          costCenterId: ccV1.id,
          userId: designer.id,
          periodLabel: "2026-11",
          allocationPct: 50,
          rechargedUsd: 1125,
          rechargedEgp: 56250,
        },
        {
          payrollRunId: novPayroll.id,
          payrollItemId: eirItemNov.id,
          ventureId: vKhatwa.id,
          costCenterId: ccV1.id,
          userId: eir.id,
          periodLabel: "2026-11",
          allocationPct: 100,
          rechargedUsd: 1200,
          rechargedEgp: 60000,
        },
      ],
    });
  }

  // 6c. External Commercial Invoices (Intercompany Studio billing is locked in Phase 1)
  await prisma.revenueInvoice.createMany({
    data: [
      {
        invoiceNumber: "INV-2026-101",
        entityId: hqEntity.id,
        clientName: "NoorTech Enterprise Innovation Program",
        title: "External Corporate Venture Building Workshop (Cairo)",
        arm: "STUDIO",
        amount: 325000,
        taxPct: 14,
        taxType: "EG_VAT_14",
        totalAmount: 370500,
        currency: "EGP",
        etaStatus: "SKIPPED_EXTERNAL_CPA",
        status: "PAID",
        issueDate: new Date("2026-12-01"),
        dueDate: new Date("2026-12-15"),
        paidAt: new Date("2026-12-11"),
      },
      {
        invoiceNumber: "INV-2026-102",
        entityId: hqEntity.id,
        clientName: "Delta Logistics Group",
        title: "Commercial Innovation Discovery Sprint",
        arm: "STUDIO",
        amount: 6500,
        taxPct: 14,
        taxType: "EG_VAT_14",
        totalAmount: 7410,
        currency: "USD",
        etaStatus: "SKIPPED_EXTERNAL_CPA",
        status: "SENT",
        issueDate: new Date("2026-12-10"),
        dueDate: new Date("2027-01-10"),
      },
    ],
  });

  // 7. Recurring Subscriptions
  await prisma.subscription.createMany({
    data: [
      {
        name: "Google Workspace Business",
        vendor: "Google",
        arm: "CORE",
        monthlyCost: 240,
        billingCycle: "MONTHLY",
        renewalDate: new Date("2027-01-01"),
        seats: 12,
        ownerId: financeLead.id,
      },
      {
        name: "Figma Organization",
        vendor: "Figma",
        arm: "STUDIO",
        monthlyCost: 360,
        billingCycle: "MONTHLY",
        renewalDate: new Date("2027-01-05"),
        seats: 8,
        ownerId: designer.id,
      },
      {
        name: "Linear + GitHub Team",
        vendor: "Linear / GitHub",
        arm: "STUDIO",
        monthlyCost: 280,
        billingCycle: "MONTHLY",
        renewalDate: new Date("2027-01-12"),
        seats: 10,
        ownerId: devLead.id,
      },
      {
        name: "Vercel Pro + Neon Postgres & R2",
        vendor: "Vercel / Neon / Cloudflare",
        arm: "CORE",
        monthlyCost: 145,
        billingCycle: "MONTHLY",
        renewalDate: new Date("2027-01-15"),
        seats: 6,
        ownerId: financeLead.id,
      },
      {
        name: "Notion Plus AI",
        vendor: "Notion",
        arm: "SHARED",
        monthlyCost: 190,
        billingCycle: "MONTHLY",
        renewalDate: new Date("2027-01-08"),
        seats: 14,
        ownerId: financeLead.id,
      },
    ],
  });

  // 8. Leave Requests & Onboarding Checklists
  await prisma.leaveRequest.createMany({
    data: [
      {
        userId: designer.id,
        type: "ANNUAL",
        startDate: new Date("2026-12-28"),
        endDate: new Date("2026-12-31"),
        days: 4,
        reason: "End-of-year family travel",
        status: "PENDING",
      },
      {
        userId: devLead.id,
        type: "ANNUAL",
        startDate: new Date("2026-12-15"),
        endDate: new Date("2026-12-16"),
        days: 2,
        reason: "Personal errands",
        status: "APPROVED",
        reviewedById: studioLead.id,
        reviewedAt: new Date("2026-12-14T12:00:00Z"),
      },
    ],
  });

  await prisma.onboardingTask.createMany({
    data: [
      {
        userId: eir.id,
        title: "Sign EIR Confidentiality & IP Assignment Agreement",
        titleAr: "توقيع اتفاقية السرية والملكية الفكرية لرائد الأعمال المقيم",
        category: "LEGAL",
        completed: true,
      },
      {
        userId: eir.id,
        title: "Provision Nafez Google Workspace & Notion Access",
        titleAr: "تفعيل البريد المؤسسي وصلاحيات Notion",
        category: "ACCESS",
        completed: true,
      },
      {
        userId: eir.id,
        title: "Complete Studio Playbook & Validation Milestones Review",
        titleAr: "مراجعة دليل بناء الشركات ومعايير التحقق في Nafez Studio",
        category: "ORIENTATION",
        completed: false,
      },
    ],
  });

  // 9. Document Vault
  await prisma.documentItem.createMany({
    data: [
      {
        title: "Nafez Venture Holding Incorporation & Cap Table",
        titleAr: "عقد تأسيس شركة Nafez Venture وهيكل المساهمين",
        category: "CORPORATE",
        arm: "CORE",
        fileRef: "vault/corporate/nafez-holding-incorporation-2026.pdf",
        restricted: true,
        uploadedById: founder.id,
      },
      {
        title: "Nafez Studio Spin-out Standard SAFE & Equity Policy",
        titleAr: "السياسة القياسية لتأسيس شركات Nafez Studio ونسب الملكية",
        category: "POLICY",
        arm: "STUDIO",
        fileRef: "vault/studio/spinout-equity-playbook-v2.pdf",
        restricted: false,
        uploadedById: studioLead.id,
      },
      {
        title: "Khatwa Pay Pre-Incorporation & 28% Studio Equity Term Sheet",
        titleAr: "مذكرة شروط تأسيس Khatwa Pay وحصة Nafez Studio (28%)",
        category: "LEGAL",
        arm: "STUDIO",
        fileRef: "vault/studio/khatwa-28pct-equity-terms-2026.pdf",
        restricted: true,
        uploadedById: founder.id,
      },
      {
        title: "Standard Employee & Contractor Mutual NDA",
        titleAr: "نموذج اتفاقية عدم الإفصاح الموحدة للفريق والمتعاقدين",
        category: "NDA",
        arm: "SHARED",
        fileRef: "vault/legal/mutual-nda-template.docx",
        restricted: false,
        uploadedById: financeLead.id,
      },
    ],
  });

  // 10. Notifications & Initial Audit Logs (Venture Builder Ops)
  await prisma.notification.createMany({
    data: [
      {
        userId: founder.id,
        title: "2 Expense Requests & 1 Leave Awaiting Approval",
        titleAr: "يوجد طلبان صرف وطلب إجازة بانتظار اعتمادك",
        body: "AWS Cloud Sandbox ($1,450 / 72,500 EGP) & ADGM Legal Retainer ($3,200 / 160,000 EGP) are pending.",
        href: "/approvals",
        category: "APPROVAL",
      },
      {
        userId: studioLead.id,
        title: "Khatwa Pay: CBE Settlement Webhook Completed",
        titleAr: "Khatwa Pay: اكتمال معلم ربط بوابة التسوية البنكية",
        body: "MVP milestone reached 100% completion by Youssef Tarek.",
        href: `/studio/${vKhatwa.id}`,
        category: "STUDIO",
      },
      {
        userId: financeLead.id,
        title: "December Payroll Run Ready to Generate",
        titleAr: "مسير رواتب ديسمبر 2026 جاهز للإنشاء",
        body: "Review actual-cost Venture Studio recharges under Finance -> Payroll.",
        href: "/finance",
        category: "PAYROLL",
      },
    ],
  });

  await prisma.auditLog.createMany({
    data: [
      {
        actorId: founder.id,
        action: "EXPENSE_APPROVED",
        entityType: "ExpenseRequest",
        entityId: "seed-off-2026",
        summary:
          "Approved Cairo HQ Office Rent (140,000 EGP ≈ $2,800) under HQ-CORE",
      },
      {
        actorId: founder.id,
        action: "PAYROLL_PAID",
        entityType: "PayrollRun",
        entityId: "2026-11",
        summary:
          "Settled November 2026 Nafez HQ Payroll Run ($22,550 / 1,127,500 EGP across 6 members) with actual-cost Venture recharges",
      },
      {
        actorId: founder.id,
        action: "SPIN_OUT_COMPLETED",
        entityType: "Venture",
        entityId: vMizan.id,
        summary:
          "Spun out Mizan Supply into Mizan Supply LLC SPV (22% Studio Equity conversion)",
      },
      {
        actorId: studioLead.id,
        action: "VENTURE_ADVANCED",
        entityType: "Venture",
        entityId: vKhatwa.id,
        summary:
          "Moved Khatwa Pay to MVP_BUILD stage (28% Target Equity, $45,000 allocated budget)",
      },
    ],
  });

  console.log("Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
