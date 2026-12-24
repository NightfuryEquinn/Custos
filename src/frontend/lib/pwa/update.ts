/** How long to wait for a waiting worker to become the page controller. */
const UPDATE_TAKEOVER_MS = 4000;

/** True while an update click is waiting to see if that worker takes control. */
let updateRequested = false;

/** Reload after this waiting worker becomes the controller; otherwise drop the listener. */
export function activateWaitingWorker(worker: ServiceWorker) {
  if (updateRequested) return;

  updateRequested = true;
  let settled = false;
  let timer = 0;

  /** Clear the takeover listeners, and reload only when this worker won. */
  const finish = (reload: boolean) => {
    if (settled) return;

    settled = true;
    updateRequested = false;
    window.clearTimeout(timer);
    navigator.serviceWorker.removeEventListener("controllerchange", onController);
    worker.removeEventListener("statechange", onState);
    if (reload) window.location.reload();
  };

  /** Reload once the page is controlled by the worker we asked to activate. */
  const onController = () => {
    if (navigator.serviceWorker.controller === worker) finish(true);
  };

  /** Reload when this worker activates; drop the listener if it is discarded. */
  const onState = () => {
    if (worker.state === "activated") finish(true);
    if (worker.state === "redundant") finish(false);
  };

  timer = window.setTimeout(() => {
    if (navigator.serviceWorker.controller !== worker) finish(false);
  }, UPDATE_TAKEOVER_MS);

  navigator.serviceWorker.addEventListener("controllerchange", onController);
  worker.addEventListener("statechange", onState);

  try {
    worker.postMessage({ type: "ACTIVATE_UPDATE" });
  } catch {
    finish(false);
  }
}

/** Longest wait for a newer release to finish downloading. */
const UPDATE_INSTALL_MS = 20_000;

/** Resolve once this worker has finished installing, or been discarded, or time is up. */
function installed(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(done, UPDATE_INSTALL_MS);

    /** Stop listening and let the caller look at the registration again. */
    function done() {
      window.clearTimeout(timer);
      worker.removeEventListener("statechange", onState);
      resolve();
    }

    /** Any state past "installing" settles the wait. */
    function onState() {
      if (worker.state !== "installing") done();
    }

    worker.addEventListener("statechange", onState);
    onState();
  });
}

/**
 * Move an out-of-date app to the current release. A plain reload is not enough: the
 * installed worker answers it with the old cached shell until the new one takes over.
 */
export async function updateApp(): Promise<void> {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (!registration) {
    window.location.reload();
    return;
  }

  await registration.update();
  if (registration.installing) await installed(registration.installing);
  if (registration.waiting) activateWaitingWorker(registration.waiting);
  else window.location.reload();
}
