// The WhatsApp report numbers are Indian by default: the form shows a fixed "+91" in front of the box,
// so the super admin types only the 10 digits. A number with another country code can still be typed in full, starting with "+".

const INDIA_CODE = "91";
const INDIAN_NUMBER_DIGITS = 10;
const MINIMUM_INTERNATIONAL_DIGITS = 10;
const MAXIMUM_INTERNATIONAL_DIGITS = 15;

/** What to send to the server for what was typed after the "+91", or null while it is not a complete number yet. */
export function buildWhatsappNumber(typed: string): string | null {
  const cleaned = typed.replace(/[^\d+]/g, "");
  if (cleaned.startsWith("+")) {
    // A full number with its own country code (+91 or another country): kept as typed.
    const digits = cleaned.replace(/\D/g, "");
    return digits.length >= MINIMUM_INTERNATIONAL_DIGITS && digits.length <= MAXIMUM_INTERNATIONAL_DIGITS ? `+${digits}` : null;
  }
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length === INDIAN_NUMBER_DIGITS + INDIA_CODE.length && digits.startsWith(INDIA_CODE)) {
    return `+${digits}`; // typed "91" and the number, without the +
  }
  const withoutLeadingZeros = digits.replace(/^0+/, ""); // 09876543210 is how a number is often dialled inside India
  return withoutLeadingZeros.length === INDIAN_NUMBER_DIGITS ? `+${INDIA_CODE}${withoutLeadingZeros}` : null;
}

/** A saved number split for the edit form: an Indian one shows only its 10 digits after the fixed "+91", any other shows in full. */
export function splitSavedNumber(saved: string): { hasIndiaPrefix: boolean; typed: string } {
  const indian = /^\+91(\d{10})$/.exec(saved);
  return indian ? { hasIndiaPrefix: true, typed: indian[1]! } : { hasIndiaPrefix: false, typed: saved };
}
