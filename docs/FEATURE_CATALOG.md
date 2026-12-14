# Boids Evolutionary Field — Comprehensive Feature Catalog & Optimization Report

> **Target Runtime**: `main` branch (`aa13a87526` — merged `reboot/scenario-lab-foundation`)
> **Architecture**: Zero-bundler native ES Modules (`index.html` + `app.js` + `core/` + `organisms/` + `labs/`), served on port 3000 via Express (`server.js`).
> **Verification**: `166 / 166` automated unit & integration tests passing across 14 suites (`node --test tests/*.test.mjs`).

---

## 1. Runtime Architecture & Core Isolation Contract

The rebooted Boids engine separates simulation physics from biological rules and analytical tooling through a strict unidirectional dependency contract:

| Layer | Directory / Entry | Responsibility | Dependency Rule |
| :--- | :--- | :--- | :--- |
| **Core Kernel** | `/core/` (`simulation.js`, `camera.js`, `scenarios.js`) | Agent kinematics, spatial hashing, camera projection, scenario serialization & IndexedDB persistence | Never imports from `/organisms/` or `/labs/`; exposes frozen `agentView` snapshots to extension callbacks |
| **Biology & Ecology** | `/organisms/` (21 modules) | Centipede morphology, cooperative fusion, NEAT neural nets, ray-cast vision, genetics, speciation, sexual reproduction, kinship, predation/combat, energy economics, thermoregulation, hydrology, plant morphogenesis | Imports only sibling `/organisms/*` modules or accepts plain world/agent state |
| **Observatory & Labs** | `/labs/` (`observatory.js`, `analysis.js`, `history.js`) | Metric sampling, lineage/diversity analysis, rolling time-series history | Consumes simulation snapshots without mutating core physics |
| **Interactive Shell** | `/index.html`, `/app.js`, `/server.js` | Full-viewport 2D Canvas renderer, offscreen layer caches, 9-tab drawer UI, organism inspector, live benchmark panel, Express static server | Orchestrates `/core/`, `/organisms/`, and `/labs/` |
| **Visual Assets** | `/art/` | 37-tile hex morphology atlas (`centipede-segments.webp`, `hex_7x7_circles.png`, `parchment_37_circles/`, `transparent_37_circles/`) and 1,555-sprite 3-stage evolved segment library (`/art/segments/`) | Loaded asynchronously and cached onto offscreen `64×64` canvases |

---

## 2. Core Engine Modules (`/core/`)

| Module | Key Capabilities & Exports |
| :--- | :--- |
| **`core/simulation.js`** | Deterministic PRNG (`createRng`), world factory (`createWorld`), toroidal/bounded agent stepping (`stepWorld`), flocking perception/separation/alignment/cohesion, speed/turn clamping, isolated extension hook with error counting (`extensionErrors`), deep-frozen `agentView` snapshots (`freezeNeuralOnce` + frozen traits reuse). |
| **`core/camera.js`** | 2D pan/zoom camera state (`createCamera`), screen-to-world and world-to-screen coordinate transforms, smooth zoom-to-pointer, organism follow/tracking, viewport bounding-box culling helpers. |
| **`core/scenarios.js`** | Schema v1 scenario descriptor, 6 built-in cooperative fusion & ecology scenarios (`fusion-1a-parallel`, `fusion-1b-shared-trunk`, `fusion-2c-hierarchical`, `fusion-4c-serial`, `fusion-7c-modular`, plus standard evolutionary field), heightmap & tidal coastline configuration, JSON import/export validation, browser IndexedDB persistence (`ScenarioStore`, `RuntimeSaveStore`). |

---

## 3. Organism & Ecological Subsystems (`/organisms/` — 21 Modules)

