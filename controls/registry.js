// Authoritative Centi control registry (card 25 UX, M1).
//
// Single source of truth for every advertised player control. The HUD
// controls-hint, the Guide tab control list, and the vault button
// label/sublabel are rendered from this registry by
// applyControlRegistry(); do not re-add hand-written copies in the
// entrypoints (index.html / fight.html / rpg.html), they drift.
//
// Runtime behaviour below was established from the entrypoint handlers
// (keydown/keyup + bindActionBtn touch bindings), not from the old
// Guide text, which contradicted runtime for Q/B/C/E/Shift (fixed in
// M1; see tests/control-registry.test.mjs). Input acceptance is not
// execution: `evidence`/`verification` state what would prove the
// outcome, and unverified-on-device stays UNKNOWN until moto g57 proof.
//
// Lifecycle: INPUT -> ACCEPTED -> EXECUTING -> OUTCOME_CHECK ->
// VERIFIED / FAILED / UNKNOWN. A timeout is UNKNOWN, never FAILED.

const entry = (e) => Object.freeze({
  keyboard: [], touch: null, hint: null, status: "verified-in-source",
  failure: "Locked/cooldown results surface as locked feedback, never success.",
  unknown: "Not yet verified on Moto g57 / 390px; device outcome UNKNOWN.",
  ...e,
});

