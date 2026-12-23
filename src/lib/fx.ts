import { prisma } from "./prisma";
import { DEFAULT_FX_RATES } from "./constants";

export async function getFxRatesMap(): Promise<Record<string, number>> {
  const rows = await prisma.exchangeRate.findMany();
  const map: Record<string, number> = { ...DEFAULT_FX_RATES };
  for (const r of rows) {
    map[r.currency] = r.rateToUsd;
  }
  return map;
}
