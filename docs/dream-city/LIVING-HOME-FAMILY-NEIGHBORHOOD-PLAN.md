# IMAGINIA DREAM CITY — Living Home, Family & Neighborhood Plan

**Status:** Approved product scope and implementation blueprint  
**Established:** 2026-12-12  
**Governing strategy:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Applies to:** Home simulation, rooms, family members, pets, daily schedules, story hooks, neighborhood, visits, property progression, persistence and content production.

> **Important:** This document defines the accepted product scope and the implementation plan. It does not claim the features are already built. The current repository and playable build must be audited before anything is marked implemented or verified.

---

## 1. Product Goal

Dream City evolves into a warm, richly illustrated family-life simulation inside a connected neighborhood.

The child can:
- live in a detailed home with distinct rooms and meaningful interactions;
- choose a family configuration with members of different ages and pets;
- encounter family members following understandable daily routines;
- discover safe interactions and story-hook points throughout the home;
- later visit neighbors, discover other families and progress through an earnable property ladder;
- retain meaningful changes in one coherent save.

The differentiator remains **Living World Memory**: the world remembers meaningful play and responds visibly. The simulation must stay lightweight, authored, deterministic, safe and understandable. This is not a demand for a heavy, continuously running life simulator.

## 2. Product Scope and Roadmap at a Glance

The required roadmap is:

- **Phase A — Home and Garden:** house spaces, room art, 15+ meaningful interactions per room, family roster and body archetypes, individual daily schedules, pets, day/night lighting, shared save/memory architecture, plus the supplied home and garden adventures.
- **Phase B — Adventure integration and expansion:** implement and polish the supplied 36 story cards in the shared story system. Home and garden cards become playable with Phase A locations; neighbor cards are authored now and activate when Phase C neighborhood dependencies exist. Do not ask the owner to create this content again.
- **Phase C — Neighborhood:** street frontage, at least eight neighbor families, visit system, apartment and townhouse progression, and neighborhood activities.
- **Phase D — Villas and Mansions:** villa with pool, mansion/palace, larger properties, additional spaces and advanced customization. Properties remain unlockable through gameplay only.

Do not start all phases simultaneously. Respect dependencies and quality gates.

---

## 3. Phase A — Complete Home and Garden

### 3.1 Required rooms and spaces

The home scope contains:

1. Entry hall / foyer.
2. Staircase.
3. Corridor / landing.
4. Living room — three selectable design styles.
5. Kitchen.
6. Dining room / dining area.
7. Bathroom.
8. Parents' bedroom.
9. Study / learning room.
10. Laundry room.
11. Balcony.
12. Guest room.
13. Storage room.
14. Child's bedroom, preserving and upgrading the existing bedroom concept.
15. Connected garden / home exterior area.

The three living-room styles are three coherent visual/furnishing variants on a shared room and interaction system unless testing proves a different architecture is necessary. Do not duplicate the entire simulation for each style.

### 3.2 Minimum interaction requirement — mandatory

**Every room and named space must have more than 15 real, distinct interactions (at least 16 accepted interaction chains).**

This includes the foyer, staircase, corridor, each living-room style as a design variant, kitchen, dining area, bathroom, parents' bedroom, study, laundry, balcony, guest room, storage, child's bedroom and garden.

An interaction only counts when the player performs an action and receives a visible response plus a meaningful result or state change. A decorative hotspot, a tooltip, sound alone, a color change, or multiple versions of the same button do not count as separate interactions.

Each interaction definition must include:
- target and player action;
- prerequisites, if any;
- visible feedback, animation or action steps;
- result or state change;
- character/object response when relevant;
- safe cancellation/reset path;
- persistence policy;
- optional story-hook ID;
- localization key.

Examples explicitly required:
- **Cooking:** visible multi-step preparation, mixing, cooking and serving; objects and ingredients respond to the sequence.
- **Bathroom:** safe, playful bath routine with visible water/foam/bubbles, rinsing and cleanup. No unsafe water or appliance behavior.
- **Laundry:** sorting/loading, a safe program choice, starting a cycle, visible progress and finished clothes.
- **Grandmother call:** a prewritten, age-appropriate call/conversation with authored choices or responses; no open-ended online chat.