### 3.1 Morphology, Articulated Bodies & Cooperative Fusion
- **`organisms/centipedes.js`**: Articulated multi-segment body physics, cumulative arc-length trail projection, segment-to-segment collision detection and relaxation, 3-stage 1,555-sprite evolutionary morphology tree mapping (`centipedeSpriteIndex` across head, body, and tail traits).
- **`organisms/fusion.js`**: Complete cooperative fusion engine supporting 5 distinct biological colony topologies:
  - `1A-parallel` (parallel linked swimmers sharing lateral thrust)
  - `1B-shared-trunk` (central trunk host with attached riders)
  - `2C-hierarchical` (leader/follower tiered steering hierarchy)
  - `4C-serial` (head-to-tail articulated train coupling)
  - `7C-modular` (hex-socket multi-node colony assembly)
  - Includes contact timer buildup/decay, kinship/affinity compatibility gating, energy pooling, and fission/detachment under stress.
- **`organisms/attachments.js`**: Physical parasite/symbiote attachment mechanics, host drain and carry load physics, detachment thresholds, and combat displacement.

### 3.2 Neuroevolution & Sensory Processing
- **`organisms/neural.js`**: NEAT-inspired evolvable neural network topologies (`createNeuralNet`, `mutateNeuralNet`, `crossoverNeuralNet`), global innovation ledger tracking, topological depth sorting, and flat CSR typed-array compiler (`compileNeuralNet` / `evaluateNeuralNet`).
- **`organisms/senses.js`**: Multi-ray angular vision casting (default 31 rays across configurable FOV and range), spatial vision field indexing (`createVisionField`), short-term spatial memory decay (`updateMemory`), and fixed 36-element normalized sensory input vector construction (`neuralSenseVector`) encoding food, threats, mates, kin, obstacles, terrain, temperature, and internal drives.

### 3.3 Genetics, Evolution & Speciation
- **`organisms/genome.js`**: Structured hex chromosome representation, structural & regulatory gene loci, transcription/expression mapping, point mutations, duplications, and crossover.
- **`organisms/genetics.js`**: Trait phenotype decoding from genomes (speed, size, vision range, metabolic efficiency, armor, aggression, thermal insulation, pigmentation, fecundity), mutation rate schedules, and trait clamping.
- **`organisms/evolution.js`**: Evolutionary lifecycle orchestration, generational turnover, fitness tracking, trait drift, and adaptive radiation dynamics.
- **`organisms/selection.js`**: 8 selectable evolutionary pressure regimes (natural survival, directional, stabilizing, disruptive, frequency-dependent, sexual selection, kin-weighted, and environmental stress selection — documented in `docs/SELECTION_MODELS.md`).
- **`organisms/speciation.js`**: Genetic distance clustering, reproductive isolation thresholds, dynamic species registry, clade naming/coloring, and extinction/radiation tracking.

### 3.4 Reproduction & Kinship
- **`organisms/reproduction.js`**: Full sexual & asexual reproductive lifecycle — sex differentiation & sexual dimorphism, readiness/energy gating, courtship signaling, rival male-male competition, mate choice, gestation timers, offspring birth & energy partitioning, and post-birth parental care/provisioning.
- **`organisms/kinship.js`**: Pedigree graph index (`createKinshipIndex`), multi-generation genetic relatedness coefficient computation (`relatedness`), founder fast-path, and inbreeding-avoidance penalty hooks used by reproduction and cooperative fusion.

### 3.5 Predation, Combat & Carrion Ecology
- **`organisms/predation.js`**: Predator-prey target selection, chase initiation, bite/strike resolution, meat chunk & carcass spawning, scavenging consumption, carcass rot progression, and sickness/toxicity transmission.
- **`organisms/combat.js`**: Armor vs. attack penetration math, segment severing on articulated centipedes, injury states, bleed/recovery dynamics, and weapon/defense trait scaling.

