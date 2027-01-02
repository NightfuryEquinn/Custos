import { touchScreen } from "@/frontend/lib/animate";
import { errorText } from "@/frontend/lib/error-text";
import { OptionPicker } from "@/frontend/components/OptionPicker";
import { SearchField, Icon, IconButton } from "@/frontend/components/ui";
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
  orderFoods,
  recordsOf,
  stepServings,
  sumFoods,
  type FoodFacts,
  type FoodItem,
  type FoodOrder,
  type NutrientKey,
  type RecordOf,
} from "@/lib/health";
import { formatLocale, t } from "@/lib/i18n";
import { lazy, Suspense, useId, useMemo, useRef, useState, type ReactNode } from "react";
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
const PAGE = 25;
const ORDERS = ["recent", "az", "za", "newest", "oldest"] as const satisfies readonly FoodOrder[];
const ORDER_KEY = "hushkeibo:foods-order";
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
          <summary>
            {t("meals.moreNutrients")}
            <Icon name="chevD" size={16} />
          </summary>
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

/** The order Saved Foods is listed in, remembered on this device. */
function useFoodOrder() {
  const [order, setOrder] = useState<FoodOrder>(() => {
    try {
      const kept = localStorage.getItem(ORDER_KEY);

      return ORDERS.find((id) => id === kept) ?? "recent";
    } catch {
      return "recent";
    }
  });

  /** Use another order, and keep it for the next visit where storage allows it. */
  const pick = (next: FoodOrder) => {
    setOrder(next);
    try {
      localStorage.setItem(ORDER_KEY, next);
    } catch {
      /* Private windows can refuse storage; the list still changes. */
    }
  };

  return [order, pick] as const;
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
export const servingText = ({ serving }: FoodFacts) =>
  /^1?$/.test(serving.trim()) ? t("food.oneServing") : serving;

/** The same food with the same figures, so picking it again adds a serving, not a second row. */
const sameFood = (a: FoodFacts, b: FoodFacts) =>
  a.name === b.name && a.serving === b.serving && a.kcal === b.kcal;

/** Barcodes of one product can differ by leading zeros: a 12 digit code is a 13 digit one with a 0. */
const sameCode = (a: string | undefined, b: string) =>
  a?.replace(/^0+/, "") === b.replace(/^0+/, "");

/** Type a food once, and it is saved for next time. */
export function NewFoodDialog({
  health,
  start = foodDraft(),
  submitLabel,
  onSaved,
  onClose,
}: {
  health: HealthState;
  start?: FoodDraft;
  submitLabel?: string;
  onSaved: (food: RecordOf<"food">) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState(start);

  return (
    <HealthDialog
      title={t("food.newTitle")}
      value={draft}
      submitLabel={submitLabel}
      onClose={onClose}
      onSubmit={async () => {
        const { code } = draft;
        const food: RecordOf<"food"> = {
          id: clientObjectId(),
          at: new Date().toISOString(),
          data: { k: "food", ...readFood(draft), ...(code ? { code } : {}) },
        };
        await health.change({ save: [food] });
        onSaved(food);
      }}
    >
      {draft.code ? <Credit code={draft.code} /> : null}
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

/**
 * One search box over saved foods, a barcode scanner and Open Food Facts. Meals use it to add food,
 * Saved Foods to manage it.
 */
export function FoodFinder({
  health,
  label,
  limit,
  browse = false,
  autoFocus = false,
  submitLabel,
  row,
  onPick,
  onSaved,
  blank = true,
  children,
}: {
  health: HealthState;
  label: string;
  /** Most saved foods to list. */
  limit?: number;
  /** The whole list, in an order the person picks, 25 to a page. */
  browse?: boolean;
  autoFocus?: boolean;
  /** Save button of the new food form. */
  submitLabel?: string;
  /** What one saved food looks like. */
  row: (food: RecordOf<"food">, pick: (food: RecordOf<"food">) => void) => ReactNode;
  /** A saved food was chosen: tapped, scanned or the first match on Enter. */
  onPick: (food: RecordOf<"food">) => void;
  /** A new food was typed or looked up, and saved. */
  onSaved: (food: RecordOf<"food">) => void;
  /** Offer a blank new food too, where the page has no button for it. */
  blank?: boolean;
  /** More actions after "New food". */
  children?: ReactNode;
}) {
  const t = useT();
  const uid = useId();
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<FoodDraft | null>(null);
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [looking, setLooking] = useState(false);
  const [matches, setMatches] = useState<FoodMatch[] | null>(null);
  /* The next page of matches, or 0 when there are no more. */
  const [nextPage, setNextPage] = useState(0);
  /* Counts lookups, so an answer that arrives after the person moved on is dropped. */
  const lookup = useRef(0);

  const wanted = normalizeSearch(query);
  const code = barcodeOf(query);
  const saved = useSavedFoods(health);
  const [order, setOrder] = useFoodOrder();
  const [pickedPage, setPage] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const found = saved.filter(
    (r) => normalizeSearch(r.data.name).includes(wanted) || (code && sameCode(r.data.code, code)),
  );
  /* Deleting the only food on the last page leaves the page before it. */
  const page = Math.min(pickedPage, Math.max(0, Math.ceil(found.length / PAGE) - 1));
  const from = page * PAGE;
  const foods = browse
    ? orderFoods(found, order, formatLocale()).slice(from, from + PAGE)
    : found.slice(0, limit);

  /** Show another page from its first food. */
  const turn = (next: number) => {
    setPage(next);
    listRef.current?.scrollIntoView({ block: "start" });
  };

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

  /** Use the saved food with this barcode, or fill the food form from the product to check first. */
  const openProduct = async (barcode: string) => {
    const known = saved.find((r) => sameCode(r.data.code, barcode));
    if (known) return pick(known);
    await look(
      () => foodByBarcode(barcode),
      (food) => setDraft({ ...foodDraft(food), code: barcode }),
    );
  };

  /** Search by name, adding each later page under the foods already shown. */
  const search = (number = 1) =>
    look(
      () => searchFoods(query, number),
      ({ foods: page, more }) => {
        const shown = number > 1 ? (matches ?? []) : [];
        const codes = new Set(shown.map((match) => match.code));
        setMatches([...shown, ...page.filter(({ code }) => !codes.has(code) && codes.add(code))]);
        setNextPage(more ? number + 1 : 0);
      },
    );

  /** Look up whatever was typed: a barcode reads one product, a name searches. */
  const lookUp = () => (code ? openProduct(code) : search());

  const problem = error ? (
    <p className="auth-error" role="alert">
      {error}
    </p>
  ) : null;

  /** Start over, ready for the next food. */
  const reset = () => {
    setQuery("");
    setDraft(null);
    setScanning(false);
    resetLookup();
  };

  /** Hand over a saved food. */
  const pick = (food: RecordOf<"food">) => {
    reset();
    onPick(food);
  };

  /** Open the new food form, starting from whatever was typed. */
  const startNew = () => setDraft(foodDraft(undefined, code ? "" : query.trim()));

  return (
    <div className="editor-field">
      <label className="fld-label" htmlFor={`${uid}-find`}>
        {label}
      </label>
      <div className="health-search">
        <SearchField
          id={`${uid}-find`}
          maxLength={80}
          placeholder={t("food.find")}
          autoFocus={autoFocus && !touchScreen()}
          value={query}
          onChange={(next) => {
            setQuery(next);
            setPage(0);
            resetLookup();
          }}
          onKeyDown={(event) => {
            /* Enter here means "this food", not "save the form". */
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (code) void openProduct(code);
            else if (wanted && foods[0]) pick(foods[0]);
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
      {matches ? null : problem}
      {browse && saved.length > 1 ? (
        <OptionPicker
          className="health-order"
          label={t("food.order")}
          triggerLabel={`${t("food.order")}: ${t(`food.order.${order}`)}`}
          value={order}
          onChange={(id) => {
            setOrder(id as FoodOrder);
            setPage(0);
          }}
          options={ORDERS.map((id) => ({ id, label: t(`food.order.${id}`) }))}
        />
      ) : null}
      {foods.length ? (
        <ul
          ref={listRef}
          className="health-found"
          aria-label={t(browse ? "nav.foods" : "food.yours")}
        >
          {foods.map((r) => (
            <li key={r.id}>{row(r, pick)}</li>
          ))}
        </ul>
      ) : wanted && !code ? (
        <p className="fld-hint">{t("food.noneSaved")}</p>
      ) : null}
      {browse && found.length > PAGE ? (
        <div className="health-stepper health-pages" role="group" aria-label={t("food.pages")}>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("food.prevPage")}
            disabled={page === 0}
            onClick={() => turn(page - 1)}
          >
            <Icon name="chevL" size={18} />
          </button>
          <span aria-live="polite">
            {t("food.pageOf", {
              from: from + 1,
              to: from + foods.length,
              total: found.length,
            })}
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("food.nextPage")}
            disabled={from + PAGE >= found.length}
            onClick={() => turn(page + 1)}
          >
            <Icon name="chevR" size={18} />
          </button>
        </div>
      ) : null}
      {matches ? (
        <div role="status" aria-atomic="false">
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
      {matches ? problem : null}
      <div className="health-ways">
        {matches && nextPage ? (
          <button
            type="button"
            className="link-btn"
            disabled={looking}
            onClick={() => void search(nextPage)}
          >
            <Icon name="chevD" size={15} /> {t(looking ? "off.looking" : "search.showMore")}
          </button>
        ) : null}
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
        {blank || wanted ? (
          <button type="button" className="link-btn" onClick={startNew}>
            <Icon name="plus" size={15} />{" "}
            {wanted && !code ? t("food.new", { name: query.trim() }) : t("food.newBlank")}
          </button>
        ) : null}
        {children}
      </div>
      {draft ? (
        <NewFoodDialog
          health={health}
          start={draft}
          submitLabel={submitLabel}
          onSaved={(food) => {
            reset();
            onSaved(food);
          }}
          onClose={() => setDraft(null)}
        />
      ) : null}
    </div>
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
  const [finding, setFinding] = useState(startOpen);

  /** Put one serving in the meal. The search stays open where adding is the whole point. */
  const add = ({ data: { name, serving, kcal, n } }: RecordOf<"food">) => {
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
  };

  /** Servings of a saved food already in this meal. */
  const added = (food: FoodFacts) =>
    parseNumber(items.find((row) => sameFood(row.food, food))?.qty ?? "") || 0;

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
        <FoodFinder
          health={health}
          label={t("food.add")}
          limit={SUGGESTIONS}
          autoFocus
          submitLabel={t("food.addToMeal")}
          onPick={add}
          onSaved={add}
          row={(r, pick) => (
            <button type="button" onClick={() => pick(r)}>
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
          )}
        >
          {startOpen ? null : (
            <button type="button" className="link-btn" onClick={() => setFinding(false)}>
              <Icon name="close" size={15} /> {t("action.close")}
            </button>
          )}
        </FoodFinder>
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
        await health.change({ save: [{ ...food, data: { ...food.data, ...readFood(draft) } }] });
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
