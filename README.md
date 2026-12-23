# Nafez Venture ERP

A lightweight, bilingual (Arabic RTL / English LTR) internal ERP built for **Nafez Venture**, a Venture Builder operating **Nafez HQ**, **Nafez Studio**, and **Nafez Capital**.

## Modules Included

- **Founders HQ (`/`)**: Consolidated monthly burn & runway, arm-level cost breakdown (`Core HQ`, `Nafez Studio`, `Nafez Capital`), studio pulse, portfolio health flags, and latest audit activity.
- **Unified Approvals Inbox (`/approvals`)**: One-click approval/rejection/disbursement queue for expense requests and leave requests.
- **Nafez Studio (`/studio` & `/studio/[id]`)**: Venture pipeline (Kanban & table views across Idea → Validation → MVP Build → Spin-out → Graduated), squad time allocation matrix, shared service tickets, studio equity tracker, and 1-click **Studio → Capital** spin-out graduation bridge.
- **Nafez Capital (`/capital`)**: Capital pool metrics (Committed, Deployed, Reserved Follow-on, Dry Powder), Deal Flow CRM (supporting both External deals and Studio Spin-outs), Deal Closing → Portfolio conversion, and quarterly KPI / health monitoring (`GREEN`, `YELLOW`, `RED`).
- **Finance & Spend (`/finance`)**: Multi-cost-center budget utilization (direct spend + allocated team costs), expense claims ledger, recurring SaaS tracker, and CSV exports (`/api/export/*`).
- **Team & HR Ops (`/team`)**: Team directory with server-enforced RBAC compensation masking, allocation visibility, PTO requests/balances, and onboarding checklists.
- **Document Vault & Audit Log (`/vault`)**: Role-scoped corporate/legal/IC documents and chronological audit trail.

## Quick Start (Local Development)

The project uses SQLite locally (`prisma/dev.db`) so it runs immediately with zero external database setup:

```bash
pnpm install
pnpm run db:push
pnpm run db:seed
pnpm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in on `/login`.

### Seeded Demo Accounts (Password: `nafez123`)

| Role | Email | Scope |
| :--- | :--- | :--- |
| `FOUNDER` | `founder@nafez.vc` | Full visibility, approvals, payroll, Studio & Capital |
| `FINANCE_OPS` | `finance@nafez.vc` | Approvals, cost centers, SaaS, payroll, audit log |
| `STUDIO_LEAD` | `studio@nafez.vc` | Studio pipeline, squad allocations, shared services |
| `CAPITAL_LEAD` | `capital@nafez.vc` | Capital pool, Deal Flow, IC memos, Portfolio KPIs |
| `TEAM_MEMBER` | `dev@nafez.vc` | Own expenses, leaves, Studio allocations (no payroll/Capital) |
| `VENTURE_FOUNDER` | `eir@nafez.vc` | Scoped to assigned Studio venture (`Khatwa Pay`) |

## Switching to PostgreSQL (Docker / Production)

1. Start PostgreSQL with `docker compose up -d` (using `docker-compose.yml`).
2. Update `datasource db` `provider` in `prisma/schema.prisma` from `"sqlite"` to `"postgresql"`.
3. Update `DATABASE_URL` and `AUTH_SECRET` in `.env` (see `.env.example`).
4. Run `pnpm run db:push && pnpm run db:seed`.

## Scripts

- `pnpm run dev` — Start development server
- `pnpm run build` — Production build
- `pnpm test` — Run RBAC and financial unit tests
- `pnpm run lint` — Run ESLint