Build reusable interaction primitives (pick up, place, open, close, wash, mix, cook, serve, sit, read, switch on/off, call, play, feed, water, clean, etc.) and author genuinely distinct sequences for each room. Reuse code, not identical content disguised as variety.

### 3.3 Shared lighting and time of day

All home spaces must use a shared world clock and coherent lighting states:
- morning;
- daytime;
- evening;
- night.

Lighting changes must be visible in windows, exterior views, lamps, room ambience and relevant environmental effects. Allow player-controlled practical lights where appropriate.

The clock is game-time, not real-world time. Recommended default: pause world-time while the application is closed or suspended. Do not create missed rewards, penalties, guilt or pressure to return at a particular time. A sleep/rest interaction may advance to morning where appropriate. Set day-cycle duration through playtesting, not arbitrary assumptions.

### 3.4 Story hooks and prepared adventures

Every room must expose stable, named story-hook attachment points. The story content itself is already prepared in docs/dream-city/DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md.

Implementation requirements:
- define hook IDs, room references, trigger types and state conditions;
- connect the supplied story beats to the appropriate room interactions;
- use the 36 authored cards as the source of truth: H01–H12 (home), G01–G12 (garden), N01–N12 (neighbors);
- build a typed story registry and validation, plus scene/beat/choice/outcome data;
- do not replace the supplied plots with generic fetch quests or invent a different story set;
- expand the supplied beats into short, safe, prewritten dialogue and visible actions while preserving their premise and ending;
- home and garden stories can be implemented with Phase A; neighborhood stories remain in the same catalog and activate when Phase C locations and families are available;
- do not expose empty or placeholder story prompts to the child.

The 36 story cards are prepared product content, not deferred ideas. Claude is responsible for implementation and testing, not for asking the owner to author them again.

---

## 4. Family System

### 4.1 Household size and roles

Target: approximately **8–10 human family members per selected household**, with pets additional. Recommended default is to count the playable child as one of the 8–10; record this as a product assumption and surface it for owner confirmation only if it changes implementation.

The family library must support different coherent household configurations. Reference roles include:
- mother;
- father;
- grandmother;
- grandfather;
- teenage brother;
- baby sister;
- uncle or aunt;
- playable child;
- optional additional sibling or relative to reach the selected household size.

Do not force every role into every family preset. Let the child choose from varied family configurations. A household should feel like a family, not a character catalog dumped into one room.

### 4.2 Family diversity

Create multiple selectable household patterns, not only recolors of one family. Include, naturally and respectfully:
- a family with a hijab-wearing mother;
- a child who wears a hearing aid;
- different age compositions and extended-family arrangements.

The hijab is a clothing/headwear asset that fits the relevant rig. A hearing aid is a well-designed wearable accessory, correctly fitted and visible. Neither is a gimmick, limitation, joke or gameplay penalty.

Do not impose rigid gender stereotypes on activities, colors, jobs or interests.

### 4.3 Required body and animation archetypes

Do not merely scale one child sprite to represent every age. Plan distinct art/proportion and rig archetypes:

| Archetype | Requirements |
|---|---|
| Child / playable child | Upgrade the existing child base where appropriate; modular appearance and complete player animation set. |
| Teenager | Taller proportions and different limb/head ratios; a separately validated proportion profile. |
| Adult | Adult proportions, silhouettes and wardrobe compatibility. |
| Older adult | Distinct age-appropriate posture and proportions; dignified, readable movement without caricature. |
| Infant / baby | Dedicated small-body design and safe, limited animation set; never scale down the child rig. |
| Pets | Species-specific body proportions, rigs and movement; never force animals onto the human skeleton. |

For each archetype, produce reference sheets for front/side/three-quarter views as required by the side-view camera, layered asset specification, pivot points, animation states, clothing compatibility and export metadata.

### 4.4 Daily schedules — explicit mandatory requirement

