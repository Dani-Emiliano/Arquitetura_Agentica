import { describe, expect, it } from "vitest";
import { validateTaskTitle } from "./task";

describe("validateTaskTitle (RN-01)", () => {
  it("remove espaços das pontas (CA-07)", () => {
    expect(validateTaskTitle("  Comprar pão  ")).toEqual({
      ok: true,
      title: "Comprar pão",
    });
    expect(validateTaskTitle("\t Comprar pão \r\n")).toEqual({
      ok: true,
      title: "Comprar pão",
    });
  });

  it.each(["", "   ", "\t\n", undefined, null, 42])(
    "recusa título vazio, só com espaços ou que não é texto: %j (CA-08)",
    (raw) => {
      expect(validateTaskTitle(raw)).toEqual({
        ok: false,
        reason: "title_required",
      });
    },
  );

  it("aceita exatamente 120 caracteres e recusa 121 (CA-09)", () => {
    expect(validateTaskTitle("a".repeat(120))).toEqual({
      ok: true,
      title: "a".repeat(120),
    });
    expect(validateTaskTitle("a".repeat(121))).toEqual({
      ok: false,
      reason: "title_too_long",
    });
  });

  it("conta o tamanho depois do trim", () => {
    expect(validateTaskTitle(`  ${"a".repeat(120)}  `)).toMatchObject({ ok: true });
  });

  it("conta caracteres, não unidades UTF-16", () => {
    expect(validateTaskTitle("😀".repeat(120))).toMatchObject({ ok: true });
    expect(validateTaskTitle("😀".repeat(121))).toEqual({
      ok: false,
      reason: "title_too_long",
    });
  });
});
