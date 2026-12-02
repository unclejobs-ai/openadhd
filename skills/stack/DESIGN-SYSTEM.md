# Design tokens and a design system — one set, used everywhere

A design system for a solo builder is small: **one set of tokens** + **one component library themed by them** + **a few rules**. Everything on screen comes from it (owner canon A16, A22).

## 1. Tokens (start with these, nothing more)
| Group | Start with | Notes |
|---|---|---|
| Color | neutral scale (50–950), one accent, semantic: background, foreground, muted, border, primary, destructive, success, warning | define light and dark together; check contrast (WCAG AA 4.5:1 for text) |
| Spacing | 4px base: 0, 1, 2, 3, 4, 6, 8, 12, 16, 24 (× 4px) | use the scale only; no "13px" |
| Type | 1 sans + 1 mono; scale ~12/14/16/18/20/24/30/36; 2–3 weights; line-height 1.4–1.6 body | |
| Radius | sm / md / lg / full | |
| Shadow / elevation | 2–3 levels | |
| Motion | durations 120 / 200 / 320 ms; one ease-out, one spring; respect reduced motion | |

Store them once (CSS variables + Tailwind theme, or a tokens JSON in the W3C Design Tokens format) and generate the rest. Never hard-code a color or size in a component.

## 2. Components
- Pick one library and theme it with the tokens: shadcn/ui (copy-in, Tailwind, Radix primitives) for web; native controls for Mac/iOS (SwiftUI).
- Build a component only when the library doesn't have it; register it in one place.
- Every interactive component has its states designed: default, hover, focus-visible, active, disabled, loading, error.

## 3. Rules that keep it from growing out of control
- Design system effort should not outpace the product (one product we reviewed had ~26% of its web code in design-system work before launch).
- Add a token only when a real screen needs it twice.
- Motion and loading come from one kit (e.g. Animate UI) tuned to your motion tokens, not per-screen.

## References
shadcn/ui and its registry of blocks · Radix UI · Tailwind CSS docs (theme) · Material Design 3 (token and color theory) · Apple HIG · Refactoring UI · Laws of UX · W3C Design Tokens.