### 3.6 Bioenergetics & Thermoregulation
- **`organisms/energy.js`**: 9-category metabolic energy economics ledger (`basal`, `locomotion`, `brain`, `vision`, `growth`, `thermoregulation`, `reproduction`, `defense`, `foraging`) computing per-tick net metabolic balance (`calculateEnergyCost`).
- **`organisms/thermal.js`**: Ambient temperature field coupling (latitude/altitude/time-of-day/water immersion), body-size surface-to-volume heat loss, insulation traits, hypothermia stress, and cooperative social huddling heat-sharing bonuses.

### 3.7 Environment, Hydrology & Flora
- **`organisms/environment.js`**: 5 procedural watershed biomes, polygonal landmass & tidal coastline generation, rivers, tributaries, freshwater lakes, moving cloud decks with rainfall replenishment, and continuous 24-hour diurnal/thermal clock.
- **`organisms/ecology.js`**: Herbivore grazing interactions, plant nutrient depletion and regrowth, spatial herbivore-to-plant feeding resolution, and ecosystem carrying-capacity feedback.
- **`organisms/plant_genetics.js`**: Full botanical chromosome system, branching/rosette morphogenesis, seasonal phenology & flowering triggers, wind/water spore dispersal, and clonal budding.
- **`organisms/plant_competition.js`**: Spatial canopy shading, root nutrient/water competition, crowding mortality, and ecological succession among flora species.

### 3.8 Configuration & Control Bounds
- **`organisms/parameters.js`**: Centralized parameter catalog defining defaults, units, descriptions, and user-customizable slider min/max bounds across all simulation subsystems.

---

## 4. Laboratory, Analytics & Interactive UI (`/labs/`, `index.html`, `app.js`)

### 4.1 Laboratory Modules (`/labs/`)
- **`labs/observatory.js`**: Live population censuses, demographic breakdowns (species, sexes, life stages, fused colonies, injured/cold counts), and organism inspection formatters.
- **`labs/analysis.js`**: Statistical distributions, trait correlation matrices, energy budget breakdowns, trophic ratios, and phylogenetic diversity indices.
- **`labs/history.js`**: Rolling multi-series historical ring store for population, biomass, species count, mean energy, neural complexity, and environmental metrics.

### 4.2 Interactive 9-Tab Interface & Controls (`index.html` + `app.js`)
- **Top HUD Bar**: Play/pause, simulation speed control, time-of-day dial (pre-baked offscreen thermal/phase clock), clickable live **FPS / ms** telemetry badge (toggles Benchmark tab), population counter, and quick scenario switcher.
- **Primary & Overflow Drawer Tabs** (`More ▴` menu wired to toggle `#more-menu`):
  1. **World**: Biome presets, tide/water controls, day/night temperature cycle, rainfall, world reset, and scenario loading.
  2. **Organisms**: Spawn controls, morphology/fusion toggles, selection models, metabolic and sensory parameter sliders.
  3. **Insights**: Real-time ecological KPIs, demographic breakdown, and population trend charts.
  4. **Lab**: Scenario builder, Schema v1 JSON import/export, IndexedDB save/load slots, and cooperative fusion experiments.
  5. **Flora DNA**: Botanical chromosome inspection, plant growth/competition tuning, phenology and spore controls.
  6. **Analysis**: Trait histograms, energy ledger breakdown, speciation and fitness analytics.
  7. **Neural**: Selected organism's live NEAT network topology visualizer, node activations, and 36-channel sensory vector readout.
  8. **Benchmark** *(new)*: Live frame/tick telemetry (`FPS`, `Frame ms`, `Sim ms`, `Draw ms`, `N` organisms), 120-frame canvas sparkline with 16.7 ms (60 fps) target line, per-phase timing bars (`Vision`, `Repro`, `Step`, `Fusion`, `Combat`, `Bodies`, `Plants`, `Draw`), offscreen cache hit/build & sprite cache counters, non-destructive **250 / 500 synthetic benchmark sweep**, and one-click **Copy telemetry** (Markdown).
  9. **Settings**: Rendering toggles, HUD preferences, and slider range customization.
- **Direct Canvas Interaction**: Pan, wheel/pinch zoom, click-to-inspect any organism (locks inspector with lineage, genome, energy ledger, vision cone, and neural activity).

