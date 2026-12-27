import { Icon } from "@/frontend/components/ui";
import { toast } from "@/frontend/lib/feedback";
import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import { useT } from "@/frontend/lib/hooks/useT";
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
import { useId, useState } from "react";
import {
  asText,
  DeleteButton,
  figure,
  HealthDialog,
  needNumber,
  NumberField,
  readNumber,
} from "./HealthDialog";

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
};
/** A food in a meal being edited. The servings box is text for the same reason. */
export type ItemDraft = { key: string; food: FoodFacts; qty: string };

export const itemDrafts = (items: FoodItem[] = []): ItemDraft[] =>
  items.map(({ qty, ...food }) => ({ key: clientObjectId(), food, qty: asText(qty) }));

/** Items as typed so far, for live totals; an unreadable servings box counts as none. */
export const liveItems = (drafts: ItemDraft[]): FoodItem[] =>
  drafts.map(({ food, qty }) => ({ ...food, qty: Math.max(0, Number(qty)) || 0 }));

/** Items to save, or an error naming the food whose servings are wrong. */
export const readItems = (drafts: ItemDraft[]): FoodItem[] =>
  drafts.map(({ food, qty }) => ({
    ...food,
    qty: needNumber(t("food.servings", { name: food.name }), qty, 0.05, 100),
  }));

const foodDraft = (food?: FoodFacts, name = ""): FoodDraft => ({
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

  const wanted = normalizeSearch(query);
  const foods = recordsOf(health.records, "food")
    .filter((r) => normalizeSearch(r.data.name).includes(wanted))
    .reverse()
    .slice(0, SUGGESTIONS);

  /** Put a food in the meal as one serving and close the finder. */
  const add = ({ name, serving, kcal, n }: FoodFacts) => {
    onChange([...items, { key: clientObjectId(), food: { name, serving, kcal, n }, qty: "1" }]);
    setFinding(false);
    setQuery("");
    setDraft(null);
    setError("");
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
      setError(err instanceof Error ? err.message : t("health.saveFailed"));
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
                  {t("health.kcal", { n: figure(food.kcal * (Number(qty) || 0)) })}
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
          <FoodFields draft={draft} onChange={setDraft} />
          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="health-choice">
            <button className="ghost-btn" type="button" onClick={() => setDraft(null)}>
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
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              /* Enter here means "this food", not "save the meal". */
              if (event.key !== "Enter") return;
              event.preventDefault();
              if (wanted && foods[0]) add(foods[0].data);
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
                    {t("health.kcal", { n: figure(r.data.kcal) })}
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
          </ul>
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
