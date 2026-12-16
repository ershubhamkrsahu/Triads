/**
 * Procedural emote & life engine for Triad's companion mascots (Pip & Momo).
 *
 * Pure numeric state machine with zero Three.js dependency and zero per-frame
 * heap allocations: `update(dt)` writes into a single reused `pose` object
 * and `emote` descriptor. Supports:
 * - Always-on living layer (breathing, independent blinking, spring-damped
 *   topper physics, look-at tracking, beat-synced music sway)
 * - 9 gameplay stage emotes (menu_welcome, my_turn, piece_selected,
 *   move_placed, hop_reaction, threat_alert, threat_blocked, victory, defeat)
 * - 6 spontaneous random idle emotes every 7-14s (wave, stretch/yawn,
 *   board-edge peek, happy jig, tiny sneeze, butterfly watch)
 * - Direct poke interaction + full `prefers-reduced-motion` adaptation
 */

export type FigurineSide = 1 | 2;

export type MicroEmoteKind = "alert" | "note" | "zzz" | "sparkle" | "heart" | "star";

export type IdleEmoteKind =
  | "wave"
  | "stretch"
  | "peek"
  | "jig"
  | "sneeze"
  | "butterfly";

export type FigurineEvent =
  | "menuWelcome"
  | "turnStart"
  | "score"
  | "ownMove"
  | "opponentMove"
  | "hopLand"
  | "pieceSelected"
  | "threatened"
  | "threatening"
  | "threatBlocked"
  | "opponentBlocked"
  | "victory"
  | "defeat"
  | "poke"
  | "siblingWave"
  | "rematchHoverStart"
  | "rematchHoverEnd"
  | "reset";

/** Continuous inputs mutated in place by ToyBoard every frame. */
export interface FigurineInput {
  myTurn: boolean;
  selectedByMe: boolean;
  selectedByOpponent: boolean;
  /** 0 calm -> 1 actively thinking -> impatient beyond ~8s. */
  thinking: number;
  threatened: boolean;
  threatening: boolean;
  reducedMotion: boolean;
  lookActive: boolean;
  lookYawTarget: number;
  lookPitchTarget: number;
  /** Music beat sync (0..1 phase & pulse when active). */
  musicPlaying: boolean;
  musicBeatPhase: number;
  musicPulse: number;
  /** Enables spontaneous idle life when true (e.g., menu or slow turns). */
  idleEnabled: boolean;
  /** World-relative yaw/pitch toward a nearby garden butterfly. */
  butterflyActive: boolean;
  butterflyYaw: number;
  butterflyPitch: number;
  /** Relative yaw toward the sibling figurine for friendly wave glances. */
  siblingYaw: number;
}

export interface EmoteSignal {
  kind: MicroEmoteKind | null;
  active: boolean;
  age: number;
  duration: number;
}

/** Output channels applied to the articulated figurine rig. Reused, never reallocated. */
export interface FigurinePose {
  hopY: number;
  forwardZ: number;
  rootScaleY: number;
  rootScaleXZ: number;
  bodyPitch: number;
  bodyRoll: number;
  bodyYaw: number;
  bodyScaleY: number;
  bodyScaleXZ: number;
  armLeftZ: number;
  armRightZ: number;
  armLeftPitch: number;
  armRightPitch: number;
  footLeftY: number;
  footRightY: number;
  footLeftPitch: number;
  footRightPitch: number;
  faceYaw: number;
  facePitch: number;
  eyeScaleX: number;
  eyeScaleY: number;
  spin: number;
  topperPitch: number;
  topperRoll: number;
  emote: EmoteSignal;
}

