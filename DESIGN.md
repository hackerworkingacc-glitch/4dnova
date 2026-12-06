# Design System Specification: 4DNova (星耀万字)

## 1. Visual Theme & Atmosphere

**4DNova** is a modern, high-trust live 4D lottery results, historical analytics, and dream-number dictionary platform serving Malaysia and Singapore players in English and Simplified Chinese.

The aesthetic elevates classic gold-and-obsidian heritage into a **Luxury Precision Editorial** interface — crisp, calm, ultra-legible, and fast-scanning on draw nights. Instead of cluttered legacy tables or harsh gradients, 4DNova pairs a warm alabaster paper canvas with deep obsidian navigation chrome, champagne-gold accents, razor-sharp hairline borders, and high-contrast tabular numerals that make 4-digit numbers effortless to scan at a glance.

Key atmospheric principles:
- **Clarity First**: Winning numbers are the hero. Generous padding, strict numeric alignment (`tabular-nums`), and clear visual separation between Top 3 Prizes, Special (10–13), and Consolation (10).
- **Operator Identity without Chaos**: Each official operator (Damacai, Magnum, SportsToto, Grand Dragon, Nine Lotto, Sandakan STC, Sabah 88, CashSweep, Singapore Pools) retains its recognizable signature brand color as a refined card header bar paired with crisp white cards and subtle elevation.
- **Live Responsiveness**: Subtle emerald pulse badges (`LIVE`), smooth green flash highlights when a number updates live, and zero ad clutter.

---

## 2. Color Palette & Roles

### Core Surfaces & Neutrals
- **Canvas Background**: Warm Alabaster `#F7F5F0` — soft editorial off-white with subtle warm gold undertone, easy on the eyes during evening draws.
- **Card Surface**: Pure White `#FFFFFF` — elevated crisp container for result boards, search panels, and dictionary cards.
- **Subtle Surface / Muted Well**: Warm Stone `#F1EDE4` — used for secondary table headers, prize sub-labels, segmented tab tracks, and pill backgrounds.
- **Hairline Border**: Champagne Mist `#E5DFD2` — crisp 1px borders separating cells, cards, and sections.
- **Header & Footer Chrome**: Obsidian Night `#0F1218` — deep authoritative dark navy-charcoal for the sticky navigation bar and footer.

### Brand & Semantic Accents
- **Brand Primary (Imperial Gold)**: `#C89B3C` (hover `#B38629`, soft tint `#FBF5E6`) — represents 4DNova's signature lucky star identity, active tab indicators, primary buttons, and focus rings.
- **Brand Secondary (Deep Bronze Ink)**: `#4A3C22` — used for section headers, prize tier bars, and dark warm emphasis.
- **Live Pulse Emerald**: `#10B981` (tint `#ECFDF5`) — live draw indicator dot and newly drawn number highlight glow.
- **Jackpot Crimson**: `#C81E1E` — bold emphasis for estimated jackpot amounts (`RM 18,299,662.51`, `$12,386,805`) and 1st Prize history badges.
- **Runner-Up Cobalt**: `#1D4ED8` — 2nd and 3rd Prize badges in 4D History tables.

### Text Hierarchy
- **Primary Ink**: `#111827` — 4D numbers, headings, primary labels.
- **Secondary Ink**: `#4B5563` — draw dates, draw numbers, table captions, subtitles.
- **Muted Ink**: `#6B7280` — placeholders, disclaimers, helper text.
- **Inverse Ink**: `#FFFFFF` / `#E5E7EB` — text on obsidian navbar, footer, and colored operator card headers.

### Operator Signature Header Colors
- **Damacai 1+3D / 3+3D**: Royal Navy `#14247B` (white text)
- **Magnum 4D / Jackpot Gold / Life**: Signature Gold `#FACC15` (obsidian `#111827` text)
- **SportsToto 4D / 5D / 6D / Lotto**: Crimson Red `#B91C1C` (white text)
- **Grand Dragon 4D**: Vermilion Red `#DC2626` (white text)
- **Nine Lotto**: Terracotta Rust `#B43B0F` (white text)
- **Sandakan STC 4D**: Amber Gold `#F59E0B` (deep forest `#064E3B` text)
- **Sabah 88**: Electric Cobalt `#2563EB` (white text)
- **Sarawak CashSweep**: Emerald Green `#15803D` (white text)
- **Singapore Pools**: Cerulean Blue `#0284C7` (white text)

---

