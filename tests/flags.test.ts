import { describe, expect, it } from "vitest";

import { isLoginTipsEnabled } from "@/lib/flags";

describe("фича-флаг подсказок на странице входа", () => {
  it("в продакшне выключен", () => {
    expect(isLoginTipsEnabled({ VERCEL_ENV: "production" })).toBe(false);
  });
  it("в превью включён", () => {
    expect(isLoginTipsEnabled({ VERCEL_ENV: "preview" })).toBe(true);
  });
  it("в продакшне включается только явно", () => {
    expect(isLoginTipsEnabled({ VERCEL_ENV: "production", FLAG_LOGIN_TIPS: "1" })).toBe(true);
  });
});
