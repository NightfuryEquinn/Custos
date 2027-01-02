import { round2, type FoodFacts, type NutrientKey } from "@/lib/health";
import { t } from "@/lib/i18n";

/**
 * Food lookups in Open Food Facts, a public database (ODbL). The browser asks it directly, with
 * no cookies and no referrer, and only when someone presses Search or scans a barcode, so the
 * Hushkeibo server never sees what was looked up. No key is needed.
 */
const PRODUCT = "https://world.openfoodfacts.org/api/v3.6/product/";
/* v3.6 has no search by name; this is the project's own search service. */
const SEARCH = "https://search.openfoodfacts.org/search";
const TIMEOUT_MS = 12_000;
const RESULTS = 8;

/** A product as a food to check before saving. Calories can be missing from a label. */
export type LookedUpFood = Omit<FoodFacts, "kcal"> & { kcal?: number };
/** One search result; its full numbers are read when it is chosen. */
export type FoodMatch = { code: string; name: string; brand: string };

/** Their nutrient names, and how many of our units make one gram. */
const FIELDS: Record<NutrientKey, readonly [name: string, perGram: number]> = {
  protein: ["proteins", 1],
  carbs: ["carbohydrates", 1],
  fat: ["fat", 1],
  fibre: ["fiber", 1],
  sugar: ["sugars", 1],
  satFat: ["saturated-fat", 1],
  sodium: ["sodium", 1e3],
  potassium: ["potassium", 1e3],
  calcium: ["calcium", 1e3],
  iron: ["iron", 1e3],
  magnesium: ["magnesium", 1e3],
  zinc: ["zinc", 1e3],
  vitA: ["vitamin-a", 1e6],
  vitC: ["vitamin-c", 1e3],
  vitD: ["vitamin-d", 1e6],
  vitB12: ["vitamin-b12", 1e6],
  folate: ["vitamin-b9", 1e6],
};
const IN_GRAMS: Record<string, number> = { g: 1, mg: 1e-3, µg: 1e-6, μg: 1e-6, mcg: 1e-6 };

type Json = Record<string, unknown>;
/** The value as an object, or an empty one: nothing in a reply is trusted to have a shape. */
const obj = (value: unknown): Json => (value && typeof value === "object" ? (value as Json) : {});
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const amount = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;

/** The digits of a barcode (EAN-8 to GTIN-14), or null when the text is something else. */
export function barcodeOf(typed: string): string | null {
  const digits = typed.replace(/[\s-]/g, "");

  return /^\d{8,14}$/.test(digits) ? digits : null;
}

/**
 * A product reply as one serving of a food, or null without a name. Values marked as an estimate
 * were guessed from the ingredients, so they are left blank like anything a label leaves out.
 */
export function toFoodFacts(product: unknown): LookedUpFood | null {
  const row = obj(product);
  const brand = text(row.brands).split(",")[0]!.trim();
  const title = text(row.product_name);
  if (!title && !brand) return null;
  const name =
    title && brand && !title.toLowerCase().includes(brand.toLowerCase())
      ? `${title} (${brand})`
      : title || brand;

  const nutrition = obj(row.nutrition);
  const set = obj(nutrition.aggregated_set);
  const nutrients = obj(set.nutrients);
  const inputs = Array.isArray(nutrition.input_sets) ? nutrition.input_sets.map(obj) : [];
  const labelled = inputs.find((input) => input.per === "serving" && amount(input.per_quantity));
  const unit = set.per === "100ml" ? "ml" : "g";
  const size = labelled && (text(labelled.per_unit) || unit) === unit ? labelled.per_quantity : 100;
  /* Already per serving when the label gave nothing per 100 g. */
  const factor = set.per === "serving" ? 1 : (size as number) / 100;
  const serving =
    set.per === "serving" ? text(row.serving_size) || "1" : `${round2(size as number)} ${unit}`;

  /** A stated amount for one serving, in the unit it came in. */
  const read = (key: string) => {
    const entry = obj(nutrients[key]);
    const value = entry.source === "estimate" ? undefined : amount(entry.value);

    return value === undefined ? undefined : { value: value * factor, unit: text(entry.unit) };
  };

  const kcal = read("energy-kcal")?.value;
  const kj = read("energy-kj")?.value;
  const energy = kcal ?? (kj === undefined ? undefined : kj / 4.184);

  return {
    name: name.slice(0, 80),
    serving: serving.slice(0, 40),
    ...(energy === undefined ? {} : { kcal: round2(energy) }),
    n: Object.fromEntries(
      Object.entries(FIELDS).flatMap(([key, [field, perGram]]) => {
        const found = read(field);
        const grams = found && IN_GRAMS[found.unit];

        return found && grams ? [[key, round2(found.value * grams * perGram)]] : [];
      }),
    ),
  };
}

/** Ask Open Food Facts, turning every failure into a sentence. Null means it has no such food. */
async function ask(url: string): Promise<Json | null> {
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (cause) {
    throw new Error(t(navigator.onLine ? "off.failed" : "off.offline"), { cause });
  }
  if (response.status === 404) return null;
  if (response.status === 429) throw new Error(t("off.busy"));
  if (!response.ok) throw new Error(t("off.failed"));

  return obj(await response.json().catch(() => null));
}

/** One product by barcode. */
export async function foodByBarcode(code: string): Promise<LookedUpFood> {
  const fields = "code,product_name,brands,serving_size,nutrition";
  const reply = await ask(`${PRODUCT}${encodeURIComponent(code)}?fields=${fields}`);
  const food = toFoodFacts(reply?.product);
  if (!food) throw new Error(t("off.notFound"));

  return food;
}

/** One page of products whose name matches, most relevant first, and whether more follow. */
export async function searchFoods(
  typed: string,
  page = 1,
): Promise<{ foods: FoodMatch[]; more: boolean }> {
  /* The service reads Lucene syntax; a stray quote or bracket would be an error, not a word. */
  const words = typed.replace(/[+\-!(){}[\]^"~*?:\\/&|<>=]/g, " ").trim();
  if (!words) return { foods: [], more: false };
  const query = new URLSearchParams({
    q: words,
    page_size: String(RESULTS),
    page: String(page),
    langs: "en,zh",
    fields: "code,product_name,brands",
  });
  const reply = await ask(`${SEARCH}?${query}`);

  const hits: unknown[] = Array.isArray(reply?.hits) ? reply.hits : [];
  const foods = hits.flatMap((hit) => {
    const row = obj(hit);
    const code = barcodeOf(text(row.code));
    const name = text(row.product_name);
    const first: unknown = Array.isArray(row.brands) ? row.brands[0] : row.brands;
    /* Brands arrive as tags such as "xx:nestle". */
    const brand = text(first)
      .replace(/^\w\w:/, "")
      .replaceAll("-", " ");

    return code && name ? [{ code, name, brand }] : [];
  });

  return { foods, more: page < (amount(reply?.page_count) ?? 0) };
}
