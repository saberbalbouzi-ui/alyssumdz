# IMAGINIA — City Spaces & New Worlds Master Roadmap

**Status:** Canonical expansion map and sequential production order  
**Established:** 2026-12-12  
**Governing product strategy:** IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md  
**Related plans:** LIVING-HOME-FAMILY-NEIGHBORHOOD-PLAN.md; DAILY-SCHEDULES-AND-36-PLAYABLE-STORY-CARDS.md

## 1. Purpose and terminology

This roadmap defines two levels of expansion:

- **City Spaces:** destinations inside the connected Dream City. They share the city clock, character/family registry, schedule resolver, inventory, currency, story engine, neighborhood memory and one versioned save.
- **Worlds:** independent themed environments beyond Dream City. Each has its own map, visual identity, cast, routines, activities, discoveries and story arcs, while reusing common player identity, interaction systems, inventory foundations, localization, accessibility, safety and save infrastructure.

A shop or room is not a World. A World must offer a distinct setting, cast, visual language, mechanics and reasons to explore beyond one destination.

## 2. Competitive review that informs this roadmap

Review date: 12 December 2026. This is a product-planning snapshot, not a permanent inventory of competitor content.

| Competitor | Verified positioning / content signals | Strategic implication for IMAGINIA |
|---|---|---|
| Toca Boca World | Official game page advertises 90+ locations, 500 characters, character/home creation, secrets, hotel, beach, restaurants and dog daycare. Its official web shop lists a three-level Mall with food court, a pet adoption center and multiple homes/packs. | This is a broad content and quality benchmark. IMAGINIA must not omit familiar destinations; it must deliver full spaces with deeper interactions, family schedules and lasting cross-space outcomes. |
| Avatar World | Official App Store version history promotes a Hospital, City Bus, Coffee Shop, Bubble Tea Shop, Candy Store, Vet Clinic, Little Kids Clinic, Toy Store, Dentist, College, Stadium and Farm Road. The store page currently shows continued version updates. | Direct proof that health, bakery/café-style retail and toy retail are important content categories. These must be present in IMAGINIA as fully playable destinations, not reduced to small corners. |
| Miga World | Google Play promotes avatar customization, apartments, restaurants, convenience stores, toy/food/clothing shopping and regular location/character/pet updates. The current listing shows 50M+ downloads and an update dated 26 Nov 2026. | Its breadth and free-play expectation must be matched. We must add greater interaction depth and meaningful continuity, not remove standard life-simulation spaces. |
| PK XD | Official/store descriptions promote open-world social play, character and home customization, pets, mini-games, events and PK XD Builder; the store listing also describes houses with pools and player-created venues. | We should match the breadth of creative activities and pets while initially exceeding it in authored single-player family/world memory; social play is a later decision, not a reason to leave city spaces missing. |

### Competitive sources

- Toca Boca official game page: https://www.tocaboca.com/toca-boca-world
- Toca Boca official web shop (Mall, adoption center and homes): https://webshop.tocaboca.com/
- Avatar World official App Store version history: https://apps.apple.com/ae/app/avatar-world/id1635318586
- Avatar World official Google Play listing: https://play.google.com/store/apps/details?id=com.pazugames.avatarworld
- Miga World official Google Play listing: https://play.google.com/store/apps/details?id=com.miga.world
- PK XD official site: https://en.playpkxd.com/
- PK XD official Google Play listing: https://play.google.com/store/apps/details?id=com.movile.playkids.pkxd

### Conclusions — non-negotiable

1. Competitor presence is a **market-expectation signal**, not a reason to remove a destination. IMAGINIA must meet the expected breadth of a complete life-simulation world.
2. Health center/hospital, dental care, toy store, bakery and café are required full playable destinations. A map district may group their icons, but each building keeps its own environment, cast, schedule, at least 16 real interactions, art, story links, save state and acceptance test.
3. Do not copy competitors' art, brands, characters, storylines or UI. Compete by matching their breadth and exceeding them in interaction depth, persistent consequences, family/neighbor routines, authored adventures and cross-space continuity.
4. Do not claim competitors lack stories or customization: Toca and Avatar promote story creation/quests; Miga promotes customization and free play; PK XD promotes social creativity and building.
5. IMAGINIA's differentiator remains the combination of family/neighborhood life, individual daily routines, a world that remembers meaningful actions, and optional playable stories that connect destinations.
6. Every proposed space must answer: What value does it add beyond the competitor baseline? What does the child actually do there? What persists or connects to another space? Why would the child return voluntarily?

## 3. The City — selected destination map

The city should be organized into connected districts, not a directory of isolated buildings.

