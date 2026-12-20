/**
 * What a user may send to "Find my investors". Shared by the form (browser)
 * and the API route (server), so both apply the same limits.
 */
import { z } from "zod";
import { CURRENCIES, GEOGRAPHIES, SECTORS, STAGES } from "./taxonomy.ts";

export const NAME_MAX = 80;
export const DESCRIPTION_MIN = 30;
export const DESCRIPTION_MAX = 2000;
/** In the form's units: crore for INR, million for USD (see INPUT_UNIT). */
export const AMOUNT_MAX = 100_000;
/** Largest request body the API reads, in characters. */
export const BODY_MAX = 8_000;

export const MatchInputSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .max(NAME_MAX, `Keep the name under ${NAME_MAX} characters.`)
    .transform((value) => value || undefined)
    .optional(),
  description: z
    .string({ error: "Describe your startup." })
    .trim()
    .min(DESCRIPTION_MIN, `Describe your startup in at least ${DESCRIPTION_MIN} characters.`)
    .max(DESCRIPTION_MAX, `Keep the description under ${DESCRIPTION_MAX} characters.`),
  sector: z.enum(SECTORS, { error: "Choose an industry." }),
  stage: z.enum(STAGES, { error: "Choose a fundraising stage." }),
  amount: z
    .number({ error: "Enter the amount you are raising." })
    .finite("Enter the amount you are raising.")
    .positive("Enter an amount above zero.")
    .max(AMOUNT_MAX, "That amount is too large."),
  currency: z.enum(CURRENCIES, { error: "Choose a currency." }),
  geography: z.enum(GEOGRAPHIES, { error: "Choose a geography." }),
});

export type MatchInput = z.infer<typeof MatchInputSchema>;
export type MatchField = keyof MatchInput;
export type FieldErrors = Partial<Record<MatchField, string>>;

/** First error message per field. */
export function fieldErrorsOf(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && field in MatchInputSchema.shape && !(field in out)) {
      out[field as MatchField] = issue.message;
    }
  }
  return out;
}
