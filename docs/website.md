# Website

The public site is plain HTML and CSS in `website/`. A push to `develop` that changes it publishes to GitHub Pages.

## Build and preview

```bash
bun scripts/build-website.ts
```

```bash
bunx serve website
```

The build makes the scripts, fonts, legal pages and Chinese pages. Do not edit what it makes: `generated/`, `zh-hans/`, `terms.html` and `privacy.html`.

## Text

- English pages are the source. Chinese text is in `website/zh-hans.ts`.
- Every visible string needs a `data-i18n` key. For an attribute, use `data-i18n-alt`, `data-i18n-aria-label` and so on. The build stops if one is missing.
- Links, anchors and prices are not checked. Compare both languages by hand.
- The menu is repeated in `index`, `offers`, `services` and `legal.html`. Change all four.

**Legal pages** come from `src/lib/i18n/legal-text.ts`, which the app also uses. If the meaning changes, raise `TERMS_VERSION` in `src/lib/legal.ts`. Everyone is then asked to accept again.

**App text** is in `src/lib/i18n/messages/` as `"key": [English, 简体中文]`. Use `useT()` in components, `t()` elsewhere and `rich()` for inline markup. `{n#one|other}` picks an English plural.

**Chinese fonts** hold only the characters we use. After adding new ones, run `bun scripts/subset-fonts.ts <folder>`. The script lists the source fonts it needs.

## Pictures

- `previews/`: app captures with sample data, one per language and theme.
- `art/`: original ink-wash drawings. The boat and birds are separate SVG files, so they can move.

## Motion

Uses anime.js. Timing is in `src/lib/motion.ts`.

| Part           | What happens                                                        | Where                  |
| -------------- | ------------------------------------------------------------------- | ---------------------- |
| Ink scenes     | Mist drifts, the boat rows, birds pass, hills lag behind the scroll | `website/scene.ts`     |
| Screenshots    | Rise and settle as you scroll                                       | `website/scene.ts`     |
| Headings       | Appear word by word, once. Chinese headings fade up as one line     | `data-animate="words"` |
| Text and lists | Fade up one after another, once                                     | `data-animate`         |
| Menu           | Links rise one by one, the boat glides in and stops                 | `website/motion.ts`    |

Add `data-animate` to reveal something. Values: `fade-up`, `fade-in`, `fade-down`, `fade-left`, `fade-right`, `scale-in`, `words`. Tune it with `data-animate-duration`, `-delay` or `-stagger`, in milliseconds. `data-animate-on="load"` plays at page load.

Rules:

- Move and fade only. Animate a block or its children, not both.
- Everything must show without JavaScript.
- With reduced motion on, nothing moves.
- Endless motion needs the **Pause motion** button. Motion that ends within 5 seconds does not.

The app uses the same helpers with shorter times. Use `useEnter`, `useFadeIn` or `useStagger` in components, and `useModalMotion` for dialogs. Put `data-animate-skip` on lists that change while filtering.

## Music and scrolling

- `music.ts` plays `audio.mp3` at 35% from the first click or key press, because browsers block sound before that. Volume, pause and position are remembered.
- Lenis smooths the mouse wheel. It is off with reduced motion.
