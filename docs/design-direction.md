# Design direction

Set in November 2026 with the [unslop](https://github.com/heydamir/unslop) review by Damir Sokolovsky
(CC BY 4.0), which audits a UI for AI-generated tells and redesigns it from the product outward.

- **Product.** OyunaGəl helps people in Baku find a football, tennis or basketball game near them, join
  it, and turn up.
- **Character.** Sociable, punctual, street-level.
- **World.** Baku's evening 5-a-side pitches and outdoor courts: floodlights, artificial turf, painted
  lines, a WhatsApp group at 19:45.
- **Moments.** The game ticket on the home page (kick-off time set large, a tear line, the stub with
  places and "Qoşul"), and the real venue photos on game cards.
- **Signature.** Places shown as player slots, filled and open, like a team sheet (`PlayerSlots` in
  `components/games/bits.tsx`). Used on cards, the ticket and the game page, nowhere else.

## Rules

- **Colour.** One neutral ramp with a faint warm cast (`globals.css`). Primary actions are ink. Amber,
  the logo dot, is the one accent: today's label, "N yer qalıb", the current nav item, the action on
  the dark band. Sport colours only inside small sport badges. No hue gradients, glows or colour washes.
- **Type.** Onest for everything (it has ə, Cyrillic for a later Russian version, and tabular figures).
  Weights 400–600, 500 for headings; hierarchy from size and colour. Sentence case, no tracked capitals.
- **Shape.** Controls 8–10px radius, cards 14–16px, tags 6px. Hairline borders, no card shadows except
  the floating ticket.
- **Motion.** One curve (`--ease-out`). Hover is a colour or border change, press a small scale down.
  Nothing loops except loading spinners and skeletons. Sections render in place, not on scroll.
- **Copy.** Plain and checkable. No "hundreds of games" unless the numbers say so.

## Still to do

- Real photos from OyunaGəl games, for the hero or the game pages.
- The other pages (profile, teams, create form, login, leaderboard) only picked up the shared tokens;
  they have not had their own pass.
