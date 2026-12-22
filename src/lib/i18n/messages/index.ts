import { common } from "./common";
import { data } from "./data";
import { shell } from "./shell";
import { account } from "./account";

/** Every interface message, as [English, 简体中文] pairs under semantic keys. */
export const messages = { ...common, ...data, ...shell, ...account } as const;
