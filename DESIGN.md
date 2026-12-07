# DESIGN.md

> Black ink on white paper. Nothing on screen that the candidate doesn't need.

## 1. Visual Theme & Atmosphere

**Style**: Monochrome Precision (style seed "Minimal Pure", made strictly black and white, with a developer-tool feel)
**Keywords**: high contrast, white space, precise, quiet, serious, honest, engineered
**Tone**: calm, confident, exam-room focus. NOT playful, NOT neon, NOT gradient-heavy, NOT "AI glow"
**Feel**: A blank sheet of exam paper with one sharp black pen: everything reads instantly, nothing distracts.

**Interaction Tier**:
- Landing page: L2 (scroll reveal, headline mask reveal, statement marquee, spotlight cards). CSS + IntersectionObserver only.
- App pages (login, setup, dashboard, report): L1 (soft entrance, crisp hover and focus).
- Interview screen: L0/L1. No entrance animation, no background effects, nothing that moves except the speaking indicator and mic level. Performance first.

**Dependencies**: CSS only, plus one small IntersectionObserver hook. No GSAP, no Lenis, no WebGL.

## 2. Color Palette & Roles

```css
:root {
  /* Backgrounds */
  --bg: #ffffff;              /* page background */
  --surface: #ffffff;         /* cards, panels */
  --surface-alt: #f5f5f5;     /* alternate sections, inputs, code output */
  --surface-hover: #f0f0f0;   /* hover on light surfaces */
  --ink: #0a0a0a;             /* solid black blocks, primary buttons, dark tiles */
  --ink-hover: #262626;

  /* Borders */
  --border: #e5e5e5;          /* hairlines, card outlines */
  --border-strong: #0a0a0a;   /* emphasis outlines, focused inputs */
  --border-hover: #a3a3a3;

  /* Text */
  --text: #0a0a0a;            /* headings, key text (19.8:1 on white) */
  --text-secondary: #404040;  /* body copy (10.4:1) */
  --text-tertiary: #6b6b6b;   /* labels, meta (5.3:1, passes AA) */
  --text-inverse: #ffffff;    /* text on --ink */

  /* Accent: black is the accent */
  --accent: #0a0a0a;
  --accent-hover: #262626;

  /* RGB helpers */
  --bg-rgb: 255, 255, 255;
  --ink-rgb: 10, 10, 10;

  /* Semantic (used sparingly, only for meaning) */
  --success: #15803d;
  --error: #b91c1c;
  --warning: #a16207;
  --focus: #0a0a0a;
}
```

