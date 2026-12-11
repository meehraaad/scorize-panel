# Pictures for the iPhone guide («راهنمای اتصال آیفون»)

One picture per step of `ShortcutGuideDialog`. A step shows its picture as soon as its file is in
`images/`; until then it shows a phone frame with the step's icon. No code change is needed.

## Files

| Step | File                     | What it shows                                       |
| ---- | ------------------------ | --------------------------------------------------- |
| 1    | `images/install.webp`    | Installing the Shortcut from the downloaded file    |
| 2    | `images/open.webp`       | Tapping the Shortcut once in the Shortcuts app      |
| 3    | `images/code.webp`       | Typing the 8-digit code, then the "connected" check |
| 4    | `images/contact.webp`    | Saving the bank's SMS sender as a contact           |
| 5    | `images/automation.webp` | The Message automation that runs the Shortcut       |

- **Size:** generate at 1536×1024 (3:2, landscape), with a **transparent background**. The same
  picture sits on a pale pink card in light mode and a dark grey one in dark mode.
- **Convert:** `cwebp -q 85 -m 6 -sharp_yuv -alpha_q 90 -resize 780 520 <file>.png -o images/<id>.webp`
  (`pacman -S libwebp`). The picture is shown at most 390×260 (twice that for sharp screens), so
  780×520 is enough; each comes to about 15 KB.
- The sixth step («نمونه‌ها») has no picture: it is the tool itself. Prompt 6 below is kept only
  in case that step gets a picture again (then add `test` back to `SETUP_STEPS`).
- **No text in the pictures.** Image models write Persian badly, and the step's words are already
  under the picture. Screens show text as soft grey bars.
- The `alt` text of each picture is `finance:devices.guide.steps.<id>.alt` in the locales.

## Style (paste before every prompt)

```
Flat, clean vector illustration for a fintech admin app's onboarding guide. Transparent
background, no backdrop, no floor shadow. A modern smartphone with thin rounded bezels and a
dynamic-island cut-out, shown straight on or turned slightly, centred, filling about 70% of the
height. Palette: deep plum #951768 for the key element of each scene, soft pink #f8e9f2 and
white for surfaces, ink #1b1020 for outlines and details, one muted green #11683d only for
success marks. Soft rounded shapes, 2px outlines, gentle flat shading, no gradients, no
glossy reflections. Interface text is drawn as short rounded grey bars, never readable letters
or numbers. No logos, no brand names, no Apple logo, no people's faces. When a finger is shown,
it is a simple stylised hand silhouette. Calm, friendly, premium, plenty of empty space around
the phone.
```

## The six prompts

### 1. `install`

```
The phone's screen shows an "add shortcut" sheet sliding up from the bottom: a rounded card
with a large square plum app tile in the middle (a white speech-bubble glyph with a small
downward arrow inside), two grey text bars under it, and one wide plum pill button at the
bottom of the sheet. A small download-arrow badge floats beside the phone at the upper right,
hinting the file was just downloaded. A stylised fingertip is about to tap the plum button.
```

### 2. `open`

```
The phone's screen shows a grid of rounded shortcut tiles in pale pink and white, like a
shortcuts library. One tile, larger and plum with a white speech-bubble glyph, stands out in
the second row. A stylised fingertip taps that plum tile, with three short motion lines
around the touch point. A small prompt card is beginning to appear at the top of the screen
(two grey bars and an empty input field), showing that the shortcut now asks for something.
```

### 3. `code`

```
The phone's screen shows a centred input dialog: a rounded white card with one grey title bar
and an input field holding eight small plum dots grouped four and four, and below it a numeric
keypad of rounded pale pink keys (keys are blank shapes, no digits). Beside the phone, slightly
overlapping its edge, a small floating confirmation bubble with a bold green check mark in a
circle, showing that the phone connected.
```

### 4. `contact`

```
The phone's screen shows a new contact card: a round avatar circle in plum with a white bank
building glyph (columns under a triangular roof), under it two grey name bars, then one row
with a phone-handset icon and a grey number bar, and a small plum "plus" badge on the avatar.
Floating beside the phone, a small speech bubble with a bank-building glyph connects to the
contact card with a dotted curved line, showing that the bank's message sender becomes a
saved contact.
```

### 5. `automation`

```
The phone's screen shows an automation editor as a vertical flow of three rounded cards joined
by short connector lines: the top card has a speech-bubble glyph (when a message arrives), the
middle card has a small contact avatar with a bank-building glyph (from this sender), and the
bottom card is plum with a white play-triangle and speech-bubble glyph (run the shortcut). A
small toggle switch on the top card is on, in plum, with a tiny lightning-bolt glyph beside it
meaning "run immediately". No text, only grey bars inside the cards.
```

### 6. `test`

```
On the left, the phone's lock screen shows one incoming message notification at the top: a
rounded white card with a bank-building glyph and two grey text bars. A dotted curved arrow
leaves the phone towards the right, ending at a small floating laptop-style panel card (a
white rounded rectangle with a short list of three grey rows), where the newest row is
highlighted in soft pink with a green check mark at its end, showing the message arrived in
the panel. Balanced composition, the phone larger than the panel card.
```