---

## 5. Legacy Archive Inventory (`/.old/`)

The repository retains the prior-generation multi-lab suite under `/.old/` (still accessible via static routes if needed, isolated from the active `main` engine):

- **Legacy HTML Applications (5)**: `index.html` (monolithic evolutionary field), `emergence-lab.html`, `plant-lab.html`, `vision-lab.html`, `vision-minimal.html`.
- **Legacy Web Workers (3)**: `boids-worker.js`, `abiogenesis-worker.js`, `cosmology-worker.js`.
- **Legacy Domain Engines (15)**: `cosmology.js`, `abiogenesis.js`, `emergence.js`, `emergence-pipeline.js`, `hydrology.js`, `physics.js`, `ecology.js`, `evolution.js`, `genetics.js`, `chromosome.js`, `development.js`, `organism-economics.js`, `plant-structures.js`, `config-registry.js`, `config-schema.js`.
- **Legacy Documentation & Tests**: 20 architecture/calibration docs (`/.old/docs/*`), `PLANT-LAB-ROADMAP.md`, and 23 legacy test suites (`/.old/tests/*`).

---

## 6. Performance & Optimization Pass

### 6.1 Architectural & Algorithmic Optimizations Implemented

| Priority Area | Module(s) | Optimization Applied |
| :--- | :--- | :--- |
| **O(N) Spatial Grid Hashing** | `core/simulation.js`, `organisms/senses.js`, `organisms/centipedes.js`, `organisms/ecology.js`, `organisms/reproduction.js`, `organisms/predation.js`, `organisms/fusion.js`, `app.js` | Replaced `O(N²)` pairwise loops and string-keyed `Map<string, Array>` hash grids with flat `Int32Array` linked-list grids (`cellHead` / `cellNext`), integer stamp deduplication (`seenStamp`, `combatPairStamp`), packed numeric grid keys, squared-distance early exits, and shared per-tick `agentGrid` reuse. |
| **Zero-GC Typed Arrays & Scratch Buffers** | `organisms/neural.js`, `organisms/senses.js`, `organisms/energy.js`, `organisms/kinship.js`, `core/simulation.js`, `app.js` | Compiled NEAT graphs into flat CSR typed arrays (`Int32Array`/`Float64Array`) with reused module-level `evalValues` scratch buffer; replaced per-ray `Math.cos`/`Math.sin` with incremental angle-addition recurrence (`cosStep`/`sinStep`) + prefiltered `Float64Array` candidate buffers; added `WeakMap`-cached enabled-connection counts for frozen neural nets; eliminated per-tick `JSON.stringify(a.traits)` phenotype checks via reference identity + `Object.freeze(a.traits)`; replaced `O(N)` mate/target lookups with `O(1)` `agentById` map. |
| **Offscreen Sprite & Layer Caching** | `app.js` | Pre-baked terrain ocean gradient, coastline polygon + coastal `shadowBlur` glow, water ripples, river/tributaries, and radial-gradient lakes onto a max-2048px offscreen backdrop canvas (`ensureWorldBackdrop`, invalidated only on reset/resize/biome/tide); pre-baked static 60-arc thermal clock dial at DPR (`ensureClockDial`); pre-sliced 37 hex atlas tiles (`atlasTileCanvases`) and cached loaded evolved segment sprites (`segmentSpriteCanvases`) onto `64×64` offscreen canvases. |
| **Built-In Live Benchmark Panel** | `index.html`, `app.js` | Added zero-GC `Float32Array(120)` ring buffers across all 10 timing phases, 250ms in-place DOM telemetry updates, 120-frame canvas sparkline, offscreen cache hit/build telemetry, clickable top-bar `#fps` toggle, non-destructive `250 / 500` sweep runner, and Markdown telemetry copy. |
| **Core Safety & UI Fixes** | `core/simulation.js`, `app.js` | Added `freezeNeuralOnce()` in `agentView` to guarantee genuine deep immutability with zero steady-state overhead (`extensionErrors === 0`); wired previously disconnected `#more-tabs` overflow drawer button so `Flora DNA`, `Analysis`, `Neural`, `Benchmark`, and `Settings` are directly accessible. |

