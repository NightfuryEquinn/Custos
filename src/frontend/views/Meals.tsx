import { MoMBars, TipLine } from "@/frontend/charts";
import {
  BodyPanel,
  ProfileDialog,
  profileOf,
  WeightDialog,
} from "@/frontend/components/health/Body";
import {
  FoodDialog,
  itemDrafts,
  ItemsEditor,
  liveItems,
  MAX_ITEMS,
  readItems,
  type ItemDraft,
} from "@/frontend/components/health/Foods";
import { DeleteButton, HealthDialog } from "@/frontend/components/health/HealthDialog";
import {
  reminderDraft,
  ReminderFields,
  reminderRule,
} from "@/frontend/components/health/ReminderFields";
import { WaterPanel } from "@/frontend/components/health/Water";
import { DayStepper, WeekLog } from "@/frontend/components/health/WeekLog";
import { OptionPicker } from "@/frontend/components/OptionPicker";
import { EmptyState, Icon, IconButton, Segmented } from "@/frontend/components/ui";
import { dayLabel, fmtNumber, fmtTime } from "@/frontend/lib/data";
import { toast } from "@/frontend/lib/feedback";
import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import type { WaterState } from "@/frontend/lib/hooks/useWaterLink";
import { useT } from "@/frontend/lib/hooks/useT";
import type { SearchKind } from "@/frontend/lib/search/model";
import { focusSearchRecord, useSearchReveal } from "@/frontend/lib/search/reveal";
import { clientObjectId } from "@/frontend/lib/sync/object-id";
import {
  byDay,
  fitOf,
  MEAL_SLOTS,
  NUTRIENTS,
  readNutrients,
  recordsOf,
  sessionBurn,
  sumFoods,
  targetsFor,
  TEMPLATE_MIN_MEALS,
  weightFor,
  type FoodItem,
  type HealthRecord,
  type MealSlot,
  type Reading,
  type RecordOf,
  type TemplateMeal,
} from "@/lib/health";
import { t } from "@/lib/i18n";
import { shiftIso } from "@/lib/schedule";
import { forwardRef, useImperativeHandle, useMemo, useState } from "react";

const UNIT = Object.fromEntries(NUTRIENTS.map(({ key, unit }) => [key, unit]));
const GROUP = Object.fromEntries(NUTRIENTS.map(({ key, group }) => [key, group]));
const GROUPS = ["main", "limits", "minerals", "vitamins"] as const;
const REMINDER_TIMES: Record<MealSlot, string> = {
  breakfast: "08:00",
  brunch: "10:30",
  lunch: "12:30",
  teaTime: "15:30",
  dinner: "19:00",
  supper: "22:00",
  snack: "17:00",
};
const SEARCH_KINDS: SearchKind[] = ["food", "mealTemplate"];

export type MealsHandle = { openAdd: () => void };

type Open =
  | { kind: "meal"; slot: MealSlot; edit: boolean }
  | { kind: "template"; template?: RecordOf<"mealTemplate">; meals?: TemplateMeal[] }
  | { kind: "logTemplate"; template: RecordOf<"mealTemplate"> }
  | { kind: "food"; food: RecordOf<"food"> }
  | { kind: "weight" }
  | { kind: "profile" }
  | null;

/** Everything logged for one meal of a day. Two offline devices can leave two records; read both. */
const itemsIn = (meals: RecordOf<"meal">[], slot: MealSlot) =>
  meals.filter((r) => r.data.slot === slot).flatMap((r) => r.data.items);

/** Set what one meal of a day holds, folding any duplicate records into one. */
function mealChange(meals: RecordOf<"meal">[], day: string, slot: MealSlot, items: FoodItem[]) {
  const [first, ...rest] = meals.filter((r) => r.data.slot === slot);
  const save: HealthRecord[] = items.length
    ? [
        {
          id: first?.id ?? clientObjectId(),
          day,
          at: first?.at ?? new Date().toISOString(),
          data: { k: "meal", slot, items },
        },
      ]
    : [];

  return {
    save,
    remove: [...(first && !items.length ? [first] : []), ...rest].map((r) => r.id),
  };
}

/** The meal someone is most likely logging at this hour. Late night counts as supper. */
function slotNow(): MealSlot {
  const hour = new Date().getHours();
  if (hour < 4 || hour >= 21) return "supper";
  if (hour < 10) return "breakfast";
  if (hour < 12) return "brunch";
  if (hour < 15) return "lunch";

  return hour < 18 ? "teaTime" : "dinner";
}

