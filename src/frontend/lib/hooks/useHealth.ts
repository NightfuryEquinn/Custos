import { api } from "@/frontend/lib/api";
import {
  decodeHealthRecord,
  decodeNudge,
  encodeHealthRecord,
  type NudgeCheckInWire,
  type NudgeWire,
} from "@/frontend/lib/crypto/codec";
import { ledgerKeyStore } from "@/frontend/lib/crypto/key-store";
import { putCipherCache } from "@/frontend/lib/pwa/cipher-cache";
import { drainOutbox } from "@/frontend/lib/sync/engine";
import { sealLabel } from "@/frontend/lib/sync/labels";
import { discardOutbox, enqueueOutbox, listOutbox } from "@/frontend/lib/sync/outbox";
import { healthOverlay } from "@/frontend/lib/sync/overlay";
import { usePendingOverlay } from "@/frontend/lib/sync/useOutbox";
import { doneTimes, reminderColumn, type HealthRecord } from "@/lib/health";
import { HEALTH_NOTICE_VERSION } from "@/lib/legal";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

export type HealthState = ReturnType<typeof useHealth>;

/* The account menu may hold the address in checksum case, the pages in lower case. */
const keys = {
  data: (address: string) => ["health", address.toLowerCase()] as const,
  consent: (address: string) => ["health-consent", address.toLowerCase()] as const,
};

/** The health half of the account's consent record: the notice version agreed to, or null. */
const loadConsent = async (fresh = false) =>
  (await api.consent.get({ fresh })).consent.healthVersion ?? null;

/**
 * Turn health data off: the server forgets consent and deletes every record, then this device
 * drops its queued writes, its offline copy and what is on screen. Needs a connection.
 */
export async function withdrawHealth(address: string, client: QueryClient): Promise<void> {
  await api.consent.withdrawHealth();
  for (const entry of await listOutbox(address)) {
    if (entry.entity === "health" || entry.entity === "healthDone") await discardOutbox(entry.opId);
  }
  await client.cancelQueries({ queryKey: keys.data(address) });
  await putCipherCache(address, "/health-records", { records: [] });
  client.setQueryData(keys.data(address), []);
  client.setQueryData(keys.consent(address), null);
  /* Refresh the offline copy of the consent record; the screen already shows the new state. */
  await loadConsent(true).catch(() => {});
  await deleteWaterNudge(address, client);
}

/** The nudge linked to Water holds how much was drunk each day, so it goes with the health data. */
async function deleteWaterNudge(address: string, client: QueryClient) {
  const key = ledgerKeyStore.require(address);
  const queue = await listOutbox(address);
  const queued = queue.flatMap((e) =>
    e.entity === "nudge" && e.op === "create" ? { ...(e.request.body as NudgeWire) } : [],
  );
  const { nudges } = await api.nudges.list({ fresh: true });
  for (const wire of [...nudges, ...queued]) {
    if (!(await decodeNudge(wire, key)).water) continue;
    for (const entry of queue) {
      const { nudgeId } = (entry.request.body ?? {}) as Partial<NudgeCheckInWire>;
      if (entry.targetId === wire.id || (entry.entity === "nudgeCheckIn" && nudgeId === wire.id))
        await discardOutbox(entry.opId);
    }
    if (nudges.includes(wire)) await api.nudges.remove(wire.id);
  }
  await api.nudges.list({ fresh: true });
  await client.invalidateQueries({ queryKey: ["nudges"] });
}

/**
 * Foods, meals, weights, sessions, templates and the body profile: encrypted reads and
 * offline-queued writes. `today` is the account's own calendar day.
 */
