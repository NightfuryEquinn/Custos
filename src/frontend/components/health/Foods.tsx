import { touchScreen } from "@/frontend/lib/animate";
import { errorText } from "@/frontend/lib/error-text";
import { Icon, IconButton } from "@/frontend/components/ui";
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
  stepServings,
  sumFoods,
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
      </div>
      <div className="health-facts-form">
        <p className="fld-label">{`${t("food.nutrients")} · ${t("state.optional")}`}</p>
        <p className="fld-hint">{t("food.perServing")}</p>
        <div className="health-trio">{MAIN.map(box)}</div>
        <details className="health-more">
          <summary>{t("meals.moreNutrients")}</summary>
          <div className="health-pair">{MORE.map(box)}</div>
        </details>
      </div>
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

/** What one serving is. Blank and a bare "1", which some labels give, both read as "1 serving". */
const servingText = ({ serving }: FoodFacts) =>
  /^1?$/.test(serving.trim()) ? t("food.oneServing") : serving;

/** The same food with the same figures, so picking it again adds a serving, not a second row. */
const sameFood = (a: FoodFacts, b: FoodFacts) =>
  a.name === b.name && a.serving === b.serving && a.kcal === b.kcal;

/** Type a food once: it is saved for next time and added to the meal. */
function NewFoodDialog({
  health,
  start,
  onAdd,
  onClose,
}: {
  health: HealthState;
  start: FoodDraft;
  onAdd: (food: FoodFacts) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState(start);

  return (
    <HealthDialog
      title={t("food.newTitle")}
      value={draft}
      submitLabel={t("food.addToMeal")}
      onClose={onClose}
      onSubmit={async () => {
        const food = readFood(draft);
        await health.change({
          save: [
            { id: clientObjectId(), at: new Date().toISOString(), data: { k: "food", ...food } },
          ],
        });
        onAdd(food);
      }}
    >
      {start.code ? <Credit code={start.code} /> : null}
      <FoodFields draft={draft} onChange={setDraft} />
    </HealthDialog>
  );
}

/** One food in the meal: what it adds up to, and how many servings. */
function ItemRow({
  item: { food, qty },
  onQty,
  onRemove,
}: {
  item: ItemDraft;
  onQty: (qty: string) => void;
  onRemove: () => void;
}) {
  const t = useT();
  const count = parseNumber(qty) || 0;
  const less = stepServings(count, -1);

  return (
    <li>
      <span className="health-item-name">
        {food.name}
        <small>
          {`${count === 1 ? "" : `${asText(count)} × `}${servingText(food)} · ${t("health.kcal", { n: fmtNumber(food.kcal * count) })}`}
        </small>
      </span>
      <span className="health-qty">
        <button
          type="button"
          className="icon-btn"
          aria-label={t(less ? "food.less" : "food.remove", { name: food.name })}
          onClick={() => (less ? onQty(asText(less)) : onRemove())}
        >
          <Icon name={less ? "minus" : "trash"} size={16} />
        </button>
        <input
          className="text-in"
          type="text"
          inputMode="decimal"
          maxLength={6}
          aria-label={t("food.servings", { name: food.name })}
          value={qty}
          onChange={(event) => onQty(event.target.value)}
        />
        <button
          type="button"
          className="icon-btn"
          aria-label={t("food.more", { name: food.name })}
          onClick={() => onQty(asText(stepServings(count, 1)))}
        >
          <Icon name="plus" size={16} />
        </button>
      </span>
    </li>
  );
}

/** Foods in one meal with their servings, and under them one search box that adds more. */
export function ItemsEditor({
  health,
  items,
  onChange,
  addLabel,
  listLabel,
  startOpen = false,
}: {
  health: HealthState;
  items: ItemDraft[];
  onChange: (items: ItemDraft[]) => void;
  /** Names the meal for a screen reader when a form holds several of these. */
  addLabel: string;
  /** Heading over the foods already added, where the dialog's title does not say it. */
  listLabel?: string;
  /** Keep the search open, for a form whose whole point is adding food. */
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

  /** Put one serving in the meal. The search stays open where adding is the whole point. */
  const add = ({ name, serving, kcal, n }: FoodFacts) => {
    const food = { name, serving, kcal, n };
    const here = items.find((row) => sameFood(row.food, food));
    onChange(
      here
        ? items.map((row) =>
            row === here
              ? { ...row, qty: asText(Math.min(100, (parseNumber(row.qty) || 0) + 1)) }
              : row,
          )
        : [...items, { key: clientObjectId(), food, qty: "1" }],
    );
    setFinding(startOpen);
    setQuery("");
    setDraft(null);
    setScanning(false);
    resetLookup();
  };

  /** Servings of a saved food already in this meal. */
  const added = (food: FoodFacts) =>
    parseNumber(items.find((row) => sameFood(row.food, food))?.qty ?? "") || 0;

  /** Open the new food form, starting from whatever was typed. */
  const startNew = () => setDraft(foodDraft(undefined, code ? "" : query.trim()));

  return (
    <div className="health-items">
      {items.length ? (
        <div>
          {listLabel ? <p className="fld-label">{listLabel}</p> : null}
          <ul className="health-in-meal">
            {items.map((item) => (
              <ItemRow
                key={item.key}
                item={item}
                onQty={(qty) =>
                  onChange(items.map((row) => (row.key === item.key ? { ...row, qty } : row)))
                }
                onRemove={() => onChange(items.filter((row) => row.key !== item.key))}
              />
            ))}
          </ul>
          <p className="health-total" role="status">
            {t("meals.total", { n: fmtNumber(sumFoods(liveItems(items)).kcal) })}
          </p>
        </div>
      ) : null}

      {items.length >= MAX_ITEMS ? (
        <p className="fld-hint">{t("meals.tooMany", { max: MAX_ITEMS })}</p>
      ) : finding ? (
        <div className="editor-field">
          <label className="fld-label" htmlFor={`${uid}-find`}>
            {t("food.add")}
          </label>
          <div className="health-search">
            <input
              id={`${uid}-find`}
              className="text-in"
              type="search"
              autoComplete="off"
              maxLength={80}
              placeholder={t("food.find")}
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
                else if (wanted) startNew();
              }}
            />
            <IconButton
              icon={scanning ? "close" : "barcode"}
              label={t(scanning ? "off.stopScan" : "off.scan")}
              aria-expanded={scanning}
              onClick={() => {
                resetLookup();
                setScanning((open) => !open);
              }}
            />
          </div>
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
          {foods.length ? (
            <ul className="health-found" aria-label={t("food.yours")}>
              {foods.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => add(r.data)}>
                    <span>
                      {r.data.name}
                      <small>
                        {`${servingText(r.data)} · ${t("health.kcal", { n: fmtNumber(r.data.kcal) })}`}
                      </small>
                    </span>
                    {added(r.data) ? (
                      <small className="health-added">
                        {t("food.added", { n: asText(added(r.data)) })}
                      </small>
                    ) : null}
                    <Icon name="plus" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          ) : wanted && !code ? (
            <p className="fld-hint">{t("food.noneSaved")}</p>
          ) : null}
          {matches ? (
            <div role="status">
              {matches.length ? <Credit /> : <p className="fld-hint">{t("off.none")}</p>}
              <ul className="health-found">
                {matches.map((match) => (
                  <li key={match.code}>
                    <button
                      type="button"
                      disabled={looking}
                      onClick={() => void openProduct(match.code)}
                    >
                      <span>
                        {match.name}
                        <small>{match.brand}</small>
                      </span>
                      <Icon name="chevR" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="health-ways">
            {wanted && !matches ? (
              <button
                type="button"
                className="link-btn"
                disabled={looking}
                onClick={() => void lookUp()}
              >
                <Icon name="search" size={15} />{" "}
                {looking ? t("off.looking") : t(code ? "off.lookUp" : "off.search")}
              </button>
            ) : null}
            <button type="button" className="link-btn" onClick={startNew}>
              <Icon name="plus" size={15} />{" "}
              {wanted && !code ? t("food.new", { name: query.trim() }) : t("food.newBlank")}
            </button>
            {startOpen ? null : (
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setFinding(false);
                  setQuery("");
                  setScanning(false);
                  resetLookup();
                }}
              >
                <Icon name="close" size={15} /> {t("action.close")}
              </button>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="link-btn"
          aria-label={addLabel}
          onClick={() => setFinding(true)}
        >
          <Icon name="plus" size={15} /> {t("food.add")}
        </button>
      )}
      {draft ? (
        <NewFoodDialog health={health} start={draft} onAdd={add} onClose={() => setDraft(null)} />
      ) : null}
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
