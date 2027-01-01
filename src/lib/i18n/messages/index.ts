import { account } from "./account";
import { calculations } from "./calculations";
import { common } from "./common";
import { data } from "./data";
import { everyday } from "./everyday";
import { health } from "./health";
import { money } from "./money";
import { plans } from "./plans";
import { shell } from "./shell";
import { support } from "./support";
import { tour } from "./tour";
import { vehicles } from "./vehicles";

/** Every interface message, as [English, 简体中文] pairs under semantic keys. */
export const messages = {
  ...common,
  ...data,
  ...shell,
  ...account,
  ...money,
  ...plans,
  ...everyday,
  ...health,
  ...vehicles,
  ...support,
  ...tour,
  ...calculations,
} as const;
