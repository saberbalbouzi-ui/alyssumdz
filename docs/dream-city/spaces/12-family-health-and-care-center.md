# IMAGINIA — Family Health & Care Center (CITY-12)

**Status:** Full standalone playable-space specification  
**Location:** Its own building/location inside the Shopping District or City map  
**Planning status:** Required product scope; not proof of implementation  
**Governing strategy:** `docs/dream-city/IMAGINIA-PRODUCT-VISION-AND-COMPETITIVE-STRATEGY.md`  
**Master roadmap:** `docs/dream-city/SPACES-AND-WORLDS-MASTER-ROADMAP.md`

## 1. Purpose and place in the city

A full-scale, dedicated public health destination for the city. It is not a first-aid corner in the school and it is not the animal clinic. It supports child-led role-play about care, healthy routines, accessibility and helping family members feel comfortable.

**Important distinction:** district grouping is navigation and city-map organization only. It does not reduce the venue to a counter, menu tab or a few props. This venue has its own entrance, complete environment, cast, daily schedules, interactions, state, visual evidence and acceptance gate.

## 2. Competitor review and differentiation

**Competitive evidence:** Avatar World has explicitly shipped a Little Kids Clinic, Vet Clinic, Dentist and Hospital/bus-linked hospital setting. Toca Boca World also promotes a Hospital location. These are established category expectations. Their presence is a reason to build a credible, high-quality health destination—not a reason to omit it.

**What IMAGINIA must do better:** IMAGINIA's center connects family routines and accessibility with gentle health role-play: the child can accompany a family member, help a toy patient, explore dental hygiene and sensory-friendly care, and see family members respond and remember a positive visit. We do not simulate diagnosis or medical treatment.

Recheck current official competitor updates before production. Competitor presence is not a reason to omit a feature; it sets the minimum quality and feature expectation. Our differentiation must be proven in depth, cross-space continuity, visual quality and persistent outcomes.

## 3. Zones

1. Reception and family check-in — appointment cards, waiting area and character schedule board.
2. Family consultation rooms — simple check-up role-play with adult characters, plush toys and picture-based tools.
3. Children's care room — height/weight growth chart as playful visual props, infant check-up role-play with caregiver present.
4. Dental studio — oversized tooth model, brushing and flossing demonstration, dentist role-play.
5. Vision and hearing accessibility room — picture matching, hearing-aid care/fit role-play and communication options.
6. Wellness and first-aid learning room — handwashing, rest, simple bandage on a toy, and safety picture cards.

## 4. Cast and daily schedules

Receptionist, family doctor, pediatric-care character, dentist, nurse, optician/hearing-care specialist, visiting family members and children. Every recurring character gets their own simple daily schedule and safe child-initiated interactions. Do not copy/paste one shared routine.

Every recurring named character needs an individual, data-driven routine and safe child-initiated interactions. Reuse the shared schedule resolver; do not give all staff the same timetable.

## 5. Minimum 16 real interactions

Each listed chain must be implemented with target/action, visible feedback or animation, meaningful outcome, safe reset/cancel, persistence policy and localization keys. A hotspot, tooltip or sound alone does not count.

1. Choose a prepared appointment card for a known family member and place it at reception.
2. Check in using a picture-based family card; receive a visible waiting token.
3. Arrange three waiting-room objects and choose a calm activity while the character is called.
4. Use a stethoscope on a plush toy; the toy gives a gentle animated response and a visual heartbeat pattern.
5. Match a doctor bag tool to its simple fictional use using icons; no instructions for real diagnosis.
6. Measure a plush toy's height against a marked chart and place its picture sticker.
7. Choose a comfortable seat and lighting setting for a visiting character who prefers a quiet space.
8. Prepare a child-friendly check-up card by choosing pictures of eyes, ears, teeth and hands.
9. Use a large tooth model to brush each marked surface in a simple visual sequence.
10. Match a toothbrush and cup to a character's hygiene kit and store them.
11. Apply a pretend floss ribbon to the oversized tooth model; no realistic medical procedure.
12. Sort dental tools by shape into a closed, clearly labelled tray; no invasive instruments or use on a person.
13. Help a character choose glasses frames and preview them on the avatar; do not simulate vision diagnosis.
14. Practice a hearing-aid care routine on a mannequin/character accessory: place it in its case, clean the exterior with a soft cloth, and return it safely.
15. Select a communication preference card for a child character: spoken greeting, visual card or gesture; all choices receive equal positive responses.
16. Build a first-aid pouch by sorting clean plasters, gauze and picture cards; apply a pretend plaster only to a toy.
17. Guide a character through a handwashing sequence with visible bubbles and rinse animation.
18. Choose a rest-corner book and a calm activity for a family member; after the visit, the family member displays a saved happy/comfortable state.

## 6. Story and cross-space links

Supports family-focused future adventures and the existing family schedule system. It can connect to the prepared home stories through family visits and routines, but do not alter H/G/N story plots. Add future health-center stories only as a separately approved later pack.

Create at least three stable story-hook IDs and connect the venue's real interactions to them. Do not rewrite the existing 36 authored home/garden/neighbor story cards.

## 7. Persistent world memory

Completed visits as compact IDs; preferred comfort setting; hygiene activity progress; selected accessory/appearance when a character chose glasses or hearing accessory; family member's visit outcome. No diagnostic records, measurements tied to the real child, symptoms, or health profiles.

Save only meaningful state IDs and compact changes. Do not store unlimited dialogue or transient animation frames.

## 8. Art and asset production

A warm, welcoming, premium illustrated health center with distinct reception, consultation, dental, accessibility and wellness zones. Use reassuring colors, soft materials and friendly professional characters. Tools must be clearly stylized props, not frightening clinical imagery. Ensure visual continuity with the Figma-inspired IMAGINIA art bible.

Required deliverables: standalone environment concept, separate production-ready assets, modular foreground/background layers, props with interaction states, cast sheets, animation states, audio cues and an asset manifest. Match the Figma-inspired IMAGINIA art direction. A concept image alone is not a finished location.

## 9. Safety and accessibility

No diagnosis, medical advice, injections, blood, frightening procedures, real X-ray imagery, medication dispensing, illness risk or treatment instruction. No real child health data, no body-shaming or weight scoring. All first aid is pretend and adult-supervised. A hearing aid and accessibility preferences are represented naturally, never as a problem to fix.

All activities must support large touch targets, clear icon-led steps, optional audio, localized Arabic/English/French text and a calm no-pressure pace.

## 10. Dependencies

Family home, school first-aid/safety activity (not a duplicate clinic), street and family schedule. The Animal Care & Pet Center remains a separate animal-only destination.

Use shared city time, schedule, inventory, character, economy, interaction, story and versioned save systems. Do not create a parallel shop/health engine.

## 11. Acceptance gate

A fully explorable standalone center with 16+ qualifying interactions across its zones; distinct staff schedules; family visit flow; dental/hygiene and accessibility role-play; visible outcomes; save/reload; mobile visual QA; safety review.

Evidence must contain: full-space screenshots, standalone entrance/exit, a complete list of 16+ interaction IDs and test results, at least one video of a full multi-step chain, cross-space use of an outcome, mobile and desktop screenshots, save/reload proof, measured performance and all remaining issues.

## 12. Claude execution order

Build this as a complete standalone location in its assigned sequence. Do not downgrade it to a sub-panel because it belongs to a district. Audit and reuse existing systems, preserve unrelated working-tree changes, and do not start the next location until this one passes the acceptance gate. Do not GitHub-push or deploy to production without explicit authorization.