**Every individual family member must have their own simple daily schedule and safe child-facing interactions.** This requirement is not optional and must not be reduced to a generic schedule shared by all family members.

Create a schedule record for every selected family member, including the playable child's household relatives and any pets that use routine behavior. Use broad game-time blocks such as:
- morning;
- daytime;
- afternoon / after-school;
- evening / family time;
- night / rest.

For each individual define:
1. the activities they commonly do in each applicable time block;
2. their usual room/location;
3. their idle/alternative activity if the preferred location is unavailable;
4. safe interactions the child can initiate;
5. the character's visible response or short animation;
6. any state/relationship change worth saving.

Schedules should make each member feel distinct. Do not give every adult and child the same timetable with only the room name changed.

Examples:
- mother: a small selection of household, work/creative or relaxation activities;
- father: a distinct mix of work, home and family activities;
- grandmother/grandfather: reading, gardening, storytelling through prewritten dialogue, hobbies and family time;
- teenage sibling: study, hobby, music or leisure activities;
- baby: supervised rest, gentle play and care states;
- aunt/uncle: visits and occasional shared activities;
- pet: species-appropriate rest, play, exploration and supervised care.

These are examples, not rigid gender roles. Family setup and character personality should influence the schedule.

**Safe interactions:** greeting, waving, asking a prepared question, reading/drawing together, a harmless household task, a simple game, gentle supervised pet care, or a short prewritten conversation. Baby interactions must remain gentle and supervised. Do not ask the child to manage adult responsibilities.

Safety and play-freedom rules:
- schedules never block the child's intended interaction;
- no character guilt, punishment or sadness because the child did not visit;
- no missed-reward loops or pressure to check in at a particular time;
- the world clock pauses when the app is closed/suspended by default;
- no open-ended stranger chat or unmoderated user-generated dialogue;
- prewritten conversations are age-appropriate, localized and finite.

### 4.5 Pets

Pets are additional household members and should be available in a small, polished set first. Each species needs:
- its own visual and animation rig;
- a compact routine;
- readable reactions;
- safe interactions such as play, feeding and gentle care;
- bounded persistent state.

Do not run continuous pet-needs simulation while off-screen.

---

## 5. Phases C and D — Neighborhood and Properties

### 5.1 Phase C: connected neighborhood

Build:
- a recognizable street frontage and connected exterior;
- **at least eight neighbor families**, each with a distinct identity and household setup;
- visibly different homes and decorations;
- child-initiated visits;
- simple visit availability based on lightweight schedules;
- safe interactions and optional neighborhood activities.

A neighbor family is not a crowd of fully simulated NPCs at all times. Only the current playable location and a small bounded set of visible characters need full animation and interaction. Other households remain compact data records until visited or relevant.

The neighborhood shares the same character, schedule, time, interaction and persistence architecture as the home.

### 5.2 Property progression

The property ladder is:
1. apartment;
2. townhouse / terraced house;
3. villa with swimming pool;
4. mansion / palace.

Phase C introduces the neighborhood and the first property progression appropriate to the neighborhood, including apartment and townhouse. Phase D introduces the villa/pool and mansion/palace.

**All property upgrades and purchases are earned through gameplay only. Real-money purchases are prohibited for this progression.** No paid shortcut, premium-currency conversion or loot-box mechanism may unlock these properties.

Do not set final prices before measuring the actual reward rate and intended play cadence. Prices must be balanced using earned in-game currency only.

Pool interactions must be safe, age-appropriate and supervised in presentation. Do not depict dangerous or unsupervised pool behavior.

---

## 6. Unified Architecture

Home, family, pets, schedules, story hooks, neighborhood visits and properties must share one domain model and one versioned save. Do not implement separate clocks or save systems per room.

### 6.1 Logical modules

