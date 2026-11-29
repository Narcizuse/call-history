import { cn } from "@/lib/utils";
import { statusLine, type AgreementTouch } from "@/lib/agreements";

/** Статус договорённости: «ждёт решения» (синий), «подтверждена» (зелёный), «отклонена» (тёмный). */
export function DecisionBadge({ touch }: { touch: Pick<AgreementTouch, "decision" | "decider" | "decided_at" | "confirmed_by"> }) {
  const text = statusLine(touch);
  if (!text) return null;
  const decision = touch.decision ?? (touch.confirmed_by ? "confirmed" : null);
  return (
    <span
      className={cn(
        "inline-flex min-h-6 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        decision === "pending" && "bg-pending-soft text-pending",
        decision === "confirmed" && "bg-accent text-accent-foreground",
        decision === "rejected" && "bg-foreground/10 text-foreground"
      )}
    >
      {text}
    </span>
  );
}
