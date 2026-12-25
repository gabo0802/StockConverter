import records from "@/lib/swing/records.json";
import type { SetupRecord, SwingSetupId, SwingSetupRecord } from "@/lib/swing/types";
import type { StrategyId } from "@/lib/types";

/** Written by `npm run backtest`. */
export const SWING_RECORDS = records.swing as Record<SwingSetupId, SwingSetupRecord | null>;
export const HOURLY_RECORDS = records.hourly as Record<StrategyId, SetupRecord | null>;