1. **World Clock & Lighting** — game-time, day phase, lighting state.
2. **Household Registry** — selected family preset, member identities and household membership.
3. **Character Runtime** — location, pose, activity and appearance.
4. **Schedule Resolver** — resolves each individual's activity from their own schedule and world-time.
5. **Interaction Engine** — reusable action chains, prerequisites, animation steps and outcomes.
6. **Room Catalog** — room definitions, design variants, furniture, interactables and story hooks.
7. **Story Hook Registry** — stable trigger IDs and conditions; no actual story content in Phase A.
8. **Pet Runtime** — species, location, activity and bounded care/play state.
9. **Neighborhood Directory** — neighbor family presets, property references and visit availability.
10. **Property & Economy** — property tiers, earned currency, unlock conditions and customization.
11. **World State / Save** — authoritative, versioned persistent state.
12. **Presentation Layer** — rendering, animation, audio, lighting and touch controls; no business rules.

Reuse existing Dream City reducer/catalog/save conventions where sound. Do not create a parallel state store.

### 6.2 Daily-schedule data model

Each family member has an individual schedule definition with:
- stable character/member ID;
- schedule profile or authored schedule data;
- broad time blocks;
- target activity and location;
- permitted interactions by time block;
- fallback activity;
- animation/pose cue;
- optional schedule-specific story-hook condition.

The resolver should be deterministic and data-driven. Resolve at time-block transitions or meaningful events, not on every render frame.

Visible/nearby characters receive full runtime animation. Off-screen residents are resolved to a compact current activity/location record; do not simulate their continuous movement or physics. Schedule logic must never prevent a child from initiating a safe interaction.

### 6.3 Interaction data model

Each interaction defines:
- stable interaction ID;
- room and target IDs;
- prerequisites;
- action steps and animation cues;
- resulting state changes;
- optional earned in-game reward;
- persistence policy;
- optional story-hook IDs;
- localization keys;
- safe cancellation/reset behavior.

Keep reusable primitives separate from authored room-specific sequences.

### 6.4 Save and memory boundaries

Preserve existing save compatibility using explicit schema versions and migrations. Never silently discard the existing player's Dream City save.

Persist authoritative state only:
- schema version and player/profile;
- selected family configuration and member IDs;
- member appearances and meaningful relationship/progress states;
- property tier and player room layouts/customizations;
- owned furniture, clothing, inventory and earned currency;
- pet identity and bounded state;
- world clock phase/state;
- room changes that should survive;
- unlocked neighbors/property states;
- later, Phase B adventure completion and story outcome IDs.

Do not persist:
- full asset images or duplicate catalog definitions;
- per-frame movement/animation data;
- unbounded dialogue transcripts;
- every schedule tick or transient particles/effects;
- unlimited history of trivial events.

Use stable IDs into content catalogs and compact deltas for customizations. Story memory should be compact flags/outcome IDs, not free-text logs.

Memory/runtime boundaries:
- current room and nearby relevant objects get detailed interaction state;
- visible/nearby characters get full animation state;
- inactive residents and neighbor households resolve from compact schedule/activity records;
- release irrelevant room assets and transient effects when safe;
- profile actual memory and frame cost on representative phones before setting hard caps.

Do not invent arbitrary caps that risk deleting user progress. Only prune reconstructible transient/debug data, never selected family, owned assets, home layout or meaningful outcomes.

### 6.5 World-time policy

- one shared four-phase clock: morning, day, evening and night;
- the same clock drives lighting and individual character schedules;
- pause while app is closed or suspended by default;
- no missed rewards or penalties;
- optional sleep/rest interaction can advance the clock;
- determine cycle duration with playtesting.

---

## 7. Production Plan and Dependencies

Execute in this dependency order:

