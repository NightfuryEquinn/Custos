import { api } from "@/frontend/lib/api";
import { renewPush } from "@/frontend/lib/push/subscribe";
import { afterEach, expect, spyOn, test } from "bun:test";

const OLD = new Uint8Array([4, 1, 2, 3]);
const NOW = new Uint8Array([4, 250, 251, 255]);

const saved = new Map(
  ["window", "navigator", "Notification"].map((name) => [
    name,
    Object.getOwnPropertyDescriptor(globalThis, name),
  ]),
);
/** Stand in for one browser global. */
const fake = (name: string, value: unknown) =>
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

afterEach(() => {
  for (const [name, was] of saved) {
    if (was) Object.defineProperty(globalThis, name, was);
    else Reflect.deleteProperty(globalThis, name);
  }
});

/** Open the app on a device and list what happened to its subscription. */
async function open(key: Uint8Array | null, permission = "granted") {
  const log: string[] = [];
  /** A browser subscription made with a key. */
  const make = (endpoint: string, made: Uint8Array) => ({
    endpoint,
    options: { applicationServerKey: made.slice().buffer },
    toJSON: () => ({ endpoint, keys: { p256dh: "p", auth: "a" } }),
    unsubscribe: async () => {
      log.push(`browser drops ${endpoint}`);
      sub = null;
      return true;
    },
  });
  let sub = key && make("first", key);
  const registration = {
    pushManager: {
      getSubscription: async () => sub,
      subscribe: async (opts: { applicationServerKey: ArrayBuffer }) => {
        expect(new Uint8Array(opts.applicationServerKey)).toEqual(NOW);
        return (sub = make("second", NOW));
      },
    },
  };
  fake("window", { PushManager: class {} });
  fake("Notification", {
    permission,
    requestPermission: async () => {
      log.push("asks");
      return permission;
    },
  });
  fake("navigator", {
    onLine: true,
    serviceWorker: {
      ready: Promise.resolve(registration),
      getRegistration: async () => registration,
    },
  });
  const spies = [
    spyOn(api.push, "publicKey").mockResolvedValue({
      key: Buffer.from(NOW).toString("base64url"),
    }),
    spyOn(api.push, "subscribe").mockImplementation(async ({ endpoint }) => {
      log.push(`server adds ${endpoint}`);
      return { ok: true };
    }),
    spyOn(api.push, "unsubscribe").mockImplementation(async (endpoint) => {
      log.push(`server drops ${endpoint}`);
      return { ok: true, removed: 1 };
    }),
  ];
  await renewPush();
  for (const spy of spies) spy.mockRestore();

  return log;
}

test("a subscription made with an old key is replaced", async () => {
  expect(await open(OLD)).toEqual([
    "browser drops first",
    "server drops first",
    "server adds second",
  ]);
});

test("a working subscription is kept and registered again", async () => {
  expect(await open(NOW)).toEqual(["server adds first"]);
});

test("push is never turned on, or asked for, by itself", async () => {
  expect(await open(null)).toEqual([]);
  expect(await open(OLD, "default")).toEqual([]);
});
