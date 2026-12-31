// The living ink-wash scenes: drifting mist, a boat, birds, and art that lags behind the scroll.
import { animate, onScroll, waapi } from "animejs";
import { REDUCED_MOTION } from "../src/lib/motion";

const PAUSED_KEY = "hushkeibo-site:motion-paused";

type Loop = ReturnType<typeof waapi.animate>;

const reduced = window.matchMedia(REDUCED_MOTION);
/* The hero swaps to the tall drawing on phones, which moves where the boat rests. */
const phone = window.matchMedia("(max-width: 639px)");

/** Sail across the scene forever, right to left, starting from where the drawing rests. */
function cross(element: HTMLElement, speed: number, gap = 0): Loop {
  const { offsetLeft, offsetWidth, offsetParent } = element;
  /* Percentages of its own width, so resizing the window keeps the crossing in place. */
  const from = ((offsetParent as HTMLElement).offsetWidth - offsetLeft) / offsetWidth + gap;
  const to = -offsetLeft / offsetWidth - 1 - gap;
  const duration = ((from - to) * offsetWidth * 1000) / speed;
  const loop = waapi.animate(element, {
    transform: [`translateX(${from * 100}%)`, `translateX(${to * 100}%)`],
    duration,
    ease: "linear",
    loop: true,
  });
  loop.currentTime = (from / (from - to)) * duration;

  return loop;
}

/** Drift or rock back and forth forever. */
const sway = (element: HTMLElement, transform: [string, string], duration: number): Loop =>
  waapi.animate(element, { transform, duration, ease: "inOutSine", loop: true, alternate: true });

/** Start every endless movement in one scene. */
function live(scene: HTMLElement): Loop[] {
  const [near, far] = scene.querySelectorAll<HTMLElement>(".mist");
  const boat = scene.querySelector<HTMLElement>(".boat");
  const birds = scene.querySelector<HTMLElement>(".birds");

  return [
    ...(near ? [sway(near, ["translateX(-18%)", "translateX(38%)"], 40_000)] : []),
    ...(far ? [sway(far, ["translateX(24%)", "translateX(-36%)"], 60_000)] : []),
    ...(boat
      ? [
          cross(boat, 11),
          sway(boat.querySelector("span")!, ["rotate(-1.4deg)", "rotate(1.6deg)"], 3200),
        ]
      : []),
    /* The gap keeps the birds away for a while between passes. */
    ...(birds ? [cross(birds, 26, 6)] : []),
  ];
}

/** Move elements in step with the scroll. */
function followScroll() {
  const shift = (
    element: Element,
    target: Element,
    values: Parameters<typeof animate>[1],
    enter: string,
    leave: string,
  ) =>
    animate(element, {
      ...values,
      ease: "linear",
      autoplay: onScroll({ target, enter, leave, sync: true }),
    });
  const moves = [];

  /* Thresholds read "viewport edge, element edge". */
  for (const ink of document.querySelectorAll(".hero .ink"))
    moves.push(
      shift(ink, ink.closest(".hero")!, { translateY: ["0%", "16%"] }, "start start", "start end"),
    );
  for (const ink of document.querySelectorAll(".philosophy .ink"))
    moves.push(
      shift(ink, ink.parentElement!, { translateY: ["-5%", "5%"] }, "end start", "start end"),
    );
  for (const ink of document.querySelectorAll(".closing .ink"))
    moves.push(
      shift(ink, ink.parentElement!, { translateY: ["-14%", "0%"] }, "end start", "end end"),
    );
  for (const shot of document.querySelectorAll(".shot")) {
    const travel = shot.matches(".shot--phone") ? 120 : 56;
    moves.push(
      shift(
        shot,
        shot.parentElement!,
        { translateY: [travel, 0], scale: [0.95, 1] },
        "end start",
        "center start",
      ),
    );
  }

  return moves;
}

/** Whether the visitor paused the scenes; storage may be unavailable in private modes. */
function readPaused() {
  try {
    return localStorage.getItem(PAUSED_KEY) === "1";
  } catch {
    return false;
  }
}

/** Run the page's scenes while they are on screen, not paused, and motion is welcome. */
export function bindScenes(toggle: HTMLButtonElement | null) {
  const scenes = document.querySelectorAll<HTMLElement>("main .ink:has(.boat)");
  const loops = new Map<Element, Loop[]>();
  const visible = new Set<Element>();
  let moves: ReturnType<typeof followScroll> = [];
  let paused = readPaused();

  function sync() {
    for (const [scene, running] of loops)
      for (const loop of running) {
        if (!paused && visible.has(scene)) loop.play();
        else loop.pause();
      }
    if (toggle) toggle.textContent = (paused ? toggle.dataset.play : toggle.dataset.pause) ?? "";
  }

  function build() {
    for (const loop of [...loops.values()].flat()) loop.revert();
    for (const move of moves) move.revert();
    loops.clear();
    moves = [];
    if (toggle) toggle.hidden = reduced.matches;
    if (reduced.matches) return;
    for (const scene of scenes) loops.set(scene, live(scene));
    moves = followScroll();
    sync();
  }

  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries)
      if (isIntersecting) visible.add(target);
      else visible.delete(target);
    sync();
  });
  for (const scene of scenes) observer.observe(scene);

  toggle?.addEventListener("click", () => {
    paused = !paused;
    try {
      localStorage.setItem(PAUSED_KEY, paused ? "1" : "0");
    } catch {
      /* ignore */
    }
    sync();
  });
  reduced.addEventListener("change", build);
  phone.addEventListener("change", build);
  build();
}

/** Let the menu's boat glide in and settle. It ends by itself, so it needs no pause button. */
export function playMenuScene(menu: HTMLElement) {
  if (reduced.matches) return;
  const glide = (selector: string, from: string) => {
    for (const element of menu.querySelectorAll<HTMLElement>(selector))
      waapi.animate(element, {
        transform: [`translateX(${from})`, "translateX(0)"],
        duration: 4500,
        ease: "outCubic",
      });
  };
  glide(".boat", "320%");
  glide(".birds", "180%");
  glide(".mist", "-24%");
}