1. **Repository and save audit:** inspect current Dream City code, save schema, migration logic, current rooms and systems. Mark the existing implementation accurately before changing it.
2. **Art/character foundation:** finalize the Art Bible using the Figma bedroom concept as an early visual reference; produce child, teen, adult, older-adult, infant and pet design/rig specifications.
3. **Shared architecture:** define the versioned world state, household registry, individual schedules, clock/lighting, interaction definitions and story-hook schema.
4. **Asset pipeline:** establish repeatable production/export for room backgrounds, modular architecture, furniture, props, characters, animation and metadata. Track tool use, licences, resolution and generation costs.
5. **Room production:** build spaces with modular art assets, meaningful 16+ interaction chains per room and mobile-first visual review.
6. **Family production:** add household presets, archetypes, individual daily schedules and safe interactions; validate each schedule with automated and visual tests.
7. **Integration:** connect rooms, family, pets, time, lighting, hooks and save migrations.
8. **Phase A validation:** verify all rooms, 16+ interactions per space, schedules for each family member, safety rules, day/night states, persistence, performance and visual quality on phone and desktop.
9. **Story implementation:** implement the supplied 36 authored story cards. Home and garden adventures are part of the Phase A playable scope; neighbor cards are prepared now and activate when Phase C dependencies exist. Do not defer content authoring or ask the owner to recreate it.
10. **Phase C later:** add street, 8+ neighbor families, visits, apartment and townhouse.
11. **Phase D later:** add villa with pool and mansion/palace, with earned-only progression.

Do not parallelize tasks that depend on unfinished schemas or art standards. Parallel work is appropriate for independent asset production and room content after shared IDs, visual standards and interaction contracts are agreed.

---

## 8. Roadmap and Acceptance Gates

### Phase A — Home and Garden

Accepted scope:
- all listed home spaces;
- three living-room visual styles;
- 16+ real interactions per room/space;
- household roster and diverse family presets;
- distinct child, teen, adult, older-adult and infant art/rig archetypes;
- pets with species-appropriate behaviors;
- **individual daily schedules for every family member** and safe child interactions;
- morning/day/evening/night lighting;
- story-hook attachment points in every room, but no authored stories or seeds;
- shared versioned save and bounded memory/scheduling architecture.

Phase A is accepted only when:
- an interaction inventory proves 16+ distinct qualifying interactions for every room/space;
- schedule sheets/data exist for each family member and show distinct daily routines;
- safe interactions are playable and do not depend on a schedule window;
- key room interactions have visible action steps and outcomes;
- save/reload preserves intended state and migrates old saves safely;
- time and lighting are coherent across rooms;
- the 36 supplied story cards are connected to valid room hooks; home/garden stories are playable or have an evidenced implementation plan tied to Phase A room dependencies, and neighbor stories are in the catalog for Phase C activation;
- representative phones meet measured performance and memory budgets;
- visual evidence and gameplay video demonstrate production-quality execution.

### Phase B — Adventure integration and expansion

The content is already authored in docs/dream-city/DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md:
- 12 home story cards (H01–H12);
- 12 garden story cards (G01–G12);
- 12 neighbor story cards (N01–N12);
- 36 total, exceeding the requested minimum of 30.

Implement the story engine and make home/garden stories playable as their Phase A rooms become ready. Keep neighbor stories in the catalog and activate them when Phase C street, families and visits exist. Each story must have 3–6 playable beats, concise finite dialogue, visible feedback and a persistent outcome. The content must not be rewritten or replaced by generic tasks.

### Phase C — Neighborhood

- street frontage;
- eight or more neighbor families;
- family identities and simple schedules;
- visits and safe interactions;
- apartment and townhouse progression;
- persistence and economy tests.

### Phase D — Villas and Mansions

- villa with pool;
- mansion/palace;
- additional rooms and customization;
- earned-only property progression;
- safety and performance validation.

---

## 9. Ordered Decisions and Assumptions

Do not interrupt implementation for every minor choice. Make safe, reversible choices and record the following decisions in the status board with recommendation, evidence, impact and whether owner input is truly blocking.

1. **Household count:** recommended 8–10 humans including the playable child; pets additional.
2. **Initial family presets:** recommend several coherent combinations rather than one mandatory family. Owner confirms final preset count and roster representation.
3. **World-day duration:** recommend a relaxed, pause-when-closed cycle; select exact duration after playtesting.
4. **First art/rig pipeline:** compare modular 2D rigging and frame-based alternatives using one child and one adult archetype; select based on fidelity and production cost.
5. **Room interaction inventory:** Claude proposes the actual 16+ interaction chains per space, then audits them against the definition of a real interaction.
6. **In-game property prices and reward rate:** defer exact pricing until the earned-currency economy has measured rates.
7. **Neighbor schedule detail:** recommend lightweight schedule profiles; full simulation is not required.
8. **Tool licensing and generation budget:** record actual tool, plan, cost and export rights before scaling asset production.