const TAU = Math.PI * 2;
const DONE = 99;

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export class FigurineAnimator {
  readonly pose: FigurinePose = {
    hopY: 0,
    forwardZ: 0,
    rootScaleY: 1,
    rootScaleXZ: 1,
    bodyPitch: 0,
    bodyRoll: 0,
    bodyYaw: 0,
    bodyScaleY: 1,
    bodyScaleXZ: 1,
    armLeftZ: 0,
    armRightZ: 0,
    armLeftPitch: 0,
    armRightPitch: 0,
    footLeftY: 0,
    footRightY: 0,
    footLeftPitch: 0,
    footRightPitch: 0,
    faceYaw: 0,
    facePitch: 0,
    eyeScaleX: 1,
    eyeScaleY: 1,
    spin: 0,
    topperPitch: 0,
    topperRoll: 0,
    emote: { kind: null, active: false, age: 0, duration: 1 },
  };

  readonly input: FigurineInput = {
    myTurn: false,
    selectedByMe: false,
    selectedByOpponent: false,
    thinking: 0,
    threatened: false,
    threatening: false,
    reducedMotion: false,
    lookActive: false,
    lookYawTarget: 0,
    lookPitchTarget: 0,
    musicPlaying: false,
    musicBeatPhase: 0,
    musicPulse: 0,
    idleEnabled: true,
    butterflyActive: false,
    butterflyYaw: 0,
    butterflyPitch: 0.28,
    siblingYaw: 0,
  };

  /** Callback invoked when this mascot initiates a friendly wave toward its sibling. */
  onIdleWaveStart: (() => void) | null = null;

  private readonly side: FigurineSide;
  private readonly phase: number;
  private time = 0;
  private breathPhase = 0;

  // Damped continuous channels.
  private excitement = 0.14;
  private crouch = 0;
  private lean = 0;
  private armRaise = 0;
  private armToCheek = 0;
  private slump = 0;
  private eyeWide = 0;
  private eyeHappy = 0;
  private eyeFocus = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  private beatSway = 0;

  // Transient reaction timers (seconds since trigger; DONE = inactive).
  private welcomeT = DONE;
  private turnHopT = DONE;
  private scoreT = DONE;
  private celebrateT = DONE;
  private hopLandT = DONE;
  private attentiveT = DONE;
  private pokeT = DONE;
  private blockedT = DONE;
  private shakeT = DONE;
  private defeatT = DONE;

  // Spontaneous idle state.
  private activeIdle: IdleEmoteKind | null = null;
  private idleAge = 0;
  private idleDuration = 0;
  private nextIdleAt = 5.5;
  private lastIdleKind: IdleEmoteKind | null = null;

  // Sticky outcome flags.
  private won = false;
  private lost = false;
  private rematchHover = false;
  private victorySpin = 0;
  private prevThreatened = false;

  // Blink scheduling.
  private nextBlink = 1.2;
  private blinkT = DONE;

  // Topper secondary-motion spring.
  private topperPitch = 0;
  private topperPitchVel = 0;
  private topperRoll = 0;
  private topperRollVel = 0;
  private prevHopY = 0;
  private prevLean = 0;

  constructor(side: FigurineSide) {
    this.side = side;
    this.phase = side === 1 ? 0.35 : 2.15;
    this.nextBlink = 0.8 + Math.random() * 2;
    this.nextIdleAt = side === 1 ? 4.2 + Math.random() * 3.5 : 8.5 + Math.random() * 4.5;
  }

  private showEmote(kind: MicroEmoteKind, duration: number): void {
    this.pose.emote.kind = kind;
    this.pose.emote.active = true;
    this.pose.emote.age = 0;
    this.pose.emote.duration = duration;
  }

  private clearIdle(): void {
    this.activeIdle = null;
    this.idleAge = 0;
  }

  notify(event: FigurineEvent): void {
    switch (event) {
      case "menuWelcome":
        this.welcomeT = this.side === 1 ? 0 : -0.35;
        this.clearIdle();
        break;
      case "turnStart":
        this.turnHopT = 0;
        this.clearIdle();
        break;
      case "score":
        this.scoreT = 0;
        this.showEmote("star", 1.35);
        this.clearIdle();
        break;
      case "ownMove":
        this.celebrateT = 0;
        this.clearIdle();
        break;
      case "hopLand":
        this.hopLandT = 0;
        this.clearIdle();
        break;
      case "opponentMove":
        this.attentiveT = 0;
        this.clearIdle();
        break;
      case "pieceSelected":
        this.turnHopT = 0;
        this.clearIdle();
        break;
      case "threatened":
        this.showEmote("alert", 1.45);
        this.clearIdle();
        break;
      case "threatBlocked":
        this.blockedT = 0;
        this.showEmote("sparkle", 1.35);
        this.clearIdle();
        break;
      case "opponentBlocked":
        this.shakeT = 0;
        this.clearIdle();
        break;
      case "victory":
        this.won = true;
        this.lost = false;
        this.turnHopT = 0;
        this.showEmote("star", 2.2);
        this.clearIdle();
        break;
      case "defeat":
        this.lost = true;
        this.won = false;
        this.defeatT = 0;
        this.clearIdle();
        break;
      case "poke":
        this.pokeT = 0;
        this.showEmote("heart", 1.25);
        this.clearIdle();
        break;
      case "siblingWave":
        if (!this.won && !this.lost && !this.input.threatened && !this.input.selectedByMe) {
          this.activeIdle = "wave";
          this.idleAge = 0;
          this.idleDuration = 2.0;
        }
        break;
      case "rematchHoverStart":
        this.rematchHover = true;
        break;
      case "rematchHoverEnd":
        this.rematchHover = false;
        break;
      case "reset":
        this.won = false;
        this.lost = false;
        this.rematchHover = false;
        this.prevThreatened = false;
        this.slump = 0;
        this.victorySpin = 0;
        this.turnHopT = DONE;
        this.scoreT = DONE;
        this.celebrateT = DONE;
        this.hopLandT = DONE;
        this.blockedT = DONE;
        this.shakeT = DONE;
        this.defeatT = DONE;
        this.pose.emote.active = false;
        this.clearIdle();
        break;
      default:
        break;
    }
  }

  get isVictorious(): boolean {
    return this.won;
  }

  private triggerRandomIdle(): void {
    const candidates: IdleEmoteKind[] = ["wave", "stretch", "peek", "sneeze"];
    if (this.input.musicPlaying && !this.input.reducedMotion) candidates.push("jig");
    if (this.input.butterflyActive) candidates.push("butterfly");
    const filtered = candidates.filter((c) => c !== this.lastIdleKind);
    const pool = filtered.length > 0 ? filtered : candidates;
    const picked = pool[Math.floor(Math.random() * pool.length)] ?? "stretch";
    this.lastIdleKind = picked;
    this.activeIdle = picked;
    this.idleAge = 0;

    if (picked === "wave") {
      this.idleDuration = 2.2;
      this.onIdleWaveStart?.();
    } else if (picked === "stretch") {
      this.idleDuration = 2.4;
      this.showEmote("zzz", 1.5);
    } else if (picked === "peek") {
      this.idleDuration = 2.2;
    } else if (picked === "jig") {
      this.idleDuration = 1.6;
      this.showEmote("note", 1.5);
    } else if (picked === "sneeze") {
      this.idleDuration = 1.45;
    } else if (picked === "butterfly") {
      this.idleDuration = 2.6;
    }
  }

  update(dt: number): FigurinePose {
    const pose = this.pose;
    const input = this.input;
    const reduced = input.reducedMotion;
    this.time += dt;
    const t = this.time;

    // Advance transient timers.
    if (this.welcomeT < 5) this.welcomeT += dt;
    this.turnHopT += dt;
    this.scoreT += dt;
    this.celebrateT += dt;
    this.hopLandT += dt;
    this.attentiveT += dt;
    this.pokeT += dt;
    this.blockedT += dt;
    this.shakeT += dt;
    this.defeatT += dt;
    this.blinkT += dt;

    if (pose.emote.active) {
      pose.emote.age += dt;
      if (pose.emote.age >= pose.emote.duration) {
        pose.emote.active = false;
      }
    }

    if (input.threatened && !this.prevThreatened) {
      this.showEmote("alert", 1.45);
      this.clearIdle();
    }
    this.prevThreatened = input.threatened;

    const celebrating = this.won;
    const defeated = this.lost && !this.rematchHover;
    const busyWithStage =
      celebrating ||
      defeated ||
      input.selectedByMe ||
      input.threatened ||
      input.threatening ||
      this.pokeT < 0.7 ||
      this.blockedT < 0.8 ||
      this.celebrateT < 0.6 ||
      this.welcomeT < 2.2;

    if (busyWithStage && this.activeIdle) {
      this.clearIdle();
    }

    // Spontaneous idle trigger every 7-14s when calm.
    if (this.activeIdle) {
      this.idleAge += dt;
      if (this.idleAge >= this.idleDuration) {
        this.clearIdle();
        this.nextIdleAt = t + 7 + Math.random() * 7;
      }
    } else if (input.idleEnabled && !busyWithStage && t >= this.nextIdleAt) {
      this.triggerRandomIdle();
      this.nextIdleAt = t + 7 + Math.random() * 7;
    }

    // --- Continuous damped channels -------------------------------------
    const excitementTarget = celebrating
      ? 1
      : input.selectedByMe
        ? 0.88
        : input.threatened
          ? 0.74
          : input.threatening
            ? 0.68
            : input.myTurn
              ? 0.56
              : input.thinking > 0.4
                ? 0.46
                : 0.14;
    this.excitement = damp(this.excitement, defeated ? 0.05 : excitementTarget, 5, dt);

    const crouchTarget = input.selectedByMe ? 1 : input.threatened ? 0.48 : 0;
    this.crouch = damp(this.crouch, crouchTarget, 7, dt);

    const slumpTarget = defeated ? 1 : 0;
    this.slump = damp(this.slump, slumpTarget, this.rematchHover ? 10 : 3.2, dt);

    let leanTarget = 0;
    if (input.selectedByMe) leanTarget = 0.24;
    else if (input.threatening) leanTarget = 0.18;
    else if (input.myTurn) leanTarget = 0.11;
    else if (input.selectedByOpponent) leanTarget = 0.06;
    this.lean = damp(this.lean, leanTarget, 6, dt);

    const armCheekTarget = input.threatened && !defeated ? 1 : 0;
    this.armToCheek = damp(this.armToCheek, armCheekTarget, 9, dt);

    let armTarget = 0.08;
    if (celebrating) armTarget = 0.88;
    else if (input.selectedByMe) armTarget = 0.48;
    else if (input.threatened) armTarget = 0.62;
    else if (input.threatening) armTarget = 0.46;
    else if (input.myTurn) armTarget = 0.34;
    else if (defeated) armTarget = -0.35;
    this.armRaise = damp(this.armRaise, armTarget, 6, dt);

    this.eyeWide = damp(
      this.eyeWide,
      input.threatened ? 1 : this.pokeT < 0.5 || (this.activeIdle === "sneeze" && this.idleAge < 0.55) ? 0.55 : 0,
      8,
      dt
    );
    this.eyeHappy = damp(
      this.eyeHappy,
      celebrating ||
        this.blockedT < 0.7 ||
        this.celebrateT < 0.45 ||
        this.welcomeT >= 0 && this.welcomeT < 2.0 ||
        this.activeIdle === "wave" ||
        this.activeIdle === "jig"
        ? 1
        : 0,
      8,
      dt
    );
    this.eyeFocus = damp(
      this.eyeFocus,
      input.selectedByMe || this.activeIdle === "peek"
        ? 1
        : input.thinking > 0.3 && input.myTurn
          ? 0.6
          : 0,
      8,
      dt
    );

    // --- Look-at tracking (organic damped yaw/pitch) --------------------
    const wanderYaw = Math.sin(t * 0.35 + this.phase) * 0.16;
    let yawTarget = input.lookActive ? input.lookYawTarget : wanderYaw;
    let pitchTarget = input.lookActive ? input.lookPitchTarget : -0.04;
    if (this.activeIdle === "wave") {
      yawTarget = input.siblingYaw;
      pitchTarget = -0.02;
    } else if (this.activeIdle === "butterfly" && input.butterflyActive) {
      yawTarget = input.butterflyYaw;
      pitchTarget = input.butterflyPitch;
    } else if (this.activeIdle === "peek") {
      yawTarget = 0;
      pitchTarget = -0.26;
    }
    this.lookYaw = damp(this.lookYaw, yawTarget, 4, dt);
    this.lookPitch = damp(this.lookPitch, pitchTarget, 4, dt);

    // --- Music beat sway (smoothly damps out when muted/paused) -----------
    const beatTarget = input.musicPlaying && !reduced ? 1 : 0;
    this.beatSway = damp(this.beatSway, beatTarget, 4.5, dt);
    const beatBob = this.beatSway * Math.sin(input.musicBeatPhase * TAU) * 0.045;
    const beatGroove = this.beatSway * input.musicPulse * 0.025;

    // --- Breathing --------------------------------------------------------
    const breathRate = 1.65 + this.excitement * 2.1;
    this.breathPhase += dt * breathRate;
    const breath = Math.sin(this.breathPhase + this.phase * 3) * (0.014 + this.excitement * 0.014);

    // --- Hops & Idle Body Displacement -----------------------------------
    const hopAmp = reduced ? 0.3 : 1;
    let hopY = 0;
    let hopSquash = 0;
    let forwardZ = 0;
    const addHop = (timer: number, duration: number, height: number) => {
      if (timer >= 0 && timer < duration) {
        const p = timer / duration;
        hopY += Math.sin(p * Math.PI) * height * hopAmp;
        hopSquash = Math.max(hopSquash, Math.sin(p * Math.PI * 2) * 0.09);
      }
    };
    addHop(this.turnHopT, 0.48, 0.3);
    addHop(this.scoreT, 0.6, 0.45);
    addHop(this.celebrateT, 0.44, 0.25);
    addHop(this.pokeT, 0.5, 0.24);
    if (this.hopLandT < 0.38) {
      const p = this.hopLandT / 0.38;
      hopY += Math.sin(p * Math.PI * 2) * 0.08 * hopAmp;
    }
    if (this.lost && this.rematchHover && !reduced) {
      hopY += Math.abs(Math.sin(t * 7 + this.phase)) * 0.16;
    }
    if (input.selectedByMe && !reduced) {
      hopY += Math.abs(Math.sin(t * 6 + this.phase)) * 0.04;
    }
    if (celebrating) {
      hopY += reduced
        ? Math.sin(t * 2 + this.phase) * 0.04 + 0.04
        : Math.abs(Math.sin(t * 5.4 + this.phase)) * 0.52;
    }

    // Idle vertical/forward motion
    let stretchScaleY = 0;
    let idleSpin = 0;
    let idlePitch = 0;
    let idleRoll = 0;
    if (this.activeIdle) {
      const p = this.idleAge / this.idleDuration;
      if (this.activeIdle === "stretch") {
        const curve = Math.sin(p * Math.PI);
        stretchScaleY = curve * (reduced ? 0.04 : 0.16);
        idlePitch = -curve * 0.1;
      } else if (this.activeIdle === "peek") {
        const curve = Math.sin(p * Math.PI);
        forwardZ = curve * (reduced ? 0.08 : 0.28);
        idlePitch = curve * 0.34;
        hopY += curve * 0.08 * hopAmp;
      } else if (this.activeIdle === "jig") {
        if (!reduced) {
          idleSpin = easeOutCubic(Math.min(1, p / 0.72)) * TAU;
          hopY += Math.abs(Math.sin(p * Math.PI * 2)) * 0.2;
        }
      } else if (this.activeIdle === "sneeze") {
        if (this.idleAge < 0.55) {
          // Anticipation tilt back
          const a = this.idleAge / 0.55;
          idlePitch = -a * 0.26;
          stretchScaleY = a * 0.06;
        } else if (this.idleAge < 0.85) {
          // Crisp sneeze pop forward
          const s = (this.idleAge - 0.55) / 0.3;
          idlePitch = Math.sin(s * Math.PI) * 0.42;
          hopY += Math.sin(s * Math.PI) * 0.18 * hopAmp;
          hopSquash = Math.sin(s * Math.PI) * -0.1;
        } else {
          // Cute head wiggle recovery
          const w = (this.idleAge - 0.85) / 0.6;
          idleRoll = Math.sin(w * Math.PI * 4) * 0.12 * (1 - w);
        }
      }
    }

    // Proud double-nod after hop landing
    let doubleNod = 0;
    if (this.hopLandT < 0.52) {
      doubleNod = Math.abs(Math.sin((this.hopLandT / 0.52) * Math.PI * 2)) * 0.16;
    }

    // --- Spins ------------------------------------------------------------
    if (celebrating && !reduced) {
      this.victorySpin = (this.victorySpin + dt * 1.55) % TAU;
    }
    let timedSpin = 0;
    if (!reduced && this.pokeT < 0.55) {
      timedSpin = easeOutCubic(Math.min(1, this.pokeT / 0.55)) * TAU;
    } else if (!reduced && this.blockedT < 0.65) {
      timedSpin = easeOutCubic(Math.min(1, this.blockedT / 0.65)) * TAU;
    }
    const spin = this.victorySpin + timedSpin + idleSpin;

    // --- Root squash with volume preservation ---------------------------
    const rootScaleY =
      1 -
      this.crouch * 0.07 -
      this.slump * 0.14 +
      hopSquash -
      breath * 0.35 +
      stretchScaleY +
      beatGroove;
    pose.hopY = hopY + beatGroove * 0.6;
    pose.forwardZ = forwardZ;
    pose.rootScaleY = rootScaleY;
    pose.rootScaleXZ = 1 / Math.sqrt(Math.max(0.25, rootScaleY));
    pose.spin = spin;

    // --- Body pose --------------------------------------------------------
    let pitch = this.lean * 0.55 + this.slump * 0.34 + idlePitch + doubleNod;
    if (this.celebrateT < 0.45) {
      pitch += Math.sin((this.celebrateT / 0.45) * Math.PI) * 0.14;
    }
    if (this.attentiveT < 0.6) {
      pitch += Math.sin((this.attentiveT / 0.6) * Math.PI) * 0.06;
    }
    let roll = Math.sin(t * 0.6 + this.phase) * 0.018 * (1 - this.excitement) + beatBob + idleRoll;
    if (input.threatened && !reduced && !defeated) {
      roll += Math.sin(t * 38 + this.phase) * 0.022;
    }
    if (input.threatening && !reduced && !defeated) {
      roll += Math.sin(t * 5.5 + this.phase) * 0.045;
    }
    if (this.shakeT < 0.55) {
      roll += Math.sin(t * 14) * 0.08 * (1 - this.shakeT / 0.55);
    }
    if (defeated && !reduced) {
      const dizzyFade = this.defeatT < 1.2 ? 1 : 0.35;
      roll += Math.sin(t * 8 + this.phase) * 0.08 * dizzyFade;
    }
    pose.bodyPitch = pitch;
    pose.bodyRoll = roll;
    pose.bodyYaw =
      this.lookYaw * 0.3 +
      Math.sin(t * 2.1 + this.phase) * 0.03 * this.excitement +
      (this.shakeT < 0.55 ? Math.sin(t * 18) * 0.18 * (1 - this.shakeT / 0.55) : 0);
    pose.bodyScaleY = 1 + breath - this.crouch * 0.03 + (input.threatening ? 0.04 : 0);
    pose.bodyScaleXZ = 1 - breath * 0.55 + this.crouch * 0.015 + (input.threatening ? 0.05 : 0);

    // --- Arms ---------------------------------------------------------------
    const welcomeWave =
      this.welcomeT >= 0 && this.welcomeT < 1.8 && !reduced
        ? Math.sin(this.welcomeT * 11) * 0.52 * (1 - this.welcomeT / 1.8)
        : 0;
    const idleWaveMotion =
      this.activeIdle === "wave" && !reduced
        ? Math.sin(this.idleAge * 12) * 0.52 * Math.sin((this.idleAge / this.idleDuration) * Math.PI)
        : 0;
    const stretchArms =
      this.activeIdle === "stretch"
        ? Math.sin((this.idleAge / this.idleDuration) * Math.PI) * 1.15
        : 0;
    const celebrateWave = celebrating && !reduced ? Math.sin(t * 10 + this.phase) * 0.48 : 0;
    const fistPump =
      this.celebrateT < 0.45 && !reduced
        ? Math.sin((this.celebrateT / 0.45) * Math.PI) * 0.65
        : 0;
    const droop = -this.slump * 0.5;
    const cheekPose = this.armToCheek * 0.62;

    pose.armLeftZ = 0.1 + this.armRaise * 0.78 + stretchArms + cheekPose + droop * 0.4 + celebrateWave * 0.5;
    pose.armRightZ =
      -(0.1 + this.armRaise * 0.78 + stretchArms + cheekPose + fistPump) -
      celebrateWave -
      welcomeWave -
      idleWaveMotion +
      droop * 0.4;
    pose.armLeftPitch = -this.slump * 0.35 - this.crouch * 0.15 + this.armToCheek * 0.45;
    pose.armRightPitch =
      -this.slump * 0.35 -
      this.crouch * 0.15 +
      this.armToCheek * 0.45 -
      (welcomeWave !== 0 || idleWaveMotion !== 0 ? 0.35 : 0) -
      fistPump * 0.4;

    // --- Feet (tapping when selected/thinking, playful bounce during jig) ---
    let footTapL = 0;
    let footTapR = 0;
    if (!reduced && !defeated) {
      if (input.selectedByMe) {
        footTapL = Math.max(0, Math.sin(t * 14 + this.phase)) * 0.06;
        footTapR = Math.max(0, Math.sin(t * 14 + this.phase + Math.PI)) * 0.06;
      } else if (input.myTurn && input.thinking > 0.35) {
        footTapR = Math.max(0, Math.sin(t * 9 + this.phase)) * 0.055 * input.thinking;
      }
    }
    pose.footLeftY = footTapL;
    pose.footRightY = footTapR;
    pose.footLeftPitch = footTapL * 4 - this.slump * 0.25;
    pose.footRightPitch = footTapR * 4 - this.slump * 0.25;

    // --- Face & eyes --------------------------------------------------------
    pose.faceYaw = this.lookYaw * 0.58;
    pose.facePitch = this.lookPitch + pitch * 0.35 - beatBob * 1.1;

    if (t >= this.nextBlink) {
      this.blinkT = 0;
      this.nextBlink = t + 2.5 + Math.random() * 3;
    }
    let blinkScale = 1;
    if (this.blinkT < 0.18) {
      blinkScale = 1 - Math.sin((this.blinkT / 0.18) * Math.PI) * 0.92;
    }
    if (this.activeIdle === "sneeze" && this.idleAge >= 0.52 && this.idleAge <= 0.85) {
      blinkScale = 0.12;
    }
    const happySquint = 1 - this.eyeHappy * 0.46;
    const focusSquint = 1 - this.eyeFocus * 0.24;
    const wideScale = 1 + this.eyeWide * 0.24;
    pose.eyeScaleY = Math.max(0.08, blinkScale * happySquint * focusSquint * wideScale);
    pose.eyeScaleX = (1 + this.eyeWide * 0.15) * (1 - this.eyeFocus * 0.1);

    // --- Topper secondary spring (lags hops, leans & sneeze) ---------------
    const hopVel = dt > 0 ? (hopY - this.prevHopY) / dt : 0;
    const leanVel = dt > 0 ? (this.lean - this.prevLean) / dt : 0;
    const topperTargetPitch = -this.lean * 0.55 - hopVel * 0.045 - this.slump * 0.5 - idlePitch * 0.8;
    const topperTargetRoll = -roll * 0.85 - leanVel * 0.02 + beatBob * 1.4;
    const stiff = 85;
    const dampingC = 8.5;
    this.topperPitchVel += (-stiff * (this.topperPitch - topperTargetPitch) - dampingC * this.topperPitchVel) * dt;
    this.topperPitch += this.topperPitchVel * dt;
    this.topperRollVel += (-stiff * (this.topperRoll - topperTargetRoll) - dampingC * this.topperRollVel) * dt;
    this.topperRoll += this.topperRollVel * dt;
    pose.topperPitch = this.topperPitch;
    pose.topperRoll = this.topperRoll;
    this.prevHopY = hopY;
    this.prevLean = this.lean;

    return pose;
  }
}
