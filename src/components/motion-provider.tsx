"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { CheckCircle2, Info } from "lucide-react";

// Общие настройки движения + тосты.
// reducedMotion="user": если в системе включено «уменьшить движение», сдвиги и масштаб
// отключаются сами (остаётся только мягкое появление).

export const SPRING = { type: "spring", stiffness: 380, damping: 32, mass: 0.8 } as const;

type Toast = { id: number; text: string; tone: "success" | "info" };
const ToastContext = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function MotionProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const show = useCallback((text: string, tone: Toast["tone"] = "success") => {
    const id = nextId.current++;
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);
  const value = useMemo(() => show, [show]);

  return (
    <MotionConfig reducedMotion="user" transition={SPRING}>
      <ToastContext.Provider value={value}>
        {children}
        {/* Тосты выезжают снизу */}
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <AnimatePresence initial={false}>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.98 }}
                role="status"
                className="pointer-events-auto flex max-w-md items-start gap-2 rounded-2xl bg-foreground px-4 py-3 text-sm font-medium text-background shadow-lift"
              >
                {t.tone === "success" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Info className="mt-0.5 size-4 shrink-0" aria-hidden />}
                {t.text}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </ToastContext.Provider>
    </MotionConfig>
  );
}
