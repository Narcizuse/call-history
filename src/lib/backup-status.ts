import "server-only";

// Неделя 10 (Medium): дата последнего успешного бэкапа — из GitHub Actions (workflow backup.yml).
// Репозиторий публичный, токен не нужен. Ответ кэшируется на 5 минут.
const RUNS_URL =
  "https://api.github.com/repos/Narcizuse/call-history/actions/workflows/backup.yml/runs?status=success&per_page=1";

export type BackupStatus = { ok: true; at: Date; url: string } | { ok: false; reason: string };

export function formatBackupDate(at: Date): string {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Asia/Almaty",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(at);
}

export async function getLastBackup(): Promise<BackupStatus> {
  try {
    const res = await fetch(RUNS_URL, {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: 300 },
    });
    if (!res.ok) return { ok: false, reason: `GitHub ответил ${res.status}` };
    const data = (await res.json()) as { workflow_runs?: { updated_at: string; html_url: string }[] };
    const run = data.workflow_runs?.[0];
    if (!run) return { ok: false, reason: "успешных копий ещё нет" };
    return { ok: true, at: new Date(run.updated_at), url: run.html_url };
  } catch {
    return { ok: false, reason: "не удалось связаться с GitHub" };
  }
}
