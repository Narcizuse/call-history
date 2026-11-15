"use client";

import { useRef, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Код из 6 цифр: 6 отдельных ячеек, автопереход вперёд, Backspace — назад,
 * вставка из буфера раскладывает код по ячейкам. В форму уходит одно поле `name`.
 */
export function OtpInput({
  name = "code",
  length = 6,
  invalid,
  autoFocus,
  label = "Код из Telegram",
}: {
  name?: string;
  length?: number;
  invalid?: boolean;
  autoFocus?: boolean;
  label?: string;
}) {
  const [digits, setDigits] = useState<string[]>(Array(length).fill(""));
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  const focus = (i: number) => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus();

  const fill = (start: number, text: string) => {
    const clean = text.replace(/\D/g, "").slice(0, length - start);
    if (!clean) return;
    setDigits((d) => {
      const next = [...d];
      clean.split("").forEach((ch, k) => (next[start + k] = ch));
      return next;
    });
    focus(start + clean.length);
  };

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <input type="hidden" name={name} value={digits.join("")} />
      <div className="flex max-w-sm gap-2" onPaste={(e) => {
        e.preventDefault();
        const i = refs.current.findIndex((el) => el === document.activeElement);
        fill(i < 0 ? 0 : i, e.clipboardData.getData("text"));
      }}>
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            value={d}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            autoFocus={autoFocus && i === 0}
            maxLength={length} // чтобы автоподстановка кода из SMS/Telegram попала целиком
            aria-label={`Цифра ${i + 1} из ${length}`}
            aria-invalid={invalid ? true : undefined}
            className={cn(
              "h-12 w-full min-w-0 rounded-md border border-input bg-card text-center text-xl font-semibold tabular-nums shadow-soft outline-none transition-[border-color,box-shadow] sm:h-14",
              "focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25",
              "aria-invalid:border-overdue"
            )}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "");
              if (v.length > 1) return fill(i, v); // вставили или автоподставили несколько цифр
              setDigits((x) => x.map((c, k) => (k === i ? v : c)));
              if (v) focus(i + 1);
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !digits[i] && i > 0) {
                // пустая ячейка: стереть предыдущую цифру и встать на неё — ровно одна цифра за нажатие
                e.preventDefault();
                setDigits((x) => x.map((c, k) => (k === i - 1 ? "" : c)));
                focus(i - 1);
              }
              if (e.key === "ArrowLeft") focus(i - 1);
              if (e.key === "ArrowRight") focus(i + 1);
            }}
            onFocus={(e) => e.target.select()}
          />
        ))}
      </div>
    </fieldset>
  );
}