## 3. Typography Rules

- **Display & UI Sans**: `Plus Jakarta Sans`, `Noto Sans SC`, system-ui, sans-serif — crisp geometric warmth for brand wordmark, headings, navigation, and bilingual Chinese/English UI.
- **Numeric / 4D Digits**: `JetBrains Mono` / `Plus Jakarta Sans` with `font-variant-numeric: tabular-nums` — ensures every 4-digit number (`8985`, `0756`, `7581`) aligns with mechanical precision across grids.
- **Type Scale**:
  - Brand Wordmark: `20px` Bold, tracking `-0.02em`
  - Top 3 Prize Numbers (1st / 2nd / 3rd): `30px`–`32px` ExtraBold (`800`), tabular-nums, tight tracking
  - Special & Consolation Numbers: `19px`–`21px` SemiBold (`600`), tabular-nums
  - Operator Card Title: `16px` Bold (`700`)
  - Draw Date & Draw Number: `12px` Medium (`500`)
  - Prize Tier Labels (`1st Prize`, `Special`, `Consolation`): `12px` Bold uppercase tracking `0.06em`
  - Jackpot Figures: `15px` Bold tabular-nums in `#C81E1E`

---

## 4. Component Stylings

### Brand Logo (`4DNova`)
- Geometric 4-pointed golden nova star badge (`#C89B3C` to `#F3D37A` subtle metallic gradient inside a rounded obsidian-gold square) paired with bold crisp wordmark **`4D`** (gold) + **`Nova`** (pure white) and subtle `星耀万字` tag in Chinese mode.

### Sticky Navigation Header
- Full-width `#0F1218` bar (`height: 64px`) with subtle bottom border `1px solid rgba(200, 155, 60, 0.22)` and backdrop blur.
- Left: `4DNova` custom SVG logo.
- Center: Clean horizontal pill links with crisp icons (`4D Results`, `Past Results`, `4D History`, `4D Dictionary`, `Guides & Prizes ▾`). Active link has warm gold underline/pill tint.
- Right: Instant `EN | 中文` pill toggle + `+ Install App` button + Live status pill.

### Region Segmented Control
- Elevated white/stone pill bar for `West Malaysia`, `East Malaysia`, and `Singapore` (or `万能 多多 大马彩`, `沙巴 砂劳越`, `新加坡`) with an Imperial Gold active indicator and quick manual refresh button.

### 4D Result Cards
- Rounded `16px` white cards (`border: 1px solid #E5DFD2`, soft shadow `0 4px 20px -4px rgba(17, 24, 39, 0.06)`).
- Top Header Band (`padding: 12px 16px`): Operator official logo in a crisp `40px` white rounded badge + Operator Name + `(Sun) 06-Dec-2026 · #6169/26` + optional pulsing `LIVE` pill.
- Top 3 Podium Row: 3 equal columns (`1st Prize`, `2nd Prize`, `3rd Prize`) with subtle gold/stone tint header and bold `30px` clickable numbers (clicking any 4D number jumps directly to its 4D History!).
- Special & Consolation Sections: Clean 5-column numeric grid with hairline internal dividers and hover highlight (`#FBF5E6`).
- Jackpot Footer Strip: Warm stone label + bold crimson monetary readout.

### Interactive Search Panels (Past Results, 4D History, 4D Dictionary)
- Clean rounded `16px` white filter cards with generous whitespace, structured form rows, operator logo toggle chips (with active gold ring & checkmark), calendar date selector with highlighted draw dates, and instant zero-reload results below.
- **4D Dictionary Cards**: 4-column responsive grid (`grid-cols-2 md:grid-cols-4`), each card displaying the clickable 4D number badge, crisp illustration image (when Image toggle is active), English title, and Chinese title (`草药刀`, `龙舟`, etc.).

---

## 5. Layout Principles & Responsive Breakpoints

- **Max Container Width**: `1280px` centered with `16px`–`24px` horizontal padding.
- **Desktop (`>= 1024px`)**: 3-column balanced masonry/grid for 4D Result Cards (`gap: 20px`), 2-column split for Straight vs Permutation 4D History tables, 4-column grid for Dictionary cards.
- **Tablet (`768px–1023px`)**: 2-column result cards, 3-column dictionary cards.
- **Mobile (`< 768px`)**: Single-column full-width result cards with compact spacing, 2-column dictionary cards, collapsible mobile navigation drawer, and floating bottom-right Refresh action button.