### District A — Home & Neighborhood
Governed by the detailed Home/Family/Neighborhood plan:
- Home and garden.
- Neighbor households and visits.
- Apartment and townhouse progression, then earned villa and mansion progression.

### District B — Civic Heart & Nature
1. City Street & Town Square (includes post/parcel counter and public noticeboard as sub-venues).
2. City Park & Nature Discovery.

### District C — Learning & Making
3. Learning Campus (school, science/activity rooms and classroom garden).
4. Library & Story House.
5. Art, Maker & Repair Studio.

### District D — Commercial & Personal Life
6. Shopping District & Market — a full market building for groceries, fashion, household décor and everyday shopping.
7. Bakery & Patisserie — its own standalone building, preparation rooms, oven/baking workflow, display and pickup.
8. Café & Tea House — its own standalone social venue with drink preparation, pastry service, seating and recurring visitors.
9. Toy Store & Play Lab — its own standalone shop and play/testing workshop where toys become usable elsewhere.
10. Beauty & Style Studio — upgrades the existing Beauty Salon.
11. City Hospital & Family Health Center — a complete public destination with family care, pediatric, dental, vision/hearing accessibility and wellness zones.
12. Animal Care & Pet Center — a separate animal-only destination for care, observation and adoption role-play.

### District E — Recreation & Culture
13. Sports & Recreation Center — upgrades the existing Fitness Club.
14. Community Culture & Event Hall — performance, exhibitions, celebrations and clubs.

### District F — Mobility & Expansion
15. Transit Hub & World Gateway — built last, once at least one new World is approved.

**Important:** District grouping is only for the city map and navigation. Bakery, café and toy store are not small sub-venues or menu tabs; each is a full standalone playable building with its own entrance, visual identity, staff, schedules, 16+ interactions, stories, persistence and acceptance gate. The hospital/health center is also a full destination and is not replaced by the school first-aid corner or pet center.

The existing City Street, City Park, My School, Shopping Mall, Beauty Salon and Fitness Club are baseline implementations to audit and upgrade—not finished destinations accepted merely because a route or screen exists.

## 4. Sequential production order

Claude must work in this order and finish one destination before beginning the next. A destination is only complete when its art, interactions, persistence, mobile experience and tests pass.

| Order | Destination | Main dependency | Required acceptance result |
|---:|---|---|---|
| 00 | Home, family, garden and prepared adventures | Existing Dream City baseline | Home plan accepted; individual schedules work; all 36 prepared story cards have playable coverage according to location dependencies. |
| 01 | City Street & Town Square | Neighbor registry, visits, street navigation | 16+ distinct interactions; neighbor recognition; noticeboard/post counter; event outcomes persist. |
| 02 | City Park & Nature Discovery | Shared time, garden/nature mechanics | 16+ unique interactions; nature journal and park changes persist; safe observation/play. |
| 03 | Learning Campus | Character schedules, activities and portfolio | 16+ learning/role-play interactions; low-pressure activities; completed work remains visible. |
| 04 | Shopping District & Market (core building) | Inventory, wardrobe, earned-only currency, home catalog | Full grocery/fashion/home-décor destination; 16+ interactions; purchased/earned items transfer into inventory and home. |
| 05 | Bakery & Patisserie (standalone) | Food-state assets and interaction sequences | Own entrance/environment/cast; 16+ interactions; visible prepare/proof/bake/decorate/package/serve loops. |
| 06 | Café & Tea House (standalone) | Bakery supply, known visitors and schedules | Own social environment; 16+ interactions; order-to-service-to-cleanup loop and remembered visitor preferences. |
| 07 | Toy Store & Play Lab (standalone) | Hybrid character assets, toy inventory, Maker Studio | Own shop and test/play zone; 16+ interactions; toys can be customized, acquired and used in other locations. |
| 08 | Beauty & Style Studio | Hybrid character system and animation rigs | 16+ styling interactions; appearance updates correctly during movement and activities. |
| 09 | City Hospital & Family Health Center | Family roster, accessibility design, safe role-play | Full health destination; 16+ care/dental/accessibility interactions; no diagnosis or frightening procedures. |
| 10 | Animal Care & Pet Center | Pet archetypes, routines and safe care interactions | 16+ interactions; adoption/visit outcomes persist and can connect to household pets. |
| 11 | Sports & Recreation Center | Character animation, touch input and activity framework | 16+ varied activities; movement/outcomes save without pressure timers. |
| 12 | Art, Maker & Repair Studio | Asset pipeline, inventory and placement | 16+ making/repair interactions; creations become usable items in home, park or community spaces. |
| 13 | Library & Story House | Story registry, collection/inventory and localization | 16+ discovery/reading/creation interactions; story archive remembers outcomes without replacing Books. |
| 14 | Community Culture & Event Hall | Event state, character schedules, maker outputs | 16+ interactions; player-created work and completed events visibly change the venue. |
| 15 | Transit Hub & World Gateway | City spaces accepted and first World selected | Clear safe travel flow; save isolation; no broken or empty destinations. |

