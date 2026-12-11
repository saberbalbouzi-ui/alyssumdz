# IMAGINIA — Product Vision, Competitive Strategy & Long-Term Roadmap

**Status:** Canonical product strategy  
**Established:** 2026-12-11  
**Applies to:** IMAGINIA WORLDS, DREAM CITY, IMAGINIA BOOKS, product design, game design, art direction, engineering, content production, monetization and go-to-market decisions.

> **This is the governing product direction for IMAGINIA.** Claude, its subagents, contributors and future planning documents must read and follow it before proposing or implementing product changes. A feature is not strategically valid merely because it is technically feasible.

---

## 1. North Star

**IMAGINIA is a living story world that children can make their own. Their choices change the world, its characters and their adventures; the worlds they love can later inspire personal illustrated storybooks in which they become the hero.**

The intended category is a **narrative life-simulation sandbox**: the freedom and creativity of an open-ended play world, combined with persistent consequences and playable authored adventures.

The promise to the child is:

- This is my world.
- My character and choices matter.
- The people and places I care about remember what happened.
- I can play freely, discover adventures and create stories from my imagination.

This is the strategic destination, not a claim that the current build has already achieved it.

## 2. Competitive Positioning

We study competitors to understand the standards children already experience. We do not copy their art, characters, locations, user interface, brands or proprietary content.

| Reference competitor | What to learn from it | Where IMAGINIA must create its own advantage |
|---|---|---|
| **Toca Boca World** | Open-ended pretend play, freedom to create scenes, character and home customization, breadth of places and objects. | Make play consequences persist, connect places through meaningful adventures, and let the world evolve around the child's choices. Do not enter a raw location-count race. |
| **Avatar World** | Character and home customization, visual variety, discoverable content and a visible content-update rhythm. | Build deeper character relationships, more meaningful interactions and story outcomes—not only a larger catalog of outfits and places. |
| **Miga World** | Freedom, low-pressure exploration and playful interactions without forcing one correct path. | Preserve free play while adding optional authored adventures that connect multiple places and leave lasting changes. |
| **PK XD** | A recognizable world identity, events, social play and user creativity. | Deliver a stronger single-player experience first. Do not rush into multiplayer, open chat or user-generated public spaces before safety, moderation, privacy and operating capacity are proven. |

The competitive strategy is **not** to be the biggest copy of any one competitor. It is to combine open-ended life simulation with persistent world state and playable stories, supported by a distinctive visual identity and a trusted child-and-family experience.

Competitor features and market conditions change. Refresh the benchmark before major market or launch decisions; do not treat this table as a permanent factual inventory of their latest releases.

## 3. The Five Product Pillars

### Pillar A — A World, Not a Set of Disconnected Rooms

Locations must feel like parts of one coherent place. Characters, objects, activities, events and discoveries should connect across locations.

Every location needs:
- a distinct visual identity and reason to visit;
- objects that can be meaningfully manipulated or used;
- activities that are more than a single repetitive mini-game;
- links to characters, discoveries or events elsewhere in the world.

A smaller, coherent, polished district is strategically better than many shallow rooms.

### Pillar B — Living World Memory

This is the primary product differentiation to build and validate.

The world should retain meaningful, understandable consequences of play. Examples:
- a rescued animal becomes a familiar visitor;
- a planted seed grows over time;
- a repaired or decorated place remains changed;
- a character remembers that the child helped them and offers a new interaction;
- a completed event leaves a keepsake or visible change;
- a discovered object, friendship or location remains part of the child's world.

Implement this initially with deterministic, authored state machines and structured local saves—not an uncontrolled AI simulation.

World Memory should cover clear, bounded state such as:
1. player identity, outfit, inventory and collections;
2. home and world customizations;
3. character familiarity, friendship stages and known interactions;
4. adventure availability, progress, choices and outcomes;
5. environmental changes and unlocked content.

