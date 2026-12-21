# Centi RPG prototype

Entry point: rpg.html

This is a separate RPG client built on the existing fight engine. The original arena entry points remain unchanged.

## Current systems

- Existing combat engine and input handling retained, including aerial vault/jump, dive slam, burrow, combo strike, venom, parry, guard and dash.
- Persistent XP, level progression and talent points (browser local storage).
- Three specialisations: Reaver, Bastion and Wraith.
- Six upgrade nodes across Predator, Warden and Stalker talent branches.
- Four level-gated regions with separate encounter rosters and recommended levels.
- Zone transitions preserve the player organism and reload the encounter population.
- Seeded chunk-addressed terrain dressing is generated only around the camera, with stable features when revisiting a region.
- Regional resource points (fruit, roots, spores, pools, ore, shards and relics) can be gathered by tapping while physically nearby; gathered nodes persist in the local save and grant XP, with restorative resources healing the player.
- Seeded solid obstacles physically push the player clear and remove inward velocity; collision is resolved against the player head so the articulated body can continue following.
- Each region has its own environmental hazard: Rootwild spore clouds, Glassfen corrosive pools, Ironhollow steam vents and Palegrave void thorns. Contact slows movement and deals periodic damage.
- Prominent jump control sits directly above the primary strike control.

## Adding a region

Add a registerRpgZone({...}) call to zones/registry.js. Each zone declares a stable kebab-case id, display name, recommended level, unlock level, palette hue, description and foe roster. Optional encounterCount and xpMultiplier fields are supported by the registry schema for future runtime expansion.

The registry validates and freezes each descriptor. The game runtime owns spawning, persistence and combat; zone modules remain data-only.

## Current limitations

This is the first playable RPG conversion slice, not a finished seamless MMO-sized world. Regions currently load as distinct encounter zones using the existing arena playfield. Terrain-specific maps, persistent world objects, quests, loot/equipment, NPC hubs, save migration, and full zone streaming are later systems. XP is awarded from the engine kill counter, so combat deaths are the current progression source.
