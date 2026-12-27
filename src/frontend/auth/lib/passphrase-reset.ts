import { t } from "@/lib/i18n";
import { disableBiometric } from "@/frontend/auth/lib/biometric";
import { codenameFor } from "@/frontend/auth/lib/codename";
import { isValidPassphrase, wrapSecrets } from "@/frontend/auth/lib/device-vault";
import { identityStorage } from "@/frontend/auth/lib/identity-storage";
import { walletClient } from "@/frontend/auth/lib/wallet";
import type { IdentityRecord } from "@/frontend/lib/types";

export type ResetIdentity = IdentityRecord & { mnemonic: string; privateKey: string };

/** Open a recovery phrase, and refuse one that belongs to another account. */
export async function secretsFromPhrase(address: string, phrase: string) {
  const secrets = await walletClient.fromMnemonic(phrase).catch((err: unknown) => {
    /* Our own length message is translated; the library's word and checksum ones are not. */
    const message = err instanceof Error ? err.message : "";
    throw new Error(message === t("wallet3.phraseLength") ? message : t("auth.phraseInvalid"));
  });
  if (secrets.address.toLowerCase() !== address.toLowerCase()) {
    throw new Error(t("reset.otherAccount"));
  }

  return secrets;
}

/**
 * Replace a forgotten device passphrase using the recovery phrase. The phrase already
 * holds the key the old passphrase protected, so this only seals it again; the server is
 * not involved. The phrase must belong to `address`, otherwise nothing is changed.
 */
export async function resetPassphrase(
  address: string,
  phrase: string,
  passphrase: string,
): Promise<ResetIdentity> {
  if (!isValidPassphrase(passphrase)) throw new Error(t("auth.passphraseShort"));

  const secrets = await secretsFromPhrase(address, phrase);
  const { mnemonic, privateKey } = secrets;
  const vault = await wrapSecrets(passphrase, { mnemonic, privateKey });
  const saved = identityStorage.find(address);
  const identity: IdentityRecord = {
    address: saved?.address ?? secrets.address,
    codename: saved?.codename || codenameFor(address),
    injected: false,
    lastSeen: Date.now(),
    vault,
  };
  identityStorage.upsert(identity);
  /* Face ID still holds the old passphrase, which no longer opens the vault. */
  disableBiometric(address);

  return { ...identity, mnemonic, privateKey };
}
