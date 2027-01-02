import {
  FoodDialog,
  FoodFinder,
  NewFoodDialog,
  servingText,
} from "@/frontend/components/health/Foods";
import { EmptyState, Icon } from "@/frontend/components/ui";
import { fmtNumber } from "@/frontend/lib/data";
import { toast } from "@/frontend/lib/feedback";
import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import { useT } from "@/frontend/lib/hooks/useT";
import type { SearchKind } from "@/frontend/lib/search/model";
import { useSearchReveal } from "@/frontend/lib/search/reveal";
import { MealDialog, slotNow } from "@/frontend/views/Meals";
import { recordsOf, type FoodFacts, type FoodItem, type RecordOf } from "@/lib/health";
import { forwardRef, useImperativeHandle, useState } from "react";

const SEARCH_KINDS: SearchKind[] = ["food"];

export type FoodsHandle = { openAdd: () => void };

type Open =
  | { kind: "new" }
  | { kind: "edit"; food: RecordOf<"food"> }
  | { kind: "log"; food: RecordOf<"food"> }
  | null;

/** One serving of a saved food, with only what a meal keeps. */
const mealItem = ({ name, serving, kcal, n }: FoodFacts): FoodItem => ({
  name,
  serving,
  kcal,
  n,
  qty: 1,
});

/** Saved Foods: find, add and edit the foods meals are logged from, or log one straight away. */
export const Foods = forwardRef<FoodsHandle, { health: HealthState }>(function Foods(
  { health },
  ref,
) {
  const t = useT();
  const today = health.today!;
  const foods = recordsOf(health.records, "food");
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  useImperativeHandle(ref, () => ({ openAdd: () => setOpen({ kind: "new" }) }));

  useSearchReveal(SEARCH_KINDS, ({ id }) => {
    const food = foods.find((r) => r.id === id);
    if (!food) return false;
    setOpen({ kind: "edit", food });

    return true;
  });

  /** Say so once a food is kept. */
  const saved = () => toast(t("health.saved"));

  return (
    <div className="view health-view">
      <section className="panel health-foods" data-tour="tour-foods-find">
        <FoodFinder
          health={health}
          label={t("food.search")}
          blank={false}
          browse
          onPick={(food) => setOpen({ kind: "edit", food })}
          onSaved={saved}
          row={(food) => (
            <div className="health-food">
              <button
                type="button"
                className="health-row"
                aria-label={t("common.editNamed", { title: food.data.name })}
                onClick={() => setOpen({ kind: "edit", food })}
              >
                <span className="health-row-name">
                  {food.data.name}
                  <small>
                    {`${servingText(food.data)} · ${t("health.kcal", { n: fmtNumber(food.data.kcal) })}`}
                  </small>
                </span>
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label={t("food.log", { name: food.data.name })}
                title={t("food.log", { name: food.data.name })}
                onClick={() => setOpen({ kind: "log", food })}
              >
                <Icon name="plus" size={18} />
              </button>
            </div>
          )}
        />
        {foods.length ? null : <EmptyState title={t("food.none")} sub={t("food.noneHint")} />}
      </section>

      <p className="health-disclaimer">{t("health.note")}</p>

      {open?.kind === "new" ? (
        <NewFoodDialog health={health} onSaved={saved} onClose={close} />
      ) : open?.kind === "edit" ? (
        <FoodDialog health={health} food={open.food} onClose={close} />
      ) : open?.kind === "log" ? (
        <MealDialog
          health={health}
          day={today}
          meals={recordsOf(health.records, "meal").filter((r) => r.day === today)}
          slot={slotNow()}
          edit={false}
          start={[mealItem(open.food.data)]}
          onClose={close}
        />
      ) : null}
    </div>
  );
});