Do not create fake depth by storing meaningless flags. Every persistent state must produce a visible or playable consequence.

### Pillar C — Playable Stories (IMAGINIA Adventures / Story Sparks)

Free play remains available at all times. Optional adventures add context and purpose without turning the whole product into a linear level-based game.

A strong adventure:
1. introduces a character, mystery, event or need;
2. encourages exploration across relevant locations;
3. lets the child interact, discover and make age-appropriate choices;
4. produces a visible outcome in the world;
5. gives a meaningful keepsake, unlock or new interaction;
6. remains understandable and replayable without manipulative pressure.

Example: a town festival connects the street, shops, park and home. The child helps prepare it, makes choices, takes part and sees the result remain in the world.

Prefer authored branching scenarios, reusable interaction systems and curated content. The free world must not require AI at runtime.

### Pillar D — Creation, Ownership and Personalization

The child should feel ownership of their character and environment:
- expressive, well-designed characters with varied faces, hair, clothing, accessories and animations;
- homes and rooms that can be arranged and personalized;
- meaningful props, pets, collections and keepsakes;
- simple creative tools that let children stage scenes and invent their own play.

A different color applied to the same few shapes is not meaningful variety. Character, furniture, clothing and environment collections must contain genuinely distinct designs.

### Pillar E — Trust, Safety and Child-First Design

Safety is a product advantage, not a late compliance task.

Principles:
- no third-party advertising;
- no manipulative purchasing loops, loot boxes or pressure mechanics;
- clear parent approval for purchases;
- no open chat with strangers in the initial product;
- age-appropriate content, controls and language;
- minimal collection of child data and clear parental controls;
- no use of a child's photo or personal information for book creation without appropriate parent/guardian consent;
- no public social or user-generated content systems until moderation, reporting, privacy and operational capacity are demonstrated.

The initial experience should prioritize offline-capable, single-player play. Any later online feature must justify its privacy, safety, infrastructure and moderation cost.

## 4. IMAGINIA Worlds and IMAGINIA Books

These are two distinct products under one creative universe.

### IMAGINIA WORLDS

The free core experience:
- a world children can explore, customize and revisit;
- original characters, places, activities and authored adventures;
- persistent progress and meaningful world changes;
- no AI runtime requirement for ordinary play;
- offline-capable core interactions wherever technically practical.

The free product must be genuinely enjoyable and complete as a play experience. Do not cripple its essential activities to force purchases.

### IMAGINIA BOOKS

A separate paid product:
- a child or parent selects a story genre and illustration style;
- a character based on a chosen design or an appropriately consented photo can become the hero;
- AI is used during book creation, not as a requirement for real-time gameplay;
- the result is a polished illustrated book with a realistic page-turning reading experience, save and export.

### The future bridge

After both products are independently useful, allow a child to reuse an eligible Worlds character or a familiar world theme in Books. This connection should feel natural and optional. Do not merge the products prematurely or make paid Books necessary to enjoy Worlds.

## 5. Audience and Experience Design

Use **ages 6–9 as an initial design and validation hypothesis**, not as a permanent limitation or an unsupported market claim. Validate it with parents and age-appropriate usability testing.

Design the architecture so activities, reading complexity, guidance, controls and challenge can adapt to different ages.

Organize themes around interests and play styles rather than rigid gender stereotypes. A first themed world may have a particular creative direction, but core abilities and activities should not be arbitrarily gender-locked.

The child should understand how to start playing quickly. Avoid long tutorials, dense menus and complex systems that require adult explanation.

## 6. Visual Identity and Asset Production

The current simple vector/Canvas drawings are not the final art standard for main characters or hero environments.

The Figma **“IMAGINIA Dream City - art concept lab”** bedroom concept is an early visual-quality reference: warm illustrated storybook treatment, rich but coherent detail, material texture, lighting and environmental depth. It is a concept reference—not yet a complete modular game asset pack and not, by itself, an approved final art bible.

