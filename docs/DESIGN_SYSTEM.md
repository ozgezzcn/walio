# Design System — Aurora & Midnight

Direction: **Premium Fintech + Soft Minimalism + Motion Design**. One layout and component set;
themes differ only by tokens. Implementation lives in `src/ui/` and `src/theme/`. Components never use
raw hex, spacing or radius values — tokens only.

## 1. Rationale
- Finance needs **trust + clarity**: near-neutral surfaces, one accent, semantic colors reserved
  for status (never decoration).
- Violet (Aurora) reads modern and calm without the "bank blue" cliché; electric blue + cyan on
  navy (Midnight) gives depth and lets glow highlight *only* interactive/active data.
- Soft minimalism = fewer, larger groups instead of a card grid. The dashboard has one hero and
  at most three secondary groups above the fold.

## 2. Color tokens
All text pairs verified against WCAG 2.2 AA (4.5:1 text, 3:1 UI) — see contrast table §2.4.

### 2.1 Aurora (light)
| Token | Hex | Use |
|---|---|---|
| `bg` | `#F7F5FC` | App background (soft white, lavender tint) |
| `surface` | `#FFFFFF` | Grouped content |
| `surfaceMuted` | `#F0ECFA` | Inputs, chips idle, track of progress |
| `border` | `#E6E1F3` | Hairline dividers (decorative, not a UI boundary) |
| `borderStrong` | `#8E88AC` | Input outlines, focus-independent boundaries (3.35:1) |
| `text` | `#17132B` | Primary text, amounts |
| `textSecondary` | `#565170` | Labels |
| `textTertiary` | `#6E6989` | Meta text (dates, hints) |
| `accent` | `#6A45F5` | Primary actions, active tab, ring |
| `accentSoft` | `#ECE6FF` | Selected chip background |
| `onAccent` | `#FFFFFF` | Text on accent |
| `success` | `#0B7A53` | Healthy state |
| `warning` | `#A15400` | 80–100% used |
| `danger` | `#D0314C` | Over budget, destructive |
| `gradientHero` | `#7B5CFF → #B794FF` | **Only** the hero ring stroke and primary FAB |

### 2.2 Midnight (dark)
| Token | Hex | Use |
|---|---|---|
| `bg` | `#070B1A` | Deep navy background |
| `surface` | `#0F1733` | Midnight blue group surface |
| `surfaceRaised` | `#18224A` | Sheets, pressed states, popovers |
| `surfaceMuted` | `#141D3D` | Inputs, progress track |
| `border` | `#202B57` | Hairlines |
| `borderStrong` | `#5A6894` | Input outlines |
| `text` | `#EAF0FF` | Primary |
| `textSecondary` | `#A6B3D6` | Labels |
| `textTertiary` | `#8592B8` | Meta |
| `accent` | `#4C8DFF` | Electric blue primary |
| `accentAlt` | `#22D3EE` | Cyan: chart highlight, scrub cursor |
| `onAccent` | `#06102A` | Text on accent |
| `success` | `#34D399` | |
| `warning` | `#FBBF24` | |
| `danger` | `#FF6B81` | |
| `glow` | `accent @ 35% → 0%` | Ring/active chart point only; max one glow per screen |

### 2.3 Category palette
10 hues, each with `fg` (icon) and `bg` (icon container) per theme, defined in
`src/theme/tokens/colors.ts` (`categoryColors`). Default categories: Market, Food & Drink, Transport, Bills,
Rent/Home, Health, Shopping, Entertainment (+ Education, Other available). Category color is
never the only carrier of meaning (icon + name always shown).

### 2.4 Contrast checks (computed, WCAG relative luminance)
| Pair | Ratio |
|---|---|
| Aurora text/bg | 16.68 |
| Aurora textSecondary/surface | 7.48 |
| Aurora textTertiary/surface | 5.19 |
| Aurora accent/surface, onAccent/accent | 5.55 |
| Aurora success/surface | 5.35 |
| Aurora danger/surface | 4.97 |
| Aurora borderStrong/surface | 3.35 |
| Midnight text/bg | 17.17 |
| Midnight textSecondary/surface | 8.43 |
| Midnight textTertiary/surface | 5.71 |
| Midnight accent/surface | 5.51 |
| Midnight onAccent/accent | 5.88 |
| Midnight danger/surface | 6.44 |
| Aurora warning/surface · /bg | 5.55 · 5.13 |
| Midnight warning/surface · /surfaceRaised | 10.57 · 9.21 |
| Midnight borderStrong/surface | 3.23 |
`src/theme/themes.test.ts` checks these pairs automatically.