## 5. Space acceptance contract

Every top-level destination has a separate specification file under docs/dream-city/spaces/:

- 01-city-street-and-town-square.md
- 02-city-park-and-nature-discovery.md
- 03-learning-campus.md
- 04-shopping-district-and-market.md
- 05-beauty-and-style-studio.md
- 06-sports-and-recreation-center.md
- 07-art-maker-and-repair-studio.md
- 08-library-and-story-house.md
- 09-animal-care-and-pet-center.md
- 10-community-culture-and-event-hall.md
- 11-transit-hub-and-world-gateway.md
- 12-family-health-and-care-center.md
- 13-bakery-and-patisserie.md
- 14-cafe-and-tea-house.md
- 15-toy-store-and-play-lab.md

Each destination brief must include:
- product purpose and the differentiated value versus competitors;
- zones and internal sub-venues;
- recurring cast and individual schedule roles;
- at least 16 genuinely different playable interaction chains;
- at least 3 story hooks or explicit cross-space links where useful;
- persistent outcomes and save requirements;
- original art direction and modular asset inventory;
- audio/animation requirements;
- child-safety and accessibility rules;
- dependencies, acceptance tests and evidence requirements.

An interaction counts only if the child acts on a target and gets visible feedback plus a meaningful state/result. A decorative hotspot, tooltip, sound alone, color variant or repeated button does not count.

## 6. Cross-space continuity

All city spaces reuse:
- one player identity and avatar/appearance system;
- one character/family/neighbor registry and schedule resolver;
- one world clock and lighting model;
- one inventory, wardrobe and earned-only economy;
- one interaction engine, story registry and versioned save;
- one localization, accessibility and child-safety standard.

Meaningful actions can affect another destination:
- a handmade poster appears at Town Square;
- a book borrowed from the Library can be read at home;
- a toy bought in the Market appears in the child's room;
- a repaired item can be used in a different space;
- an animal helped at the Pet Center may later visit the home if the story/household rules allow it;
- a completed community event changes the square and event hall.

Do not persist every transient action. Persist only meaningful outcomes and customizations.

## 7. Worlds — the next product level

A World is a large themed environment, not another city venue. Do not start Worlds until the City Spaces programme is coherent and the selected City destinations pass quality gates.

### Candidate Worlds for research and prototype selection

These are candidates, not a pre-approved production queue. A World must be selected using player value, distinction from competitor content, visual production feasibility, mechanics and cost.

1. **Storybook Realms** — the first prototype recommendation. Original illustrated realms where story choices visibly change locations, character routines and future scenes. Its advantage is playable narrative continuity and persistent consequences, not a generic fantasy reskin. Detailed brief: `worlds/01-storybook-realms.md`.
2. **Ocean & Living Seas** — a connected marine ecosystem with tide-state exploration and habitat restoration, not merely a beach/resort destination. Detailed brief: `worlds/02-ocean-and-living-seas.md`.
3. **Space & Science Frontier** — low-gravity spatial play and a modular robot-building system, not merely an astronaut/space theme. This candidate must exceed the sci-fi event content already promoted by PK XD. Detailed brief: `worlds/03-space-and-science-frontier.md`.
4. **Nature Expedition Atlas** — interconnected forest, wetland and meadow habitats with persistent ecological changes. Defer unless tests prove a meaningful step beyond the City Park and Ocean World. Detailed brief: `worlds/04-nature-expedition-atlas.md`.

**Not selected as a standalone World at this stage:** Cultural discovery can be explored later as carefully researched city events or a future proposal. It does not enter the current World shortlist until research proves a sustainable and respectful differentiated product case.

### Detailed World candidate briefs

Each candidate has an individual specification under `docs/dream-city/worlds/`. These are authored concepts and production gates—not authorization to start full production.

### World selection rule

Do not commit to the candidate order above. After City Spaces acceptance:
- score each candidate for new player value, distinct mechanics, art feasibility, asset cost, device performance, safety and content update burden;
- prototype one representative environment and two unique mechanics;
- compare with current competitor offerings and user testing;
- select one World for a Golden Slice;
- do not produce all Worlds in parallel.

## 8. World architecture

Shared across Worlds:
- player profile and core avatar identity;
- compatible character rigs and appearance rules;
- item/inventory framework;
- interaction and authored adventure framework;
- localization, accessibility and parental safety;
- asset pipeline, caching and performance budget;
- versioned save/migration framework.

