# Boring default stacks (December 2026)

Defaults, not laws. Check each tool's current official docs before use. Write any deviation in the line that closes the thread.

## Web SaaS
- **App:** Next.js (App Router) + TypeScript, Tailwind CSS + shadcn/ui
- **Data:** Postgres (Supabase or Neon) with an ORM like Drizzle, or Convex for realtime apps
- **Auth:** a hosted option — Clerk, Supabase Auth or Better Auth. Never roll your own.
- **Payments:** a merchant of record handles global tax for you — Polar, Paddle or Lemon Squeezy; or Stripe if you handle tax yourself
- **Email:** Resend · **Errors:** Sentry · **Product analytics:** PostHog (with consent)
- **Deploy:** Vercel (preview per PR)
- **Start from:** official Next.js examples, Vercel templates, shadcn/ui blocks

## Mac app
- SwiftUI (AppKit where SwiftUI falls short) · updates with Sparkle over a **public HTTPS** feed
- **Trust:** Developer ID signing + notarization (`notarytool`), verified with `spctl -a -vv`. Apply for the certificate during the prove stage, since it takes time.
- **Payments:** license keys via Polar / Paddle / Lemon Squeezy, or the Mac App Store (expect review time)
- **Errors:** Sentry · **Look:** Apple Human Interface Guidelines

## CLI / developer tool
- TypeScript on Node or Bun (fast to write), or Go / Rust (single binary)
- Distribute via npm, Homebrew tap, or GitHub Releases (goreleaser / cargo-dist)

## Browser extension
- WXT or Plasmo framework · Chrome Web Store review takes days, so submit an early version during the prove stage

## Mobile app
- Expo (React Native) + EAS Build/Submit · App Store / Play review takes days, so start early

## AI feature
- Start with a hosted model API through a thin SDK (e.g. Vercel AI SDK or the provider's SDK); no fine-tuning or self-hosting until there are users
- Keep 10–20 example inputs with expected outputs as a tiny eval set, and run it before changing prompts or models

## Where to find references
- **UI and flows:** Mobbin, Refero, Page Flows (onboarding and checkout journeys), Godly, Land-book (landing pages)
- **Open source:** GitHub search (`stars:`, `pushed:`, `license:` filters), awesome-* lists, OSS Insight
- **Libraries:** the framework's official integrations page first, then npm trends / crates.io / Swift Package Index
- **Licenses:** choosealicense.com