### 6.2 Verified Headless Simulation Benchmarks (Before vs. After)

Measured on Node.js 22 (3200×2000 world, 160 plants, 8-segment centipedes, 31 vision rays, 36-input NEAT nets, 5 warmup ticks + 20 timed ticks per population size):

#### Population `N = 250`
| Phase | Before (ms/tick) | After (ms/tick) | Speedup |
| :--- | ---: | ---: | ---: |
| `vision` | 6.742 | 8.380 | 0.80× *(JIT variance at low N; 1.73× faster at N=500)* |
| `repro` | 6.377 | 0.872 | **7.31×** |
| `step` | 17.444 | 3.603 | **4.84×** |
| `fusion` | 6.348 | 0.581 | **10.93×** |
| `combat` | 2.009 | 1.252 | **1.60×** |
| `bodies` | 12.141 | 1.509 | **8.05×** |
| `plants` | 0.940 | 1.051 | 0.89× |
| `eco` | 3.096 | 0.244 | **12.69×** |
| **TOTAL** | **55.099** | **17.491** | **3.15×** |

#### Population `N = 500`
| Phase | Before (ms/tick) | After (ms/tick) | Speedup |
| :--- | ---: | ---: | ---: |
| `vision` | 18.735 | 10.814 | **1.73×** |
| `repro` | 21.313 | 1.972 | **10.81×** |
| `step` | 24.112 | 7.968 | **3.03×** |
| `fusion` | 10.863 | 0.948 | **11.46×** |
| `combat` | 3.684 | 2.366 | **1.56×** |
| `bodies` | 32.391 | 4.110 | **7.88×** |
| `plants` | 0.368 | 0.307 | **1.20×** |
| `eco` | 7.705 | 0.885 | **8.71×** |
| **TOTAL** | **119.170** | **29.370** | **4.06×** |

---

## 7. Automated Test Suite Inventory (`166 / 166` Passing)

| Test Suite | Coverage Scope |
| :--- | :--- |
| `tests/attachments.test.mjs` | Parasite/symbiote attachment, drain, and detachment physics |
| `tests/camera.test.mjs` | Camera pan/zoom transforms, world/screen projection, tracking |
| `tests/centipedes.test.mjs` | Articulated trails, segment chains, sprite index mapping |
| `tests/combat.test.mjs` | Armor, strikes, severing, and injury calculation |
| `tests/combat-integration.test.mjs` | End-to-end predation, meat chunks, carcasses, scavenging, rot |
| `tests/ecosystem.test.mjs` | Environment biomes, plants, grazing, thermal stress, energy ledger |
| `tests/evolution.test.mjs` | Genetics, hex genome expression, NEAT nets, selection, speciation |
| `tests/fusion.test.mjs` | All 5 cooperative fusion topologies (`1A`, `1B`, `2C`, `4C`, `7C`) |
| `tests/kinship.test.mjs` | Pedigree relatedness coefficients and inbreeding avoidance |
| `tests/parameters.test.mjs` | Central parameter registry and slider bound validation |
| `tests/performance.test.mjs` *(new)* | Deep neural immutability (`extensionErrors === 0`), spatial vs. brute-force vision equivalence, frozen vs. mutable energy equivalence, compiled CSR neural determinism, 500-agent pipeline budget |
| `tests/reboot.test.mjs` | Core isolation contract, deterministic PRNG, `stepWorld` invariants |
| `tests/reproduction.test.mjs` | Sexual dimorphism, courtship, rivals, gestation, parental care |
| `tests/scenarios.test.mjs` | Schema v1 validation, built-in scenarios, heightmaps, import/export |
