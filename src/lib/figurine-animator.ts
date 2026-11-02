/**
 * Procedural reaction animator for Triad's two scorekeeper figurines.
 *
 * Pure numeric state machine with no Three.js dependency: `update(dt)`
 * writes into a single reused `pose` object, so the render loop can apply
 * it to pivot groups without allocating. All smoothing uses exponential
 * damping (frame-rate independent), transient reactions are timer-based,
 * and `prefers-reduced-motion` swaps spins/shivers/continuous hops for
 * gentle pose shifts.
 */

export type FigurineSide = 1 | 2;

export type FigurineEvent =
  | "turnStart"
  | "score"
  | "ownMove"
  | "opponentMove"
  | "pieceSelected"
  | "threatened"
  | "threatening"
  | "threatBlocked"
  | "opponentBlocked"
  | "victory"
  | "defeat"
  | "poke"
  | "rematchHoverStart"
  | "rematchHoverEnd"
  | "reset";

/** Continuous inputs, mutated in place by ToyBoard every frame. */
export interface FigurineInput {
  myTurn: boolean;
  selectedByMe: boolean;
  selectedByOpponent: boolean;
  /** 0 calm → 1 actively thinking → impatient beyond ~8s. */
  thinking: number;
  threatened: boolean;
  threatening: boolean;
  reducedMotion: boolean;
  lookActive: boolean;
  lookYawTarget: number;
  lookPitchTarget: number;
}

