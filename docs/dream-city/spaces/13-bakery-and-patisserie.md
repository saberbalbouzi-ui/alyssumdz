# IMAGINIA — Bakery & Patisserie (COMMERCIAL-01)

**Status:** Full standalone playable-space specification  
**Location:** Its own building/location inside the Shopping District or City map  
**Planning status:** Required product scope; not proof of implementation  
**Governing strategy:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master roadmap:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Purpose and place in the city

A fully realized standalone bakery building within the Shopping District. It is not merely a shelf or counter inside the supermarket. The player can enter, prepare baked goods through visible stages, display them, serve customers and see recipes/products persist.

**Important distinction:** district grouping is navigation and city-map organization only. It does not reduce the venue to a counter, menu tab or a few props. This venue has its own entrance, complete environment, cast, daily schedules, interactions, state, visual evidence and acceptance gate.

## 2. Competitor review and differentiation

**Competitive evidence:** Avatar World ships a Candy Store and coffee/pastry service; Toca promotes restaurants, food court and bakery-related role-play; Miga advertises restaurant cooking and convenience/food retail. A bakery is familiar and expected. A static counter with a few food props would be below market level.

**What IMAGINIA must do better:** IMAGINIA's bakery is a complete production-to-display-to-service loop, with the child designing products, learning visual sequencing and serving known city characters. Products can appear at family events and in the café without duplicating the same mini-game.

Recheck current official competitor updates before production. Competitor presence is not a reason to omit a feature; it sets the minimum quality and feature expectation. Our differentiation must be proven in depth, cross-space continuity, visual quality and persistent outcomes.

## 3. Zones

1. Shopfront and display window.
2. Ordering counter and menu board.
3. Preparation table and dough station.
4. Decorating and finishing station.
5. Oven area controlled by an adult character.
6. Packaging, pickup and small seating nook.

## 4. Cast and daily schedules

Head baker, assistant baker, counter worker, familiar family/neighborhood customers. Each worker has a simple individual routine and customers have visit profiles.

Every recurring named character needs an individual, data-driven routine and safe child-initiated interactions. Reuse the shared schedule resolver; do not give all staff the same timetable.

## 5. Minimum 16 real interactions

Each listed chain must be implemented with target/action, visible feedback or animation, meaningful outcome, safe reset/cancel, persistence policy and localization keys. A hotspot, tooltip or sound alone does not count.

1. Open the shop and arrange the front-window display by product category.
2. Choose a picture recipe card and gather the listed ingredients.
3. Measure dry ingredients using marked scoops and match them to the recipe pictures.
4. Pour ingredients into a bowl and mix through a visible timed animation without pressure or penalties.
5. Knead dough with a repeating touch gesture and watch the dough texture change.
6. Choose a dough shape: roll, bun, loaf or small pastry.
7. Place shaped dough on a tray and select a proofing picture setting.
8. Watch the dough visibly rise through a short animation and compare before/after.
9. Choose a topping or filling from age-appropriate prepared options.
10. Ask the baker character to handle the hot oven; the child chooses the tray label and observes baking safely.
11. Watch the baked product change color/shape and move it to a cooling rack with the baker.
12. Decorate a cake or pastry using separate cream, fruit and sprinkle layers.
13. Create a pastry pattern by matching a visual template.
14. Select a paper bag or box, fold its flaps and place the baked product inside.
15. Write/choose a prepared picture label for a bakery order and place it at pickup.
16. Serve an order to a known customer and receive a positive response.
17. Restock the display by matching products to their labelled shelves.
18. Save a new visual recipe card and make one chosen product available for family events.

## 6. Story and cross-space links

Can host a later bakery event or neighbor celebration. Connect to N07 birthday decoration, N12 neighborhood event and H01/H02 family recipes without rewriting those existing stories.

Create at least three stable story-hook IDs and connect the venue's real interactions to them. Do not rewrite the existing 36 authored home/garden/neighbor story cards.

## 7. Persistent world memory

Unlocked recipe IDs, chosen display layout, best-loved product IDs, event orders completed and bakery display decorations.

Save only meaningful state IDs and compact changes. Do not store unlimited dialogue or transient animation frames.

## 8. Art and asset production

Distinct warm bakery identity: glass display, wood/stone counters, flour and dough textures, pastry silhouettes, ovens with safe barriers and clear separate stations. Each baked good is a separate reusable asset with states (raw, proofed, baked, decorated, packaged).

Required deliverables: standalone environment concept, separate production-ready assets, modular foreground/background layers, props with interaction states, cast sheets, animation states, audio cues and an asset manifest. Match the Figma-inspired IMAGINIA art direction. A concept image alone is not a finished location.

## 9. Safety and accessibility

Hot oven actions are performed by the baker character. No sharp tools, unsafe heat, allergens as jokes, choking hazards, or real cooking instructions. All cooking is fictional play and uses prepared picture recipes.

All activities must support large touch targets, clear icon-led steps, optional audio, localized Arabic/English/French text and a calm no-pressure pace.

## 10. Dependencies

Shopping District, family kitchen/dining, café, event hall and neighborhood events.

Use shared city time, schedule, inventory, character, economy, interaction, story and versioned save systems. Do not create a parallel shop/health engine.

## 11. Acceptance gate

Standalone enterable bakery; 16+ real interactions; at least four baked-product state chains; products move into inventory/event stock; staff schedule; visible before/after visuals; no unsafe child oven operation; mobile QA.

Evidence must contain: full-space screenshots, standalone entrance/exit, a complete list of 16+ interaction IDs and test results, at least one video of a full multi-step chain, cross-space use of an outcome, mobile and desktop screenshots, save/reload proof, measured performance and all remaining issues.

## 12. Claude execution order

Build this as a complete standalone location in its assigned sequence. Do not downgrade it to a sub-panel because it belongs to a district. Audit and reuse existing systems, preserve unrelated working-tree changes, and do not start the next location until this one passes the acceptance gate. Do not GitHub-push or deploy to production without explicit authorization.
