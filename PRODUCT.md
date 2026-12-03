# Product

Fill this in before writing features. Coding agents make dozens of small
product decisions per feature, and this is what they decide from. Record
decisions with who made them and when, e.g. "(owner, Mar 2026)".

## The thesis

A financial planning app, similar to Voyant for self investors. It also collates up to date values from ISA and pension providers, to automatically connect into the financial modelling tool. It's a singular space to track their wealth growth and get data on their financial planning, all while allowing them to model different scenarios and make the right decisions for them and hteir families.

The business: I'm a financial planner and adivse on their wealth. This app is more for DIY investors who want to keep control themselves. I see a gap in the market there.

## Platform

Web first (the owner's brief), with the same code built for iPhone and Android.
Modelling (moving, adding and changing anything in a plan) is on the web only; the phone apps show the dashboard and basic insights (owner, Dec 2026).

## Users

- **Members (primary):** UK DIY investors, often a couple in their 40s or 50s with several pensions and ISAs, who keep control of their own money and want planning at an adviser's depth without an adviser's percentage. The one job: know whether the money lasts, and what each decision does to it.
- **The coach:** a UK financial planner (the owner), unnamed in the app ("your coach"). They answer questions, sell flat-fee advice sessions, and see every member's plan on the dashboard.

## Product Purpose

A member sees every pot in one place, a plan to 100 that says how likely it is to last, and the effect of each what-if.
It's working when members keep their balances current (a balance typed in each month), try what-ifs, and book advice when a decision is big.

## Positioning

Not a budgeting app (Emma), not a tracker (Moneyhub), not a US planner with the UK added (ProjectionLab, Boldin), and not adviser software (Voyant).
The UK planner for DIY investors, with a real UK planner on hand for flat-fee advice (docs/RESEARCH.md).

## The rule that keeps it honest

Every number is in today's money and says it is an estimate, not advice.
Nobody but the member's coach, a real person, answers them; the app never pretends a person is there.
Tax is 2025/26, England, Wales and Northern Ireland (src/lib/finance/tax.ts), and changes each April.

## Out of scope, for now

- Live balances from providers: Connect is shown and counted, and the balance is typed in until an aggregator is chosen.
- Scottish tax bands, defined benefit pensions as their own kind, and annuities.
