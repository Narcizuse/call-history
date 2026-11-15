import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { PGlite } from "@electric-sql/pglite";

import type { Company } from "@/lib/companies";
import { mergeCompany } from "@/lib/import";
import { createTestDb } from "./helpers/db";

const COLUMNS =
  "idk, name, district, city, bin, reception_phone, email, website, lpr_name, lpr_position, status, responsible_id";

describe("test 1: импорт заполняет только пустые поля", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await createTestDb();
  });
  afterAll(async () => {
    await db.close();
  });

  test("mergeCompany: заполненное поле не перезаписывается, пустое заполняется", () => {
    const existing: Company = {
      idk: "ТЕСТ-100",
      name: "ТОО «Пример»",
      district: "Район",
      city: "Город",
      bin: null, // пусто — импорт заполнит
      reception_phone: "+7 700 000 00 01", // заполнено — импорт не тронет
      email: "   ", // одни пробелы — считается пустым
      website: null,
      lpr_name: "Иванов И. И.",
      lpr_position: null,
      status: "hot",
      responsible_id: "00000000-0000-0000-0000-000000000001",
    };
    const snapshot = structuredClone(existing);

    const merged = mergeCompany(existing, {
      idk: "ДРУГОЙ-ИДК", // ключ из импорта не берётся
      bin: "000000000100",
      reception_phone: "+7 700 999 99 99",
      email: " info@example.com ",
      website: "", // пустое значение из импорта ничего не меняет
      lpr_name: "Петров П. П.",
      status: "in_work",
    });

    // заполненные — как были
    expect(merged.reception_phone).toBe("+7 700 000 00 01");
    expect(merged.lpr_name).toBe("Иванов И. И.");
    expect(merged.status).toBe("hot");
    expect(merged.idk).toBe("ТЕСТ-100");
    // пустые — заполнены
    expect(merged.bin).toBe("000000000100");
    expect(merged.email).toBe("info@example.com");
    // пустое из импорта не превращается в значение
    expect(merged.website).toBeNull();
    expect(merged.lpr_position).toBeNull();
    // исходный объект не изменился
    expect(existing).toEqual(snapshot);
  });

  test("в базе: после импорта заполненный телефон прежний, пустой БИН заполнен", async () => {
    // ТЕСТ-003 из тестовых данных: телефон заполнен, БИН пустой
    const before = (await db.query<Company>(`select ${COLUMNS} from companies where idk = 'ТЕСТ-003'`)).rows[0];
    expect(before.reception_phone).toBe("+7 700 000 00 03");
    expect(before.bin).toBeNull();

    const merged = mergeCompany(before, { reception_phone: "+7 777 111 22 33", bin: "000000000003" });
    await db.query(`update companies set reception_phone = $1, bin = $2 where idk = $3`, [
      merged.reception_phone,
      merged.bin,
      merged.idk,
    ]);

    const after = (await db.query<Company>(`select ${COLUMNS} from companies where idk = 'ТЕСТ-003'`)).rows[0];
    expect(after.reception_phone).toBe("+7 700 000 00 03");
    expect(after.bin).toBe("000000000003");
  });
});