## 3. Typography
- Family: **Inter** 400/500/600/700 (SIL Open Font License), via expo-font; on the web as WOFF2 subsets in `public/fonts` (D-064). Fallback: system.
- All amounts: `fontVariant: ['tabular-nums']` so digits don't jitter while counting.
- Currency symbol and minor digits are rendered smaller/lighter than major digits in the hero.

| Token | Size/Line | Weight | Use |
|---|---|---|---|
| `display` | 40/44 | 700 | Hero remaining amount |
| `title` | 22/28 | 600 | Screen titles (no oversized headers) |
| `headline` | 17/22 | 600 | Group titles |
| `body` | 15/20 | 400 | Body |
| `label` | 13/18 | 500 | Labels, chips |
| `caption` | 12/16 | 400 | Meta |
| `amountL` | 28/32 | 600 tabular | Sheet amount |
| `amountM` | 17/22 | 600 tabular | Row amounts |

Support Dynamic Type / font scale up to 1.3x without truncating amounts (hero may shrink via
`adjustsFontSizeToFit` with min scale 0.7).

## 4. Spacing, radius, elevation
- Spacing (4-pt grid): `xs 4 · sm 8 · md 12 · lg 16 · xl 24 · 2xl 32 · 3xl 40`.
  Screen horizontal padding `lg` (16). Group gap `xl` (24).
- Radius (one scale only): `sm 10` (chips, inputs) · `md 16` (groups, rows) · `lg 24` (sheets,
  hero) · `full` (FAB, pills).
- Elevation: Aurora `e1` (y2 blur8 violet 6%) and `e2` (y8 blur24 violet 10%); Midnight uses
  surface steps (`surface` → `surfaceRaised`) instead of shadows, plus optional glow.
  No ad-hoc shadows.

## 5. Iconography
`lucide-react-native`, stroke 1.75, sizes 20 (inline) / 24 (tabs, category). No emoji anywhere.
Category icons from a curated list of ~24 Lucide icons.

## 6. Core components
`Screen`, `Text`, `AmountText`, `AnimatedAmount`, `Button` (primary/secondary/ghost/destructive),
`IconButton`, `Pressable` with spring feedback, `Chip`, `CategoryIcon`, `ProgressBar`,
`BudgetRing`, `ListRow`, `SectionHeader`, `Sheet`, `Snackbar`, `Keypad`, `SegmentedControl`,
`Switch`, `EmptyState`, `TabBar` (custom animated), `Donut`, `BarChart`.

## 7. Layout patterns
- Dashboard: header (month + settings) → hero ring with remaining/today → category progress
  (top 4 + "See all") → recent expenses → FAB clearance space.
- Lists use rows, not cards per item. Groups use a single surface with dividers.
- Primary actions live in the bottom 40% of the screen (thumb zone).

## 8. Avoid (enforced in review)
Admin-dashboard grids · shrunken-website layouts · card piles · gradients outside §2.1 use ·
heavy glassmorphism · emoji icons · mixed icon sets · ad-hoc shadows · oversized headers ·
low-contrast text · decorative charts · mixed radii · unnecessary modals · non-functional
decorative buttons · misleading charts (truncated axes, area-distorted donuts, 3D).

## 9. Refinements (2026-12-15)

**Palettes.** Aurora: background `#F5F4FA` (soft neutral), primary `#6447F0` (lavender-violet),
danger `#B4243E` (AA on soft red), new `warningSoft`/`dangerSoft` for status badges. Midnight:
background `#060A17`, surfaces `#0D1430` → `#152045` (clear steps), primary `#4D8EFF`, cyan accent,
glow only on the Midnight ring. All text pairs pass the contrast test.

**Financial typography (D-030, D-031).** Variants `amountXL` (hero, 38/44 bold), `amountL` (sheet,
40/48), `amountM` (16/22), `amountS` (13/18), plus `metric` (ring centre), `keypad`, `micro` (tab
labels), `overline`. No negative letter-spacing anywhere. Font scale is applied in JS per role:
text ≤ 2.0, amount ≤ 1.5, control ≤ 1.3. Amounts never truncate: `AnimatedAmount fit` shrinks to
≥ 0.6, otherwise the layout stacks (`useStackedRows`). Decimals are de-emphasized in the hero
(`fractionVariant`). Negative values use the typographic minus `−` and danger color.

**Components.** `CategoryBudgetRow` (icon · name up to 2 lines · remaining right; 6 dp bar;
spent / limit; `StatusBadge` for warning/over), single "KALAN" column header per card.
`BudgetRing` (size `clamp(width × 0.27, 84, 112)`, stroke 10 %, warning color, over = faded
full ring + danger overflow segment). `BottomNav` (floating, 64 pt, centre 56 pt add button,
spring indicator). `BrandMark` (gradient tile + open ring). `FitText`, `EdgeFade`, `StatusBadge`.

Screenshots of the current app: `docs/media/`.
