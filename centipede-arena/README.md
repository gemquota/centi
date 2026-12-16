# Centipede Arena (Self-Contained)

A standalone, self-contained build of **Centipede Arena** with vendored Three.js ESM modules in `./vendor/` and zero external CDN or npm runtime dependencies.

## Run Locally

Serve this directory with any static HTTP server (required for ES modules and import maps):

```bash
npx serve .
# or
python3 -m http.server 8000
```

Then open `http://localhost:8000/` (or `http://localhost:3000/centipede-arena/` when running inside the parent project).

## Controls

- **Move / Steer**: `WASD` / Arrow keys or on-screen virtual joystick
- **Strike / Lunge / Grapple Wrench / Knock-Off**: `J` / `Space` / Strike button
- **Dash / Barrel-Roll / Grapple Throw / Reversal**: `K` / `Shift` / Dash button
- **Shield / Timed Parry**: `L` / Hold Shield button
- **Cobra Rear-Up Jump / High-Ground Mount**: `U` / Jump button (rear up on rear legs to tower over rivals; tap Strike from high ground to drop onto their back)
- **Autotomy (Emergency Shed)**: `X`
- **3D / 2D Camera Toggle & Auto-Pilot**: Available directly in the HUD

## Contents

- `index.html` — Complete standalone game (2D & 3D renderers, combat physics, cobra rear-up kinematics, 3-phase grapple/back-mount system, organic Web Audio foley, and input telemetry).
- `vendor/` — Minimal vendored Three.js ESM files (`three.module.js`, `three.core.js`, `controls/OrbitControls.js`, `environments/RoomEnvironment.js`).
