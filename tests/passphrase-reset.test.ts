import { afterEach, beforeEach, expect, test } from "bun:test";
import { Wallet } from "ethers";
import { biometricEnrolled } from "@/frontend/auth/lib/biometric";
import { unwrapSecrets, wrapSecrets } from "@/frontend/auth/lib/device-vault";
import { identityStorage } from "@/frontend/auth/lib/identity-storage";
import { resetPassphrase } from "@/frontend/auth/lib/passphrase-reset";

const wallet = Wallet.createRandom();
const phrase = wallet.mnemonic!.phrase;
const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

beforeEach(async () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    },
  });
  identityStorage.upsert({
    address: wallet.address,
    codename: "Kept Name",
    injected: false,
    lastSeen: 1,
    vault: await wrapSecrets("old passphrase", { mnemonic: phrase, privateKey: wallet.privateKey }),
  });
  /* Enrolment itself needs a real authenticator; only the stored record matters here. */
  store.set(
    "ledger:biometric:v1",
    JSON.stringify({ [wallet.address.toLowerCase()]: { credentialId: "x" } }),
  );
});

afterEach(() => {
  if (original) Object.defineProperty(globalThis, "localStorage", original);
  else Reflect.deleteProperty(globalThis, "localStorage");
});

test("the recovery phrase replaces a forgotten passphrase and turns Face ID off", async () => {
  expect(biometricEnrolled(wallet.address)).toBe(true);
  await resetPassphrase(wallet.address, `  ${phrase.toUpperCase()} `, "new passphrase");

  const saved = identityStorage.find(wallet.address)!;
  expect(saved.codename).toBe("Kept Name");
  expect((await unwrapSecrets("new passphrase", saved.vault!)).privateKey).toBe(wallet.privateKey);
  expect(unwrapSecrets("old passphrase", saved.vault!)).rejects.toThrow();
  expect(biometricEnrolled(wallet.address)).toBe(false);
});

test("a phrase that is wrong or for another account changes nothing", async () => {
  const before = JSON.stringify(identityStorage.find(wallet.address)!.vault);
  const other = Wallet.createRandom().mnemonic!.phrase;

  for (const bad of [other, "not a phrase", Array(12).fill("zebra").join(" ")]) {
    expect(resetPassphrase(wallet.address, bad, "new passphrase")).rejects.toThrow();
  }
  expect(resetPassphrase(wallet.address, phrase, "short")).rejects.toThrow();
  await Bun.sleep(50);

  expect(JSON.stringify(identityStorage.find(wallet.address)!.vault)).toBe(before);
  expect(biometricEnrolled(wallet.address)).toBe(true);
});
