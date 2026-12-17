# Centi combat engine: porting boundary

Status: **integration contract established; combat implementation not yet extracted**.

## Target

The main simulation is **Boids** (`gemquota/boids`, `main`). Centi remains the combat reference implementation and standalone fight harness (`gemquota/centi`).

## Existing main-simulation foundations

Boids already has:
- `organisms/centipede-physics.js`: organic segment profiles, body splines/surfaces, collision primitives, segment-pair generation, plant contact and substrate response.
- `organisms/contact-physics.js`: shared material/contact records and impulse resolution.
- `organisms/centipedes.js`: morphology branches and centipede-specific organism behaviour.

The combat port must **reuse and extend** these foundations. It must not replace the shared contact solver with a second competing collision system.

## 2,400-parametric visualisation audit

A repository search of Boids `main` for `2400`, `parametric visualization`, and `parametric morphology visualization` found no matching implementation. It is therefore **not verified as present in the main simulation**. Do not hard-code a dependency on it. When its actual module/API is located or merged, connect it through the morphology adapter described below.

## Required separation

1. **Combat domain**: target selection, attack windows, bite/grapple/wrestle states, armour, damage, severing, regrowth, cooldowns and combat events. No DOM, canvas, Three.js, camera or HUD dependencies.
2. **Body/morphology adapter**: translates the host organism and its parametric morphology into segment, limb, joint and material descriptors. The visualiser consumes descriptors; it does not own combat state.
3. **Locomotion/contact adapter**: reads authoritative body points, terrain samples and shared contact records. Foot placement and gait produce bounded movement/contact requests; they do not silently overwrite the host's movement solver.
4. **Host adapter**: validates and applies combat commands to Boids organisms, resources and lifecycle.
5. **Renderer**: consumes snapshots only. 2D/3D views and the future 2,400-parametric visualiser must remain replaceable.

## Data boundary

`adapter-contract.js` defines the versioned, renderer-free data boundary:
- `toCombatantState(source, id)` creates a plain snapshot of an organism.
- `createCombatFrame(...)` packages a tick, delta, organisms, terrain and contacts.
- `createCombatCommand(...)` defines the data-only command envelope returned to the host.

Snapshots are views, not authoritative objects. The future engine must return commands/events; the host validates and applies them. Stable organism IDs, deterministic tick inputs, explicit units and versioned commands are required for replay and debugging.

## Port sequence

1. Keep the current fight demo working while extracting pure combat state transitions and damage calculations behind this boundary.
2. Add deterministic tests for attack windows, armour, grapples, segment loss/regrowth, and command validation.
3. Adapt Centi segment collision/contact mathematics to Boids' existing contact records and impulse solver.
4. Add terrain-aware planted-foot locomotion using Boids substrate samples; do not add a competing world-position integrator.
5. Connect morphology descriptors to the 2,400-parametric system only after that system is present and its real schema is known.
6. Run parity scenarios against the standalone Centi harness before enabling the engine in the main simulation.

## Non-goals

- No direct import of the fight page's Three.js scene into Boids.
- No replacement of Boids' existing movement, contact or plant systems.
- No assumption that the 2,400-parametric visualiser exists.
- No claim that the combat engine has already been ported.
