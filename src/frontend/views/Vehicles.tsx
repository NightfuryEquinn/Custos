import { errorText } from "@/frontend/lib/error-text";
import { AmountCalculator } from "@/frontend/components/AmountCalculator";
import { useT } from "@/frontend/lib/hooks/useT";
import { ReadableValue } from "@/frontend/components/ReadableValue";
import { DatePicker } from "@/frontend/components/DateTimePicker";
import { ConfirmDialog, EmptyState, Icon, IconButton, InsightFeed } from "@/frontend/components/ui";
import { dayLabel, fmtMoney, fmtNumber, monthLabel, TODAY_ISO } from "@/frontend/lib/data";
import { useSearchReveal } from "@/frontend/lib/search/reveal";
import { useModalMotion } from "@/frontend/lib/animate";
import { toast } from "@/frontend/lib/feedback";
import {
  assessVehicleFuel,
  computeFuelInsights,
  FUEL_MIN_FILLS,
  titleNoun,
  VEHICLE_TYPES,
} from "@/frontend/lib/fuelInsights";
import { clientObjectId } from "@/frontend/lib/sync/object-id";
import type { FuelFill, Vehicle, VehicleService, VehicleType } from "@/frontend/lib/types";
import {
  generatedServiceName,
  renameForKm,
  renameForVehicle,
  serviceName,
} from "@/frontend/lib/vehicle-services";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

/*
 * Vehicles — fleet tracker + Fuel Insights
 * ─────────────────────────────────────────
 * Each vehicle (car, EV, bike, van) tracks its own fill/charge history.
 * VEHICLE_TYPES supplies every unit and noun the view renders, so an EV
 * reads as kWh/charge/kWh-per-100km throughout while a car reads litres.
 * Fuel Insights runs per selected vehicle from the shared ranked-card model.
 * Maintenance records live inside the vehicle itself, so saving one saves the vehicle.
 */

type VehiclesProps = {
  vehicles: Vehicle[];
  fills: FuelFill[];
  /** Month shown in the fill-up log (YYYY-MM), from the shell's month switcher. */
  month: string;
  currency: string;
  onSaveVehicle: (data: Omit<Vehicle, "id" | "createdAt"> & { id?: string }) => Promise<Vehicle>;
  onDeleteVehicle: (id: string) => Promise<unknown>;
  onSaveFill: (data: Omit<FuelFill, "id"> & { id?: string }) => Promise<FuelFill>;
  onDeleteFill: (id: string) => Promise<unknown>;
  onLogFill: (vehicle: Vehicle, fill: FuelFill) => void;
  /** Open a calendar appointment prefilled from a service. */
  onScheduleService: (vehicle: Vehicle, service: VehicleService) => void;
  /** Give services' linked appointments the same name and date. */
  onSyncServiceEvents: (
    changes: { eventId: string; title: string; date: string }[],
  ) => Promise<void>;
  /** Show a service's appointment in Schedule. */
  onViewService: (service: VehicleService) => void;
  onLogService: (vehicle: Vehicle, service: VehicleService) => void;
  /** Expense ids that still exist, so a fill or service whose payment was deleted can be re-logged. */
  linkedExpenseIds: Set<string>;
};

/** Imperative handle so the shell's page action can add a fill-up for the selected vehicle. */
export type VehiclesHandle = {
  openAddFill: () => void;
};

type EditorMode =
  | { type: "add-vehicle" }
  | { type: "edit-vehicle"; vehicleId: string }
  | { type: "add-fill"; vehicleId: string }
  | { type: "edit-fill"; fillId: string }
  | { type: "add-service"; vehicleId: string }
  | { type: "edit-service"; vehicleId: string; serviceId: string }
  | null;

const VEHICLE_TYPE_LIST: VehicleType[] = ["car", "ev", "bike", "van"];

type VehicleDraft = Omit<Vehicle, "id" | "createdAt">;
type FillDraft = Omit<FuelFill, "id" | "vehicleId" | "expenseId">;
type ServiceDraft = Omit<VehicleService, "id" | "eventId" | "expenseId">;
type VehicleMeta = (typeof VEHICLE_TYPES)[VehicleType];

/** Common milestone services offered as one-tap choices, in km. */
const SERVICE_KM_PRESETS = [1_000, 5_000, 10_000, 20_000, 40_000];

