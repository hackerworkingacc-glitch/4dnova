# 4DNova (星耀万字) Design System Specification

> **Sync Note**: Synced with the Stitch design project (`projects/12704558419564364245`), Goldfish layout & MY/SG punter terminology audits, and production components (`DESIGN.md` last updated 2026-12-08).

---

## 1. Visual North Star & Palette
Light, editorial **Modern Nanyang Heritage** canvas — crisp typography, generous whitespace, strict numerical alignment, zero-bounce mobile experience.

| Token | Value | Role |
| :--- | :--- | :--- |
| **Background Canvas** | `#F7F5F0` | Warm Alabaster outer page background |
| **Surface Card** | `#FFFFFF` | Pure White primary cards with `rounded-2xl border border-[#E5DFD2]` |
| **Subtle Inner Surface** | `#FAF8F4` / `#F1EDE4` | Nested tiles (`rounded-xl`), table headers, soft pills, Special/Consolation bars |
| **Primary Brand Gold** | `#C89B3C` | Imperial Gold accents, active borders, active sub-tab underlines, primary Gold CTAs (`hover:bg-[#B38629]`) |
| **Dark Brass Accent Text** | `#9A7020` | High-contrast AA gold text on light backgrounds |
| **Primary Obsidian** | `#0F1218` | Top global navbar, active range/reroll CTAs, 4D winning numbers (`hover:bg-[#1E2433]`) |
| **Hairline Border** | `#E5DFD2` | Warm Ivory crisp card dividers & button outlines |
| **Text Primary / Secondary / Muted** | `#111827` / `#374151` / `#4B5563` / `#6B7280` | Contrast-verified text hierarchy (`#6B7280` minimum for secondary metadata; avoid low-contrast `#9CA3AF` on white) |
| **Accent Red (1st Prize / Jackpot)** | `#C81E1E` / `#B91C1C` | Podium/Jackpot prize highlights |

---

## 2. Typography Scale (6 Unified Tiers)

- **Display / UI Sans**: `Plus Jakarta Sans`, `Noto Sans SC`, system sans-serif.
- **Monospace Numerals**: `JetBrains Mono` (`.font-mono-num`) with `font-variant-numeric: tabular-nums` for 4D numbers, dates, timestamps, and prize money.

1. **Minimum Global Font Size (`12px` / `text-xs`)**: No typography smaller than `12px` (`text-xs`) is permitted anywhere on the site. Micro badges, chart counts, table headers, and legal footers start at `12px` (`text-xs font-bold tracking-wider uppercase`).
2. **Body, Controls & Buttons**: `12px–14px` (`text-xs sm:text-sm font-medium/bold`)
3. **Section / Card Headers & Sub-Tabs**: `15px–16px` (`text-[15px] sm:text-base font-bold`)
4. **Page `<h1>` Titles**: `18px–24px` (`text-[18px] sm:text-2xl font-extrabold tracking-tight`)
5. **4D Grid Cells**: `18px–20px` (`text-[18px] sm:text-xl font-bold font-mono-num`)
6. **Top 3 Podium & AI Pick Numbers**: `26px–32px` (`text-[26px] sm:text-[30px] font-extrabold font-mono-num tracking-[0.12em]`)

> **Typographic Rule**: Prefer `font-extrabold` (800) over `font-black` (900) so `JetBrains Mono` numerals stay crisp on high-DPI mobile screens.

---

## 3. Unified 4-Slot Page & Card Anatomy

Every route shares one calm editorial rhythm (`mx-auto max-w-7xl px-3 pt-4 pb-8 sm:px-6 sm:pt-6`):

