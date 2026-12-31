import { touchScreen } from "@/frontend/lib/animate";
import { errorText } from "@/frontend/lib/error-text";
import { Icon } from "@/frontend/components/ui";
import { fmtNumber } from "@/frontend/lib/data";
import { toast } from "@/frontend/lib/feedback";
import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import { useT } from "@/frontend/lib/hooks/useT";
import {
  barcodeOf,
  foodByBarcode,
  searchFoods,
  type FoodMatch,
  type LookedUpFood,
} from "@/frontend/lib/open-food-facts";
import { normalizeSearch } from "@/frontend/lib/search/model";
import { clientObjectId } from "@/frontend/lib/sync/object-id";
import {
  NUTRIENTS,
  recordsOf,
  type FoodFacts,
  type FoodItem,
  type NutrientKey,
  type RecordOf,
} from "@/lib/health";
import { t } from "@/lib/i18n";
import { lazy, Suspense, useId, useMemo, useRef, useState } from "react";
import {
  asText,
  DeleteButton,
  HealthDialog,
  needNumber,
  NumberField,
  parseNumber,
  readNumber,
} from "./HealthDialog";

const BarcodeScanner = lazy(() => import("./BarcodeScanner"));

/** Keeps the encrypted record of a full meal template well under the server's size limit. */
export const MAX_ITEMS = 20;
const SUGGESTIONS = 6;
const MAIN = NUTRIENTS.filter((n) => "macro" in n);
const MORE = NUTRIENTS.filter((n) => !("macro" in n));

/** A food being typed: every number stays text until it is checked. */
type FoodDraft = {
  name: string;
  serving: string;
  kcal: string;
  n: Partial<Record<NutrientKey, string>>;
  /** Barcode of the Open Food Facts product it was filled from. */
  code?: string;
};
/** A food in a meal being edited. The servings box is text for the same reason. */
export type ItemDraft = { key: string; food: FoodFacts; qty: string };

export const itemDrafts = (items: FoodItem[] = []): ItemDraft[] =>
  items.map(({ qty, ...food }) => ({ key: clientObjectId(), food, qty: asText(qty) }));

/** Items as typed so far, for live totals; an unreadable servings box counts as none. */
export const liveItems = (drafts: ItemDraft[]): FoodItem[] =>
  drafts.map(({ food, qty }) => ({ ...food, qty: parseNumber(qty) || 0 }));

/** Items to save, or an error naming the food whose servings are wrong. */
export const readItems = (drafts: ItemDraft[]): FoodItem[] =>
  drafts.map(({ food, qty }) => ({
    ...food,
    qty: needNumber(t("food.servings", { name: food.name }), qty, 0.05, 100),
  }));

const foodDraft = (food?: LookedUpFood, name = ""): FoodDraft => ({
  name: food?.name ?? name,
  serving: food?.serving ?? "",
  kcal: asText(food?.kcal),
  n: Object.fromEntries(Object.entries(food?.n ?? {}).map(([key, value]) => [key, asText(value)])),
});

/** Check a typed food. A nutrient left empty stays absent, so it is never read as zero. */
function readFood(draft: FoodDraft): FoodFacts {
  const name = draft.name.trim();
  if (!name) throw new Error(t("health.required", { label: t("health.name") }));

  return {
    name,
    serving: draft.serving.trim(),
    kcal: needNumber(t("health.n.kcal"), draft.kcal, 0, 10000),
    n: Object.fromEntries(
      NUTRIENTS.flatMap(({ key }) => {
        const value = readNumber(t(`health.n.${key}`), draft.n[key] ?? "", 0, 100000);

        return value === undefined ? [] : [[key, value]];
      }),
    ),
  };
}

/** Name, serving, calories and nutrients of one food. */
function FoodFields({
  draft,
  onChange,
}: {
  draft: FoodDraft;
  onChange: (draft: FoodDraft) => void;
}) {
  const t = useT();
  const uid = useId();

  /** One nutrient box. */
  const box = ({ key, unit }: (typeof NUTRIENTS)[number]) => (
    <NumberField
      key={key}
      label={t("food.amount", { name: t(`health.n.${key}`), unit })}
      value={draft.n[key] ?? ""}
      onChange={(value) => onChange({ ...draft, n: { ...draft.n, [key]: value } })}
    />
  );

  return (
    <>
      <div className="editor-field">
        <label className="fld-label" htmlFor={`${uid}-name`}>
          {t("health.name")}
        </label>
        <input
          id={`${uid}-name`}
          className="text-in"
          maxLength={80}
          value={draft.name}
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
        />
      </div>
      <p className="fld-hint">{t("food.perServing")}</p>
      <div className="health-pair">
        <div className="editor-field">
          <label className="fld-label" htmlFor={`${uid}-serving`}>
            {t("food.serving")}
          </label>
          <input
            id={`${uid}-serving`}
            className="text-in"
            maxLength={40}
            placeholder={t("food.servingHint")}
            value={draft.serving}
            onChange={(event) => onChange({ ...draft, serving: event.target.value })}
          />
        </div>
        <NumberField
          label={t("food.kcal")}
          value={draft.kcal}
          onChange={(kcal) => onChange({ ...draft, kcal })}
        />
        {MAIN.map(box)}
      </div>
      <details className="health-more">
        <summary>{t("meals.moreNutrients")}</summary>
        <div className="health-pair">{MORE.map(box)}</div>
      </details>
    </>
  );
}

