import { ApiError } from "@/frontend/lib/net/api-error";
import { setLocale, t } from "@/lib/i18n";
import { afterAll, expect, test } from "bun:test";
import { errorText } from "./error-text";

afterAll(() => setLocale("en"));

test("browser errors never reach the user, and Chinese never shows English text", () => {
  globalThis.document ??= { documentElement: { lang: "en" } } as unknown as Document;
  const offline = new TypeError("Failed to fetch");

  expect(errorText(offline, "fallback")).toBe(t("shell.unreachable"));
  expect(errorText(new TypeError("x is undefined"), "fallback")).toBe("fallback");
  expect(errorText(new Error("Pick a wallet"), "fallback")).toBe("Pick a wallet");

  setLocale("zh-Hans");
  expect(errorText(offline, "备用")).toBe(t("shell.unreachable"));
  expect(errorText(new Error("user rejected action"), "备用")).toBe("备用");
  expect(errorText(new Error("请选择钱包"), "备用")).toBe("请选择钱包");
  expect(errorText(new ApiError(400, "请求内容无效"), "备用")).toBe("请求内容无效");
});