/** Output channels applied to the figurine rig. Reused, never reallocated. */
export interface FigurinePose {
  hopY: number;
  rootScaleY: number;
  rootScaleXZ: number;
  bodyPitch: number;
  bodyRoll: number;
  bodyYaw: number;
  bodyScaleY: number;
  bodyScaleXZ: number;
  armLeftZ: number;
  armRightZ: number;
  armPitch: number;
  faceYaw: number;
  facePitch: number;
  eyeScaleX: number;
  eyeScaleY: number;
  spin: number;
  topperPitch: number;
  topperRoll: number;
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
    rootScaleY: 1,
    rootScaleXZ: 1,
    bodyPitch: 0,
    bodyRoll: 0,
    bodyYaw: 0,
    bodyScaleY: 1,
    bodyScaleXZ: 1,
    armLeftZ: 0,
    armRightZ: 0,
    armPitch: 0,
    faceYaw: 0,
    facePitch: 0,
    eyeScaleX: 1,
    eyeScaleY: 1,
    spin: 0,
    topperPitch: 0,
    topperRoll: 0,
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
  };

  /** Stable per-figurine phase so the pair never moves in lockstep. */
  private readonly phase: number;
  private time = 0;
  private breathPhase = 0;

  // Damped continuous channels.
  private excitement = 0.12;
  private crouch = 0;
  private lean = 0;
  private armRaise = 0;
  private slump = 0;
  private eyeWide = 0;
  private eyeHappy = 0;
  private eyeFocus = 0;
  private lookYaw = 0;
  private lookPitch = 0;

  // Transient reaction timers (seconds since trigger; DONE = inactive).
  private turnHopT = DONE;
  private scoreT = DONE;
  private celebrateT = DONE;
  private attentiveT = DONE;
  private pokeT = DONE;
  private blockedT = DONE;
  private shakeT = DONE;
  private defeatT = DONE;

  // Sticky outcome flags.
  private won = false;
  private lost = false;
  private rematchHover = false;

  // Spin accumulator (victory only; poke/block use timed eased turns).
  private victorySpin = 0;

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
    this.phase = side === 1 ? 0.4 : 2.1;
    this.nextBlink = 0.8 + Math.random() * 2;
  }

  notify(event: FigurineEvent): void {
    switch (event) {
      case "turnStart":
        this.turnHopT = 0;
        break;
      case "score":
        this.scoreT = 0;
        break;
      case "ownMove":
        this.celebrateT = 0;
        break;
      case "opponentMove":
        this.attentiveT = 0;
        break;
      case "pieceSelected":
        this.turnHopT = 0;
        break;
      case "threatBlocked":
        this.blockedT = 0;
        break;
      case "opponentBlocked":
        this.shakeT = 0;
        break;
      case "victory":
        this.won = true;
        this.lost = false;
        this.turnHopT = 0;
        break;
      case "defeat":
        this.lost = true;
        this.won = false;
        this.defeatT = 0;
        break;
      case "poke":
        this.pokeT = 0;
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
        this.slump = 0;
        this.victorySpin = 0;
        this.turnHopT = DONE;
        this.scoreT = DONE;
        this.celebrateT = DONE;
        this.blockedT = DONE;
        this.shakeT = DONE;
        this.defeatT = DONE;
        break;
      default:
        break;
    }
  }

  get isVictorious(): boolean {
    return this.won;
  }

  update(dt: number): FigurinePose {
    const pose = this.pose;
    const input = this.input;
    const reduced = input.reducedMotion;
    this.time += dt;
    const t = this.time;

    // Advance transient timers.
    this.turnHopT += dt;
    this.scoreT += dt;
    this.celebrateT += dt;
    this.attentiveT += dt;
    this.pokeT += dt;
    this.blockedT += dt;
    this.shakeT += dt;
    this.defeatT += dt;
    this.blinkT += dt;

    const celebrating = this.won;
    const defeated = this.lost && !this.rematchHover;

    // --- Continuous damped channels -------------------------------------
    const excitementTarget = celebrating
      ? 1
      : input.selectedByMe
        ? 0.85
        : input.threatened
          ? 0.7
          : input.threatening
            ? 0.65
            : input.myTurn
              ? 0.55
              : input.thinking > 0.4
                ? 0.45
                : 0.12;
    this.excitement = damp(this.excitement, defeated ? 0.05 : excitementTarget, 5, dt);

    const crouchTarget = input.selectedByMe ? 1 : input.threatened ? 0.45 : 0;
    this.crouch = damp(this.crouch, crouchTarget, 7, dt);

    const slumpTarget = defeated ? 1 : 0;
    this.slump = damp(this.slump, slumpTarget, this.rematchHover ? 10 : 3.2, dt);

    let leanTarget = 0;
    if (input.selectedByMe) leanTarget = 0.22;
    else if (input.threatening) leanTarget = 0.16;
    else if (input.myTurn) leanTarget = 0.1;
    else if (this.selectedByOpponentAttentive()) leanTarget = 0.06;
    this.lean = damp(this.lean, leanTarget, 6, dt);

    let armTarget = 0.08;
    if (celebrating) armTarget = 0.85;
    else if (input.selectedByMe) armTarget = 0.5;
    else if (input.threatened) armTarget = 0.55;
    else if (input.threatening) armTarget = 0.45;
    else if (input.myTurn) armTarget = 0.35;
    else if (defeated) armTarget = -0.35;
    this.armRaise = damp(this.armRaise, armTarget, 6, dt);

    this.eyeWide = damp(this.eyeWide, input.threatened ? 1 : this.pokeT < 0.5 ? 0.5 : 0, 8, dt);
    this.eyeHappy = damp(
      this.eyeHappy,
      celebrating || this.blockedT < 0.7 || this.celebrateT < 0.45 ? 1 : 0,
      8,
      dt
    );
    this.eyeFocus = damp(
      this.eyeFocus,
      input.selectedByMe ? 1 : input.thinking > 0.3 && input.myTurn ? 0.6 : 0,
      8,
      dt
    );

    // --- Look-at tracking (organic damped yaw/pitch) --------------------
    const wanderYaw = Math.sin(t * 0.35 + this.phase) * 0.16;
    const yawTarget = input.lookActive ? input.lookYawTarget : wanderYaw;
    const pitchTarget = input.lookActive ? input.lookPitchTarget : -0.04;
    this.lookYaw = damp(this.lookYaw, yawTarget, 3.5, dt);
    this.lookPitch = damp(this.lookPitch, pitchTarget, 3.5, dt);

    // --- Breathing --------------------------------------------------------
    const breathRate = 1.6 + this.excitement * 2.2;
    this.breathPhase += dt * breathRate;
    const breath = Math.sin(this.breathPhase + this.phase * 3) * (0.012 + this.excitement * 0.014);

    // --- Hops -------------------------------------------------------------
    const hopAmp = reduced ? 0.3 : 1;
    let hopY = 0;
    let hopSquash = 0;
    const addHop = (timer: number, duration: number, height: number) => {
      if (timer < duration) {
        const p = timer / duration;
        hopY += Math.sin(p * Math.PI) * height * hopAmp;
        hopSquash = Math.max(hopSquash, Math.sin(p * Math.PI * 2) * 0.09);
      }
    };
    // Active figurine leans while the opponent is deciding a hop target.
    addHop(this.turnHopT, 0.5, 0.3);
    addHop(this.scoreT, 0.6, 0.45);
    addHop(this.celebrateT, 0.45, 0.24);
    addHop(this.pokeT, 0.5, 0.22);
    if (this.lost && this.rematchHover && !reduced) {
      hopY += Math.abs(Math.sin(t * 7 + this.phase)) * 0.16;
    }
    if (input.selectedByMe && !reduced) {
      hopY += Math.abs(Math.sin(t * 6 + this.phase)) * 0.05;
    }
    if (celebrating) {
      hopY += reduced
        ? Math.sin(t * 2 + this.phase) * 0.04 + 0.04
        : Math.abs(Math.sin(t * 5.2 + this.phase)) * 0.5;
    }

    // --- Spins ------------------------------------------------------------
    if (celebrating && !reduced) {
      this.victorySpin = (this.victorySpin + dt * 1.5) % TAU;
    }
    // Poke twirl and blocked-celebration spin are timed full 360° turns that
    // settle facing forward; victory spin accumulates continuously.
    let timedSpin = 0;
    if (!reduced && this.pokeT < 0.55) {
      timedSpin = easeOutCubic(Math.min(1, this.pokeT / 0.55)) * TAU;
    } else if (!reduced && this.blockedT < 0.65) {
      timedSpin = easeOutCubic(Math.min(1, this.blockedT / 0.65)) * TAU;
    }
    const spin = this.victorySpin + timedSpin;

    // --- Root squash with volume preservation ---------------------------
    const rootScaleY = 1 - this.crouch * 0.07 - this.slump * 0.14 + hopSquash - breath * 0.4;
    pose.hopY = hopY;
    pose.rootScaleY = rootScaleY;
    pose.rootScaleXZ = 1 / Math.sqrt(Math.max(0.2, rootScaleY));
    pose.spin = spin;

    // --- Body pose --------------------------------------------------------
    let pitch = this.lean * 0.55 + this.slump * 0.34;
    if (this.celebrateT < 0.45) {
      pitch += Math.sin((this.celebrateT / 0.45) * Math.PI) * 0.14;
    }
    if (this.attentiveT < 0.6) {
      pitch += Math.sin((this.attentiveT / 0.6) * Math.PI) * 0.05;
    }
    let roll = Math.sin(t * 0.6 + this.phase) * 0.018 * (1 - this.excitement);
    if (input.threatened && !reduced && !defeated) {
      roll += Math.sin(t * 38 + this.phase) * 0.018;
    }
    if (this.shakeT < 0.5) {
      roll += Math.sin(t * 14) * 0.07 * (1 - this.shakeT / 0.5);
    }
    if (defeated && this.defeatT < 0.6) {
      roll += Math.sin(t * 16) * 0.05 * (1 - this.defeatT / 0.6);
    }
    pose.bodyPitch = pitch;
    pose.bodyRoll = roll;
    pose.bodyYaw = this.lookYaw * 0.3 + Math.sin(t * 2.1 + this.phase) * 0.03 * this.excitement;
    pose.bodyScaleY = 1 + breath - this.crouch * 0.03;
    pose.bodyScaleXZ = 1 - breath * 0.55 + this.crouch * 0.015;

    // --- Arms ---------------------------------------------------------------
    const wave = celebrating && !reduced ? Math.sin(t * 10 + this.phase) * 0.45 : 0;
    const tap =
      input.myTurn && input.thinking > 0.3 && !reduced
        ? Math.sin(t * 7 + this.phase) * 0.14 * input.thinking
        : 0;
    const droop = -this.slump * 0.5;
    // Left arm tips outward with positive Z rotation, right arm mirrored.
    pose.armLeftZ = 0.1 + this.armRaise * 0.8 + droop * 0.4;
    pose.armRightZ = -(0.1 + this.armRaise * 0.8) - wave - tap + droop * 0.4;
    pose.armPitch = -this.slump * 0.35 - this.crouch * 0.15;

    // --- Face & eyes --------------------------------------------------------
    pose.faceYaw = this.lookYaw * 0.55;
    pose.facePitch = this.lookPitch + pitch * 0.35;

    if (t >= this.nextBlink) {
      this.blinkT = 0;
      this.nextBlink = t + 2.5 + Math.random() * 3;
    }
    let blinkScale = 1;
    if (this.blinkT < 0.18) {
      blinkScale = 1 - Math.sin((this.blinkT / 0.18) * Math.PI) * 0.92;
    }
    const happySquint = 1 - this.eyeHappy * 0.45;
    const focusSquint = 1 - this.eyeFocus * 0.22;
    const wideScale = 1 + this.eyeWide * 0.22;
    pose.eyeScaleY = Math.max(0.08, blinkScale * happySquint * focusSquint * wideScale);
    pose.eyeScaleX = (1 + this.eyeWide * 0.14) * (1 - this.eyeFocus * 0.1);

    // --- Topper secondary spring (lags hops and leans) ----------------------
    const hopVel = dt > 0 ? (hopY - this.prevHopY) / dt : 0;
    const leanVel = dt > 0 ? (this.lean - this.prevLean) / dt : 0;
    const topperTargetPitch = -this.lean * 0.55 - hopVel * 0.045 - this.slump * 0.5;
    const topperTargetRoll = -roll * 0.8 - leanVel * 0.02;
    const stiff = 85;
    const dampingC = 9;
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

  private selectedByOpponentAttentive(): boolean {
    return this.input.selectedByOpponent;
  }
}
