# Plan: player cards everywhere, and a more professional site (24 December 2026)

> **Status:** stages 1 to 3 built (24 December), stages 4 and 5 to come. Written from `Branch-1` (`1a0194f`), which has the player cards, MVP votes and
> review fixes that `main` lacks. Checked against the code and the public site at oyunagel.vercel.app.

**Effort:** S = small, one or two files · M = several files · L = a stage of its own.

## Ground rules

- **The look stays:** indigo, amber, sport colours, Space Grotesk, 3D balls. A neutral restyle was tried and
  reverted on 30 November (`1fb920c`). The cards move towards the site, not the other way round.
- No new dependency and no new motion library: `data-tilt`, `ShareButton`, `Modal` and `celebrate.ts` exist.
- Cards stay opt-in. A player without a card appears exactly as today, everywhere.
- Each behaviour change gets a test; new Azerbaijani text is listed in the commit for a native reader.

## What is wrong today

| # | Finding | Where |
| --- | --- | --- |
| 1 | Card uses the renderer's default font, not Space Grotesk; without a photo it is two big initials on grey | `users/[id]/card/route.tsx` |
| 2 | **Bug:** rating is football only, so a ranked basketball or tennis player's card shows "—". Positions are football only too | same file (`footballElo`), `CARD_POSITIONS` |
| 3 | Level names are English (Bronze, Silver, Gold) on an Azerbaijani site | `CARD_LEVELS` |
| 4 | **Loophole:** games a player was marked absent from count towards the level, as do hosted games nobody else joined | `gameCounts` in `lib/profile-queries.ts` |
| 5 | A card that is switched off can still be served from cache for about an hour | card route, `stale-while-revalidate=3600` |
| 6 | The card appears on two profile pages only. Leaderboard, home, game, club pages and link previews ignore it | — |
| 7 | MVP votes are collected but no game ever shows its MVP | `MvpVote.tsx` |
| 8 | "Şikayət et" and its dropdown are the most prominent controls on a player's profile, even on your own | `ReportCard.tsx` |
| 9 | Home says "yüzlərlə aktiv oyun və meydança" directly above live counters reading 50 and 12 | `Hero.tsx:28` |
| 10 | Home heading promises games "bu gün və sabah", but the list has no date filter | `app/(frontend)/page.tsx` |
| 11 | Profile: oversized Elo chart on desktop, up to 30 history rows open at once, large empty areas | `EloPanel`, `GameHistory` |
| 12 | Club list cards are a name and a member count: no crest, faces or record | `teams/page.tsx` |

## Stage 0: release what is finished (S, owner)

Test PR 31 (phone menu) on an iPhone and merge it, then merge PR 33 (cards, votes, review fixes). Everything
below starts from there, so the new work isn't stacked on an unreleased branch.

## Stage 1: the card itself (L) — built

Direction, rendered with the same `next/og` renderer the site uses: ![mockup](player-card-mockup.png)

1. **Design.** Metal frame for the level, brand indigo inside, pitch or court lines and ball of the player's
   sport, big rating, last five results. No photo: a shirt with their name and number. With a photo: it fills
   the shirt's place and fades into the name. Partner clubs keep their own colours.
2. **One component, `CardFace`,** with inline flexbox styles, used by both the web page and the PNG. Sizes go through one
   helper (px for the PNG, `cqw` on the page), so the two can't drift apart.
3. **Right sport.** Use the most-played rated sport (`profile.elo[0]`, already sorted that way). Show the position
   for football only.
4. **Fair levels.** Count a game only if the player wasn't marked absent and someone else played. Names: Bürünc, Gümüş, Qızıl.
5. **Cache.** Drop the hour of stale serving, so switching a card off takes effect within five minutes.
6. Font files (SIL Open Font License, about 80 KB) go in the repo and are reused by the site and game link previews.

**Done when:** football, basketball, tennis, club, photo, no-photo, no-number, long-name and brand-new-player
cards all render correctly in both formats, and the QR code scans from a phone.

## Stage 2: making and sharing a card (M) — built

1. **Live preview** on "Profilim": the card changes as you pick position and number, before saving.
2. **Share button** that opens the phone's share sheet with the image (Instagram, WhatsApp); download stays for desktop.
3. **Progress to the next level** as a bar on the card panel instead of a sentence.
4. **Link preview:** sharing `/users/{id}` shows the player's card. Players with no card keep the site's default.
5. **Invitation to make one,** once, after a player's first confirmed result.

## Stage 3: cards across the site (L) — built

Needs one shared piece first: `cardsFor(userIds)`, a single cached query returning the small card facts for many
players. `getPublicProfile` runs nine reads per player, so it must not be called in a list.

| Place | What appears |
| --- | --- |
| Public profile | The card leads the page, tilting under the mouse; stats sit beside it. Reporting becomes a small link that opens the existing dialog, hidden on your own profile |
| Leaderboard | Top three as a podium of cards; avatars and level rings in the table below |
| Home, "Ayın ən yaxşıları" | Each sport's leader as a small card, second and third as rows |
| Game page | Level ring, number and position in the "İştirakçılar" list |
| Finished game | "Oyunun MVP-si" with the winner's card once voting closes. At least 3 votes; a tie shows both. Votes stay secret |
| Club page | Members as a squad of small cards |

## Stage 4: professional polish (M)

1. **Honest home text.** Proposed: "Bakıda futbol, basketbol və tennis oyunlarına qoşul, ya da özün oyun yarat."
   Heading: "Ən yaxın açıq oyunlar".
2. **"Host" → "Təşkilatçı"** throughout; the home page already says it. (D20 in `features-plan.md`, open since October.)
3. **Profile length.** Cap the Elo chart's height, show 5 history rows with "Daha çox", and close the empty areas.
4. **Club cards.** Crest from the club's initials and colour, member faces, win–draw–loss record.
5. **Link previews** for games and the home page in the site font, with the sport's colour and ball.

**Built 24 December**, with a rework of "Yeni oyun yarat" (also used for editing) asked for at the same time:

- Two columns like the game page: the questions in the order a host thinks of them, beside the card players
  will see, which fills in live. A line names what is still missing.
- One-tap answers above the fields: the next seven days, evening hours, 5×5-style team sizes and the host's own
  last three venues. Typing, the calendar, the clock and both format switches still work as before.
- Fixed on the way: football games without a photo showed a tennis court and tennis games showed padel. Football
  now uses the floodlit pitch and tennis the tennis court.

## Stage 5: check and measure (S)

- Phone and desktop pass on every changed page, keyboard and screen reader included; iPhone Safari by hand.
- Compare page speed before and after stage 3. It hasn't been measured yet.
- Two analytics events, "card created" and "card shared". They need the GA4 ID, which is still not set.

## Decisions for the owner

| # | Question | Default |
| --- | --- | --- |
| D26 | Card direction as in the mockup? | Yes. **Approved 24 Dec, built** |
| D27 | Fair levels may lower some players' level. Apply to everyone? | Yes, before cards are widely shared |
| D28 | Show each game's MVP publicly? Players were told votes only add to the card's total, so that text changes too | Yes, for games after the change. **Built: games from 25 Dec, so the first shows on 1 January** |
| D20 | "Təşkilatçı" and the plainer home text? | Yes. **Built with the default, 24 Dec** |

## Left out on purpose

Photo background removal (licence problem), per-player goals and assists (nobody records them), card packs or
trading, animated video cards, a dark theme, and Russian/English (separate plan, waits on D5).