Required production principles:
- establish an original IMAGINIA Art Bible before scaling asset production;
- maintain consistent line quality, proportions, palette, lighting, perspective and material language;
- produce characters, furniture, props and interactive objects as separate, reusable assets where interaction requires it;
- distinguish concept art from game-ready production assets;
- prepare transparent edges, pivots, layers, animation states, atlases and metadata systematically;
- create and review assets at actual phone resolution;
- record generation source, license, dimensions, export settings and cost for generated assets;
- never use competitor assets or unlicensed third-party material.

Claude's role is to coordinate and automate the art/engineering pipeline, not to pretend that procedural SVG or code-drawn primitives equal professional illustration. Use image-generation and specialist art/animation tools where they materially improve output. Verify their real availability, access, cost and licensing.

Potential tools are candidates, not mandates: Figma for concept/layout and asset organization; an image-generation service such as Gemini for original visual assets; Blender for 2.5D or 3D-assisted production; Spine or another rigging tool for character animation; Aseprite or equivalent for frame-based assets. Select tools based on the actual asset requirement and export compatibility.

## 7. Technical Direction

Do not migrate engines because a tool is fashionable. Benchmark the current Canvas/React implementation against suitable candidates (for example Phaser or PixiJS; consider Godot only if its deployment and performance trade-offs are acceptable).

Use the same production-quality sample scene and assets for comparison. Evaluate:
- touch input and mobile browser compatibility;
- frame stability and memory on mid-range devices;
- load time and asset delivery;
- camera, depth sorting and animation;
- character customization and modular clothing;
- scene authoring and content-pipeline efficiency;
- offline capability and persistence;
- accessibility, localization and long-term maintainability.

Choose the smallest technical system that can reliably deliver the required product quality and scale. Migrate only when a measured benefit outweighs migration cost and risk.

## 8. Roadmap and Priority Order

### Phase 0 — Foundation and capability proof
- establish the Art Bible and competitor benchmark;
- audit Claude's real capabilities, connected tools, installed software, Skills and asset-generation access;
- establish an auditable asset pipeline and cost record;
- benchmark the current engine against alternatives;
- do not scale production until the pipeline is proven.

### Phase 1 — Golden Slice
Produce one end-to-end, production-quality sample that demonstrates the intended product:
- a distinctive, expressive main character;
- a richly illustrated, modular home environment;
- a connected outdoor location such as a street or park;
- one memorable supporting character or animal;
- several meaningful interactions;
- one short, multi-step adventure;
- at least one persistent world consequence;
- mobile-first play, save/reload and performance evidence.

The Golden Slice must be playable, not merely a beautiful Figma presentation or a flat background image.

### Phase 2 — First Living District
Turn the Golden Slice into a coherent, polished first world. Reuse the proven character, environment, interaction and persistence systems. Expand the locations and activities only when they meet the quality gates.

The existing Dream City locations are a content inventory and technical foundation, not a requirement to ship every location at the same time or at the same quality level. Prioritize the most coherent, valuable subset; bring the remaining locations up to the same standard before presenting them as finished content.

### Phase 3 — Content engine and expansion
Build repeatable production for:
- new characters and character variants;
- furniture, clothing, props and pets;
- new rooms and locations;
- authored adventures and events;
- seasonal content and meaningful collections.

Content quantity must grow without diluting visual quality or creating an unsustainable update burden.

### Phase 4 — Family validation and launch
Test with families and children only with appropriate parent/guardian consent and privacy safeguards. Validate comprehension, joy, discovery, voluntary return, device performance, accessibility and parent trust. Launch in controlled stages, then expand languages and markets based on evidence.

Initial language architecture should support Arabic, English and French without hard-coding interface direction into the world art. Expand localization based on audience and operational readiness.

### Phase 5 — IMAGINIA Books
Develop and launch Books as a separate paid product after the Worlds experience and its production pipeline are validated. Add an optional Worlds-to-Books bridge later.

