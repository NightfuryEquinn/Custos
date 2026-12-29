import type { Vehicle, VehicleService } from "@/frontend/lib/types";
import { t } from "@/lib/i18n";
import { messages } from "@/lib/i18n/messages";

/* Mileage is written the same way in every language, because a saved name is matched against it. */

/** The name made from a mileage and vehicle, such as "10,000 km service · Myvi". */
export function generatedServiceName(serviceKm: number, vehicleName: string): string {
  return t("vehicle.serviceTitle", { km: serviceKm.toLocaleString("en"), name: vehicleName });
}

/** A service's own name, or the generated one. Its calendar event uses the same name. */
export function serviceName(
  vehicle: Pick<Vehicle, "name">,
  service: Pick<VehicleService, "name" | "serviceKm">,
): string {
  return service.name || generatedServiceName(service.serviceKm, vehicle.name);
}

/** Update the mileage a generated name starts with, in any language. A typed name is returned as is. */
export function renameForKm(name: string, oldKm: number, newKm: number): string {
  for (const template of messages["vehicle.serviceName"]) {
    const start = template.replace("{km}", oldKm.toLocaleString("en"));
    if (name.startsWith(start))
      return template.replace("{km}", newKm.toLocaleString("en")) + name.slice(start.length);
  }

  return name;
}

/** Update the vehicle a generated name ends with. */
export function renameForVehicle(name: string, oldVehicle: string, newVehicle: string): string {
  const end = ` · ${oldVehicle}`;

  return name.endsWith(end) ? `${name.slice(0, -end.length)} · ${newVehicle}` : name;
}