**Color Rules:**
- All colors come from these variables (exposed to Tailwind as `bg-bg`, `text-fg`, `border-line`, etc.). No raw hex in components.
- Black is the only accent. Semantic red, green and amber appear only for meaning (errors, End button, verdict, integrity flags), never as decoration.
- Large solid black blocks are allowed (hero CTA, footer band, verdict chip, Aria tile when speaking), but at most one per viewport section.
- Charts use black plus greys (#0a0a0a, #6b6b6b, #a3a3a3).

## 3. Typography Rules

**Font Stack:** Geist + Geist Mono (already loaded through `next/font/google`, same as `@import url('https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap')`)

```css
--font-sans: "Geist", Arial, "Segoe UI", system-ui, sans-serif;
--font-mono: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
```

| Role | Font | Size | Weight | Line Height | Letter Spacing |
|------|------|------|--------|-------------|----------------|
| Hero H1 | Geist | clamp(48px, 7vw, 88px) | 700 | 0.98 | -0.045em |
| Section H2 | Geist | clamp(32px, 4vw, 48px) | 600 | 1.05 | -0.035em |
| Page title (app) | Geist | 28px | 600 | 1.2 | -0.02em |
| H3 / card title | Geist | 18px | 600 | 1.3 | -0.01em |
| Body | Geist | 16px | 400 | 1.6 | 0 |
| Small / UI | Geist | 14px | 500 | 1.45 | 0 |
| Label | Geist Mono | 12px | 500 | 1.3 | 0.08em, uppercase |
| Mono / Code | Geist Mono | 14px | 400 | 1.6 | 0 |
| Interview question | Geist | clamp(20px, 2.2vw, 28px) | 500 | 1.35 | -0.01em |

**Typography Rules:**
- Hierarchy comes from size and tracking, not color. Headings are always `--text`.
- Numbers (timer, scores) use `font-variant-numeric: tabular-nums`.
- Labels and eyebrow text are Geist Mono uppercase.
- **NEVER use**: Inter, Roboto, serif display fonts, script fonts, or more than two families.

**Text Decoration:** (text-decoration-rules: minimal monochrome style)
- Hero H1: no gradient, no shadow. One-time mask reveal on load.
- H2: no gradient, no shadow.
- H3 and body: none.

## 4. Component Stylings

### Buttons
```css
.btn-primary {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 44px; padding: 0 20px; border-radius: 8px;
  background: var(--ink); color: var(--text-inverse);
  font: 500 14px/1 var(--font-sans); border: 1px solid var(--ink);
  transition: background .15s ease, transform .15s ease;
}
.btn-primary:hover { background: var(--ink-hover); }
.btn-primary:active { transform: translateY(1px); }
.btn-primary:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.btn-primary:disabled { opacity: .4; cursor: not-allowed; }

.btn-ghost {
  /* same box */ background: var(--surface); color: var(--text);
  border: 1px solid var(--border);
}
.btn-ghost:hover { border-color: var(--border-strong); background: var(--surface-hover); }
.btn-ghost:active { transform: translateY(1px); }
.btn-ghost:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.btn-ghost:disabled { opacity: .4; cursor: not-allowed; }

.btn-danger { /* same box */ background: var(--surface); color: var(--error); border: 1px solid var(--error); }
.btn-danger:hover { background: var(--error); color: var(--text-inverse); }
```

### Cards
```css
.card {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: 12px; padding: 24px;
  transition: border-color .15s ease;
}
.card-hover:hover { border-color: var(--border-strong); }
.card:focus-within { border-color: var(--border-strong); }
```

### Navigation
```css
.site-header {
  position: sticky; top: 0; z-index: 40; height: 64px;
  background: rgba(var(--bg-rgb), .9); backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--border);
}
.site-header a { color: var(--text-secondary); }
.site-header a:hover, .site-header a[aria-current] { color: var(--text); }
```

### Links
```css
.link { color: var(--text); text-decoration: underline; text-underline-offset: 3px; text-decoration-color: var(--border-hover); }
.link:hover { text-decoration-color: var(--text); }
.link:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; border-radius: 2px; }
```

### Tags / Badges
```css
.badge { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 10px;
  border: 1px solid var(--border); border-radius: 999px;
  font: 500 12px/1 var(--font-mono); text-transform: uppercase; letter-spacing: .06em; color: var(--text-secondary); }
.badge-solid { background: var(--ink); color: var(--text-inverse); border-color: var(--ink); }
```

### Inputs
```css
.input { width: 100%; min-height: 44px; padding: 10px 12px; border-radius: 8px;
  background: var(--surface); color: var(--text); border: 1px solid var(--border); font-size: 14px; }
.input::placeholder { color: var(--text-tertiary); }
.input:hover { border-color: var(--border-hover); }
.input:focus { outline: none; border-color: var(--border-strong); box-shadow: 0 0 0 3px rgba(var(--ink-rgb), .08); }
.input:disabled { background: var(--surface-alt); color: var(--text-tertiary); }
```

### Choice tiles (setup page: role, level, company type)
```css
.choice { border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; background: var(--surface); }
.choice:hover { border-color: var(--border-hover); }
.choice[aria-pressed="true"] { background: var(--ink); color: var(--text-inverse); border-color: var(--ink); }
```

### Video tiles (interview)
```css
.tile { border: 1px solid var(--border); border-radius: 16px; background: var(--surface-alt); }
.tile-speaking { border: 2px solid var(--ink); }
.tile-camera { background: var(--ink); }
```

## 5. Layout Principles

**Container:**
- Max width: 1200px, padding 24px (mobile 16px)
- Narrow variant (forms, login, setup): 640px

**Spacing Scale:** 4, 8, 12, 16, 24, 32, 48, 64, 96
- Section padding (landing): 96px desktop, 64px mobile
- Component gap: 16 to 24px
- Card internal padding: 24px

**Grid:**
```css
.grid-12 { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 24px; }
.bento { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 16px; }
.bento > .b-wide { grid-column: span 4; } .bento > .b-narrow { grid-column: span 2; } .bento > .b-half { grid-column: span 3; }
@media (max-width: 760px) { .bento > * { grid-column: span 6 !important; } }
```

## 6. Depth & Elevation

| Level | Treatment | Use |
|-------|-----------|-----|
| Flat | none, 1px `--border` | almost everything |
| Subtle | `0 1px 2px rgba(var(--ink-rgb), .06)` | dropdowns, sticky header |
| Elevated | `0 12px 32px -12px rgba(var(--ink-rgb), .18)` | modal dialogs only |
| Ink | solid `--ink` block | the single most important element in a section |

Depth comes from borders and black blocks, not from shadows.

## 7. Animation & Interaction

**Motion Philosophy** (Emil Kowalski's design-engineering rules): every animation needs a purpose, ease-out on enter, under 300ms for UI, only `transform`, `opacity` and `clip-path`. Things people do many times a day don't animate.
**Tier**: Landing L2, app pages L1, interview L0/L1.

### Easing and duration tokens
```css
:root {
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);      /* enter, press, hover */
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);  /* moving on screen */
  --dur-press: 160ms;   /* button press */
  --dur-ui: 200ms;      /* hover, small popovers, panels */
  --dur-enter: 400ms;   /* page and section entrances (marketing only) */
}
```

### Decision table (what animates)
| Element | How often seen | Motion |
|---|---|---|
| Button press | very often | `scale(0.97)` on `:active`, 160ms ease-out |
| Hover on links, cards, tiles | often | border or background color only, 200ms `ease`. No movement |
| Keyboard actions (Ctrl+Enter, typing box) | very often | none |
| Page entrance (landing, setup, report) | occasional | fade + 8px rise, 400ms ease-out, staggered 60ms |
| Code editor panel opening | a few times per interview | `opacity` + `translateX(16px)`, 240ms ease-out, via `@starting-style` |
| Landing hero headline | once | `clip-path` line mask reveal, 700ms ease-out |
| Landing sections | once per scroll | reveal on 15% visibility, then unobserve |
| Landing statement band | constant | linear marquee, pauses on hover, off with reduced motion |
| Aria speaking indicator | constant while speaking | 3 bars scaling with `transform: scaleY`, CSS only |
| Mic level meter | constant while listening | `transform: scaleX` on one bar, written straight to the DOM, not React state |
| Interview tiles, captions, timer | constant | none. The timer uses `tabular-nums` so digits don't jitter |

### Entrance Animation
```css
.enter { animation: enter var(--dur-enter) var(--ease-out) both; }
@keyframes enter { from { opacity: 0; transform: translateY(8px); } }
.mask-line { display: block; animation: mask 700ms var(--ease-out) both; }
@keyframes mask { from { clip-path: inset(0 0 100% 0); transform: translateY(24%); } }
.panel-in { transition: opacity 240ms var(--ease-out), transform 240ms var(--ease-out);
  @starting-style { opacity: 0; transform: translateX(16px); } }
```

### Scroll Behavior (landing only)
```js
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
}), { threshold: 0.15, rootMargin: "0px 0px -60px 0px" });
document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
```
```css
[data-reveal] { opacity: 0; transform: translateY(12px);
  transition: opacity var(--dur-enter) var(--ease-out), transform var(--dur-enter) var(--ease-out); }
[data-reveal].is-in { opacity: 1; transform: none; }
```

### Hover & Focus States
```css
.btn, .choice, .tile-btn { transition: transform var(--dur-press) var(--ease-out), background-color var(--dur-ui) ease, border-color var(--dur-ui) ease, color var(--dur-ui) ease; }
.btn:active, .choice:active { transform: scale(0.97); }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
```
- Never `transition: all`. List the exact properties.
- Never start from `scale(0)`; the smallest start is `scale(0.95)` with `opacity: 0`.
- Never `ease-in` on UI.

### Layout stability (fix-layout-shift rules)
- Fonts come from `next/font` (self-hosted, `display: swap` with size-adjusted fallback), so text doesn't jump when the font loads.
- Fixed boxes for things that load late: video tiles use `aspect-ratio`, the editor has a fixed min height, score rings have fixed sizes.
- Text that changes (timer, scores, "Sending…") uses `tabular-nums`, and buttons whose labels change keep a `min-width`.
- The caption area under the video tiles keeps a fixed min height so the tiles never jump when Aria's text changes.

### Reduced Motion
```css
@media (prefers-reduced-motion: reduce) {
  .enter, .mask-line { animation: none; }
  [data-reveal] { opacity: 1; transform: none; transition: opacity var(--dur-ui) ease; }
  .marquee-track { animation: none; }
  .btn:active, .choice:active { transform: none; }
}
```
Reduced motion keeps opacity and color changes, and removes movement.

## 8. Do's and Don'ts

### Do
- Keep every screen black text on white, with one clear primary action in solid black.
- Use hairline borders and white space to separate things instead of boxes inside boxes.
- Use Geist Mono uppercase labels for meta info (timer, round, score labels).
- Keep the interview screen still: only the speaking indicator and the mic level move.
- Show scores as big tabular numbers with a thin black ring or bar.

### Don't
- ❌ No gradients, glows, glassmorphism or coloured backgrounds anywhere.
- ❌ No indigo, purple, pink or teal. Colour only means something (error, success, warning).
- ❌ No emoji as icons. Inline stroke SVGs only.
- ❌ No `filter: blur()` on moving elements and no animated backgrounds on the interview screen.
- ❌ No light-grey text below 4.5:1 contrast (nothing lighter than `--text-tertiary` for text).
- ❌ No rounded corners above 16px, and no pill-shaped primary buttons.
- ❌ No shadows on cards. Borders only.
- ❌ No more than one solid black block per section.
- ❌ No status or debug text during the interview ("Listening…", "Sending in 3s").
- ❌ No `transition: all`, no `ease-in`, no UI animation over 300ms (entrances on the landing page are the only exception).
- ❌ No animation on anything triggered from the keyboard.

## 9. Responsive Behavior

**Breakpoints:**
| Name | Width | Key Changes |
|------|-------|-------------|
| Desktop | > 1024px | 12-column grid, side-by-side video tiles, code editor split view |
| Tablet | 760–1024px | bento becomes 2 columns, video tiles stay side by side |
| Mobile | < 760px | single column, nav links collapse into a menu button, video tiles stack, code editor full width below the call |

**Touch Targets:** minimum 44×44px
**Collapsing Strategy:** nav collapses to a menu; grids collapse to one column; tables scroll horizontally inside a bordered box.

```css
@media (max-width: 760px) {
  .container { padding-inline: 16px; }
  .hero-title { font-size: clamp(40px, 11vw, 56px); }
  .section { padding-block: 64px; }
}
```
