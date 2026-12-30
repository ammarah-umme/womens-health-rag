import { describe, expect, it } from "vitest";
import { estimateCycle } from "../src/lib/tools/cycle";
import { lookupScreening } from "../src/lib/tools/screening";

describe("cycle calculator", () => {
  it("estimates ovulation 14 days before the next period", () => {
    const result = estimateCycle({ lastPeriodStart: "2026-03-01", cycleLength: 28 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.nextPeriodStart).toBe("2026-03-29");
    expect(result.estimatedOvulation).toBe("2026-03-15");
    expect(result.fertileWindowStart).toBe("2026-03-10");
  });

  it("rejects an impossible date", () => {
    const result = estimateCycle({ lastPeriodStart: "2026-02-31", cycleLength: 28 });
    expect(result.ok).toBe(false);
  });
});

describe("screening lookup", () => {
  it("starts cervical screening notes at 21 and mammograms at 40", () => {
    const young = lookupScreening({ age: 24 });
    expect(young.ok).toBe(true);
    if (!young.ok) return;
    expect(young.items[0].recommendation).toMatch(/Pap/);
    expect(young.items[1].recommendation).toMatch(/Before 40/);

    const mid = lookupScreening({ age: 45 });
    expect(mid.ok).toBe(true);
    if (!mid.ok) return;
    expect(mid.items[1].recommendation).toMatch(/every 2 years/);
  });
});