export const CONTROL_REGISTRY = Object.freeze([
  entry({
    id: "move", name: "Move / steer",
    description: "Analog steering and throttle toward the held direction.",
    keyboard: ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"],
    touch: "Left-thumb virtual joystick drag",
    preconditions: "Player alive; manual movement cancels auto-navigation.",
    expected: "Player heading/throttle follows input direction.",
    evidence: "INPUT.keys / joystick vector consumed by movement update.",
    verification: "Player position/heading changes toward input over successive ticks.",
  }),
  entry({
    id: "strike", name: "Strike (3-hit combo / hold Overdrive)",
    description: "Tap for combo and finishers; hold to charge Overdrive, release at >=0.45 charge to fire it.",
    keyboard: ["Space", "Digit1"], touch: "STRIKE button (act-primary), tap/hold",
    hint: ["Space", "3-Hit Combo / Hold Overdrive"],
    preconditions: "Player alive (dead: Space respawns instead, see respawn).",
    expected: "executePrimaryAttack runs; combo step advances or Overdrive fires.",
    evidence: "Result string fired/queued/locked drives button pulse + haptics.",
    verification: "Combo state / target HP changes; locked never shows success.",
    sharedKeyboard: { Space: "respawn when player.dead" },
  }),
  entry({
    id: "dash", name: "Dash / feint sidestep",
    description: "Hyper-dash opening Lunge Pierce; context feint near an attacking foe. Not a sustained sprint.",
    keyboard: ["ShiftLeft", "ShiftRight"], touch: "DASH button (act-dash)",
    hint: ["Shift", "Dash → Space Lunge Pierce"],
    preconditions: "Player alive; dash cooldown ready.",
    expected: "dashOrFeint executes; INPUT.dash held while Shift held.",
    evidence: "Result-driven pulse; cooldown sync on button.",
    verification: "Player velocity/position burst in facing direction.",
  }),
  entry({
    id: "guard", name: "Parry / hold Guard",
    description: "Tap Q for reflex parry (opens Riposte); hold Q (155ms) or tap while parry cools down to raise Chitin Shield. E is a parry-only alias. Q is NOT the tail hook.",
    keyboard: ["KeyQ", "KeyE"], touch: "PARRY button (act-guard), tap/hold",
    hint: ["Q", "Parry / Hold Guard → Riposte"],
    preconditions: "Player alive; parry needs parryCooldown <= 0, else shield.",
    expected: "parry() on tap, shield(true) while held, shield(false) on release.",
    evidence: "isShielding state; parry result pulse.",
    verification: "Shield state true while held and false after release; parry window observed.",
  }),
  entry({
    id: "special", name: "Smart Special (spit / hook / slam)",
    description: "Context special: range = Venom Spit, close = Tail Hook, combo-2/hold (>=230ms) = Seismic Slam.",
    keyboard: ["KeyF"], touch: "VENOM/SPECIAL button (act-special), tap/hold",
    hint: ["F", "Smart Special (Spit/Hook/Slam)"],
    preconditions: "Player alive; selected move off cooldown.",
    expected: "executeSmartSpecial picks kind via getSmartSpecialKind().",
    evidence: "Kind-specific pulse colour/profile; button data-special label.",
    verification: "Projectile/hook/shockwave entity appears matching selected kind.",
  }),
  entry({
    id: "special-direct", name: "Direct specials (power-user)",
    description: "2 = Venom Spit, 3 = Tail Hook, 4 = Seismic Slam, bypassing smart selection. (1 = Strike, see strike.)",
    keyboard: ["Digit2", "Digit3", "Digit4"], touch: null,
    preconditions: "Player alive, key not repeating.",
    expected: "spitVenom / tailHook / seismicStomp called directly.",
    evidence: "Result-driven pulse on act-special.",
    verification: "Matching effect entity/state observed per key.",
  }),
  entry({
    id: "vault", name: "Vault / mid-air dive",
    description: "Tap R (or short-tap VAULT button) to vault; airborne tap dives/slams; burrowed tap erupts. Holding R does nothing extra.",
    keyboard: ["KeyR"], touch: "VAULT button (act-vault), short tap",
    hint: ["R", "Vault (tap) · C / hold button: Burrow"],
    preconditions: "Player alive (dead: R respawns instead, see respawn).",
    expected: "jumpOrSlam executes based on height/burrow state.",
    evidence: "Profile jump/jumpDive pulse; player z changes.",
    verification: "Player z rises then lands, or dive impact observed.",
    sharedKeyboard: { KeyR: "respawn when player.dead" },
  }),
  entry({
    id: "burrow", name: "Burrow / erupt",
    description: "C toggles subterranean burrow; holding the VAULT button >=230ms on the ground also burrows. There is no B binding.",
    keyboard: ["KeyC"], touch: "VAULT button hold (act-vault)",
    preconditions: "Player alive and not airborne (z <= 0.5 for button hold).",
    expected: "toggleBurrow flips isBurrowed.",
    evidence: "Burrow pulse; isBurrowed state.",
    verification: "Player renders burrowed and erupts on next toggle.",
  }),
  entry({
    id: "autotomy", name: "Autotomy decoy shedding",
    description: "Detach tail segments to break constriction/mandible locks.",
    keyboard: ["KeyX"], touch: null,
    preconditions: "Player alive with detachable segments.",
    expected: "autotomyEjection runs; locked result gives locked haptic.",
    evidence: "Result string; segment count change.",
    verification: "Segment count drops and decoy segments exist.",
  }),
  entry({
    id: "respawn", name: "Respawn",
    description: "When dead, Space or R (or the RESPAWN / STRIKE button) respawns the player.",
    keyboard: [], touch: "RESPAWN button; STRIKE button while dead",
    preconditions: "player.dead is true. Keyboard Space/KeyR are shared with strike/vault under this precondition only.",
    expected: "respawnPlayer creates/restores an active player entity.",
    evidence: "Death overlay hides; new player entity present.",
    verification: "Alive player entity with full state exists after input; otherwise FAILED/UNKNOWN, never assumed.",
  }),
  entry({
    id: "auto-fight", name: "Toggle auto-fight",
    description: "Autopilot with simulated controls and recording.",
    keyboard: ["KeyU"], touch: "Auto button (auto-fight-btn)",
    hint: ["U", "Toggle Auto-Fight & Sim"],
    preconditions: "None.",
    expected: "toggleAutoFight flips autopilot; button label updates.",
    evidence: "Auto button label On/Off.",
    verification: "Simulated inputs drive the player without manual input.",
  }),
  entry({
    id: "view-mode", name: "Toggle 2D / 3D view",
    description: "Switch top-down 2D and WebGL 3D rendering.",
    keyboard: ["KeyV"], touch: "2D / 3D buttons (toggle-view-2d/3d)",
    hint: ["V", "Toggle 2D / 3D"],
    preconditions: "3D requires WebGL; failure must be visible, not silent (M6).",
    expected: "toggleViewMode flips CONFIG.viewMode; active button updates.",
    evidence: "Active toggle button; renderer switch.",
    verification: "Rendered scene matches selected mode on device.",
  }),
  entry({
    id: "slow-mo", name: "Toggle slow motion",
    keyboard: ["KeyT"], touch: "Speed button (slowmo-btn)",
    description: "Cycle simulation speed.",
    preconditions: "None.", expected: "toggleSlowMo changes time scale; label updates.",
    evidence: "Button label (e.g. 1.0x).", verification: "Tick rate changes observably.",
  }),
  entry({
    id: "audio", name: "Toggle audio",
    keyboard: ["KeyM"], touch: "Sound button (sound-btn)",
    description: "Mute/unmute synthesized audio.",
    preconditions: "AudioContext may need a user gesture first.",
    expected: "toggleAudio flips enabled; label updates.",
    evidence: "Button label Sound: On/Off.", verification: "Audible change on device.",
  }),
  entry({
    id: "inspector", name: "Toggle Deep Dive inspector",
    keyboard: ["KeyI"], touch: "Deep Dive button (drawer-toggle-btn)",
    description: "Open/close telemetry, Input Lab, physics and Guide drawer.",
    preconditions: "None.", expected: "toggleDrawer opens/closes drawer.",
    evidence: "Drawer collapsed class.", verification: "Drawer visible and Guide tab reachable at 390px.",
  }),
  entry({
    id: "zen", name: "Toggle Zen / clean screen",
    keyboard: ["KeyH"], touch: "Eye button (zen-toggle-btn) / Show HUD restore",
    description: "Hide HUD overlays; restore button remains.",
    preconditions: "None.", expected: "toggleZenMode flips body zen-mode class.",
    evidence: "HUD visibility; restore button present.",
    verification: "HUD hidden and restorable by touch.",
  }),
  entry({
    id: "debug", name: "Toggle debug overlay",
    keyboard: ["KeyO"], touch: null,
    description: "Developer debug overlay toggle.",
    preconditions: "None.", expected: "toggleDebug flips overlay.",
    evidence: "Overlay visibility.", verification: "Overlay state matches toggle.",
  }),
  entry({
    id: "camera-zoom", name: "3D camera zoom / reset",
    keyboard: ["Minus", "NumpadSubtract", "Equal", "NumpadAdd", "Digit0", "Numpad0"],
    touch: "Zoom − / ◎ / + buttons (3D mode); pinch/wheel",
    description: "-/+ zoom, 0 resets 3D camera to player. Keyboard zoom only in 3D mode.",
    preconditions: "CONFIG.viewMode === '3d' for keyboard path.",
    expected: "zoomThreeCamera / resetThreeCamera adjust camera.",
    evidence: "Camera distance/framing change.",
    verification: "Framing changes and reset re-centres on player.",
  }),
  entry({
    id: "coil", name: "Armored Phalanx Coiling (C / RMB) — UNSUPPORTED",
    description: "Previously advertised in the Guide. No player coil handler exists: C is burrow, right-mouse is not bound to coil (context menu is suppressed). Claim removed from Guide in M1; do not re-advertise until implemented.",
    keyboard: [], touch: null, status: "unknown-unsupported",
    preconditions: "N/A — no implementation found in entrypoints.",
    expected: "Nothing. Pressing C burrows (see burrow).",
    evidence: "Absence of coil handler in keydown/touch dispatch (source audit M1).",
    verification: "UNKNOWN until a coil mechanic is implemented and tested.",
    failure: "Presenting coil as working would be a false claim.",
    unknown: "Whether coil was ever intended as a player action is unresolved; maintainer decision needed.",
  }),
]);

