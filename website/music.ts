// Background music: starts on the first click or key press, because browsers block sound before one.
import { Howl, Howler } from "howler";

const VOLUME_KEY = "hushkeibo-site:volume";
const PAUSED_KEY = "hushkeibo-site:music-paused";
const POSITION_KEY = "hushkeibo-site:music-position";
const DEFAULT_VOLUME = 35;

/** Read a saved value; storage may be unavailable in private modes. */
function read(storage: "localStorage" | "sessionStorage", key: string): string | null {
  try {
    return window[storage].getItem(key);
  } catch {
    return null;
  }
}

/** Save a value, ignoring browsers that refuse storage. */
function write(storage: "localStorage" | "sessionStorage", key: string, value: string) {
  try {
    window[storage].setItem(key, value);
  } catch {
    /* ignore */
  }
}

/** The saved volume from 0 to 100, or the default when nothing valid is saved. */
function savedVolume(): number {
  const saved = read("localStorage", VOLUME_KEY);
  const value = Number(saved);

  return saved !== null && value >= 0 && value <= 100 ? value : DEFAULT_VOLUME;
}

/** Whether the visitor paused the music, on this page or an earlier one. */
const isPaused = () => read("localStorage", PAUSED_KEY) === "1";

/** Connect the player markup to the track. */
function bindMusic(player: HTMLElement, button: HTMLButtonElement, slider: HTMLInputElement) {
  let howl: Howl | undefined;
  let playing = false;
  /* Loading, or waiting for the browser to allow sound. A second play() here would double the track. */
  let pending = false;

  /** Show whether sound is really playing, and label the button with what it will do. */
  function show(next: boolean) {
    playing = next;
    pending = false;
    player.toggleAttribute("data-playing", next);
    button.ariaLabel = (next ? button.dataset.pause : button.dataset.play) ?? "";
  }

  /** Forget a track that failed, so the button can try again. */
  function fail() {
    howl?.unload();
    howl = undefined;
    show(false);
  }

  /** Play from the saved position, loading the track the first time. */
  function start() {
    disarm();
    if (playing || pending) return;
    pending = true;

    if (!howl) {
      howl = new Howl({
        /* The script lives in generated/, one level below the track, for both languages. */
        src: new URL("../audio.mp3", import.meta.url).href,
        loop: true,
        volume: slider.valueAsNumber / 100,
        onplay: () => show(true),
        onpause: () => show(false),
        onloaderror: fail,
        onplayerror: fail,
      });
      /* Safari only unlocks sound when this runs inside the click itself, not after loading. */
      void Howler.ctx?.resume();
      const position = Number(read("sessionStorage", POSITION_KEY));
      if (position > 0) howl.seek(position);
    }

    howl.play();
  }

  /** Start on the first real interaction. The button handles its own clicks. */
  function firstInteraction(event: Event) {
    if (event.target instanceof Node && button.contains(event.target)) return;
    /* Keys such as Escape do not unlock sound, so keep waiting. */
    if (navigator.userActivation?.isActive === false) return;
    start();
  }

  /** Stop waiting for a first interaction. */
  function disarm() {
    document.removeEventListener("click", firstInteraction, true);
    document.removeEventListener("keydown", firstInteraction, true);
  }

  /** Apply the saved volume to the slider and the track. */
  function syncVolume() {
    slider.valueAsNumber = savedVolume();
    howl?.volume(slider.valueAsNumber / 100);
  }

  button.addEventListener("click", () => {
    write("localStorage", PAUSED_KEY, playing ? "1" : "0");
    if (playing) howl?.pause();
    else start();
  });
  slider.addEventListener("input", () => {
    write("localStorage", VOLUME_KEY, slider.value);
    howl?.volume(slider.valueAsNumber / 100);
  });

  /* Each page is a separate document, so hand the position to the next one. */
  window.addEventListener("pagehide", () => {
    if (!howl) return;
    if (howl.state() === "loaded") write("sessionStorage", POSITION_KEY, String(howl.seek()));
    else if (read("sessionStorage", POSITION_KEY) === null)
      write("sessionStorage", POSITION_KEY, "0");
    if (playing) howl.pause();
  });
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    /* Back from the browser's page cache: follow what happened on the pages in between. */
    playing = false;
    syncVolume();
    if (!howl || pending) return;
    howl.seek(Number(read("sessionStorage", POSITION_KEY)));
    if (!isPaused()) start();
  });

  syncVolume();
  show(false);
  player.hidden = false;
  if (isPaused()) return;

  document.addEventListener("click", firstInteraction, true);
  document.addEventListener("keydown", firstInteraction, true);
  /* Already playing on the previous page: carry on, or on the next click if the browser objects. */
  if (read("sessionStorage", POSITION_KEY) !== null) start();
}

const player = document.querySelector<HTMLElement>(".music");
const button = player?.querySelector("button");
const slider = player?.querySelector("input");
if (player && button && slider) bindMusic(player, button, slider);
