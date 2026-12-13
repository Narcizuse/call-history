// Нагрузочный тест (неделя 8, задание 30). ТОЛЬКО против адреса превью, не живого сайта.
//
// Запуск:  E2E_BASE_URL=https://<превью>.vercel.app npm run load
// Сессия берётся из e2e/.auth/user.json (npm run e2e:login), чтобы пользователи шли по настоящему
// сценарию с входом: главная (список компаний) → карточка компании → /api/health.
// Ступени: 10 → 25 → 50 → 75 → 100 одновременных пользователей. На каждой — 2 прохода сценария на человека.
// Считаем: успешные/ошибки, коды ответов, время p50/p95/max. «Упёрлись» = ошибки > 1% или p95 > 5 с.

import { readFileSync } from "node:fs";

const base = (process.env.E2E_BASE_URL ?? "").replace(/\/$/, "");
if (!base) throw new Error("Укажите E2E_BASE_URL — адрес превью Vercel");
if (base.includes("call-history-rosy.vercel.app") && process.env.ALLOW_LIVE !== "1")
  throw new Error("Это живой сайт. Нагрузочный тест — только на превью.");

let cookie = "";
try {
  const state = JSON.parse(readFileSync("e2e/.auth/user.json", "utf8"));
  cookie = state.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
} catch {
  console.warn("Нет e2e/.auth/user.json — иду без входа (только /login и /api/health).");
}

const STAGES = (process.env.LOAD_STAGES ?? "10,25,50,75,100").split(",").map(Number);
const ROUNDS = Number(process.env.LOAD_ROUNDS ?? 2);

async function hit(path) {
  const t = performance.now();
  try {
    const headers = { ...(cookie ? { cookie } : {}), ...(process.env.VERCEL_BYPASS ? { "x-vercel-protection-bypass": process.env.VERCEL_BYPASS } : {}) };
    const r = await fetch(base + path, { headers, redirect: "manual", signal: AbortSignal.timeout(20_000) });
    const text = await r.text();
    return { path, status: r.status, ms: performance.now() - t, body: text };
  } catch (e) {
    return { path, status: 0, ms: performance.now() - t, err: e.name === "TimeoutError" ? "timeout" : e.message };
  }
}

async function findCompany() {
  if (process.env.E2E_COMPANY_IDK) return process.env.E2E_COMPANY_IDK;
  const r = await hit("/");
  const ids = [...(r.body ?? "").matchAll(/href="\/companies\/([^"/]+)"/g)].map((m) => decodeURIComponent(m[1])).filter((id) => id !== "new");
  return ids[0] ?? null;
}

async function user(idk) {
  const out = [];
  for (let i = 0; i < ROUNDS; i++) {
    if (cookie) {
      out.push(await hit("/"));
      if (idk) out.push(await hit(`/companies/${encodeURIComponent(idk)}`));
    } else out.push(await hit("/login"));
    out.push(await hit("/api/health"));
  }
  return out;
}

const pct = (arr, p) => arr[Math.max(0, Math.ceil((p / 100) * arr.length) - 1)] ?? 0; // nearest-rank

const idk = cookie ? await findCompany() : null;
console.log(`Цель: ${base} | вход: ${cookie ? "да" : "нет"} | компания: ${idk ?? "—"} | проходов на человека: ${ROUNDS}\n`);
console.log("польз. | запросов | ошибок | ошибки % | p50 мс | p95 мс | max мс | коды ответов | время ступени");

const summary = [];
for (const n of STAGES) {
  const t0 = performance.now();
  const results = (await Promise.all(Array.from({ length: n }, () => user(idk)))).flat();
  const wall = ((performance.now() - t0) / 1000).toFixed(1);
  const ms = results.map((r) => r.ms).sort((a, b) => a - b);
  // ошибка = нет ответа, 5xx, health не 200, или (с входом) страница не 200 — например, 307 на /login при протухшей сессии
  const bad = results.filter((r) => r.status === 0 || r.status >= 500 || (r.path === "/api/health" && r.status !== 200) || (cookie && r.status !== 200));
  const codes = {};
  for (const r of results) codes[r.err ?? r.status] = (codes[r.err ?? r.status] ?? 0) + 1;
  const errPct = (100 * bad.length) / results.length;
  const row = { n, total: results.length, bad: bad.length, errPct, p50: pct(ms, 50), p95: pct(ms, 95), max: ms.at(-1) };
  summary.push(row);
  console.log(
    `${String(n).padStart(6)} | ${String(row.total).padStart(8)} | ${String(row.bad).padStart(6)} | ${errPct.toFixed(1).padStart(8)} | ${row.p50.toFixed(0).padStart(6)} | ${row.p95.toFixed(0).padStart(6)} | ${row.max.toFixed(0).padStart(6)} | ${JSON.stringify(codes)} | ${wall} с`,
  );
  const healthErr = bad.find((r) => r.path === "/api/health" && r.body)?.body;
  if (healthErr) console.log(`        /api/health при ошибке: ${healthErr.slice(0, 200)}`);
  if (errPct > 1 || row.p95 > 5000) {
    console.log(`\n⚠️  Упёрлись на ${n} одновременных пользователях (ошибки ${errPct.toFixed(1)}%, p95 ${row.p95.toFixed(0)} мс).`);
    break;
  }
}
const ok = summary.filter((s) => s.errPct <= 1 && s.p95 <= 5000).at(-1);
console.log(`\nИтог: без ошибок держит ${ok ? ok.n : 0} одновременных пользователей.`);