export const CONTROL_BY_ID = new Map(CONTROL_REGISTRY.map((c) => [c.id, c]));

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

export function hintHtml() {
  return CONTROL_REGISTRY.filter((c) => c.hint)
    .map((c) => `<div><kbd>${esc(c.hint[0])}</kbd> ${esc(c.hint[1])}</div>`)
    .join("\n    ");
}

export function guideHtml() {
  const rows = CONTROL_REGISTRY.map((c) => {
    const keys = c.keyboard.length ? c.keyboard.join(" / ") : "—";
    const touch = c.touch || "—";
    return `<div><b>${esc(c.name)}:</b> ${esc(c.description)}<br>` +
      `<span>Keyboard: ${esc(keys)} · Touch: ${esc(touch)} · Status: ${esc(c.status)}</span></div>`;
  }).join("\n");
  return `<div class="drawer-section-title"><span>Controls (from registry)</span></div>` +
    `<div style="font-size: 10px; color: var(--text-muted); line-height: 1.5; display: flex; flex-direction: column; gap: 8px;">${rows}</div>`;
}

// Render HUD hint + Guide control list + vault button labels from the
// registry. Safe to call once after DOM parse; missing nodes are
// skipped so partial entrypoints do not crash.
export function applyControlRegistry(doc = document) {
  const hint = doc.getElementById("controls-hint");
  if (hint) hint.innerHTML = hintHtml();
  const guide = doc.getElementById("control-registry-guide");
  if (guide) guide.innerHTML = guideHtml();
  const lbl = doc.getElementById("vault-btn-lbl");
  if (lbl) lbl.textContent = "VAULT";
  const sub = doc.getElementById("vault-btn-sub");
  if (sub) sub.textContent = "HOLD BURROW";
  const vaultBtn = doc.getElementById("act-vault");
  if (vaultBtn) vaultBtn.title =
    "Tap: Vault / Mid-Air Dive / Erupt (R) · Hold button or C: Burrow";
}