Only decisions that materially change product identity, safety, architecture or material cost should be escalated. Present recommendations, not open-ended questionnaires.

---

## 10. Status Dashboard — Mandatory Living Record

Maintain a dashboard at the end of this document or in a linked machine-readable file. Update it after each implementation batch. A scope decision must never be mistaken for implementation.

### Status definitions

- **ACCEPTED SCOPE:** product owner requirement recorded.
- **DESIGNED:** implementation/art/data specification exists and is reviewed.
- **IMPLEMENTED:** code/assets are present in the target branch.
- **TESTED:** automated or manual tests actually ran; record command/device/result.
- **ACCEPTED:** all relevant quality gates passed with evidence.
- **REJECTED:** deliberately excluded by the product owner or strategic rules.
- **DEFERRED:** intentionally assigned to a later phase.
- **BLOCKED:** exact dependency and responsible action recorded.

### Initial dashboard

| Workstream | Scope | Current plan status | Completion evidence required |
|---|---|---|---|
| Existing Dream City baseline | Audit current rooms, save, character and interactions | BLOCKED pending source audit | File inventory, build/test results, save compatibility report |
| Art Bible and room pipeline | Storybook visual identity and modular assets | ACCEPTED SCOPE / DESIGN REQUIRED | Art Bible, approved asset samples, export pipeline |
| Entry/stairs/corridor | 16+ real interactions each | ACCEPTED SCOPE / NOT VERIFIED | Interaction inventory, playable recording |
| Living room styles (3) | Three art variants with coherent interactions | ACCEPTED SCOPE / NOT VERIFIED | Three in-game views and interaction tests |
| Kitchen and dining | 16+ real interactions each | ACCEPTED SCOPE / NOT VERIFIED | Step-based cooking and dining demonstrations |
| Bathroom | 16+ safe interactions | ACCEPTED SCOPE / NOT VERIFIED | Visible bubbles/routine and safety checks |
| Parents' bedroom | 16+ interactions | ACCEPTED SCOPE / NOT VERIFIED | Playable interaction inventory |
| Study | 16+ interactions | ACCEPTED SCOPE / NOT VERIFIED | Playable interaction inventory |
| Laundry | 16+ interactions | ACCEPTED SCOPE / NOT VERIFIED | Visible complete laundry cycle |
| Balcony | 16+ interactions | ACCEPTED SCOPE / NOT VERIFIED | Playable interaction inventory |
| Guest room and storage | 16+ interactions each | ACCEPTED SCOPE / NOT VERIFIED | Playable interaction inventories |
| Child's bedroom and garden | Preserve/upgrade plus 16+ interactions each | ACCEPTED SCOPE / SOURCE AUDIT REQUIRED | Before/after, playable interactions |
| Family library | 8–10 humans, varied household presets and pets | ACCEPTED SCOPE / NOT VERIFIED | Character catalog and family-selection flow |
| Body/rig archetypes | Child, teen, adult, older adult, infant, species-specific pets | ACCEPTED SCOPE / DESIGN REQUIRED | Model sheets, rigs and animation coverage |
| Individual daily schedules | One unique schedule per family member | ACCEPTED SCOPE / NOT IMPLEMENTED UNTIL PROVEN | Schedule data, per-member test matrix, visible routine recording |
| Safe family interactions | Safe child-initiated activities and prewritten dialogue | ACCEPTED SCOPE / NOT VERIFIED | Interaction/safety test matrix |
| Shared time and lighting | Morning/day/evening/night | ACCEPTED SCOPE / NOT VERIFIED | Cross-room visual and clock tests |
| Story-hook infrastructure | Hook IDs and typed registry only | ACCEPTED SCOPE / NOT IMPLEMENTED UNTIL PROVEN | Hook schema and validation |
| Story content | 36 prepared cards: 12 home, 12 garden, 12 neighbor | DESIGNED / IMPLEMENTATION REQUIRED; neighbor activation depends on Phase C | Story catalog, 3–6 playable beats each, dialogue, outcomes and tests |
| Neighborhood street | Street frontage and connected exterior | DEFERRED TO PHASE C | Playable street |
| Neighbor families | 8+ distinct families and visits | DEFERRED TO PHASE C | Catalog, visits and schedule tests |
| Apartment/townhouse | Earned-only progression | DEFERRED TO PHASE C | Economy and unlock tests |
| Villa with pool/mansion | Earned-only progression | DEFERRED TO PHASE D | Playable property and safety/economy tests |
| Unified save/memory architecture | Shared versioned model and bounded runtime | ACCEPTED SCOPE / SOURCE AUDIT REQUIRED | Migration tests, memory profiling, reload evidence |
| Monetization for property ladder | No real-money purchases | REJECTED — PROHIBITED | Verify no payment/paid currency unlock path |

