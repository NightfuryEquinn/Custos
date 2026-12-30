import { PasswordInput } from "@/frontend/components/PasswordInput";
import { ConfirmDialog } from "@/frontend/components/ui";
import { api } from "@/frontend/lib/api";
import { isValidAuthChallenge } from "@/frontend/lib/crypto/e2ee";
import { useT } from "@/frontend/lib/hooks/useT";
import { ApiError } from "@/frontend/lib/net/api-error";
import { useOutboxEntries } from "@/frontend/lib/sync/useOutbox";
import type { IdentityRecord } from "@/frontend/lib/types";
import { useState } from "react";
import { unwrapSecrets } from "../lib/device-vault";
import { clearAccountLocalData, identityStorage } from "../lib/identity-storage";
import { secretsFromPhrase } from "../lib/passphrase-reset";
import { walletClient } from "../lib/wallet";

type DeleteAccountDialogProps = {
  address: string;
  onCancel: () => void;
  /** The account is gone from the server and this device. */
  onDeleted: () => void;
};

/**
 * Delete the account in two steps: prove ownership, then confirm. An outside wallet such as
 * MetaMask has no passphrase here, and its phrase must never be typed into Hushkeibo, so it signs.
 */
export function DeleteAccountDialog({ address, onCancel, onDeleted }: DeleteAccountDialogProps) {
  const t = useT();
  const [saved] = useState(() => identityStorage.find(address));
  const [passphrase, setPassphrase] = useState("");
  const [phrase, setPhrase] = useState("");
  const [owner, setOwner] = useState<IdentityRecord | null>(null);
  const unsynced = useOutboxEntries(address).length;

  /** Check both secrets on this device. Neither one is sent anywhere. */
  const check = async () => {
    if (saved?.injected) return setOwner(saved);
    if (saved?.vault) await unwrapSecrets(passphrase, saved.vault);
    const { privateKey } = await secretsFromPhrase(address, phrase);
    setOwner({ address, codename: "", injected: false, lastSeen: Date.now(), privateKey });
  };

  /** Sign a fresh challenge with the checked key and delete everything. */
  const remove = async (identity: IdentityRecord) => {
    try {
      const { message } = await api.auth.challenge(address);
      if (!isValidAuthChallenge(message, address)) {
        throw new ApiError(400, t("auth.unexpectedRequest"));
      }
      const signature = (await walletClient.sign(identity, message)) as string;
      await api.auth.deleteAccount({ address, message, signature });
    } catch (err) {
      if (err instanceof ApiError || identity.injected) throw err;
      throw new Error(t("privacy.deleteOffline"), { cause: err });
    }
    clearAccountLocalData(address);
    onDeleted();
  };

  if (owner)
    return (
      <ConfirmDialog
        key="final"
        title={t("privacy.deleteFinalTitle")}
        message={t("privacy.deleteFinal")}
        arm={false}
        safeCancel
        onCancel={onCancel}
        onConfirm={() => remove(owner)}
      >
        {unsynced ? (
          <p className="dm-lead">{t("privacy.deleteUnsent", { count: unsynced })}</p>
        ) : null}
      </ConfirmDialog>
    );

  return (
    <ConfirmDialog
      key="check"
      title={t("privacy.delete")}
      message={t(
        saved?.injected
          ? "privacy.deleteCheckWallet"
          : saved?.vault
            ? "privacy.deleteCheck"
            : "privacy.deleteCheckPhrase",
      )}
      pendingLabel={t("state.checking")}
      arm={false}
      safeCancel
      onCancel={onCancel}
      onConfirm={check}
    >
      {saved?.vault ? (
        <label className="fld-label">
          {t("auth.passphrase")}
          <PasswordInput
            autoComplete="current-password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
          />
        </label>
      ) : null}
      {saved?.injected ? null : (
        <label className="fld-label">
          {t("account.recoveryPhrase")}
          <textarea
            className="phrase-in"
            placeholder={t("auth.phrasePlaceholder")}
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
          />
        </label>
      )}
    </ConfirmDialog>
  );
}
