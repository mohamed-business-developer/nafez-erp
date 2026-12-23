import { AlertCircle, CheckCircle2, Info } from "lucide-react";

const ALERT_STYLES = {
  error:
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300",
  success:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300",
  info:
    "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300",
} as const;

export function ActionAlert({
  type,
  message,
}: {
  type: "error" | "success" | "info";
  message: string;
}) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${ALERT_STYLES[type]}`}
    >
      {type === "error" ? (
        <AlertCircle className="h-4 w-4 shrink-0" />
      ) : type === "info" ? (
        <Info className="h-4 w-4 shrink-0" />
      ) : (
        <CheckCircle2 className="h-4 w-4 shrink-0" />
      )}
      <span>{message}</span>
    </div>
  );
}