/** Names of the nutrients with one status, as a readable list. */
const names = (readings: Reading[], status: Reading["status"]) =>
  readings
    .filter((r) => r.status === status)
    .map((r) => t(`health.n.${r.key}`))
    .join(t("common.listSeparator"));

/** High, low and fit of a set of foods, in words. */
function Verdict({ readings }: { readings: Reading[] }) {
  const t = useT();
  const high = names(readings, "high");
  const low = names(readings, "low");
  const fit = fitOf(readings);

  return (
    <>
      {high ? <p>{t("meals.listHigh", { list: high })}</p> : null}
      {low ? <p>{t("meals.listLow", { list: low })}</p> : null}
      {fit.state === "clash" ? (
        <p className="health-clash">
          {t("mt.clash", {
            list: fit.clashes
              .map(({ key, status, level }) =>
                t(`mt.clashItem.${status}`, {
                  name: t(`health.n.${key}`),
                  level: t(`body.level.${level}`),
                }),
              )
              .join(t("common.listSeparator")),
          })}
        </p>
      ) : fit.state === "unmarked" ? null : (
        <p>{t(fit.state === "fits" ? "mt.fits" : "mt.unknown")}</p>
      )}
    </>
  );
}

/** One nutrient: name and amount against its goal, a thin line, then anything worth noting. */
function NutrientRow({ reading }: { reading: Reading }) {
  const t = useT();
  const { key, amount, partial, level, goal, status } = reading;
  /* Blank on every food is not zero, so no figure is shown at all. */
  const value = partial && !amount ? "—" : fmtNumber(amount);
  const notes = [
    level && t(level === "low" ? "meals.markedLow" : "meals.markedHigh"),
    partial && amount
      ? t("meals.atLeast")
      : level && status === "unknown"
        ? t("meals.unknown")
        : null,
  ].filter(Boolean);

  return (
    <li className="nutrient" data-animate="fade-in">
      <span>{t(`health.n.${key}`)}</span>
      <span className="nutrient-value">
        {goal
          ? t("meals.ofGoal", { amount: value, goal: fmtNumber(goal), unit: UNIT[key]! })
          : `${value} ${UNIT[key]}`}
        {status === "high" || status === "low" ? (
          <strong className={status}>{t(`meals.${status}`)}</strong>
        ) : null}
      </span>
      {goal ? (
        <span className="nutrient-line" aria-hidden="true">
          <i style={{ width: `${Math.min(100, (amount / goal) * 100)}%` }} />
        </span>
      ) : null}
      {notes.length ? <small>{notes.join(" · ")}</small> : null}
    </li>
  );
}

