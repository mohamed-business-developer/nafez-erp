import { prisma } from "@/lib/prisma";

export type FeatureKey = "INTERCOMPANY_INVOICING" | "ETA_LIVE_SUBMIT";

export interface ErpFeatureFlags {
  intercompanyInvoicing: boolean;
  etaLiveSubmit: boolean;
}

export const DEFAULT_FEATURE_FLAGS: ErpFeatureFlags = {
  intercompanyInvoicing: false, // Phase 1 equity-only (20-40%); avoids transfer pricing risk
  etaLiveSubmit: false, // CPA GL export fallback active until accountant confirms ETA tokens
};

export async function getFeatureFlags(): Promise<ErpFeatureFlags> {
  try {
    const rows = await prisma.featureFlag.findMany({
      select: { key: true, enabled: true },
    });
    const map = new Map(rows.map((r) => [r.key, r.enabled]));
    return {
      intercompanyInvoicing: map.get("INTERCOMPANY_INVOICING") ?? false,
      etaLiveSubmit: map.get("ETA_LIVE_SUBMIT") ?? false,
    };
  } catch {
    return DEFAULT_FEATURE_FLAGS;
  }
}

export async function requireFeatureEnabled(
  key: FeatureKey,
  customMessage?: string
): Promise<void> {
  const flags = await getFeatureFlags();
  const isEnabled =
    key === "INTERCOMPANY_INVOICING"
      ? flags.intercompanyInvoicing
      : flags.etaLiveSubmit;

  if (!isEnabled) {
    throw new Error(
      customMessage ??
        `Module Locked (${key}): Disabled under current Phase 1 governance policy.`
    );
  }
}
