---
name: Cybersecurity Command-Centre
colors:
  surface: '#0e131f'
  surface-dim: '#0e131f'
  surface-bright: '#343947'
  surface-container-lowest: '#090e1a'
  surface-container-low: '#161b28'
  surface-container: '#1a1f2c'
  surface-container-high: '#252a37'
  surface-container-highest: '#303542'
  on-surface: '#dee2f4'
  on-surface-variant: '#c1c6d6'
  inverse-surface: '#dee2f4'
  inverse-on-surface: '#2b303e'
  outline: '#8b919f'
  outline-variant: '#414754'
  surface-tint: '#abc7ff'
  primary: '#abc7ff'
  on-primary: '#002f66'
  primary-container: '#448fff'
  on-primary-container: '#002859'
  inverse-primary: '#005cbb'
  secondary: '#5de6ff'
  on-secondary: '#00363e'
  secondary-container: '#00cbe6'
  on-secondary-container: '#00515d'
  tertiary: '#c7bfff'
  on-tertiary: '#2a039d'
  tertiary-container: '#8e7fff'
  on-tertiary-container: '#24008c'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#d7e2ff'
  primary-fixed-dim: '#abc7ff'
  on-primary-fixed: '#001b3f'
  on-primary-fixed-variant: '#00458f'
  secondary-fixed: '#a2eeff'
  secondary-fixed-dim: '#2fd9f4'
  on-secondary-fixed: '#001f25'
  on-secondary-fixed-variant: '#004e5a'
  tertiary-fixed: '#e4dfff'
  tertiary-fixed-dim: '#c7bfff'
  on-tertiary-fixed: '#170065'
  on-tertiary-fixed-variant: '#422db2'
  background: '#0e131f'
  on-background: '#dee2f4'
  surface-variant: '#303542'
typography:
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 26px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 18px
  label-lg:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.02em
  mono-metric:
    fontFamily: JetBrains Mono
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.02em
  mono-data:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
  mono-badge:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.04em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  margin: 1.5rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

This design system establishes a dark-first SaaS and cybersecurity command-centre aesthetic tailored for high-reliability smart attendance and institutional telemetry. It targets operations directors, university administrators, and security-conscious IT teams who require immediate situational awareness, zero-ambiguity data legibility, and effortless control over live attendance streams.

The emotional response is calm authority, precision, and futuristic clarity. Rather than relying on heavy neon tropes, the interface pairs deep obsidian-navy surfaces with restrained, surgical cyan and electric-blue accents. The style blends **Corporate / Modern** structural discipline with **restrained Glassmorphism**—using subtle 1px borders, tonal surface layering, and soft ambient glows to separate active telemetry from background chrome. An equally refined light mode provides crisp, high-contrast daylight legibility without losing the technical, instrument-grade character.

## Colors

The palette is engineered around a dark-first foundation with a complete, high-contrast light mode counterpart.

### Dark Mode (Default)
- **Backgrounds & Surfaces:** Main canvas `#080D19`, persistent sidebar `#0C1424`, primary surface `#111C30`, and elevated cards/popovers `#16243B`.
- **Accents:** Primary action `#398BFF` (electric blue), secondary telemetry `#22D3EE` (cyan), and highlight `#8B7CFF` (violet) for AI/smart-detection states.
- **Typography:** Primary text `#F1F5FC` and secondary/muted text `#94A3B8`.

### Light Mode
- **Backgrounds & Surfaces:** Main canvas `#F3F6FC`, persistent sidebar `#FFFFFF`, and elevated cards `#FFFFFF`.
- **Accents:** Primary action `#286FEA` and secondary telemetry `#0891B2` (deep cyan) to maintain WCAG AA contrast against bright surfaces.
- **Typography:** Primary text `#162238` and secondary/muted text `#64748B`.

### Semantic & Status Tokens
- **Success (Verified / Present):** `#2DD4A7`
- **Warning (Late / Pending):** `#F6B94A`
- **Danger (Absent / Anomaly):** `#F16D7A`

Semantic colors should be used at 10%–15% opacity for status badge backgrounds paired with 100% opacity text and a 1px 25% opacity border.

## Typography

The typographic system pairs geometric clarity with instrument-grade tabular precision:

- **Headlines (`Plus Jakarta Sans`):** Used for page titles, section headers, and modal titles. Tight negative letter-spacing gives large headings a modern, cohesive presence.
- **Body & UI (`Inter`):** Used for all standard navigation, form labels, descriptions, and table text, ensuring effortless legibility at small sizes.
- **Telemetry & Identifiers (`JetBrains Mono`):** Mandatory for all live timers, ERP IDs, attendance percentages, timestamps, and KPI counters. Always enforce `font-variant-numeric: tabular-nums` on monospace elements so live-updating numbers never jitter horizontally.