/** Parse an optional decimal draft: undefined when blank, null when invalid. */
function parseDecimal(raw: string): number | null | undefined {
  const text = raw.trim();
  if (!text) return undefined;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const isPositive = (n: number | null | undefined): n is number => n != null && n > 0;

const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Add / edit vehicle dialog. Errors from `onSave` stay inline. */
function VehicleEditor({
  initial,
  deleting,
  onSave,
  onDelete,
  onClose,
}: {
  initial?: Vehicle;
  deleting: boolean;
  onSave: (draft: VehicleDraft) => Promise<void>;
  onDelete: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const editing = !!initial;
  const [name, setName] = useState(initial?.name ?? "");
  const [model, setModel] = useState(initial?.model ?? "");
  const [type, setType] = useState<VehicleType>(initial?.type ?? "car");
  const [plate, setPlate] = useState(initial?.plate ?? "");
  const [odometerStart, setOdometerStart] = useState(
    initial?.odometerStart != null ? String(initial.odometerStart) : "",
  );
  const [tankCapacity, setTankCapacity] = useState(
    initial?.tankCapacity != null ? String(initial.tankCapacity) : "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  /* `saving` state alone can't stop two clicks landing in the same task. */
  const savingRef = useRef(false);
  const busy = saving || deleting;
  const fields = JSON.stringify([name, model, type, plate, odometerStart, tankCapacity]);
  const [baseline] = useState(fields);
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: busy ? false : onClose,
    dirty: fields !== baseline,
  });

  const odometer = parseDecimal(odometerStart);
  const tank = parseDecimal(tankCapacity);
  const valid = !!name.trim() && odometer !== null && tank !== null;

  const submit = async () => {
    if (!name.trim() || odometer === null || tank === null || busy || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      await onSave({
        name: name.trim(),
        model: model.trim(),
        type,
        plate: plate.trim() || undefined,
        glyph: VEHICLE_TYPES[type].glyph,
        odometerStart: odometer || undefined,
        tankCapacity: tank || undefined,
      });
    } catch (e) {
      setError(errorText(e, t("vehicle.saveFailed")));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return createPortal(
    <div
      ref={scrimRef}
      className="modal-scrim center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <form
        ref={panelRef}
        className="modal sm"
        role="dialog"
        aria-modal="true"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="modal-head">
          <h3>{editing ? t("vehicle.edit") : t("vehicle.add")}</h3>
          <button
            className="icon-btn"
            type="button"
            onClick={dismiss}
            aria-label={t("action.close")}
            disabled={busy}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body modal-scroll">
          <div className="dm-sec">
            <label className="fld-label">{t("vehicle.type")}</label>
            <div className="capital-template-row">
              {VEHICLE_TYPE_LIST.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={"fchip" + (type === t ? " active" : "")}
                  onClick={() => setType(t)}
                >
                  {VEHICLE_TYPES[t].glyph} {VEHICLE_TYPES[t].label}
                </button>
              ))}
            </div>

            <label className="fld-label" htmlFor="vehicle-name">
              {t("wallet.name")}
            </label>
            <input
              id="vehicle-name"
              className="text-in wallet-field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-required="true"
              placeholder={t("vehicle.nameHint")}
            />

            <label className="fld-label" htmlFor="vehicle-model">
              {t("vehicle.model")}
            </label>
            <input
              id="vehicle-model"
              className="text-in wallet-field"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={t("vehicle.modelHint")}
            />

            <label className="fld-label" htmlFor="vehicle-plate">
              {t("vehicle.plate")}
            </label>
            <input
              id="vehicle-plate"
              className="text-in wallet-field"
              value={plate}
              onChange={(e) => setPlate(e.target.value)}
            />

            <label className="fld-label" htmlFor="vehicle-odo-start">
              {t("vehicle.odometerStart")}
            </label>
            <input
              id="vehicle-odo-start"
              className="text-in wallet-field"
              type="text"
              inputMode="decimal"
              value={odometerStart}
              onChange={(e) => setOdometerStart(e.target.value)}
              aria-invalid={odometer === null}
              aria-describedby={odometer === null ? "vehicle-odo-start-err" : undefined}
              placeholder="0"
            />
            {odometer === null ? (
              <p className="fld-error" id="vehicle-odo-start-err">
                {t("form.numberMin0")}
              </p>
            ) : null}

            <label className="fld-label" htmlFor="vehicle-tank">
              {VEHICLE_TYPES[type].mode === "power" ? t("vehicle.battery") : t("vehicle.tank")}
            </label>
            <input
              id="vehicle-tank"
              className="text-in wallet-field"
              type="text"
              inputMode="decimal"
              value={tankCapacity}
              onChange={(e) => setTankCapacity(e.target.value)}
              aria-invalid={tank === null}
              aria-describedby={tank === null ? "vehicle-tank-err" : undefined}
              placeholder="0"
            />
            {tank === null ? (
              <p className="fld-error" id="vehicle-tank-err">
                {t("form.numberMin0")}
              </p>
            ) : null}

            {error ? (
              <p className="auth-error auth-error--gap" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        </div>
        <div className="modal-foot">
          {editing ? (
            <IconButton
              icon="trash"
              label={deleting ? t("state.deleting") : t("action.delete")}
              busy={deleting}
              className="ghost-btn danger"
              onClick={onDelete}
              disabled={busy}
            />
          ) : (
            <span />
          )}
          <div className="mf-right">
            <IconButton icon="close" label={t("action.cancel")} onClick={dismiss} disabled={busy} />
            <button className="primary-btn" type="submit" disabled={!valid || busy}>
              {saving ? t("state.saving") : editing ? t("action.saveChanges") : t("vehicle.add")}
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body,
  );
}

/** Add / edit fuel or charge record dialog. Errors from `onSave` stay inline. */
function FillEditor({
  initial,
  meta,
  deleting,
  onSave,
  onDelete,
  onClose,
}: {
  initial?: FuelFill;
  meta: VehicleMeta;
  deleting: boolean;
  onSave: (draft: FillDraft) => Promise<void>;
  onDelete: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const editing = !!initial;
  const [date, setDate] = useState(initial?.date ?? TODAY_ISO);
  const [price, setPrice] = useState(initial ? String(initial.price) : "");
  const [quantity, setQuantity] = useState(initial ? String(initial.quantity) : "");
  const [odometer, setOdometer] = useState(
    initial?.odometer != null ? String(initial.odometer) : "",
  );
  const [station, setStation] = useState(initial?.station ?? "");
  const [partial, setPartial] = useState(initial?.partial ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const savingRef = useRef(false);
  const busy = saving || deleting;
  const fields = JSON.stringify([date, price, quantity, odometer, station, partial]);
  const [baseline] = useState(fields);
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: busy ? false : onClose,
    dirty: fields !== baseline,
  });

  const priceNum = parseDecimal(price);
  const quantityNum = parseDecimal(quantity);
  const odometerNum = parseDecimal(odometer);
  const priceBad = price.trim() !== "" && !isPositive(priceNum);
  const quantityBad = quantity.trim() !== "" && !isPositive(quantityNum);
  const odometerBad = odometerNum === null;
  const valid = !!date && isPositive(priceNum) && isPositive(quantityNum) && !odometerBad;
  const noun = meta.fillNoun;

  const submit = async () => {
    if (
      !date ||
      !isPositive(priceNum) ||
      !isPositive(quantityNum) ||
      odometerNum === null ||
      busy ||
      savingRef.current
    )
      return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      await onSave({
        date,
        price: priceNum,
        quantity: quantityNum,
        odometer: odometerNum,
        station: station.trim(),
        partial,
      });
    } catch (e) {
      setError(errorText(e, t("vehicle.fillFailed", { noun })));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return createPortal(
    <div
      ref={scrimRef}
      className="modal-scrim center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <form
        ref={panelRef}
        className="modal sm"
        role="dialog"
        aria-modal="true"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="modal-head">
          <h3>{editing ? t("vehicle.fillEdit", { noun: titleNoun(noun) }) : meta.fillVerb}</h3>
          <button
            className="icon-btn"
            type="button"
            onClick={dismiss}
            aria-label={t("action.close")}
            disabled={busy}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body modal-scroll">
          <div className="dm-sec">
            <label className="fld-label">{t("date.label")}</label>
            <DatePicker value={date} onChange={setDate} className="wallet-field" />

            <label className="fld-label" htmlFor="fill-price">
              {t("vehicle.totalPrice")}
            </label>
            <span className="field-affix wallet-field">
              <input
                id="fill-price"
                className="text-in"
                type="text"
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                aria-required="true"
                aria-invalid={priceBad}
                aria-describedby={priceBad ? "fill-price-err" : undefined}
                placeholder="0"
              />
              <AmountCalculator value={price} disabled={busy} onUse={setPrice} />
            </span>
            {priceBad ? (
              <p className="fld-error" id="fill-price-err">
                {t("vehicle.priceInvalid")}
              </p>
            ) : null}

            <label className="fld-label" htmlFor="fill-quantity">
              {t("vehicle.quantity", { unitLong: sentenceCase(meta.unitLong), unit: meta.unit })}
            </label>
            <input
              id="fill-quantity"
              className="text-in wallet-field"
              type="text"
              inputMode="decimal"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              aria-required="true"
              aria-invalid={quantityBad}
              aria-describedby={quantityBad ? "fill-quantity-err" : undefined}
              placeholder="0"
            />
            {quantityBad ? (
              <p className="fld-error" id="fill-quantity-err">
                {t("vehicle.quantityInvalid")}
              </p>
            ) : null}

            <label className="fld-label" htmlFor="fill-odometer">
              {t("vehicle.odometer")}
            </label>
            <input
              id="fill-odometer"
              className="text-in wallet-field"
              type="text"
              inputMode="decimal"
              value={odometer}
              onChange={(e) => setOdometer(e.target.value)}
              aria-invalid={odometerBad}
              aria-describedby={odometerBad ? "fill-odometer-err" : undefined}
              placeholder="0"
            />
            {odometerBad ? (
              <p className="fld-error" id="fill-odometer-err">
                {t("form.numberMin0")}
              </p>
            ) : null}

            <label className="fld-label" htmlFor="fill-station">
              {t("vehicle.station", { stationNoun: sentenceCase(meta.stationNoun) })}
            </label>
            <input
              id="fill-station"
              className="text-in wallet-field"
              value={station}
              onChange={(e) => setStation(e.target.value)}
            />

            <label className="toggle-line tight">
              <input
                type="checkbox"
                checked={partial}
                onChange={(e) => setPartial(e.target.checked)}
              />
              {t("vehicle.partial", { noun })}
            </label>

            {error ? (
              <p className="auth-error auth-error--gap" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        </div>
        <div className="modal-foot">
          {editing ? (
            <IconButton
              icon="trash"
              label={deleting ? t("state.deleting") : t("action.delete")}
              busy={deleting}
              className="ghost-btn danger"
              onClick={onDelete}
              disabled={busy}
            />
          ) : (
            <span />
          )}
          <div className="mf-right">
            <IconButton icon="close" label={t("action.cancel")} onClick={dismiss} disabled={busy} />
            <button className="primary-btn" type="submit" disabled={!valid || busy}>
              {saving
                ? t("state.saving")
                : editing
                  ? t("action.saveChanges")
                  : t("vehicle.fillAdd", { noun })}
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body,
  );
}

/** Add / edit maintenance record dialog. Errors from `onSave` stay inline. */
function ServiceEditor({
  vehicle,
  initial,
  deleting,
  onSave,
  onDelete,
  onClose,
}: {
  vehicle: Vehicle;
  initial?: VehicleService;
  deleting: boolean;
  onSave: (draft: ServiceDraft) => Promise<void>;
  onDelete: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const editing = !!initial;
  const [date, setDate] = useState(initial?.date ?? TODAY_ISO);
  const [name, setName] = useState(initial ? serviceName(vehicle, initial) : "");
  const [serviceKm, setServiceKm] = useState(initial ? String(initial.serviceKm) : "");
  /* The mileage the name was last matched to, kept while the field is empty or invalid. */
  const namedKm = useRef(initial?.serviceKm);
  const [odometer, setOdometer] = useState(
    initial?.odometer != null ? String(initial.odometer) : "",
  );
  const [fee, setFee] = useState(initial?.fee != null ? String(initial.fee) : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const savingRef = useRef(false);
  const busy = saving || deleting;
  const fields = JSON.stringify([name, date, serviceKm, odometer, fee]);
  const [baseline] = useState(fields);
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: busy ? false : onClose,
    dirty: fields !== baseline,
  });

  const kmNum = parseDecimal(serviceKm);
  const odometerNum = parseDecimal(odometer);
  const feeNum = parseDecimal(fee);
  const kmBad = serviceKm.trim() !== "" && !isPositive(kmNum);

  /** Change the mileage, and the name with it unless the name was typed by hand. */
  const changeKm = (value: string) => {
    setServiceKm(value);
    const km = parseDecimal(value);
    if (!isPositive(km)) return;
    const oldKm = namedKm.current;
    namedKm.current = km;
    setName((current) =>
      current.trim()
        ? renameForKm(current, oldKm ?? km, km)
        : generatedServiceName(km, vehicle.name),
    );
  };
  const valid = !!date && isPositive(kmNum) && odometerNum !== null && feeNum !== null;

  const submit = async () => {
    if (
      !date ||
      !isPositive(kmNum) ||
      odometerNum === null ||
      feeNum === null ||
      busy ||
      savingRef.current
    )
      return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      await onSave({
        name: name.trim() || generatedServiceName(kmNum, vehicle.name),
        date,
        serviceKm: kmNum,
        odometer: odometerNum,
        fee: feeNum,
      });
    } catch (e) {
      setError(errorText(e, t("vehicle.serviceFailed")));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return createPortal(
    <div
      ref={scrimRef}
      className="modal-scrim center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <form
        ref={panelRef}
        className="modal sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="service-editor-title"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="modal-head">
          <h3 id="service-editor-title">
            {editing ? t("vehicle.serviceEdit") : t("vehicle.serviceAdd")}
          </h3>
          <button
            className="icon-btn"
            type="button"
            onClick={dismiss}
            aria-label={t("action.close")}
            disabled={busy}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body modal-scroll">
          <div className="dm-sec">
            <label className="fld-label" htmlFor="service-name">
              {t("vehicle.serviceNameLabel")}
            </label>
            <input
              id="service-name"
              className="text-in wallet-field"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={generatedServiceName(10_000, vehicle.name)}
            />

            <label className="fld-label">{t("date.label")}</label>
            <DatePicker value={date} onChange={setDate} className="wallet-field" />

            <label className="fld-label" htmlFor="service-km">
              {t("vehicle.serviceKm")}
            </label>
            <div className="capital-template-row">
              {SERVICE_KM_PRESETS.map((km) => (
                <button
                  key={km}
                  type="button"
                  className={"fchip" + (kmNum === km ? " active" : "")}
                  aria-pressed={kmNum === km}
                  onClick={() => changeKm(String(km))}
                >
                  {t("vehicle.kmShort", { km: km.toLocaleString("en") })}
                </button>
              ))}
            </div>
            <input
              id="service-km"
              className="text-in wallet-field"
              type="text"
              inputMode="decimal"
              value={serviceKm}
              onChange={(e) => changeKm(e.target.value)}
              aria-required="true"
              aria-invalid={kmBad}
              aria-describedby={kmBad ? "service-km-err" : undefined}
              placeholder="10000"
            />
            {kmBad ? (
              <p className="fld-error" id="service-km-err">
                {t("vehicle.serviceKmInvalid")}
              </p>
            ) : null}

            <label className="fld-label" htmlFor="service-odometer">
              {t("vehicle.odometer")}
            </label>
            <input
              id="service-odometer"
              className="text-in wallet-field"
              type="text"
              inputMode="decimal"
              value={odometer}
              onChange={(e) => setOdometer(e.target.value)}
              aria-invalid={odometerNum === null}
              aria-describedby={odometerNum === null ? "service-odometer-err" : undefined}
              placeholder="0"
            />
            {odometerNum === null ? (
              <p className="fld-error" id="service-odometer-err">
                {t("form.numberMin0")}
              </p>
            ) : null}

            <label className="fld-label" htmlFor="service-fee">
              {t("vehicle.serviceFee")}
            </label>
            <span className="field-affix wallet-field">
              <input
                id="service-fee"
                className="text-in"
                type="text"
                inputMode="decimal"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                aria-invalid={feeNum === null}
                aria-describedby={feeNum === null ? "service-fee-err" : undefined}
                placeholder="0"
              />
              <AmountCalculator value={fee} disabled={busy} onUse={setFee} />
            </span>
            {feeNum === null ? (
              <p className="fld-error" id="service-fee-err">
                {t("form.numberMin0")}
              </p>
            ) : null}

            {error ? (
              <p className="auth-error auth-error--gap" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        </div>
        <div className="modal-foot">
          {editing ? (
            <IconButton
              icon="trash"
              label={deleting ? t("state.deleting") : t("action.delete")}
              busy={deleting}
              className="ghost-btn danger"
              onClick={onDelete}
              disabled={busy}
            />
          ) : (
            <span />
          )}
          <div className="mf-right">
            <IconButton icon="close" label={t("action.cancel")} onClick={dismiss} disabled={busy} />
            <button className="primary-btn" type="submit" disabled={!valid || busy}>
              {saving
                ? t("state.saving")
                : editing
                  ? t("action.saveChanges")
                  : t("vehicle.serviceAdd")}
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body,
  );
}

export const Vehicles = forwardRef<VehiclesHandle, VehiclesProps>(function Vehicles(
  {
    vehicles,
    fills,
    month,
    currency,
    onSaveVehicle,
    onDeleteVehicle,
    onSaveFill,
    onDeleteFill,
    onLogFill,
    onScheduleService,
    onSyncServiceEvents,
    onViewService,
    onLogService,
    linkedExpenseIds,
  },
  ref,
) {
  const t = useT();
  const [vehicleList, setVehicleList] = useState(vehicles);
  const [fillList, setFillList] = useState(fills);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorMode>(null);
  /* Id of the vehicle, fill or service being deleted right now. */
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<
    | { type: "vehicle"; id: string }
    | { type: "fill"; id: string }
    | { type: "service"; id: string; vehicleId: string }
    | null
  >(null);

  useEffect(() => setVehicleList(vehicles), [vehicles]);
  useEffect(() => setFillList(fills), [fills]);

  useEffect(() => {
    if (selectedId && vehicleList.some((v) => v.id === selectedId)) return;
    setSelectedId(vehicleList[0]?.id ?? null);
  }, [vehicleList, selectedId]);

  const money = useCallback((n: number) => fmtMoney(n, { currency }), [currency]);
  const selectedVehicle = vehicleList.find((v) => v.id === selectedId) ?? null;
  const selectedMeta = VEHICLE_TYPES[selectedVehicle?.type ?? "car"];

  const fillsFor = (vehicleId: string) =>
    fillList.filter((f) => f.vehicleId === vehicleId).sort((a, b) => (a.date < b.date ? 1 : -1));

  const selectedFills = useMemo(
    () =>
      selectedVehicle
        ? fillList
            .filter((f) => f.vehicleId === selectedVehicle.id)
            .sort((a, b) => (a.date < b.date ? 1 : -1))
        : [],
    [selectedVehicle, fillList],
  );
  /* Services are rare, so their log shows the full history whatever the month. */
  const selectedServices = [...(selectedVehicle?.services ?? [])].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  /* The log follows the month switcher; insights below still read the full history. */
  const monthFills = useMemo(
    () => selectedFills.filter((f) => f.date.startsWith(month)),
    [selectedFills, month],
  );
  const monthSpent = monthFills.reduce((sum, f) => sum + f.price, 0);
  const monthQty = monthFills.reduce((sum, f) => sum + f.quantity, 0);
  const assessment = useMemo(() => assessVehicleFuel(selectedFills), [selectedFills]);
  const insights = useMemo(() => {
    if (assessment.status !== "ready" || !selectedVehicle) return [];

    return computeFuelInsights(assessment.metrics, selectedMeta, assessment.confidence, {
      money,
    });
  }, [assessment, selectedMeta, selectedVehicle, money]);

  /**
   * Update the calendar for services whose name or date changed. Runs before the services are
   * saved: if the calendar cannot be read, nothing is saved and the two still match.
   */
  const syncEvents = async (before: Vehicle, services: VehicleService[]) => {
    const changes = services.flatMap((s) => {
      const old = before.services?.find((row) => row.id === s.id);
      const title = serviceName(before, s);
      return old?.eventId && (serviceName(before, old) !== title || old.date !== s.date)
        ? [{ eventId: old.eventId, title, date: s.date }]
        : [];
    });
    if (changes.length) await onSyncServiceEvents(changes);
  };

  /* Save handlers let failures propagate: the editor shows them inline. */
  const saveVehicle = async (draft: VehicleDraft) => {
    const id = editor?.type === "edit-vehicle" ? editor.vehicleId : undefined;
    /* The form only holds its own fields; keep the maintenance log and notes it does not show. */
    const existing = id ? vehicleList.find((v) => v.id === id) : undefined;
    let services = existing?.services;
    if (existing && services && existing.name !== draft.name) {
      services = services.map((s) => ({
        ...s,
        name: renameForVehicle(serviceName(existing, s), existing.name, draft.name),
      }));
      await syncEvents(existing, services);
    }
    const saved = await onSaveVehicle({ ...existing, ...draft, services });
    setVehicleList((prev) =>
      id ? prev.map((v) => (v.id === saved.id ? saved : v)) : [...prev, saved],
    );
    setSelectedId(saved.id);
    setEditor(null);
    toast(id ? t("vehicle.updated") : t("vehicle.added"));
  };

  const saveFill = async (draft: FillDraft) => {
    if (!editor || (editor.type !== "add-fill" && editor.type !== "edit-fill")) return;
    const existing =
      editor.type === "edit-fill" ? fillList.find((f) => f.id === editor.fillId) : undefined;
    const vehicleId = editor.type === "add-fill" ? editor.vehicleId : existing?.vehicleId;
    if (!vehicleId) throw new Error(t("vehicle.entryGone"));
    /* Carry the ledger link through: encodeVehicleFillUpdate sends
       `expenseId ?? null`, so omitting it here reads as an explicit unlink and
       silently re-enables Log — letting the same fill be logged twice. */
    const payload = {
      vehicleId,
      ...draft,
      ...(existing?.expenseId ? { expenseId: existing.expenseId } : {}),
    };
    const saved = await onSaveFill(existing ? { id: existing.id, ...payload } : payload);
    setFillList((prev) =>
      existing ? prev.map((f) => (f.id === saved.id ? saved : f)) : [...prev, saved],
    );
    setEditor(null);
    toast(
      t(existing ? "vehicle.fillUpdated" : "vehicle.fillAdded", {
        fillNoun: sentenceCase(selectedMeta.fillNoun),
      }),
    );
  };

  /** Save one vehicle's whole maintenance log. */
  const saveServices = async (
    vehicleId: string,
    change: (services: VehicleService[]) => VehicleService[],
  ) => {
    const vehicle = vehicleList.find((v) => v.id === vehicleId);
    if (!vehicle) throw new Error(t("vehicle.entryGone"));
    const services = change(vehicle.services ?? []);
    await syncEvents(vehicle, services);
    const saved = await onSaveVehicle({ ...vehicle, services });
    setVehicleList((prev) => prev.map((v) => (v.id === saved.id ? saved : v)));
  };

  const saveService = async (draft: ServiceDraft) => {
    if (editor?.type !== "add-service" && editor?.type !== "edit-service") return;
    const id = editor.type === "edit-service" ? editor.serviceId : undefined;
    await saveServices(editor.vehicleId, (services) =>
      id
        ? services.map((s) => (s.id === id ? { ...s, ...draft } : s))
        : [...services, { id: clientObjectId(), ...draft }],
    );
    setEditor(null);
    toast(t(id ? "vehicle.serviceUpdated" : "vehicle.serviceAdded"));
  };

  /* Delete handlers also let failures propagate: ConfirmDialog shows them inline. */
  const removeVehicle = async (vehicleId: string) => {
    setDeletingId(vehicleId);
    try {
      await onDeleteVehicle(vehicleId);
      setVehicleList((prev) => prev.filter((v) => v.id !== vehicleId));
      setFillList((prev) => prev.filter((f) => f.vehicleId !== vehicleId));
      setEditor(null);
      toast(t("vehicle.deleted"));
    } finally {
      setDeletingId(null);
    }
  };

  const removeFill = async (fillId: string) => {
    setDeletingId(fillId);
    try {
      await onDeleteFill(fillId);
      setFillList((prev) => prev.filter((f) => f.id !== fillId));
      setEditor(null);
      toast(t("vehicle.fillDeleted", { fillNoun: sentenceCase(selectedMeta.fillNoun) }));
    } finally {
      setDeletingId(null);
    }
  };

  const removeService = async (vehicleId: string, serviceId: string) => {
    setDeletingId(serviceId);
    try {
      await saveServices(vehicleId, (services) => services.filter((s) => s.id !== serviceId));
      setEditor(null);
      toast(t("vehicle.serviceDeleted"));
    } finally {
      setDeletingId(null);
    }
  };

  useSearchReveal(["vehicle", "fill", "service"], (target) => {
    if (target.kind === "fill") {
      const fill = fills.find((row) => row.id === target.id);
      if (!fill) return false;
      setSelectedId(fill.vehicleId);
      setFillList(fills);
      openEditFill(fill);
    } else if (target.kind === "service") {
      const vehicle = vehicles.find((row) => row.id === target.parentId);
      if (!vehicle?.services?.some((row) => row.id === target.id)) return false;
      setSelectedId(vehicle.id);
      setVehicleList(vehicles);
      setEditor({ type: "edit-service", vehicleId: vehicle.id, serviceId: target.id });
    } else {
      const vehicle = vehicles.find((row) => row.id === target.id);
      if (!vehicle) return false;
      setSelectedId(vehicle.id);
      openEditVehicle(vehicle);
    }
    return true;
  });

  const openAddVehicle = () => setEditor({ type: "add-vehicle" });
  const openEditVehicle = (vehicle: Vehicle) =>
    setEditor({ type: "edit-vehicle", vehicleId: vehicle.id });
  const openAddFill = (vehicleId: string) => setEditor({ type: "add-fill", vehicleId });
  const openEditFill = (fill: FuelFill) => setEditor({ type: "edit-fill", fillId: fill.id });

  useImperativeHandle(ref, () => ({
    openAddFill: () => {
      if (selectedVehicle) openAddFill(selectedVehicle.id);
    },
  }));

  if (!vehicleList.length && !editor) {
    return (
      <div className="view">
        <EmptyState title={t("vehicle.empty")} sub={t("vehicle.emptyHint")} />
        <div className="todo-empty-action">
          <button className="primary-btn" type="button" onClick={openAddVehicle}>
            <Icon name="plus" size={15} /> {t("vehicle.add")}
          </button>
        </div>
        {renderEditor()}
      </div>
    );
  }

  function renderEditor() {
    if (!editor) return null;

    if (editor.type === "add-vehicle" || editor.type === "edit-vehicle") {
      const vehicle =
        editor.type === "edit-vehicle"
          ? vehicleList.find((v) => v.id === editor.vehicleId)
          : undefined;
      if (editor.type === "edit-vehicle" && !vehicle) return null;
      return (
        <VehicleEditor
          initial={vehicle}
          deleting={!!vehicle && deletingId === vehicle.id}
          onSave={saveVehicle}
          onDelete={() => vehicle && setConfirmDelete({ type: "vehicle", id: vehicle.id })}
          onClose={() => setEditor(null)}
        />
      );
    }

    if (editor.type === "add-service" || editor.type === "edit-service") {
      const vehicle = vehicleList.find((v) => v.id === editor.vehicleId);
      const service =
        editor.type === "edit-service"
          ? vehicle?.services?.find((s) => s.id === editor.serviceId)
          : undefined;
      if (!vehicle || (editor.type === "edit-service" && !service)) return null;
      return (
        <ServiceEditor
          vehicle={vehicle}
          initial={service}
          deleting={!!service && deletingId === service.id}
          onSave={saveService}
          onDelete={() =>
            service &&
            setConfirmDelete({ type: "service", id: service.id, vehicleId: editor.vehicleId })
          }
          onClose={() => setEditor(null)}
        />
      );
    }

    const fill =
      editor.type === "edit-fill" ? fillList.find((f) => f.id === editor.fillId) : undefined;
    if (editor.type === "edit-fill" && !fill) return null;
    return (
      <FillEditor
        initial={fill}
        meta={selectedMeta}
        deleting={!!fill && deletingId === fill.id}
        onSave={saveFill}
        onDelete={() => fill && setConfirmDelete({ type: "fill", id: fill.id })}
        onClose={() => setEditor(null)}
      />
    );
  }

  return (
    <div className="view">
      <div className="todo-toolbar" data-tour="tour-vehicles-toolbar">
        <button className="ghost-btn" type="button" onClick={openAddVehicle}>
          <Icon name="plus" size={15} /> {t("vehicle.add")}
        </button>
      </div>

      {selectedVehicle ? (
        <section className="panel vehicles-fuel-insights" data-tour="tour-vehicles-insights">
          <div className="panel-head" data-animate="fade-up">
            <h2>{t("vehicle.insights")}</h2>
          </div>
          {assessment.status === "insufficient" ? (
            <div className="profile-locked">
              <div className="profile-locked-mark" aria-hidden="true">
                ◌
              </div>
              <div className="profile-locked-copy">
                <p className="profile-locked-title">
                  {t("vehicle.locked", { FUEL_MIN_FILLS, fillNoun: selectedMeta.fillNoun })}
                </p>
                <p className="profile-locked-sub">
                  {t("vehicle.lockedHave", {
                    fillsHave: assessment.fillsHave,
                    fillsNeeded: assessment.fillsNeeded,
                  })}
                </p>
              </div>
              <div
                className="profile-progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={assessment.fillsNeeded}
                aria-valuenow={assessment.fillsHave}
                aria-label={t("vehicle.lockedProgress", { label: selectedMeta.label })}
              >
                <div
                  className="profile-progress-fill"
                  style={{ width: `${(assessment.fillsHave / assessment.fillsNeeded) * 100}%` }}
                />
              </div>
            </div>
          ) : (
            <InsightFeed insights={insights} emptyLabel={t("insights.nothing")} />
          )}
        </section>
      ) : null}

      <div className="capital-grid" data-tour="tour-vehicles-grid">
        {vehicleList.map((vehicle) => {
          const meta = VEHICLE_TYPES[vehicle.type];
          const vFills = fillsFor(vehicle.id);
          const vAssessment = assessVehicleFuel(vFills);
          const active = vehicle.id === selectedId;

          return (
            <div
              key={vehicle.id}
              data-animate="fade-up"
              className={"capital-card" + (active ? " is-selected" : "")}
              onClick={() => setSelectedId(vehicle.id)}
            >
              <div className="capital-card-head">
                <span className="capital-card-glyph">{meta.glyph}</span>
                <div className="capital-card-title">
                  <h3>{vehicle.name}</h3>
                  <span className="capital-tag">{vehicle.model || meta.label}</span>
                </div>
                <div className="capital-card-actions">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditVehicle(vehicle);
                    }}
                    aria-label={t("vehicle.edit")}
                  >
                    <Icon name="edit" size={15} />
                  </button>
                  <button
                    type="button"
                    className="danger"
                    disabled={!!deletingId}
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmDelete({ type: "vehicle", id: vehicle.id });
                    }}
                    aria-label={
                      deletingId === vehicle.id ? t("state.deleting") : t("vehicle.delete")
                    }
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              </div>
              <div className="capital-card-stats">
                {vAssessment.status === "ready" ? (
                  <>
                    <ReadableValue as="div" className="capital-total">
                      {vAssessment.metrics.consumptionPer100 != null
                        ? `${fmtNumber(vAssessment.metrics.consumptionPer100)} ${meta.efficiencyLabel}`
                        : t("vehicle.addAnother", { fillNoun: meta.fillNoun })}
                    </ReadableValue>
                    <div className="capital-paid">
                      {t("vehicle.fillsLogged", { count: vFills.length, fillNoun: meta.fillNoun })}
                    </div>
                  </>
                ) : (
                  <div className="capital-paid">
                    {t("vehicle.fillsToUnlock", {
                      fillsHave: vAssessment.fillsHave,
                      fillsNeeded: vAssessment.fillsNeeded,
                      fillNoun: meta.fillNoun,
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {selectedVehicle ? (
        <section className="panel" data-tour="tour-vehicles-log">
          <div className="panel-head" data-animate="fade-up">
            <h2>
              {t("vehicle.logTitle", {
                name: selectedVehicle.name,
                fillNoun: titleNoun(selectedMeta.fillNoun),
                month: monthLabel(month, true),
              })}
            </h2>
            {monthFills.length ? (
              <span className="panel-sub num">
                {money(monthSpent)} · {fmtNumber(monthQty)} {selectedMeta.unit}
              </span>
            ) : null}
          </div>
          {monthFills.length ? (
            <div className="capital-item-list">
              {monthFills.map((fill) => (
                <div key={fill.id} className="capital-item-row" data-animate="fade-up">
                  <span className="capital-item-name">
                    {dayLabel(fill.date)} — {fmtNumber(fill.quantity)} {selectedMeta.unit}
                    {fill.partial ? t("vehicle.partialTag") : ""}
                    {fill.odometer != null
                      ? t("vehicle.km", { odometer: fmtNumber(fill.odometer) })
                      : ""}
                    {fill.station ? ` · ${fill.station}` : ""}
                  </span>
                  <button
                    type="button"
                    className="capital-item-cost"
                    disabled={!!deletingId}
                    onClick={() => openEditFill(fill)}
                  >
                    {money(fill.price)}
                  </button>
                  {!fill.expenseId || !linkedExpenseIds.has(fill.expenseId) ? (
                    <button
                      type="button"
                      className="ghost-btn sm"
                      onClick={() => onLogFill(selectedVehicle, fill)}
                    >
                      {t("plan.log")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="capital-item-remove"
                    disabled={!!deletingId}
                    onClick={() => setConfirmDelete({ type: "fill", id: fill.id })}
                    aria-label={
                      deletingId === fill.id
                        ? t("state.removing")
                        : t("vehicle.fillRemove", { fillNoun: selectedMeta.fillNoun })
                    }
                  >
                    <Icon name="close" size={13} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="panel-sub">
              {t("vehicle.noFills", {
                fillNoun: selectedMeta.fillNoun,
                month: monthLabel(month, true),
              })}
            </p>
          )}
        </section>
      ) : null}

      {selectedVehicle ? (
        <section className="panel">
          <div className="panel-head panel-head--row" data-animate="fade-up">
            <h2>{t("vehicle.serviceLog", { name: selectedVehicle.name })}</h2>
            <IconButton
              icon="plus"
              label={t("vehicle.serviceAdd")}
              onClick={() => setEditor({ type: "add-service", vehicleId: selectedVehicle.id })}
            />
          </div>
          {selectedServices.length ? (
            <div className="capital-item-list">
              {selectedServices.map((service) => (
                <div key={service.id} className="service-row" data-animate="fade-up">
                  <button
                    type="button"
                    className="service-main"
                    disabled={!!deletingId}
                    aria-label={t("vehicle.serviceEditNamed", {
                      name: serviceName(selectedVehicle, service),
                      date: dayLabel(service.date, true),
                    })}
                    onClick={() =>
                      setEditor({
                        type: "edit-service",
                        vehicleId: selectedVehicle.id,
                        serviceId: service.id,
                      })
                    }
                  >
                    <span className="service-name">{serviceName(selectedVehicle, service)}</span>
                    <span className="service-meta">
                      {dayLabel(service.date, true)}
                      {serviceName(selectedVehicle, service).includes(
                        service.serviceKm.toLocaleString("en"),
                      )
                        ? ""
                        : ` · ${t("vehicle.serviceName", { km: service.serviceKm.toLocaleString("en") })}`}
                      {service.odometer != null
                        ? t("vehicle.km", { odometer: fmtNumber(service.odometer) })
                        : ""}
                      {service.fee != null ? ` · ${money(service.fee)}` : ""}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ghost-btn sm"
                    onClick={() =>
                      service.eventId
                        ? onViewService(service)
                        : onScheduleService(selectedVehicle, service)
                    }
                  >
                    {t(service.eventId ? "vehicle.serviceInCalendar" : "vehicle.serviceToCalendar")}
                  </button>
                  {service.fee &&
                  (!service.expenseId || !linkedExpenseIds.has(service.expenseId)) ? (
                    <button
                      type="button"
                      className="ghost-btn sm"
                      onClick={() => onLogService(selectedVehicle, service)}
                    >
                      {t("plan.log")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="capital-item-remove"
                    disabled={!!deletingId}
                    onClick={() =>
                      setConfirmDelete({
                        type: "service",
                        id: service.id,
                        vehicleId: selectedVehicle.id,
                      })
                    }
                    aria-label={
                      deletingId === service.id ? t("state.removing") : t("vehicle.serviceDelete")
                    }
                  >
                    <Icon name="close" size={13} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="panel-sub">{t("vehicle.serviceEmpty")}</p>
          )}
        </section>
      ) : null}

      {renderEditor()}

      {confirmDelete ? (
        <ConfirmDialog
          title={
            confirmDelete.type === "vehicle"
              ? t("vehicle.delete")
              : confirmDelete.type === "service"
                ? t("vehicle.serviceDelete")
                : t("vehicle.fillDelete", { fillNoun: selectedMeta.fillNoun })
          }
          message={
            confirmDelete.type === "vehicle"
              ? (() => {
                  const vehicle = vehicleList.find((v) => v.id === confirmDelete.id);
                  const count = fillsFor(confirmDelete.id).length;
                  const noun = VEHICLE_TYPES[vehicle?.type ?? "car"].fillNoun;
                  const services = vehicle?.services?.length ?? 0;
                  if (services)
                    return t("vehicle.deleteConfirmServices", {
                      name: vehicle?.name ?? "",
                      count,
                      noun,
                      services,
                    });
                  return count
                    ? t("vehicle.deleteConfirm", { name: vehicle?.name ?? "", count, noun })
                    : t("category.deleteConfirm", { name: vehicle?.name ?? "" });
                })()
              : confirmDelete.type === "service"
                ? t("vehicle.serviceDeleteConfirm")
                : (() => {
                    const fill = fillList.find((f) => f.id === confirmDelete.id);
                    return t("vehicle.fillDeleteConfirm", {
                      fillNoun: selectedMeta.fillNoun,
                      date: fill ? dayLabel(fill.date) : "",
                    });
                  })()
          }
          requireText={
            confirmDelete.type === "vehicle" &&
            (fillsFor(confirmDelete.id).length > 0 ||
              vehicleList.find((v) => v.id === confirmDelete.id)?.services?.length)
              ? vehicleList.find((v) => v.id === confirmDelete.id)?.name
              : undefined
          }
          onCancel={() => setConfirmDelete(null)}
          onConfirm={async () => {
            if (confirmDelete.type === "vehicle") await removeVehicle(confirmDelete.id);
            else if (confirmDelete.type === "service")
              await removeService(confirmDelete.vehicleId, confirmDelete.id);
            else await removeFill(confirmDelete.id);
            setConfirmDelete(null);
          }}
        />
      ) : null}
    </div>
  );
});