/** Add foods to a meal, or edit what a meal already holds. */
function MealDialog({
  health,
  day,
  meals,
  slot: firstSlot,
  edit,
  onClose,
}: {
  health: HealthState;
  day: string;
  meals: RecordOf<"meal">[];
  slot: MealSlot;
  edit: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const [slot, setSlot] = useState(firstSlot);
  const [items, setItems] = useState<ItemDraft[]>(() =>
    edit ? itemDrafts(itemsIn(meals, firstSlot)) : [],
  );
  const slotName = t(`health.slot.${slot}`);

  /** Replace the meal when editing, otherwise add to whatever it already has. */
  const submit = async () => {
    const typed = readItems(items);
    if (!typed.length) throw new Error(t("meals.needFood"));
    const all = edit ? typed : [...itemsIn(meals, slot), ...typed];
    if (all.length > MAX_ITEMS) throw new Error(t("meals.tooMany", { max: MAX_ITEMS }));
    await health.change(mealChange(meals, day, slot, all));
    toast(t("health.logged"));
  };

  return (
    <HealthDialog
      title={edit ? slotName : t("meals.log")}
      value={[slot, items.map(({ food, qty }) => [food.name, qty])]}
      onClose={onClose}
      onSubmit={submit}
      aside={
        edit ? (
          <DeleteButton
            health={health}
            ids={meals.filter((r) => r.data.slot === slot).map((r) => r.id)}
            name={slotName}
            onDeleted={onClose}
          />
        ) : undefined
      }
    >
      {edit ? (
        <p className="fld-hint">{dayLabel(day, true)}</p>
      ) : (
        <div className="editor-field">
          <span className="fld-label">{`${t("meals.which")} · ${dayLabel(day, true)}`}</span>
          <OptionPicker
            label={t("meals.which")}
            value={slot}
            onChange={(next) => setSlot(next as MealSlot)}
            options={MEAL_SLOTS.map((id) => ({ id, label: t(`health.slot.${id}`) }))}
          />
          {itemsIn(meals, slot).length ? (
            <p className="fld-hint">
              {t("meals.already", {
                list: itemsIn(meals, slot)
                  .map((item) => item.name)
                  .join(t("common.listSeparator")),
              })}
            </p>
          ) : null}
        </div>
      )}
      <ItemsEditor
        health={health}
        items={items}
        onChange={setItems}
        addLabel={t("meals.addTo", { slot: slotName })}
        listLabel={edit ? undefined : t("meals.inMeal")}
        startOpen={!edit}
      />
    </HealthDialog>
  );
}

/** Build a day of eating from two or more meals, checked against targets while it is typed. */
function TemplateDialog({
  health,
  template,
  meals,
  read,
  onClose,
}: {
  health: HealthState;
  template?: RecordOf<"mealTemplate">;
  /** Meals to start from, for "Save Day as Template". */
  meals?: TemplateMeal[];
  read: (items: FoodItem[]) => Reading[];
  onClose: () => void;
}) {
  const t = useT();
  const first = template?.data.meals ?? meals ?? [];
  const [name, setName] = useState(template?.data.name ?? "");
  const [slots, setSlots] = useState(
    () =>
      Object.fromEntries(
        MEAL_SLOTS.map((slot) => [slot, itemDrafts(first.find((m) => m.slot === slot)?.items)]),
      ) as Record<MealSlot, ItemDraft[]>,
  );
  /* A saved template keeps its cleared times; a new one starts with a time for every meal. */
  const [times, setTimes] = useState<Record<MealSlot, string>>(() =>
    template?.data.reminder
      ? (Object.fromEntries(
          MEAL_SLOTS.map((slot) => [slot, first.find((m) => m.slot === slot)?.time ?? ""]),
        ) as Record<MealSlot, string>)
      : REMINDER_TIMES,
  );
  const [reminder, setReminder] = useState(() => reminderDraft(template?.data.reminder));
  const filled = MEAL_SLOTS.filter((slot) => slots[slot].length);
  const items = filled.flatMap((slot) => liveItems(slots[slot]));

  /** Check the form and save it under the same id when editing. */
  const submit = async () => {
    const title = name.trim();
    if (!title) throw new Error(t("health.required", { label: t("health.name") }));
    const rule = reminderRule(
      reminder,
      filled.flatMap((slot) => times[slot] || []),
      health.today!,
    );
    await health.change({
      save: [
        {
          id: template?.id ?? clientObjectId(),
          at: template?.at ?? new Date().toISOString(),
          data: {
            k: "mealTemplate",
            name: title,
            meals: filled.map((slot) => ({
              slot,
              items: readItems(slots[slot]),
              ...(rule && times[slot] ? { time: times[slot] } : {}),
            })),
            ...(rule ? { reminder: rule } : {}),
          },
        },
      ],
    });
    toast(t("health.saved"));
  };

  return (
    <HealthDialog
      title={t(template ? "health.editTemplate" : "health.addTemplate")}
      value={[
        name,
        MEAL_SLOTS.map((slot) => slots[slot].map(({ food, qty }) => [food.name, qty])),
        times,
        reminder,
      ]}
      blocked={
        filled.length < TEMPLATE_MIN_MEALS ? t("mt.need", { min: TEMPLATE_MIN_MEALS }) : undefined
      }
      onClose={onClose}
      onSubmit={submit}
      aside={
        template ? (
          <DeleteButton
            health={health}
            ids={[template.id]}
            name={template.data.name}
            onDeleted={onClose}
          />
        ) : undefined
      }
    >
      <div className="editor-field">
        <label className="fld-label" htmlFor="meal-template-name">
          {t("health.name")}
        </label>
        <input
          id="meal-template-name"
          className="text-in"
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      {MEAL_SLOTS.map((slot) => (
        <div key={slot} className="editor-field">
          <h4 className="editor-section-title">{t(`health.slot.${slot}`)}</h4>
          <ItemsEditor
            health={health}
            items={slots[slot]}
            onChange={(next) => setSlots((prev) => ({ ...prev, [slot]: next }))}
            addLabel={t("meals.addTo", { slot: t(`health.slot.${slot}`) })}
          />
        </div>
      ))}
      {items.length ? (
        <div className="health-verdict" role="status">
          <p className="health-total">{t("mt.total", { n: fmtNumber(sumFoods(items).kcal) })}</p>
          <Verdict readings={read(items)} />
        </div>
      ) : null}
      <ReminderFields
        value={reminder}
        onChange={setReminder}
        onTime={(slot, time) => setTimes((prev) => ({ ...prev, [slot]: time }))}
        times={filled.map((slot) => ({
          id: slot,
          label: t("hr.timeFor", { slot: t(`health.slot.${slot}`) }),
          clearLabel: t("hr.clear", { slot: t(`health.slot.${slot}`) }),
          time: times[slot],
        }))}
        note={t("hr.noteMeal")}
      />
    </HealthDialog>
  );
}

/** Log a template: every meal that is still empty is ticked, any other can be added. */
function LogTemplateDialog({
  health,
  template,
  day,
  meals,
  onClose,
}: {
  health: HealthState;
  template: RecordOf<"mealTemplate">;
  day: string;
  meals: RecordOf<"meal">[];
  onClose: () => void;
}) {
  const t = useT();
  const { name, meals: planned } = template.data;
  const [picked, setPicked] = useState<MealSlot[]>(() =>
    planned.map((m) => m.slot).filter((slot) => !itemsIn(meals, slot).length),
  );

  /** Add the ticked meals to the day in one go. */
  const submit = async () => {
    const changes = planned
      .filter((m) => picked.includes(m.slot))
      .map((m) => {
        const all = [...itemsIn(meals, m.slot), ...m.items];
        if (all.length > MAX_ITEMS) throw new Error(t("meals.tooMany", { max: MAX_ITEMS }));

        return mealChange(meals, day, m.slot, all);
      });
    await health.change({
      save: changes.flatMap((c) => c.save),
      remove: changes.flatMap((c) => c.remove),
    });
    toast(t("health.logged"));
  };

  return (
    <HealthDialog
      title={t("mt.logTitle", { name })}
      value={picked}
      submitLabel={t("health.log")}
      blocked={picked.length ? undefined : t("mt.pick")}
      onClose={onClose}
      onSubmit={submit}
    >
      <p className="fld-hint">{t("mt.logWhich", { day: dayLabel(day, true) })}</p>
      <div>
        {planned.map(({ slot, items }) => (
          <label key={slot} className="health-check">
            <input
              type="checkbox"
              checked={picked.includes(slot)}
              onChange={(event) =>
                setPicked((prev) =>
                  event.target.checked ? [...prev, slot] : prev.filter((s) => s !== slot),
                )
              }
            />
            <span>
              {t(`health.slot.${slot}`)}
              <small>
                {t("health.kcal", { n: fmtNumber(sumFoods(items).kcal) })}
                {itemsIn(meals, slot).length ? ` · ${t("mt.already")}` : ""}
              </small>
            </span>
          </label>
        ))}
      </div>
    </HealthDialog>
  );
}

/** Meals: a day of food against its targets, meal templates and the body profile behind them. */
type MealsProps = {
  health: HealthState;
  water: WaterState;
  /** Open the water nudge in Nudge, or start one. */
  onWaterNudge: () => void;
};

export const Meals = forwardRef<MealsHandle, MealsProps>(function Meals(
  { health, water, onWaterNudge },
  ref,
) {
  const t = useT();
  const { records } = health;
  const today = health.today!;
  /* Null follows the calendar, so a page left open overnight moves to the new day. */
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState<"day" | "history" | "more">("day");
  /* Last of the 7 days in History. Null follows today. */
  const [pickedEnd, setEnd] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [more, setMore] = useState(false);
  const day = picked ?? today;
  const end = pickedEnd ?? today;
  const close = () => setOpen(null);

  const profile = profileOf(records)?.data;
  const kg = weightFor(records, day);
  const targets = targetsFor(profile, kg, Number(day.slice(0, 4)));
  /** High, low and fit for a full day of foods. */
  const read = (items: FoodItem[], unfinished = false) =>
    readNutrients(sumFoods(items), targets, profile?.levels, unfinished);

  const mealsByDay = useMemo(() => byDay(recordsOf(records, "meal")), [records]);
  const sessionsByDay = useMemo(() => byDay(recordsOf(records, "session")), [records]);
  const meals = mealsByDay.get(day) ?? [];
  const eaten = meals.flatMap((r) => r.data.items);
  const { kcal } = sumFoods(eaten);
  const burned = (sessionsByDay.get(day) ?? []).reduce(
    (sum, r) => sum + (sessionBurn(r.data, kg) ?? 0),
    0,
  );
  const week = Array.from({ length: 7 }, (_, i) => shiftIso(day, i - 6)).map((d) => ({
    day: d,
    kcal: sumFoods((mealsByDay.get(d) ?? []).flatMap((r) => r.data.items)).kcal,
  }));
  const target = targets.kcal?.target;
  const left = target === undefined ? undefined : target - kcal;
  const readings = read(eaten, day === today);
  const first = readings.filter((r) => GROUP[r.key] === "main" || r.level);
  const rest = readings.filter((r) => !first.includes(r));
  const shown = more ? readings : first;
  const templates = recordsOf(records, "mealTemplate");
  const foods = recordsOf(records, "food").sort((a, b) => a.data.name.localeCompare(b.data.name));
  const loggedSlots = MEAL_SLOTS.filter((slot) => itemsIn(meals, slot).length);

  /** Open the form for adding food to a meal. */
  const addMeal = (slot: MealSlot = slotNow()) => setOpen({ kind: "meal", slot, edit: false });
  useImperativeHandle(ref, () => ({ openAdd: () => addMeal() }));

  useSearchReveal(SEARCH_KINDS, (target) => {
    const row = [...templates, ...foods].find((r) => r.id === target.id);
    if (!row) return false;
    if (row.data.k === "food") setOpen({ kind: "food", food: row as RecordOf<"food"> });
    else {
      setTab("more");
      focusSearchRecord(row.id);
    }

    return true;
  });

  return (
    <div className="view health-view">
      <div className="daily-top">
        <div data-tour="tour-meals-tabs">
          <Segmented
            label={t("health.view")}
            options={[
              { v: "day", label: t("meals.tabDay") },
              { v: "history", label: t("meals.tabHistory") },
              { v: "more", label: t("meals.tabMore") },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>
        {tab === "history" ? (
          <DayStepper
            day={end}
            today={today}
            step={7}
            oldest={[...mealsByDay.keys()].sort()[0]}
            onChange={setEnd}
          />
        ) : (
          <DayStepper day={day} today={today} step={1} onChange={setPicked} />
        )}
      </div>

      {tab === "day" ? (
        <>
          <section className="health-day" data-tour="tour-meals-day">
            <p className="health-figure">
              <strong>{fmtNumber(Math.abs(left ?? kcal))}</strong>
              <span>
                {t(
                  left === undefined
                    ? "meals.eatenBig"
                    : left < 0
                      ? "meals.over"
                      : day === today
                        ? "meals.leftToday"
                        : "meals.left",
                )}
              </span>
            </p>
            {target === undefined ? (
              <p className="dm-lead">
                {t("meals.noTarget")}{" "}
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => setOpen({ kind: "profile" })}
                >
                  {t(profile ? "body.profile" : "body.setUp")}
                </button>
              </p>
            ) : null}
            <dl className="health-facts">
              {target === undefined ? null : (
                <>
                  <div>
                    <dt>{t("meals.eaten")}</dt>
                    <dd>{t("health.kcal", { n: fmtNumber(kcal) })}</dd>
                  </div>
                  <div>
                    <dt>{t("meals.target")}</dt>
                    <dd>{t("health.kcal", { n: fmtNumber(target) })}</dd>
                  </div>
                </>
              )}
              {burned ? (
                <div>
                  <dt>{t("meals.burned")}</dt>
                  <dd>{t("health.kcal", { n: fmtNumber(burned) })}</dd>
                </div>
              ) : null}
            </dl>
            {burned ? <p className="fld-hint">{t("meals.burnedNote")}</p> : null}
          </section>

          <div className="journal-columns">
            <section className="panel" data-tour="tour-meals-list">
              <ul className="health-rows">
                {MEAL_SLOTS.map((slot) => {
                  const items = itemsIn(meals, slot);
                  const name = t(`health.slot.${slot}`);

                  return (
                    <li data-animate="fade-up" key={slot}>
                      <button
                        type="button"
                        className="health-row"
                        aria-label={items.length ? undefined : t("meals.addTo", { slot: name })}
                        onClick={() =>
                          items.length ? setOpen({ kind: "meal", slot, edit: true }) : addMeal(slot)
                        }
                      >
                        <span className="health-row-name">
                          {name}
                          <small>
                            {items.length
                              ? items.map((item) => item.name).join(t("common.listSeparator"))
                              : t("meals.empty")}
                          </small>
                        </span>
                        {items.length ? (
                          <span className="health-row-value">
                            {t("health.kcal", { n: fmtNumber(sumFoods(items).kcal) })}
                          </span>
                        ) : (
                          <Icon name="plus" size={16} />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            <div className="health-aside">
              <WaterPanel
                water={water}
                day={day}
                onLink={onWaterNudge}
                onProfile={() => setOpen({ kind: "profile" })}
              />

              <section className="panel" data-tour="tour-meals-nutrients">
                <div className="panel-head">
                  <h2>{t("meals.nutrients")}</h2>
                </div>
                {GROUPS.map((group) => {
                  const rows = shown.filter((r) => GROUP[r.key] === group);

                  return rows.length ? (
                    <div key={group} className="nutrient-group">
                      <h3>{t(`meals.group.${group}`)}</h3>
                      <ul className="nutrients">
                        {rows.map((reading) => (
                          <NutrientRow key={reading.key} reading={reading} />
                        ))}
                      </ul>
                    </div>
                  ) : null;
                })}
                <button
                  type="button"
                  className="disclosure-btn"
                  aria-expanded={more}
                  onClick={() => setMore((prev) => !prev)}
                >
                  <span>
                    {t(more ? "meals.fewerNutrients" : "meals.moreNutrients")}
                    {more ? null : (
                      <small>
                        {[
                          names(rest, "high") && t("meals.listHigh", { list: names(rest, "high") }),
                          names(rest, "low") && t("meals.listLow", { list: names(rest, "low") }),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    )}
                  </span>
                  <Icon name={more ? "chevU" : "chevD"} size={15} />
                </button>
                {targets.sugar && shown.some((r) => r.key === "sugar") ? (
                  <p className="fld-hint">{t("meals.sugarNote")}</p>
                ) : null}
                {shown.some((r) => r.partial) ? (
                  <p className="fld-hint">{t("meals.partialNote")}</p>
                ) : null}
              </section>

              {week.some((d) => d.kcal) ? (
                <section className="panel">
                  <div className="panel-head">
                    <h2>{t("health.week")}</h2>
                  </div>
                  <MoMBars
                    months={week.map((d) => ({
                      key: d.day,
                      label: dayLabel(d.day),
                      spent: d.kcal,
                    }))}
                    accent="var(--accent)"
                    activeKey={day}
                    budget={target}
                    onSelect={(next) => setPicked(next < today ? next : null)}
                    tip={(key) => (
                      <>
                        <TipLine
                          name={t("meals.eaten")}
                          value={t("health.kcal", {
                            n: fmtNumber(week.find((d) => d.day === key)!.kcal),
                          })}
                        />
                        {target ? (
                          <TipLine
                            name={t("meals.target")}
                            value={t("health.kcal", { n: fmtNumber(target) })}
                          />
                        ) : null}
                      </>
                    )}
                    label={week
                      .map(
                        (d) => `${dayLabel(d.day)} ${t("health.kcal", { n: fmtNumber(d.kcal) })}`,
                      )
                      .join(t("common.listSeparator"))}
                  />
                  {target ? <p className="fld-hint">{t("meals.weekNote")}</p> : null}
                </section>
              ) : null}
            </div>
          </div>
        </>
      ) : tab === "history" ? (
        <section className="panel">
          <div className="panel-head">
            <h2>{t("meals.history")}</h2>
          </div>
          <WeekLog
            byDay={mealsByDay}
            end={end}
            today={today}
            summary={(rows) =>
              t("mt.meals", {
                n: new Set(rows.map((r) => r.data.slot)).size,
                kcal: fmtNumber(sumFoods(rows.flatMap((r) => r.data.items)).kcal),
              })
            }
          >
            {(rows, date) =>
              MEAL_SLOTS.filter((slot) => itemsIn(rows, slot).length).map((slot) => (
                <li key={slot}>
                  <button
                    type="button"
                    className="health-row"
                    onClick={() => {
                      setPicked(date < today ? date : null);
                      setOpen({ kind: "meal", slot, edit: true });
                    }}
                  >
                    <span className="health-row-name">
                      {t(`health.slot.${slot}`)}
                      <small>
                        {itemsIn(rows, slot)
                          .map((item) => item.name)
                          .join(t("common.listSeparator"))}
                      </small>
                    </span>
                    <span className="health-row-value">
                      {t("health.kcal", { n: fmtNumber(sumFoods(itemsIn(rows, slot)).kcal) })}
                    </span>
                  </button>
                </li>
              ))
            }
          </WeekLog>
        </section>
      ) : (
        <div className="journal-columns">
          <section className="panel">
            <div className="panel-head">
              <h2>{t("health.templates")}</h2>
              <IconButton
                icon="plus"
                label={t("health.addTemplate")}
                className="link-btn"
                onClick={() => setOpen({ kind: "template" })}
              />
            </div>
            {templates.length ? (
              <ul className="health-rows">
                {templates.map((template) => {
                  const { data, id } = template;
                  const items = data.meals.flatMap((m) => m.items);
                  const times = data.reminder?.enabled
                    ? data.meals.flatMap((m) => m.time ?? [])
                    : [];

                  return (
                    <li
                      data-animate="fade-up"
                      key={id}
                      className="health-template"
                      data-search-id={id}
                    >
                      <button
                        type="button"
                        className="health-row"
                        onClick={() => setOpen({ kind: "template", template })}
                      >
                        <span className="health-row-name">
                          {data.name}
                          <small>
                            {t("mt.meals", {
                              n: data.meals.length,
                              kcal: fmtNumber(sumFoods(items).kcal),
                            })}
                          </small>
                          {times.length ? (
                            <small>
                              <Icon name="bell" size={13} />{" "}
                              {times.map(fmtTime).join(t("common.listSeparator"))}
                            </small>
                          ) : null}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="ghost-btn"
                        aria-label={t("health.logNamed", { name: data.name })}
                        onClick={() => setOpen({ kind: "logTemplate", template })}
                      >
                        {t("health.log")}
                      </button>
                      {profile ? (
                        <div className="health-verdict">
                          <Verdict readings={read(items)} />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState title={t("mt.none")} sub={t("mt.noneHint")} />
            )}
            {templates.length && !profile ? <p className="fld-hint">{t("mt.noProfile")}</p> : null}
            {loggedSlots.length >= TEMPLATE_MIN_MEALS ? (
              <button
                type="button"
                className="link-btn"
                onClick={() =>
                  setOpen({
                    kind: "template",
                    meals: loggedSlots.map((slot) => ({ slot, items: itemsIn(meals, slot) })),
                  })
                }
              >
                {t("meals.saveAsTemplate")}
              </button>
            ) : null}
          </section>

          <div className="health-aside">
            <BodyPanel
              health={health}
              day={day}
              onWeight={() => setOpen({ kind: "weight" })}
              onProfile={() => setOpen({ kind: "profile" })}
            />
          </div>

          {foods.length ? (
            <details className="health-more">
              <summary>{t("food.saved", { count: foods.length })}</summary>
              <ul className="health-rows">
                {foods.map((food) => (
                  <li data-animate="fade-up" key={food.id}>
                    <button
                      type="button"
                      className="health-row"
                      onClick={() => setOpen({ kind: "food", food })}
                    >
                      <span className="health-row-name">
                        {food.data.name}
                        {food.data.serving ? <small>{food.data.serving}</small> : null}
                      </span>
                      <span className="health-row-value">
                        {t("health.kcal", { n: fmtNumber(food.data.kcal) })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      )}

      <p className="health-disclaimer">{t("health.note")}</p>

      {open?.kind === "meal" ? (
        <MealDialog {...open} health={health} day={day} meals={meals} onClose={close} />
      ) : open?.kind === "template" ? (
        <TemplateDialog
          health={health}
          template={open.template}
          meals={open.meals}
          read={read}
          onClose={close}
        />
      ) : open?.kind === "logTemplate" ? (
        <LogTemplateDialog
          health={health}
          template={open.template}
          day={day}
          meals={meals}
          onClose={close}
        />
      ) : open?.kind === "food" ? (
        <FoodDialog health={health} food={open.food} onClose={close} />
      ) : open?.kind === "weight" ? (
        <WeightDialog health={health} day={day} onClose={close} />
      ) : open?.kind === "profile" ? (
        <ProfileDialog health={health} onClose={close} />
      ) : null}
    </div>
  );
});
