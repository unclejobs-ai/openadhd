# UI/UX — familiar first, every state designed, checked by eye

## 1. Start from the flow, not the screen
Write the core flow from the customer journey (find → try → aha → keep → pay). For each step: what the person wants, what they see, what they do, what can go wrong. Only then sketch screens.

## 2. Familiar beats novel (Jakob's law; owner canon A25)
For each screen, name the well-known product screen it resembles ("Linear's sidebar", "Stripe's checkout", "Notion's slash menu") and match its layout and shortcuts unless you have a reason. Collect references from Mobbin, Refero, Page Flows (whole journeys: onboarding, checkout).

## 3. Design every state
Empty (first use — show the next action), loading (skeleton, not spinner-only), partial, error (what happened + how to fix + retry), success, offline/permission denied, long content and very small screens. Most "unfinished-feeling" apps skip empty and error states.

## 4. First five minutes
Time-to-aha is the product. Remove every field and step before the first valuable result; ask for sign-up after showing value when possible; prefill sensible defaults.

## 5. Accessibility basics (cheap now, costly later)
Keyboard reachable with visible focus, labels on inputs, contrast AA, hit targets ≥ 44px on touch, respect reduced motion, don't rely on color alone.

## 6. Check by eye, not by belief
Screenshot each state at the real window size and at 375px wide; compare against the reference and the design tokens. Give the agent a screenshot script so it can check its own UI work (owner rule: numeric gate + vision QA before showing the owner).