## Layout & Spacing

This design system uses a **fluid 12-column grid** for the primary workspace, paired with a fixed-width collapsible navigation sidebar (`240px` expanded, `72px` icon-only collapsed).

- **Desktop (`>= 1024px`):** 12-column fluid grid with `1.5rem` (24px) outer canvas margins and `1rem` (16px) column gutters. KPI summary cards typically span 3 columns each (4-up), while live attendance feeds and analytics charts span 8 and 4 columns respectively.
- **Tablet (`768px – 1023px`):** 8-column fluid grid. The sidebar collapses to `72px` by default or opens as an overlay drawer. KPI cards reflow to 4 columns each (2x2 grid).
- **Mobile (`< 768px`):** 4-column fluid grid with `1rem` (16px) outer margins. Navigation shifts to a slide-over drawer triggered from a top utility bar. All multi-column data panels stack vertically with `1rem` gaps.

## Elevation & Depth

Visual hierarchy is achieved through **tonal surface layering**, **refined 1px subtle borders**, and **restrained ambient glows**:

- **Dark Mode:** Depth is communicated by stepping upward in luminance (`#080D19` canvas -> `#0C1424` sidebar -> `#111C30` surface -> `#16243B` elevated cards/modals). Every container is bounded by a `1px solid` border at `6%–10%` white opacity (`rgba(241, 245, 252, 0.08)`). Active or focused command-centre cards may emit a restrained ambient glow (`0 0 24px -4px rgba(57, 139, 255, 0.18)`).
- **Light Mode:** Elevation relies on crisp `#FFFFFF` cards resting on the `#F3F6FC` canvas, separated by `1px solid rgba(22, 34, 56, 0.08)` borders and ultra-soft ambient shadows (`0 4px 16px -2px rgba(22, 34, 56, 0.06)`).
- **Overlays:** Modals and dropdowns use a `12px` backdrop blur (`backdrop-filter: blur(12px)`) over a semi-transparent surface to preserve spatial context.

## Shapes

The shape language balances technical precision with approachable, modern SaaS ergonomics:

- **Containers & Cards:** Use `12px` (`0.75rem`) to `16px` (`1rem`) border-radius for dashboard cards, modals, and data panels.
- **Interactive Controls:** Buttons, input fields, and sidebar navigation items use `8px` (`0.5rem`) border-radius for crisp, clickable targets.
- **Pills & Badges:** Status chips, live-session indicators, and the signature Dark/Light mode toggle use full pill rounding (`9999px`).

## Components

### Signature Dark/Light Mode Toggle
An animated capsule switch (`56px × 28px`, full pill radius) housing a sliding luminous orb (`22px × 22px`). In dark mode, the track is `#16243B` with a `1px` `#398BFF` border at 30% opacity, and the orb glows softly in `#22D3EE` / `#398BFF`. In light mode, the track shifts to `#E2E8F0` and the orb transitions smoothly (`cubic-bezier(0.34, 1.56, 0.64, 1)`) to a warm solar `#FFFFFF` sphere with a subtle `#286FEA` ring.

### Buttons
- **Primary:** Solid `#398BFF` (dark) / `#286FEA` (light) with `#FFFFFF` text, `8px` radius, and a subtle hover glow.
- **Secondary / Ghost:** Transparent background with a `1px` subtle border and `#F1F5FC` (dark) / `#162238` (light) text; fills with `8%` primary tint on hover.
- **Danger:** `#F16D7A` tint background with `#F16D7A` border and text for destructive actions.

### Chips & ERP ID Badges
- **Status Chips:** Pill-shaped (`9999px`), `10%–15%` semantic fill, `1px` semantic border at `25%` opacity, and `JetBrains Mono` uppercase text (`11px`).
- **ERP ID Badges:** Compact `6px` radius, `#16243B` (dark) / `#F3F6FC` (light) background, `JetBrains Mono` (`13px`) with tabular numerals.

### Input Fields
Height `40px`, `8px` radius, `1px` subtle border. On focus, the border transitions to `#398BFF` (dark) or `#286FEA` (light) with a `3px` outer focus ring at `20%` opacity.

### Checkboxes & Radio Buttons
`18px × 18px` (`4px` radius for checkboxes, `9999px` for radios) with `1.5px` muted borders. Checked states fill with the primary accent and display a crisp white indicator.

### Cards & Live Telemetry Lists
Cards use `12px–16px` radius, `1.5rem` internal padding, and `1px` subtle borders. Live attendance lists alternate subtle hover states (`rgba(255,255,255,0.03)` in dark mode) and align timestamps, ERP IDs, and countdown timers to the right using `JetBrains Mono` for instant vertical scanning.