export function useHealth(address: string, cryptoReady: boolean, today: string | null) {
  const queryClient = useQueryClient();

  const load = async (fresh = false): Promise<HealthRecord[]> => {
    const { records } = await api.health.list({ fresh });
    const key = ledgerKeyStore.require(address);

    return Promise.all(records.map((wire) => decodeHealthRecord(wire, key)));
  };

  const consentQuery = useQuery({
    queryKey: keys.consent(address),
    queryFn: () => loadConsent(),
    enabled: cryptoReady,
  });
  const query = useQuery({
    queryKey: keys.data(address),
    queryFn: () => load(),
    enabled: cryptoReady,
  });
  const records = usePendingOverlay(
    address,
    query.data,
    ledgerKeyStore.get(address),
    healthOverlay,
  );

  /* What the next write compares against, moved on by each write so two quick ones add up. */
  const latest = useRef(records);
  useEffect(() => {
    latest.current = records;
  }, [records]);

  /**
   * Queue records to save and ids to delete. Whenever that changes which of today's reminders
   * are already covered, the server is told, so it stays quiet for a meal that is logged.
   */
  const changeMutation = useMutation({
    mutationFn: async ({
      save = [],
      remove = [],
    }: {
      save?: HealthRecord[];
      remove?: string[];
    }) => {
      const key = ledgerKeyStore.require(address);
      const before = latest.current;
      const gone = new Set([...remove, ...save.map((r) => r.id)]);
      const after = [...before.filter((r) => !gone.has(r.id)), ...save];
      latest.current = after;

      for (const record of save) {
        const body = await encodeHealthRecord(record, key);
        const reminderDone =
          body.reminder && today ? { day: today, times: doneTimes(record, after, today) } : null;
        await enqueueOutbox({
          address,
          entity: "health",
          op: "update",
          targetId: record.id,
          request: {
            method: "PUT",
            path: `/health-records/${record.id}`,
            body: { ...body, reminderDone },
          },
          dependsOn: [],
          label: "Health record",
          labelEnc: await sealLabel(address, "name" in record.data ? record.data.name : null),
        });
      }
      for (const id of remove) {
        await enqueueOutbox({
          address,
          entity: "health",
          op: "delete",
          targetId: id,
          request: { method: "DELETE", path: `/health-records/${id}` },
          dependsOn: [],
          label: "Delete health record",
        });
      }

      for (const template of today ? after : []) {
        if (gone.has(template.id) || !reminderColumn(template.data)) continue;
        const times = doneTimes(template, after, today!);
        if (times.join() === doneTimes(template, before, today!).join()) continue;
        await enqueueOutbox({
          address,
          entity: "healthDone",
          op: "update",
          targetId: template.id,
          request: {
            method: "PUT",
            path: `/health-records/${template.id}/reminder-done`,
            body: { day: today, times },
          },
          dependsOn: [],
          label: "Meal or workout reminder",
        });
      }
      void drainOutbox(address);

      return { save, gone };
    },
    onSuccess: ({ save, gone }) =>
      queryClient.setQueryData<HealthRecord[]>(
        keys.data(address),
        (prev) => prev && [...prev.filter((r) => !gone.has(r.id)), ...save],
      ),
  });

  /** Write records from a backup straight to the server; thousands of queued writes would crawl. */
  const restore = async (rows: HealthRecord[]) => {
    const key = ledgerKeyStore.require(address);
    await api.health.putAll(
      await Promise.all(
        rows.map(async (row) => ({ id: row.id, ...(await encodeHealthRecord(row, key)) })),
      ),
    );
    await queryClient.fetchQuery({
      queryKey: keys.data(address),
      queryFn: () => load(true),
      staleTime: 0,
    });
  };

  /** Agree to the current notice. Needs a connection: nothing may be stored before it lands. */
  const agreeMutation = useMutation({
    mutationFn: async () => {
      await api.consent.agreeHealth();
      await loadConsent(true).catch(() => {});
    },
    onSuccess: () => queryClient.setQueryData(keys.consent(address), HEALTH_NOTICE_VERSION),
  });

  return {
    query,
    consentQuery,
    /** Agreed to this version of the notice. An older one means asking again. */
    allowed: consentQuery.data === HEALTH_NOTICE_VERSION,
    /** Some version was agreed to, so records exist and may still be written. */
    consented: !!consentQuery.data,
    ready: query.data !== undefined && consentQuery.data !== undefined && today !== null,
    loading: cryptoReady && (query.isLoading || consentQuery.isLoading),
    records,
    /** Records including a write that has started but is not on screen yet. */
    current: () => latest.current,
    today,
    refreshTask: {
      queryKey: keys.data(address),
      queryFn: async () => {
        queryClient.setQueryData(keys.consent(address), await loadConsent(true));

        return load(true);
      },
    },
    change: changeMutation.mutateAsync,
    restore,
    agree: agreeMutation.mutateAsync,
    isSaving: changeMutation.isPending,
  };
}
