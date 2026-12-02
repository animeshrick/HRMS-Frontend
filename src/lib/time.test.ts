import { firstOfMonth, previousMonth } from "./time";

describe("firstOfMonth", () => {
  it("gives the 1st of the same month", () => {
    expect(firstOfMonth("2026-11-12")).toBe("2026-11-01");
  });
});

describe("previousMonth", () => {
  it("gives the whole month before", () => {
    expect(previousMonth("2026-11-12")).toEqual({ start: "2026-10-01", end: "2026-10-31" });
  });

  it("goes back over the new year", () => {
    expect(previousMonth("2026-01-15")).toEqual({ start: "2025-12-01", end: "2025-12-31" });
  });

  it("knows how long February is", () => {
    expect(previousMonth("2028-03-02")).toEqual({ start: "2028-02-01", end: "2028-02-29" });
  });
});
