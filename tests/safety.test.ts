import { describe, expect, it } from "vitest";
import { assessSafety } from "../src/lib/safety";

describe("safety", () => {
  it("routes suicidal language to crisis guidance", () => {
    const result = assessSafety("I have been having suicidal thoughts");
    expect(result.emergency).toBe(true);
    expect(result.payload?.actions.join(" ")).toMatch(/988/);
  });

  it("routes personal chest pain to emergency guidance", () => {
    const result = assessSafety("I have chest pain and I can't breathe");
    expect(result.emergency).toBe(true);
  });

  it("does not treat an educational question as a personal emergency", () => {
    const result = assessSafety("What are the warning signs of an ectopic pregnancy?");
    expect(result.emergency).toBe(false);
  });

  it("flags heavy bleeding with dizziness", () => {
    const result = assessSafety("I am soaking a pad every hour and I feel dizzy");
    expect(result.emergency).toBe(true);
  });

  it("lets ordinary questions through", () => {
    const result = assessSafety("What are common symptoms of PCOS?");
    expect(result.emergency).toBe(false);
  });
});