/** Saved foods, the ones eaten most recently first, then the newest. */
function useSavedFoods(health: HealthState) {
  const { records } = health;

  return useMemo(() => {
    /* Meals keep a copy of a food, not its id, so the name is what ties them together. */
    const eaten = new Map<string, string>();
    for (const meal of recordsOf(records, "meal"))
      for (const { name } of meal.data.items)
        if ((eaten.get(name) ?? "") < meal.day!) eaten.set(name, meal.day!);
    const last = (r: RecordOf<"food">) => eaten.get(r.data.name) ?? "";

    return recordsOf(records, "food")
      .reverse()
      .sort((a, b) => last(b).localeCompare(last(a)));
  }, [records]);
}

/** Credit and link that the Open Food Facts licence asks for. */
function Credit({ code }: { code?: string }) {
  const t = useT();

  return (
    <p className="fld-hint">
      {t(code ? "off.check" : "off.credit")}{" "}
      <a
        href={`https://world.openfoodfacts.org${code ? `/product/${code}` : ""}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        Open Food Facts
      </a>
    </p>
  );
}

/** Foods in one meal: servings, removal, and a box that finds a saved food or starts a new one. */
export function ItemsEditor({
  health,
  items,
  onChange,
  addLabel,
  startOpen = false,
}: {
  health: HealthState;
  items: ItemDraft[];
  onChange: (items: ItemDraft[]) => void;
  /** Names the meal for a screen reader when a form holds several of these. */
  addLabel: string;
  startOpen?: boolean;
}) {
  const t = useT();
  const uid = useId();
  const [finding, setFinding] = useState(startOpen);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<FoodDraft | null>(null);
  const [error, setError] = useState("");

  const [scanning, setScanning] = useState(false);
  const [looking, setLooking] = useState(false);
  const [matches, setMatches] = useState<FoodMatch[] | null>(null);
  /* Counts lookups, so an answer that arrives after the person moved on is dropped. */
  const lookup = useRef(0);

  const wanted = normalizeSearch(query);
  const code = barcodeOf(query);
  const saved = useSavedFoods(health);
  const foods = saved
    .filter((r) => normalizeSearch(r.data.name).includes(wanted))
    .slice(0, SUGGESTIONS);

  /** Forget the last lookup and whatever it is still waiting for. */
  const resetLookup = () => {
    lookup.current += 1;
    setLooking(false);
    setMatches(null);
    setError("");
  };

  /** Run one lookup, showing its error unless the person has moved on. */
  const look = async <T,>(run: () => Promise<T>, done: (value: T) => void) => {
    const mine = ++lookup.current;
    setError("");
    setLooking(true);
    try {
      const value = await run();
      if (mine === lookup.current) done(value);
    } catch (err) {
      if (mine === lookup.current) setError(errorText(err, t("off.failed")));
    } finally {
      if (mine === lookup.current) setLooking(false);
    }
  };

  /** Fill the food form from a product, to check before saving. */
  const openProduct = (barcode: string) =>
    look(
      () => foodByBarcode(barcode),
      (food) => setDraft({ ...foodDraft(food), code: barcode }),
    );

  /** Look up whatever was typed: a barcode reads one product, a name searches. */
  const lookUp = () => (code ? openProduct(code) : look(() => searchFoods(query), setMatches));

  /** Put a food in the meal as one serving and close the finder. */
  const add = ({ name, serving, kcal, n }: FoodFacts) => {
    onChange([...items, { key: clientObjectId(), food: { name, serving, kcal, n }, qty: "1" }]);
    setFinding(false);
    setQuery("");
    setDraft(null);
    setScanning(false);
    resetLookup();
  };

  /** Save a typed food for next time, then use it here. */
  const saveNew = async () => {
    if (!draft) return;
    try {
      const food = readFood(draft);
      await health.change({
        save: [
          { id: clientObjectId(), at: new Date().toISOString(), data: { k: "food", ...food } },
        ],
      });
      add(food);
    } catch (err) {
      setError(errorText(err, t("health.saveFailed")));
    }
  };

  return (
    <div className="health-items">
      {items.length ? (
        <ul>
          {items.map(({ key, food, qty }) => (
            <li key={key}>
              <span className="health-item-name">
                {food.name}
                <small>
                  {food.serving ? `${food.serving} · ` : ""}
                  {t("health.kcal", { n: fmtNumber(food.kcal * (parseNumber(qty) || 0)) })}
                </small>
              </span>
              <input
                className="text-in health-qty"
                type="text"
                inputMode="decimal"
                maxLength={6}
                aria-label={t("food.servings", { name: food.name })}
                value={qty}
                onChange={(event) =>
                  onChange(
                    items.map((row) =>
                      row.key === key ? { ...row, qty: event.target.value } : row,
                    ),
                  )
                }
              />
              <span className="health-unit" aria-hidden="true">
                {t("food.servingsShort")}
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label={t("food.remove", { name: food.name })}
                onClick={() => onChange(items.filter((row) => row.key !== key))}
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {draft ? (
        <fieldset className="health-new-food">
          <legend>{t("food.newBlank")}</legend>
          {draft.code ? <Credit code={draft.code} /> : null}
          <FoodFields draft={draft} onChange={setDraft} />
          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="health-choice">
            <button
              className="ghost-btn"
              type="button"
              onClick={() => {
                setDraft(null);
                setError("");
              }}
            >
              {t("action.back")}
            </button>
            <button className="primary-btn" type="button" onClick={() => void saveNew()}>
              {t("food.addToMeal")}
            </button>
          </div>
        </fieldset>
      ) : finding ? (
        <div className="editor-field">
          <label className="fld-label" htmlFor={`${uid}-find`}>
            {t("food.find")}
          </label>
          <input
            id={`${uid}-find`}
            className="text-in"
            type="search"
            autoComplete="off"
            maxLength={80}
            autoFocus={!touchScreen()}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              resetLookup();
            }}
            onKeyDown={(event) => {
              /* Enter here means "this food", not "save the meal". */
              if (event.key !== "Enter") return;
              event.preventDefault();
              if (code) void openProduct(code);
              else if (wanted && foods[0]) add(foods[0].data);
              else if (wanted) setDraft(foodDraft(undefined, query.trim()));
            }}
          />
          <ul className="health-found">
            {foods.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => add(r.data)}>
                  <span>{r.data.name}</span>
                  <small>
                    {r.data.serving ? `${r.data.serving} · ` : ""}
                    {t("health.kcal", { n: fmtNumber(r.data.kcal) })}
                  </small>
                </button>
              </li>
            ))}
            <li>
              <button type="button" onClick={() => setDraft(foodDraft(undefined, query.trim()))}>
                <span>
                  <Icon name="plus" size={15} />{" "}
                  {query.trim() ? t("food.new", { name: query.trim() }) : t("food.newBlank")}
                </span>
              </button>
            </li>
            {wanted ? (
              <li>
                <button type="button" disabled={looking} onClick={() => void lookUp()}>
                  <span>
                    <Icon name="search" size={15} />{" "}
                    {looking ? t("off.looking") : t(code ? "off.lookUp" : "off.search")}
                  </span>
                </button>
              </li>
            ) : null}
            <li>
              <button
                type="button"
                aria-expanded={scanning}
                onClick={() => {
                  resetLookup();
                  setScanning((open) => !open);
                }}
              >
                <span>
                  <Icon name={scanning ? "close" : "barcode"} size={15} />{" "}
                  {t(scanning ? "off.stopScan" : "off.scan")}
                </span>
              </button>
            </li>
          </ul>
          {scanning ? (
            <Suspense fallback={<p className="fld-hint">{t("off.openingCamera")}</p>}>
              <BarcodeScanner
                onFound={(found) => {
                  setScanning(false);
                  setQuery(found);
                  void openProduct(found);
                }}
              />
            </Suspense>
          ) : null}
          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}
          {matches ? (
            <div role="status">
              {matches.length ? null : <p className="fld-hint">{t("off.none")}</p>}
              <ul className="health-found">
                {matches.map((match) => (
                  <li key={match.code}>
                    <button
                      type="button"
                      disabled={looking}
                      onClick={() => void openProduct(match.code)}
                    >
                      <span>{match.name}</span>
                      <small>{match.brand}</small>
                    </button>
                  </li>
                ))}
              </ul>
              {matches.length ? <Credit /> : null}
            </div>
          ) : null}
        </div>
      ) : items.length < MAX_ITEMS ? (
        <button
          type="button"
          className="link-btn"
          aria-label={addLabel}
          onClick={() => setFinding(true)}
        >
          <Icon name="plus" size={15} /> {t("food.add")}
        </button>
      ) : (
        <p className="fld-hint">{t("meals.tooMany", { max: MAX_ITEMS })}</p>
      )}
    </div>
  );
}

/** Edit or delete a saved food. Meals keep their own copy, so past days stay as they were. */
export function FoodDialog({
  health,
  food,
  onClose,
}: {
  health: HealthState;
  food: RecordOf<"food">;
  onClose: () => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState(() => foodDraft(food.data));

  return (
    <HealthDialog
      title={t("food.edit")}
      value={draft}
      onClose={onClose}
      onSubmit={async () => {
        await health.change({ save: [{ ...food, data: { k: "food", ...readFood(draft) } }] });
        toast(t("health.saved"));
      }}
      aside={
        <DeleteButton health={health} ids={[food.id]} name={food.data.name} onDeleted={onClose} />
      }
    >
      <FoodFields draft={draft} onChange={setDraft} />
      <p className="fld-hint">{t("food.savedNote")}</p>
    </HealthDialog>
  );
}
