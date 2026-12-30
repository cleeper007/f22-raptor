# F-22 Raptor

A browser flight game: fly an F-22 low over open ocean, past a carrier group, or into a dogfight. Built with three.js and WebGL 2. Everything you see (the jet, ships, sea, clouds and textures) is generated in code, so there are no model or image files.

## Play

Open `index.html` in a desktop browser, or serve the folder:

```
python3 -m http.server
```

then go to http://localhost:8000. You need an internet connection, since three.js and the fonts load from a CDN. If it runs choppy, set Graphics to Medium or Low in the menu.

## Controls

| Action | Mouse steering (default) | Keyboard steering |
|---|---|---|
| Steer | Move the mouse, the jet flies toward the cursor | Arrow keys |
| Cannon | Left click or Space | Space |
| Missile | Right click or F | F |
| Look around | Hold Z or middle button | Drag |

Same in both:

| Key | Action |
|---|---|
| W / S | Throttle |
| Shift (hold) | Afterburner |
| A / D | Roll |
| Q / E | Rudder |
| B | Air brake |
| X | Flares |
| Tab | Next target |
| C | Change view |
| Scroll | Zoom |
| V | Switch between mouse and keyboard steering |
| H / T / M | Hide HUD, time of day, sound |
| K | Automatic crash avoidance |
| P or Esc | Pause |

Phones get touch controls. Gamepads are supported but untested.

## Editing

The readable source is in `src/`. `index.html` is those files joined together, so edit `src/` and then run:

```
./build.sh
```

| File | What it does |
|---|---|
| `03` to `07` | Sky, noise, clouds, ocean, post-processing |
| `08` to `11` | F-22 shape, paint and materials |
| `12`, `13` | Effects, enemy jets and ships |
| `14`, `15` | Flight model and combat |
| `16` to `18` | Sound, cockpit, HUD, mouse steering |
| `19` | Game loop, cameras, input and menu |
