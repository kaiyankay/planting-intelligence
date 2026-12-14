# Planting Intelligence · one design language on four screens

The Tool, the Example and About are designed at 1440 × 900 on a desktop. This note says how they read on a phone and an
iPad, held upright or turned sideways, without becoming a second product. The desktop is unchanged: every rule below is
scoped to a device mode, and with a mouse on a wide window none of it applies.

## The four modes

`assets/device.js` is loaded first on every page and writes three attributes on `<html>`. Everything else reads them.

| `data-dev`  | the screen                     | rule                                              |
|-------------|--------------------------------|---------------------------------------------------|
| `phone-p`   | a phone held upright           | portrait, narrower than 700 px                    |
| `phone-l`   | a phone turned sideways        | landscape, shorter than 520 px, narrower than 1000 |
| `tablet-p`  | an iPad held upright           | portrait, 700 to 1099 px wide                     |
| `tablet-l`  | an iPad turned sideways        | landscape with touch up to 1400 px, or below 1000 |
| `desktop`   | everything else                | the layout as designed                            |

- `data-touch` is set when the main pointer is a finger or a pencil (`pointer: coarse`).
- `data-pen` is set by the first Apple Pencil contact and kept for the visit.
- Scripts read `window.PIDevice` (`dev`, `touch`, `pen`, `phone`, `tablet`, `portrait`, `on(fn)`).

The mode follows the window, not the user agent: an iPad in Split View takes the mode of the width it has.

## What stays the same

- One typeface (Instrument Sans), one palette, one hairline weight, one 8 px panel radius. `assets/device.css` names them
  once as `--pi-*` tokens; the page stylesheets keep their own values for the desktop.
- The same words. A control is not renamed on a phone; when a row is too long it scrolls sideways or folds into a menu
  that lists the same items with the same names.
- The drawing is the page. On every screen the model or the plan fills the window, and panels sit over it.

## What changes, and how

**The header.** Desktop: brand, the six stages, the project. iPad upright: two rows (brand and project over the six
stages, numbered). Phone: one button that names the current stage (`03 Planting Strategy ⌄`) and opens the six stages as a
menu, with what each one is for. The project menu stays at the right in every mode.

**The tool row** under the header keeps its order. On a phone held upright it is one row that scrolls sideways; on a phone
turned sideways it moves up into the header bar, so the drawing keeps its height.

**Panels: chip, sheet, drawer.** A desktop column becomes one of three things, and only these three:

- a *chip* — a column folded to its title (Layers) at the edge of the drawing; a tap opens it in place;
- a *sheet* — on a phone held upright, a panel rises from the bottom edge, with a grip, over at most 60 % of the height;
  the drawing reframes into the band above it;
- a *drawer* — on a phone turned sideways, the same panel slides in from the right, 300 px wide.

On an iPad the desktop columns stay; they are narrower and their controls are finger-sized.

**Planting Layout (04)** keeps its three parts on every screen: the tool rail, the drawing, the dock. On a phone the dock
folds to one line (Compositions | Plants and the three numbers); its grip opens it. Upright, the tool rail is a strip at
the bottom above the dock, where the thumb is; sideways it is a two-column rail at the left.

## Touch and the Apple Pencil

As in a drawing app:

- **Two fingers always move the view**: pinch to zoom about the fingers, drag to pan. A stroke one finger had begun is
  withdrawn, so nothing is drawn or painted by a hand that turned out to be a pinch.
- **No Pencil yet**: one finger is the tool. It draws a bed, paints a mix, selects. With no drawing tool it moves the view
  (pan in plan, turn in 3D).
- **Once a Pencil has touched the page**, the Pencil is the tool and a finger only moves the view and taps to select. A palm
  resting on the glass while the Pencil draws is ignored.

`src/site/touch.js` holds this rule. The drawing tools ask `navTouch(e)` at the start of a stroke and leave the pointer to
the view when it says yes; they cancel a stroke quietly on `pi:gesturestart`.

Sizes: 44 px for anything a finger presses (Apple's minimum); 38 px only in the dense header and rail of a phone turned
sideways. Text fields do not zoom the page on focus. Nothing on a control can be selected as text or called up as a callout.

## Where the rules live

| file                          | what                                                        |
|-------------------------------|-------------------------------------------------------------|
| `assets/device.js`            | the modes                                                   |
| `assets/device.css`           | shared tokens and touch behaviour (all pages)               |
| `src/site/devices.css`        | the Tool and Example layouts per mode                       |
| `src/site/devices.js`         | stage menu, Layers chip, dock grip, first-visit hint         |
| `src/site/touch.js`           | fingers and the Pencil on the drawing                       |
| `about/css/devices.css`       | About per mode                                              |

A desktop rule is never edited for a device; a device rule is added under its `html[data-dev=…]` scope.