1. **Global Sticky Header** (`64px`, `#0F1218`): Brand mark, 5 primary links (`Live Results`, `Past Results`, `4D History`, `4D Dictionary`, `AI Picks`), **EN / 中文** switcher, mobile drawer.
2. **Optional Flush Sticky Sub-Navbar** (`h-12 sm:h-[52px]`, white backdrop-blur): Used on **Live Results** (`West MY`, `East MY`, `Singapore`, `Cambodia`) and **AI Picks** (`4D Jackpot`, `Hot & Cold`, `0–9 Digits` / `积宝配对`, `红字冷门`, `0-9分布`).
3. **Compact Action / Filter Header** (`~170–225px` mobile height so primary results appear cleanly above the fold):
   - **Live Results**: Slim single-row Next Draw + `HH:MM:SS` countdown card (`~56px`) above an anchored board bar (`<h1>` + `Latest: YYYY-MM-DD` / `LIVE` + `Sound` + `Refresh`).
   - **Past Results**: `<h1>` + draw-dates pill; desktop `lg:grid-cols-[1fr_auto]` pairing `MultiSelectLogoDropdown` (`lg:max-w-xl`) with `h-10` `< Older | Calendar | Newer >`.
   - **4D History**: `<h1>` + Back button + archive pill; Row 1 `h-10` 4D input + `Search`; Row 2 `h-10` clickable Calendar Date Pickers (`From: Select date` left, `To: today` right); Row 3 `MultiSelectLogoDropdown` + `Box` & `Dictionary` switches; `Winning Summary` single-row `Straight | Box` + bespoke `TimeframeDropdown` popover + clean per-operator summary table (`Operator` (`Toto` short label), `Total`, `Top 3`, `Special`, `Consolation` + `Total` footer).
   - **4D Dictionary**: `<h1>` + `31k entries` pill; Row 1 `h-10` search + `Search`; 3 clean Example chips (`1234`, `Dragon`/`龙`, `Dream of God`/`梦见财神`) with flexible keyword extraction; `lg:max-w-lg` `MultiSelectLogoDropdown`; `1x1` stacked cards on mobile -> `4`-col on desktop (always illustrated).
   - **AI Picks**: Standardized 2-card container structure matching History/Dictionary (White Card #1 Form/Controls with auto-width Trend Radar sub-tabs and `Generate` CTA placed directly below `MultiSelectLogoDropdown` + White Card #2 Results Container), 4D Jackpot Pairs arranged side-by-side (`grid-cols-2 divide-x divide-dashed` Left Anchor | Right Partner with inline art between number and meaning across all viewports), standalone `Hot & Cold` Pick cards arranged in `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4` using a clean single-column vertical flow (`badges -> number -> DreamIllustration -> meaning -> stats -> traits`), zero misplaced Share/Copy buttons, and `target="_blank"` on pick `↗` links.
4. **Content Grid (`rounded-2xl` outer -> `rounded-xl` nested -> `rounded-lg` leaf)** & subtle single-line footer note.

---

## 4. Interactive Controls & Radii Hierarchy

- **Buttons & Inputs (`h-9` toolbar / `h-10` primary forms, `rounded-xl`)**:
  - **Primary Gold (`bg-[#C89B3C] text-white`)**: `Search` and primary empty-state recovery CTAs (`h-10 rounded-xl`).
  - **Primary Obsidian (`bg-[#0F1218] text-[#F0CB75]`)**: High-emphasis generative / reroll CTAs (`Generate New Pairs`, `Generate Picks`, `Retry`) (`h-9 rounded-xl`).
  - **Secondary Utility (`border-[#E5DFD2] bg-white`)**: `Sound`, `Refresh`, `Older`, `Newer`, `Calendar`, `TimeframeDropdown` (`h-9` or `h-10`, `rounded-xl`). `ShareMenuButton` appears **strictly** in the top-right corner of Draw Result cards (`ResultCards.tsx`).
- **Status Pills Only (`rounded-full`)**: Coverage badges (`31k entries`, `216 hits`, `1985–2026 · draws`), prize rank pills (`1ST PRIZE`), and Next Draw countdown badge. Action buttons are never `rounded-full`.
- **Nested Card Radii**: Outer page/section containers `rounded-2xl`, inner content/matrix/pick cards `rounded-xl`, deepest cards inside Jackpot pairs `rounded-lg`, micro tags/badges `rounded-md`.
- **Multi-Select Operator Dropdown (`MultiSelectLogoDropdown.tsx`)**: Trigger keeps logo-only chips (`46px`, `h-5 w-5`) on one non-wrapping horizontal scroll row; quick presets (`West MY`, `Select All`) and `Done` / `完成` button sit inside the dropdown header panel.
- **Mobile Scrollbar Discipline**: Viewports `<1024px` hide scrollbars (`src/index.css`) to reclaim 15–17px horizontal width (`0px` horizontal page overflow verified at `335px`, `360px`, and `393px`).

---

## 5. Operator Brand & Terminology Rules

- **Official West MY Display Order**: **Magnum 4D (`M`, earliest) -> SportsToto 4D (`T`) -> Damacai 1+3D (`D`, latest)**, dynamically promoting any solo Special Draw / newer-date / `LIVE` operator to slot #1.
- **Bilingual Punter Copy**:
  - ZH uses authentic MY/SG terminology: `积宝配对`, `红字冷门` (`红字` / `均衡` / `追冷`), `千百十个位`, `心水红字`, `配对号码`, `万字图解`, `正字`, `包字 / 跳字`, `头二三奖`, `万字公司`, `四位总和`, `单双`.
  - Dates use `formatDrawDate()`: `YYYY-MM-DD (Day)` / `YYYY-MM-DD (日)` across Live Results, Past Results `sm+`, and all Result Cards.