**Important:** The dashboard above records accepted requirements and initial status only. No planned feature may be marked IMPLEMENTED, TESTED or ACCEPTED without repository evidence, a real playable build and recorded tests.

---

## 11. Feature and Safety Rejections

The following approaches are explicitly rejected:
- replacing or rewriting the 36 supplied story cards, or reducing them to titles/placeholders instead of implementing their playable beats;
- counting decorative hotspots, color changes or repeated variants as 16+ interactions;
- giving every family member the same schedule;
- blocking interactions because a family member is outside a schedule window;
- running full continuous simulation for off-screen characters or all neighbor families;
- simulating real-world time while the app is closed in a way that creates missed rewards or penalties;
- persisting unlimited dialogue or per-frame state;
- making home/property progression purchasable with real money;
- using gender stereotypes to restrict activities;
- treating the hijab or hearing aid as a joke, penalty or novelty mechanic;
- treating concept art or a flat illustration as a playable, modular environment;
- scaling one child sprite to fake adult, older-adult or infant body archetypes;
- marking an interaction complete without visible feedback and a meaningful outcome.

---

## 12. Claude Execution Brief

Claude must:

1. Read `CLAUDE.md` and the governing strategy document before work.
2. Read this complete plan before implementing any home/family/neighborhood scope.
3. Audit the current Dream City branch/source and existing save before changing architecture.
4. Preserve existing good systems and all unrelated working-tree changes.
5. Create/maintain an implementation checklist and the status dashboard.
6. Implement Phase A foundations and playable home/garden scope first.
7. Create a distinct daily schedule for **every** family member, with safe child interactions. Prove this with schedule data and a test matrix.
8. Implement the 36 authored story cards in docs/dream-city/DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md: 12 home, 12 garden and 12 neighbor stories. Make home/garden stories playable with Phase A; keep neighbor stories in the catalog for Phase C activation. Do not ask the owner to write them again or replace their plots.
9. Do not begin Phase C or D production before Phase A acceptance, except for architecture stubs that are necessary and do not create premature content.
10. Use specialized tools for professional art and animation; do not substitute primitive procedural drawings for hero assets.
11. Report actual implementation, tests, devices, videos, performance and remaining gaps truthfully.
12. Do not push to GitHub or deploy to production without explicit authorization for that action.

---

## Final Acceptance Principle

The child must feel that this is a believable, welcoming home and family—not a collection of clickable props. Family members should feel individually present through their own daily routines and safe interactions. The 36 supplied story cards must become playable adventures with visible outcomes, and each family member must have an individual daily schedule with safe child-initiated interactions. Neighborhood stories activate when their locations and families exist. Neighborhood and property expansion must grow from the same coherent architecture.

**Build the home, family routines and home/garden adventures first; then activate the prepared neighbor adventures alongside Phase C neighborhood content, followed by Phase D properties.**