World-specific:
- map, climate and environment;
- cast, routines and relationships;
- objects, mechanics, collectibles and local progression;
- story arcs and world-memory state.

Every World must have its own isolated state namespace beneath the shared player profile. Travel must be explicit and safe. Do not add open social portals or cross-world chat.

## 9. World launch gates

A World may enter full production only when:
1. City Spaces have reached coherent acceptance.
2. Its distinct player value is stated in one sentence.
3. A unique Art Bible and one production-quality environment sample exist.
4. At least two mechanics not present in City play are demonstrated.
5. Art, engineering, content and maintenance costs are estimated.
6. Its first slice is playable on representative phones.
7. It reuses shared systems without corrupting Dream City saves or degrading performance.

## 10. Mandatory competitor-review gate before every proposal

Before proposing a new space, feature, or World, Claude and the product lead must:
1. restate which approved IMAGINIA pillar and roadmap dependency it serves;
2. check current official competitor pages, store listings and recent update notes for comparable features;
3. distinguish verified competitor features from guesses or fan-made material;
4. state what is already common in the market;
5. define IMAGINIA's specific additional player value and persistent outcome;
6. assess production cost, toolchain capability, child safety and device performance;
7. reject or defer the proposal if it is merely a duplicate or weakens the main product direction.

The competitor review must be refreshed before every new World proposal and before materially changing the City's space order. Cite the source URLs and record the review date in the proposal.

## 11. Mandatory sequential workflow for Claude

For each destination:
1. Read the master roadmap, product strategy and its individual brief.
2. Audit the current code/assets and identify what can be reused.
3. Produce the art direction and asset inventory for that destination.
4. Implement one destination only.
5. Integrate meaningful daily routines, interaction chains, stories and persistent consequences.
6. Test every interaction chain and save/reload behavior.
7. Review visual quality at actual phone resolution and on desktop.
8. Record before/after screenshots and a representative gameplay video.
9. Update the status board with exact evidence and unresolved issues.
10. Begin the next destination only after the previous one is accepted.

Keep parallel work to independent asset production after the visual and technical contracts are frozen. Do not build all spaces at once.

## 12. Status dashboard

Initial planning states only. A brief is not implementation.

| Order | Destination | Planning state | Implementation state |
|---:|---|---|---|
| 00 | Home, family, garden and prepared adventures | SPECIFIED IN RELATED PLANS | AUDIT / IMPLEMENTATION EVIDENCE REQUIRED |
| 01 | City Street & Town Square | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 02 | City Park & Nature Discovery | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 03 | Learning Campus | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 04 | Shopping District & Market — full market building | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 05 | Bakery & Patisserie — separate building | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 06 | Café & Tea House — separate building | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 07 | Toy Store & Play Lab — separate building | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 08 | Beauty & Style Studio | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 09 | City Hospital & Family Health Center | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 10 | Animal Care & Pet Center | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 11 | Sports & Recreation Center | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 12 | Art, Maker & Repair Studio | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 13 | Library & Story House | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 14 | Community Culture & Event Hall | DETAILED BRIEF CREATED | NOT IMPLEMENTED / AUDIT REQUIRED |
| 15 | Transit Hub & World Gateway | DETAILED BRIEF CREATED | NOT IMPLEMENTED / BUILD LAST |
| W1–W4 | Candidate Worlds | INDIVIDUAL CONCEPT BRIEFS CREATED | NOT APPROVED FOR FULL PRODUCTION |

Update each row only with evidence. Use PLANNED, DESIGNED, IMPLEMENTED, TESTED, ACCEPTED, DEFERRED or BLOCKED precisely. Never equate a proposal, concept image or brief with a playable space.

## 13. Non-negotiable rules

- No new destination without a current competitor check and a specific IMAGINIA differentiator.
- No raw location-count race.
- Organize small venues into coherent city districts for navigation, but do not reduce required competitor-baseline venues to counters or menu tabs. Bakery, café, toy store and the family health center are full standalone playable destinations with separate art, cast, schedules, 16+ interactions and acceptance gates.
- No static concept image presented as finished gameplay.
- No shallow set of repeated interactions to satisfy the 16-interaction requirement.
- No full multiplayer/open chat before safety and moderation capability is proven.
- No AI runtime requirement for the free Worlds experience.
- No real-money purchase or loot-box dependency for the property ladder or core access.
- No simultaneous full production of multiple destinations.
- No World production before City acceptance and a successful World Golden Slice.

## Final direction

**Build a connected city where every destination has a purpose, characters have lives, actions produce lasting consequences and adventures connect places. Then expand into genuinely distinct Worlds with new mechanics—not reskinned rooms.**
