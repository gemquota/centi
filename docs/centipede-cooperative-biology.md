# Centipede Cooperative Biology Programme

This programme is deliberately staged. Each relationship type remains biologically distinct even when it reuses attachment identity, spatial anchors and lifecycle bookkeeping.

## Delivery priority

This order overrides the plan numbering below. Do not advance a lower-priority feature while a higher-priority stage is incomplete.

1. **Mating and reproduction:** complete mate eligibility and choice, kinship avoidance, courtship, mating competition, gestation, inherited offspring, birth-site selection, parental care and reproductive costs/cooldowns.
2. **Fusion 1A — Parallel:** side-by-side integration. Implemented in the runtime; mobile visual/performance soak remains outstanding.
3. **Fusion 1B — Shared trunk:** multiple original heads connected through one integrated trunk. Implemented in the runtime with a shared posterior body graph and per-segment provenance. This is not a standalone multi-headed organism.
4. **Fusion 2C — Hierarchical:** successive branching/composite accretion. Implemented in the runtime with bounded multi-member accretion, an explicit rooted tree and root promotion on member loss.
5. **Fusion 4C — Serial accretion:** repeatable head-to-tail integration; 4A is a joining mechanism within this topology, not an additional topology.
6. **Fusion 7C — Modular colonies:** persistent modules with explicit join, leave and replacement operations.
7. **Parasitic ecology and manes:** deferred until the five fusion topologies above are fully implemented and verified.

Standalone multi-headed organisms are excluded. Segment replacement (7A) remains a repair/graft pathway, not a substitute for one of the five fusion topologies.

## Plan 1 — Shared attachment foundation
Status: implemented as an isolated module; not yet connected to the simulation loop.

- Stable host/guest identity and bounded relationship records.
- Distinct relationship kinds: parasitism, interlocking, fusion and modular integration.
- Attachment validation, per-host capacity, detach events and stale/dead-member cleanup.
- Dorsolateral cephalic anchor helper for the proposed parasitic mane.
- No implicit movement, feeding, energy transfer or anatomical mutation.

Acceptance: deterministic unit tests; no mutation of host/guest identity; bounded event history; missing/dead members detach cleanly.

## Plan 2 — General combat and conflict motives
Status: initial motive layer implemented; generic strike/collision extraction remains pending.

- Separate generic physical combat from carnivory and consumption.
- Keep predation responsible for prey selection, killing for food and biomass assimilation.
- Add independent motives for resource disputes and mating competition.
- Preserve defence, fleeing, injury, knockback and body damage across motives.

Acceptance: non-carnivores can fight; combat never implies consumption; only eligible carnivores gain predation feeding benefits; spatial candidate work remains bounded.

## Plan 3 — Parasitic ecology
- Parasite strategies: scavenging, resource theft, ectoparasitism, transport opportunism and defensive symbiosis.
- Host tolerance, irritation, grooming, shaking and resistance.
- Attachment-specific energy/health effects with explicit costs and benefits.

Acceptance: host and guest remain separate living agents; energy accounting balances; detachment is recoverable; parasites cannot teleport or bypass collision constraints.

## Plan 4 — Cephalic parasitic manes
- Host-size and parasite-size compatibility.
- Cephalic dorsolateral attachment slots immediately behind the head.
- Visible, individually rendered parasites and density-aware mane layout.
- Competing attachment attempts, slot limits and host-specific grooming reach.
- Mane ecology, parasite turnover and multi-generation persistence.

Acceptance: mane follows host heading and body position; head remains visually readable; parasites remain individually selectable and simulated; bounded rendering and neighbour costs.

## Plan 5 — Cooperative interlocking
- Reversible attachment and interlocking geometry.
- Pairwise alignment, alternating-segment and rotational configurations.
- Coordinated locomotion without merging organism identity.
- Detachment, strain, collision and energy costs.

Acceptance: no duplicate segment collision; no forced identity merge; stable separation and bounded pair resolution.

## Plan 6 — Anatomical fusion
- Parallel side-by-side fusion (1A).
  - **Implemented:** sustained aligned-contact acquisition; heritable fusion-affinity and coordination traits; explicit two-node/one-edge anatomy graph; synchronized side-by-side locomotion; visible lateral connectors; independent identity, genome, energy and segment ownership; per-member coordination cost; mutual-defence benefit; automatic detachment on death or severe condition loss.
  - **Verification:** deterministic unit tests and full Node regression suite; mobile visual/performance soak still required.
- Shared trunk with multiple original heads (1B).
  - **Implemented:** preserves both original heads, creates one shared posterior trunk, records two head-to-trunk edges and single-owner segment provenance, synchronizes head movement, renders one trunk with two heads, and detaches on death or critical condition loss.
- Serial head-to-tail integration (4A) as a mechanism within repeatable serial accretion (4C).
  - **Implemented:** compatible organisms form an ordered head-to-tail chain after sustained aligned contact; additional members can join only at the terminal end; each organism retains its own head, genome, energy, health and body segments; a bounded anatomy path records every link; followers track the preceding member’s posterior trail; middle-member loss reconnects the chain and root loss promotes the next member; chain size and coordination costs are bounded.

Acceptance: explicit anatomical graph; original identities and ancestry retained; no duplicated energy or segment ownership; reversible or failed integration has defined outcomes.

- **Verification:** serial fusion has deterministic topology, formation, terminal accretion, middle-member reconnection, root-loss dissolution and collective-defence tests. Full Node suite and mobile visual/performance soak remain required.

## Plan 7 — Hierarchical branching and modular colonies
- Successive composite accretion (2C).
- Segment replacement (7A) as a repair/graft pathway.
- Persistent modular colonies (7C), with join/leave/replace operations.
  - **Implemented:** compatible organisms form a bounded hex-packed colony; each module retains its own organism identity, genome, energy and body; an explicit adjacency graph uses flexible bridge edges to prevent orphaned components; new modules join at free neighbouring slots; failed modules leave replaceable vacancies; replacement preserves the vacant coordinate; anchor loss promotes a surviving module and rebases the colony.

Acceptance: bounded graph degree and depth; no orphaned modules; topology changes are atomic; offspring inherit propensities rather than cloning a whole composite by default.

- **Verification:** deterministic tests cover architecture selection, initial colony formation, hexagonal accretion, module removal, graph reconnection, vacancy replacement and anchor promotion. Mobile visual/performance soak remains required.

## Plan 8 — Evolutionary inheritance and selection
- Heritable attachment compatibility, tolerance, grooming, integration and coordination traits.
- Composite-level benefits/costs and selection under environmental pressure.
- Lineage and ancestry records for composite configurations.

Acceptance: fusion does not become universally optimal; complexity has measurable metabolic/developmental costs; deterministic seeded runs reproduce the same topology decisions.

## Cross-cutting constraints

- Preserve current centipede artwork and normal single-organism locomotion.
- Keep relationship graphs separate from organism anatomy until actual fusion is implemented.
- Do not create extra heads or tails by duplicating the existing segments array.
- Use bounded spatial indexing and explicit caps for every relationship and render pass.
- Run the complete Node test suite and a mobile performance soak before calling a phase release-ready.
- Work on a branch stacked on the current centipede/plant PR; do not merge PR #104 without explicit approval.
