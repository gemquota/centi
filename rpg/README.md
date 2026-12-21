# Centi RPG prototype

Entry point: [rpg.html](../rpg.html)

The RPG is an exploration-first conversion of the original centipede fighting engine. The original arena demos remain separate and unchanged.

## Current systems

- Existing articulated centipede combat and touch controls retained, including prominent jump/vault, primary attack, special, guard and dash actions.
- Persistent XP, level progression, talent points and local profile saves.
- Reaver, Bastion and Wraith specialisations with Predator, Warden and Stalker talent branches.
- Four modular regions with level-gated exits.
- Deterministic connected tunnel networks with wider, varied corridor profiles, bent routes, side alcoves, decorated walls and bioluminescent growths.
- Head collision against tunnel walls; the articulated body follows naturally.
- Persistent tunnel caches with XP and restorative effects.
- A first-launch field guide teaches movement, vaulting, attack, resource gathering and one deliberately isolated introductory fight.
- Combat is intentionally sparse. Rootwild and Ironhollow are safe exploration regions; Glassfen and Palegrave each contain at most one territorial creature.
- Creatures remain passive outside their detection radius and engage only when the player approaches.

## Adding a region

Register a zone in `zones/registry.js`. Its exits define which tunnel routes are generated. The tunnel renderer and collision map use the same deterministic layout, so visual passages and movement boundaries stay aligned.

## Current limitations

- The current bespoke tunnel renderer is 2D. The inherited 3D combat renderer does not yet draw tunnel geometry.
- Region transitions still load separate bounded maps rather than stream one seamless world.
- The expanded eight-step field guide teaches movement, vaulting, attack, guard, dash, special actions, resource gathering and one isolated fight. It is still not a quest journal or narrative campaign.
- There are not yet NPC settlements, merchants, equipment, crafting, boss dungeons or a full quest system.
- Runtime performance still needs extended playtesting on the target Android device. Automated tests do not prove long-session stability.
