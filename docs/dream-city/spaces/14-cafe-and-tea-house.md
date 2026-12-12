# IMAGINIA — Café & Tea House (COMMERCIAL-02)

**Status:** Full standalone playable-space specification  
**Location:** Its own building/location inside the Shopping District or City map  
**Planning status:** Required product scope; not proof of implementation  
**Governing strategy:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master roadmap:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Purpose and place in the city

A complete social destination in the Shopping District, with its own atmosphere, seating, service flow, menu customization and recurring familiar visitors. It is separate from the bakery even though it can source pastries from it.

**Important distinction:** district grouping is navigation and city-map organization only. It does not reduce the venue to a counter, menu tab or a few props. This venue has its own entrance, complete environment, cast, daily schedules, interactions, state, visual evidence and acceptance gate.

## 2. Competitor review and differentiation

**Competitive evidence:** Avatar World shipped a Coffee Shop and Bubble Tea Shop with order-taking, drink mixing, branded cups and patio seating. Toca promotes restaurants and food courts; Miga has restaurant cooking. A café is an established expectation; simply copying the drink-mixing sequence is not enough.

**What IMAGINIA must do better:** IMAGINIA café is a social-memory space: the child recognizes regular visitors, remembers their prepared preferences, customizes a table/event, serves bakery products and changes the atmosphere. The café becomes a recurring meeting point for known family/neighbors.

Recheck current official competitor updates before production. Competitor presence is not a reason to omit a feature; it sets the minimum quality and feature expectation. Our differentiation must be proven in depth, cross-space continuity, visual quality and persistent outcomes.

## 3. Zones

1. Street patio and entrance.
2. Order counter and visual menu.
3. Drink-preparation bar.
4. Pastry and snack display linked to the bakery inventory.
5. Main seating and family tables.
6. Quiet reading/social corner.

## 4. Cast and daily schedules

Café owner, barista, server, recurring neighbors, family visitors and occasional event guests. Each has a distinct schedule and known order preferences represented by safe fictional preference cards.

Every recurring named character needs an individual, data-driven routine and safe child-initiated interactions. Reuse the shared schedule resolver; do not give all staff the same timetable.

## 5. Minimum 16 real interactions

Each listed chain must be implemented with target/action, visible feedback or animation, meaningful outcome, safe reset/cancel, persistence policy and localization keys. A hotspot, tooltip or sound alone does not count.

1. Open the café and choose the morning/evening ambience and light setting.
2. Arrange outdoor patio tables and choose seat layout.
3. Welcome a known character and select a prepared greeting.
4. Take a picture-based order and place it on the service rail.
5. Choose a cup shape and color for the order.
6. Select a drink base from fictional prepared menu options.
7. Add safe flavor/color layers by dragging ingredients into a transparent cup.
8. Shake/mix a drink using a rhythm gesture and watch the layers blend.
9. Prepare a warm drink through a fully animated pretend machine operated by the barista.
10. Make a fruit drink by matching ingredients to a visual recipe card.
11. Add a decorative foam pattern using selectable shapes.
12. Choose a reusable cup sleeve and sticker design.
13. Collect a pastry from the bakery delivery shelf and add it to the order tray.
14. Carry a tray to the correct table using a stable touch interaction.
15. Serve an order and receive a character-specific response based on the saved preference card.
16. Set a table with napkins, cups and a small decoration for a family gathering.
17. Open a quiet reading corner and choose a picture book for a visitor.
18. Close a visit by clearing the table, sorting reusable cups and saving a preferred table arrangement.

## 6. Story and cross-space links

Can host optional future meetups and link to N05 book exchange, N08 music practice and community events. It can also serve as a meeting point in future neighborhood stories.

Create at least three stable story-hook IDs and connect the venue's real interactions to them. Do not rewrite the existing 36 authored home/garden/neighbor story cards.

## 7. Persistent world memory

Known customer preference IDs, favourite cup design, table layouts, completed service moments and community event arrangements. No personal real-world profiles.

Save only meaningful state IDs and compact changes. Do not store unlimited dialogue or transient animation frames.

## 8. Art and asset production

A premium, cozy café with distinct interior/patio lighting, glass, ceramic and wood materials, pastry display, drink preparation equipment, plant accents and strong character silhouettes. Clearly separate bakery's production aesthetic from café's social atmosphere.

Required deliverables: standalone environment concept, separate production-ready assets, modular foreground/background layers, props with interaction states, cast sheets, animation states, audio cues and an asset manifest. Match the Figma-inspired IMAGINIA art direction. A concept image alone is not a finished location.

## 9. Safety and accessibility

Fictional drinks and food; no caffeine/energy-drink encouragement, no branded products, no real purchase or tipping pressure. Avoid dialogue that shames food preferences. No customer wait timers or penalties.

All activities must support large touch targets, clear icon-led steps, optional audio, localized Arabic/English/French text and a calm no-pressure pace.

## 10. Dependencies

Bakery for pastries; library for picture books; street for visitors; community hall for events; family home for known characters.

Use shared city time, schedule, inventory, character, economy, interaction, story and versioned save systems. Do not create a parallel shop/health engine.

## 11. Acceptance gate

Standalone café building; 16+ qualifying interactions; full order-to-service-to-cleanup loop; known character responses; bakery cross-supply; saved ambience/table preferences; mobile touch and performance tests.

Evidence must contain: full-space screenshots, standalone entrance/exit, a complete list of 16+ interaction IDs and test results, at least one video of a full multi-step chain, cross-space use of an outcome, mobile and desktop screenshots, save/reload proof, measured performance and all remaining issues.

## 12. Claude execution order

Build this as a complete standalone location in its assigned sequence. Do not downgrade it to a sub-panel because it belongs to a district. Audit and reuse existing systems, preserve unrelated working-tree changes, and do not start the next location until this one passes the acceptance gate. Do not GitHub-push or deploy to production without explicit authorization.
