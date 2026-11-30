import { buildWhatsappNumber, splitSavedNumber } from "./phone";

describe("buildWhatsappNumber", () => {
  it("puts +91 in front of ten digits", () => {
    expect(buildWhatsappNumber("5878787870")).toBe("+915878787870");
    expect(buildWhatsappNumber("98765 43210")).toBe("+919876543210");
    expect(buildWhatsappNumber("98765-43210")).toBe("+919876543210");
    expect(buildWhatsappNumber(" 9876543210 ")).toBe("+919876543210");
  });

  it("accepts a number that already starts with 91 or +91, and the 0 people dial before it", () => {
    expect(buildWhatsappNumber("915878787870")).toBe("+915878787870");
    expect(buildWhatsappNumber("+91 58787 87870")).toBe("+915878787870");
    expect(buildWhatsappNumber("09876543210")).toBe("+919876543210");
  });

  it("does not mistake a ten digit number that begins with 91 for one that carries the country code", () => {
    expect(buildWhatsappNumber("9187654321")).toBe("+919187654321");
  });

  it("keeps a full number of another country as typed", () => {
    expect(buildWhatsappNumber("+1 415 555 0132")).toBe("+14155550132");
    expect(buildWhatsappNumber("+44 7911 123456")).toBe("+447911123456");
  });

  it("is not a number yet while it is too short or too long", () => {
    for (const unfinished of ["", "   ", "98765", "987654321", "98765432101234", "abc", "+", "+12345"]) {
      expect(buildWhatsappNumber(unfinished)).toBeNull();
    }
  });
});

describe("splitSavedNumber", () => {
  it("shows an Indian number as its ten digits after the fixed +91", () => {
    expect(splitSavedNumber("+919876543210")).toEqual({ hasIndiaPrefix: true, typed: "9876543210" });
  });

  it("shows any other number in full, without the +91", () => {
    expect(splitSavedNumber("+14155550132")).toEqual({ hasIndiaPrefix: false, typed: "+14155550132" });
    expect(splitSavedNumber("+91987654321")).toEqual({ hasIndiaPrefix: false, typed: "+91987654321" }); // not ten digits: shown in full so it can be fixed
  });
});
