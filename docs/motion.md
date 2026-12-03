# Motion and interaction effects

The site's look (indigo, amber, sport colours, Space Grotesk, the 3D balls) stays as it is; these
effects add life to it. Picked from the "Motion Lab" demo page (November 2026).

## How it is wired

`components/site/MotionLayer.tsx` is mounted once in the layout and drives most effects by event
delegation, so a server component opts in with a data attribute and stays a server component.

| Attribute or class | Effect | Used on |
| --- | --- | --- |
| `data-spotlight` (`="glow"` adds an inner glow) | a light follows the pointer along the edge, in the sport's colour | game, venue and MonthTop cards, sport tabs, "Necə işləyir", the closing banner |
| `data-magnetic` | leans toward the pointer | "Oyun yarat", hero buttons, "Qoşul", the 404 button |
| `data-tilt` | 3D tilt toward the pointer with a glare | hero tickets |
| `data-parallax` + `data-depth="N"` | children drift away from the pointer by N px | closing-banner balls |
| `.fx-press` (every `buttonClass` button) | ripple from the press point; outline buttons fill from where the pointer entered | all buttons |
| `data-words` + `ScrollWords` | words light up as the block scrolls past | closing banner |
| `data-autohide` | gets `data-hidden` while scrolling down, loses it on the way up | the header bar |

The header is a floating pill: `NavIndicator` slides one highlight to the hovered or focused link and
rests it on the current page; a warm line along its bottom edge shows reading progress (scroll-driven
CSS); the logo dot bounces on hover. It has its own view-transition group above the page's, and
does not crossfade, because the home hero and login band run up under it.

The home hero is a playground (`HeroPlay`): the three balls can be grabbed and thrown, flicked by a
quick swipe or tapped for a kick; they bounce off the hero's edges and each other and float back
home. A click on the empty background sends out a ring that shoves nearby balls, and the grid
lights up around the mouse. Balls show from 1100px up; phones get the rings.

The upcoming-games strip (`GameTicker`, `TickerTrack`) drifts on its own, slows to a crawl under the
mouse, and can be dragged with the mouse or a finger or swiped sideways on a trackpad; a throw
glides back to the cruising speed. The vertical wheel is left to the page, keyboard focus holds it
still, and reduced motion turns the drift off (dragging still works).

Standalone components: `RollText` (letters roll on hover), `FlipText` (stadium split-flap, hero
ticket times), `PixelTrail` (footer), `DotField` (login), `KickoffRing` (game page, last 24 hours),
`NotFoundPlay` (404 mascot and hoop game), and `lib/celebrate.ts` (confetti and the avatar that
flies into the players list, or the profile chip, after "Qoşul").

## Rules

- Nothing loops on its own except the existing hero blooms and the kick-off pulse in the last hour.
- Hover effects only for a mouse or trackpad (`(hover: hover) and (pointer: fine)`); phones get the
  ripple and the press squash.
- `prefers-reduced-motion: reduce` turns all of it off (the rule at the top of globals.css plus a
  check in each script).
- Animate transforms, opacity and CSS variables only. Canvases draw only while something moves and
  pause off screen.
- Run anything that must survive a page refresh frame by frame (`requestAnimationFrame`), not with
  `element.animate()`: React finishes running Web Animations when a view transition starts.
