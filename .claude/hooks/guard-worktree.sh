#!/bin/sh
# Неделя 10 (Hard): хук Claude Code (PreToolUse, Bash).
# Не даёт удалить рабочую копию (git worktree remove / rm -rf папки с .git),
# если в ней есть незакоммиченные изменения или коммиты, которых нет на GitHub.
# Код выхода 2 = Claude Code отменяет команду и показывает причину.
input=$(cat)
cmd=$(printf '%s' "$input" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(JSON.parse(s).tool_input.command||"")}catch{}})')

target=""
case "$cmd" in
  *"git worktree remove"*)
    target=$(printf '%s' "$cmd" | sed -E 's/.*git worktree remove( +(-f|--force))* +([^ ;&|]+).*/\3/') ;;
  *"rm -"*r*)
    target=$(printf '%s' "$cmd" | sed -E 's/.*rm +-[a-zA-Z]+ +([^ ;&|]+).*/\1/') ;;
  *) exit 0 ;;
esac
[ -n "$target" ] || exit 0
[ -e "$target/.git" ] || exit 0   # это не рабочая копия git — пропускаем

dirty=$(git -C "$target" status --porcelain 2>/dev/null)
branch=$(git -C "$target" rev-parse --abbrev-ref HEAD 2>/dev/null)
if git -C "$target" rev-parse --abbrev-ref '@{u}' >/dev/null 2>&1; then
  unpushed=$(git -C "$target" log --oneline '@{u}..HEAD' 2>/dev/null)
else
  unpushed=$(git -C "$target" log --oneline HEAD --not --remotes 2>/dev/null)
fi

if [ -n "$dirty" ] || [ -n "$unpushed" ]; then
  {
    echo "⛔ Хук guard-worktree: удаление рабочей копии $target остановлено (ветка $branch)."
    [ -n "$dirty" ] && { echo "Незакоммиченные изменения:"; echo "$dirty"; }
    [ -n "$unpushed" ] && { echo "Коммиты, которых нет на GitHub:"; echo "$unpushed"; }
    echo "Сначала git commit и git push, потом удаляйте."
  } >&2
  exit 2
fi
exit 0
