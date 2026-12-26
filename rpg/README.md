# Centi RPG · Crownfall campaign

Entry point: [rpg.html](../rpg.html)

The RPG is a centipede-kingdom campaign built on the original articulated fighting engine. There are no humans in the setting. The centipede kingdom is under invasion by the militarised Grasshopper Dominion; the opening is the fall of Crownfall Citadel, not a quiet tutorial cave. The original arena demos remain separate and unchanged.

## Current systems

- Existing articulated centipede combat and touch controls retained, including prominent jump/vault, primary attack, special, guard and dash actions.
- Persistent XP, level progression, talent points and local profile saves.
- Reaver, Bastion and Wraith specialisations with Predator, Warden and Stalker talent branches.
- Six modular regions with level-gated exits and a connected regional route graph.
- Hand-authored Crownfall and Outer Ward layouts: a four-times refuge chamber, a long breached inner-wall tunnel, and a broad annular district between two broken ramparts with six named quarters, connected routes, ruins, caches and explicit encounter locations.
- A live World Map panel that renders walkable spaces, gates, caches, ruins, player position and nearby fauna from the same map data used by traversal and collision.
- Five arthropod body plans (grasshopper, scarab, mantis, roach and spider) perturb the shared articulated movement/combat rig with compact segment profiles, species-specific leg counts, elytra, raptorial forelimbs and spider abdomen details.
- Head collision against tunnel walls; the articulated body follows naturally.
- Persistent tunnel caches with XP and restorative effects.
- The first-launch prologue opens in a safe Crownfall courtyard before the invasion. A protected, articulated centipede quartermaster's aide introduces the setting and royal shortblade/buckler; movement, vaulting and combat are taught in sequence before one Grasshopper Vanguard encounter and a southern breach evacuation.
- The Morphology Lab provides editable arthropod body plans, per-segment proportions, antennae, eyes, mandibles, multi-joint limbs, wings, stingers and branching appendages. Templates use the shared anatomy graph and can be saved locally.
- Combat density is intentionally low outside the invasion. Crownfall has a single vanguard encounter; frontier regions use territorial creatures rather than constant enemy swarms.
- Creatures remain passive outside their detection radius and engage only when the player approaches.

## Adding a region

Register a zone in `zones/registry.js`. Its exits define which tunnel routes are generated. The tunnel renderer and collision map use the same deterministic layout, so visual passages and movement boundaries stay aligned.

## Current limitations

- 3D mode builds a biome-specific underground cavern shell, broad connected passage floors, low passage walls, chambers, stalactites, biome landmarks and visible gates from the same deterministic tunnel map used by 2D collision.
- Region transitions still load separate bounded maps rather than stream one seamless world.
- The expanded eight-step field guide teaches movement, vaulting, attack, guard, dash, special actions, resource gathering and one isolated fight. It is still not a quest journal or narrative campaign.
- The opening now establishes the royal court, quartermaster's aide, fallen commander and Grasshopper invasion. Full settlements, dialogue-driven NPC schedules, equipment progression, crafting, boss dungeons and a complete quest journal remain future campaign work.
- Runtime performance still needs extended playtesting on the target Android device. Automated tests do not prove long-session stability.


## Campaign opening: Crownfall\n\nCrownfall is the centipede kingdom's royal citadel. Grasshopper siege troops have breached its outer wall. The opening courtyard contains damaged palace masonry, a collapsed lintel over the fallen centipede commander, and the quartermaster's aide distributing the last usable royal kit. The player begins as a centipede defender and is directed into a controlled retreat toward the Rootwild resistance frontier. The Grasshopper Dominion is an invading military civilisation, not a random wildlife species.\n\nThe current prologue is a playable vertical slice, not a claim that the entire kingdom war campaign is complete. The 2D courtyard setpiece is present; the 3D mode still uses the existing cavern renderer and needs a dedicated palace architecture pass.\n\n## Underground biome environments

Each zone is housed inside a distinct cavern:
- Rootwild: the Verdant Deep, fungal-root groves and mossy stone.
- Glassfen: the Drowned Prism, luminous wetlands, pools and crystal reeds.
- Ironhollow: the Cinder Vault, basalt columns and ore growths.
- Palegrave: the Ossuary Cathedral, pale crystal spires and fossil-like formations.

The 3D cavern is rebuilt only on initialization or a zone transition. It uses bounded static geometry rather than per-frame terrain generation. 2D and 3D share the same tunnel map and gate positions.


### Faction hostility

Faction engagement is centralized in `rpg/combat/factions.js`. Crownfall is protected royal territory: Grasshopper Dominion troops are the only hostile faction there, including during the opening tutorial. Outside Crownfall, matching explicit faction IDs are allied while rival or unassigned creatures can engage normally. Combat and AI target-selection paths must use this shared policy rather than infer hostility from proximity or species alone.