### Phase 6 — Social capabilities (not an initial dependency)
Only consider social, multiplayer or public creation features after the product has a demonstrated audience and the team can provide robust safety, moderation, privacy, reporting and ongoing operations. Do not make social networking a prerequisite for success.

## 9. Product Metrics

Do not equate technical test success, number of screens, number of assets or time spent with product-market success.

Establish baselines through appropriate, privacy-conscious testing. Measure:
- activation: whether a child reaches meaningful play without confusion;
- first-session discovery: whether the child finds and uses several meaningful interactions;
- adventure completion and whether outcomes are understood;
- world-memory proof: whether a prior action visibly changes a later visit;
- voluntary return and retention cohorts (for example D1, D7 and D30);
- stability, loading and frame performance on representative devices;
- parent/guardian trust and satisfaction;
- sustainable content-production cost and time per accepted asset/location/adventure.

Use the minimum data needed. Do not build invasive tracking or collect sensitive child information to improve metrics. A longer session is not automatically a better session.

## 10. Feature Decision Gate

Before implementing a significant feature, Claude must answer:

1. Which product pillar does it strengthen?
2. What child-visible value does it create?
3. How is it meaningfully different from a competitor's existing feature?
4. Does it deepen the connected world, character relationships, creativity or playable stories?
5. Can the current toolchain produce it at the required visual and technical quality?
6. What are its asset, engineering, device-performance, maintenance and operating costs?
7. Does it create privacy, safety, monetization or moderation risks?
8. How will we test whether it works and whether children value it?

Prioritize work in this order unless evidence justifies a change:
1. distinctive art direction and character/environment quality;
2. a polished, joyful core play loop;
3. persistent world state with visible consequences;
4. connected authored adventures;
5. first-world quality and family validation;
6. scalable content production and expansion;
7. Books integration;
8. social/multiplayer capabilities, only when justified.

Reject features that add surface complexity without strengthening the strategy.

## 11. Explicit Non-Goals

Until the relevant product evidence and capabilities exist, do not:
- chase competitors by raw location, character or item count;
- copy their visual identity or content;
- ship beautiful but non-interactive concept images as finished gameplay;
- use primitive code-drawn shapes as the final art for hero characters and key environments;
- add AI runtime to the free Worlds experience;
- introduce multiplayer, open chat or public user-generated content prematurely;
- add manipulative monetization, loot boxes or forced engagement loops;
- expand to many locations before the Golden Slice proves the art and gameplay pipeline;
- claim global competitiveness based on unit tests or technical completion alone.

## 12. Governance — Mandatory for Claude and Contributors

1. Read the root `CLAUDE.md` and this strategy before any IMAGINIA/Dream City/Books planning or implementation.
2. Treat this file as the canonical product direction. Update it only when the product owner explicitly changes the strategy.
3. Every substantial proposal, task plan and completion report must identify the pillar it advances and the evidence that supports it.
4. When a request conflicts with this strategy, explain the conflict and recommend the strategically consistent approach. Do not silently drift.
5. A later explicit decision from the product owner can change this document; record the decision and update the strategy rather than maintaining contradictory instructions.
6. Protect unrelated working-tree changes. Inspect Git status before work; use an isolated branch or worktree when appropriate.
7. For Dream City, local integration may be performed only within the owner's current authorization. Do not push to GitHub or deploy to production without explicit authorization for that action.
8. Report what was actually built and tested. Distinguish concept art, production assets, playable implementation, automated tests, physical-device tests and market validation.
9. Never claim that IMAGINIA is better than a competitor without comparative evidence. The goal is to build and prove a differentiated product.

---

## Strategic North Star — One-Sentence Test

**Every major decision must make IMAGINIA more beautiful, more alive, more personal or more story-rich—without sacrificing child safety, play freedom, performance or sustainable production.**

If a proposed feature does none of these, it is not a priority.
