# IMAGINIA — Toy Store & Play Lab (COMMERCIAL-03)

**Status:** Full standalone playable-space specification  
**Location:** Its own building/location inside the Shopping District or City map  
**Planning status:** Required product scope; not proof of implementation  
**Governing strategy:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master roadmap:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Purpose and place in the city

A standalone toy store and hands-on play lab within the Shopping District. It is not a shelf in the mall: children browse, test, customize, build, gift-wrap, and then actually use toys in the home, park or community spaces.

**Important distinction:** district grouping is navigation and city-map organization only. It does not reduce the venue to a counter, menu tab or a few props. This venue has its own entrance, complete environment, cast, daily schedules, interactions, state, visual evidence and acceptance gate.

## 2. Competitor review and differentiation

**Competitive evidence:** Avatar World recently added a Toy Store where players build custom dolls, try costumes and wrap gifts. Toca offers toy-store role-play through its broader creative play history and sells themed packs; Miga has toys, shopping and creative props. We must match the basic expectation and exceed it with items that remain playable across locations.

**What IMAGINIA must do better:** The toy store is connected to a cross-city toy ecosystem: test an item, customize it, take it home, use it in a playable room/park activity, repair it later in Maker Studio and give it as a gift to a known character.

Recheck current official competitor updates before production. Competitor presence is not a reason to omit a feature; it sets the minimum quality and feature expectation. Our differentiation must be proven in depth, cross-space continuity, visual quality and persistent outcomes.

## 3. Zones

1. Shopfront and toy display windows.
2. Doll and character-customization bench.
3. Building and construction table.
4. Board-game and puzzle corner.
5. Test/play area.
6. Gift wrapping and pickup counter.

## 4. Cast and daily schedules

Toy-store owner, toy maker, shop assistant, child visitors and known family/neighbors. Staff have individual shifts and distinct safe interactions.

Every recurring named character needs an individual, data-driven routine and safe child-initiated interactions. Reuse the shared schedule resolver; do not give all staff the same timetable.

## 5. Minimum 16 real interactions

Each listed chain must be implemented with target/action, visible feedback or animation, meaningful outcome, safe reset/cancel, persistence policy and localization keys. A hotspot, tooltip or sound alone does not count.

1. Browse themed toy shelves and inspect an item with a short playable preview.
2. Sort toys by creative play type: building, pretend, puzzle, movement or art.
3. Choose a doll base and customize its outfit from compatible preset pieces.
4. Select hair/accessories for a doll while preserving its original identity and rig.
5. Build a simple toy robot from a validated set of interchangeable modules.
6. Test the robot on a safe short track and observe its movement.
7. Build a block tower from large pieces and compare two stable shapes.
8. Assemble a picture puzzle from large pieces and place the finished image on a display card.
9. Try a board game against a scripted shop character using simple turn-taking.
10. Try a toy instrument with original sound effects and a mute option.
11. Choose a toy car and test it on a short, low-speed track.
12. Customize a kite's paper pattern and tail ribbons for later supervised outdoor use.
13. Select a gift for a known family member using a prepared preference card.
14. Choose wrapping paper, fold it around the gift and add a ribbon.
15. Write/select a prepared gift tag and attach it.
16. Collect the purchased/earned toy and add it to the inventory.
17. Place a toy in the child's home or garden and verify its interaction remains available.
18. Return a worn toy to the repair counter or Maker Studio and unlock a repaired visual state.

## 6. Story and cross-space links

Connect to H03 Teddy's Repair Clinic, H11 Little Train's Route, N07 birthday decoration, N11 Toy Cart's New Look and later community events. Do not change existing story plots.

Create at least three stable story-hook IDs and connect the venue's real interactions to them. Do not rewrite the existing 36 authored home/garden/neighbor story cards.

## 7. Persistent world memory

Toy collection IDs, doll appearance presets, robot blueprints, puzzle completion, gift records and toy condition/repair outcome. Purchased items are in-game only; no real money for progression or home/property.

Save only meaningful state IDs and compact changes. Do not store unlimited dialogue or transient animation frames.

## 8. Art and asset production

Bright but curated specialist toy-store design: clear display islands, modular toy assets, a doll-making bench, build lab, board-game table and gift station. Every toy is a separate asset or assembled state, not a static shelf illustration.

Required deliverables: standalone environment concept, separate production-ready assets, modular foreground/background layers, props with interaction states, cast sheets, animation states, audio cues and an asset manifest. Match the Figma-inspired IMAGINIA art direction. A concept image alone is not a finished location.

## 9. Safety and accessibility

No choking-size guidance for real products, no projectile toys or weapons, no gambling/randomized boxes, no paid loot or pressure upsells. Activities use safe fictional props.

All activities must support large touch targets, clear icon-led steps, optional audio, localized Arabic/English/French text and a calm no-pressure pace.

## 10. Dependencies

Home and garden for real use; Maker Studio for repair/building; community hall for gifts/events; school for optional creative projects.

Use shared city time, schedule, inventory, character, economy, interaction, story and versioned save systems. Do not create a parallel shop/health engine.

## 11. Acceptance gate

Standalone toy-store building; 16+ real interactions; at least four toy categories with playable previews; customized doll/robot state persists; items become usable in another location; gift wrap loop; no paid progression; mobile QA.

Evidence must contain: full-space screenshots, standalone entrance/exit, a complete list of 16+ interaction IDs and test results, at least one video of a full multi-step chain, cross-space use of an outcome, mobile and desktop screenshots, save/reload proof, measured performance and all remaining issues.

## 12. Claude execution order

Build this as a complete standalone location in its assigned sequence. Do not downgrade it to a sub-panel because it belongs to a district. Audit and reuse existing systems, preserve unrelated working-tree changes, and do not start the next location until this one passes the acceptance gate. Do not GitHub-push or deploy to production without explicit authorization.
