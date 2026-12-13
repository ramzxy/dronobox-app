/*
 * This file is part of Betaflight.
 *
 * Betaflight is free software. You can redistribute this software
 * and/or modify this software under the terms of the GNU General
 * Public License as published by the Free Software Foundation,
 * either version 3 of the License, or (at your option) any later
 * version.
 *
 * Betaflight is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 *
 * See the GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public
 * License along with this software.
 *
 * If not, see <http://www.gnu.org/licenses/>.
 */

import * as THREE from "three";
import { circuitBoard } from "./assemblyHardware";
import { AssemblyRig, buildCamera, type BuildView, type BuildPin } from "./AssemblyRig";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { DRONOBOX_KIT, type SpinDirection } from "@/dronobox/kit";
import type { KitGeometries } from "./kitMesh";
import { sandboxOutcome } from "@/dronobox/sandbox";
import { commutationStep } from "@/dronobox/esc";
import {
    KIT_COLOURS,
    MOTOR_MOUNT,
    createBattery,
    createFlatArrow,
    createGimbal,
    createGravityArrow,
    createMotor,
    createProp,
    createPropBlur,
    createReceiver,
    createSpinArrow,
    createEsc,
    createWire,
    placeWire,
    ESC_MOUNT,
    PHASE_COLOURS,
    glow,
    surface,
    type MotorRig,
} from "./kitParts";

/**
 * The DronoBox 3D stage. Every lesson picks a "shot": where the camera is, which parts lift out of
 * the drone, and which teaching overlays are shown. The stage eases between shots on its own
 * clock, so the Vue side only ever says what to show, never how to animate it.
 *
 * Scene units are millimetres, +y is up and the nose points along -z (as in Betaflight's own
 * model), so live attitude maps the same way the Setup tab maps it.
 */

export type ShotName =
    "hero" | "meet" | "gyro" | "align" | "level" | "esc" | "sandbox" | "safety" | "spin" | "done" | "gyroGame" | "axes";

export type KitPart = "frame" | "fc" | "pdb" | "esc" | "motor" | "prop" | "receiver" | "battery";

export const KIT_PARTS: readonly KitPart[] = ["frame", "fc", "pdb", "esc", "motor", "prop", "receiver", "battery"];

export interface AxisDemo {
    axis: "roll" | "pitch" | "yaw";
    angle: number;
}

export interface StageInput {
    build: BuildView | null;
    axisDemo: AxisDemo | null;
    assembly: number;
    shot: ShotName;
    /** Live attitude in degrees, as Betaflight reports it. */
    attitude: { roll: number; pitch: number; heading: number };
    /**
     * Once the gyro lesson has been reached, the 3D drone follows the real one on every shot,
     * with any lesson motion (the sandbox flight) added on top.
     */
    liveTilt: boolean;
    /** Motor being spun by the real motor test, 1-based. */
    spinningMotor: number | null;
    /**
     * No real drone (virtual mode): the model is the drone, so a motor under test visibly turns
     * its true way instead of only shivering, and the participant reads the direction off it.
     */
    virtualMotors: boolean;
    /** 0..1, how hard the motor under test is driven; the model's motor turns faster with it. */
    spinLevel: number;
    selectedMotor: number | null;
    /** Motors whose expected direction may be shown (already answered, or instructor mode). */
    revealedMotors: readonly number[];
    propsOn: boolean;
    batteryIn: boolean;
    highlight: KitPart | null;
    /** Parts lesson: everything but the highlighted part goes dark, so the part stands out. */
    dimOthers: boolean;
    /** Parts lesson: the part the camera moves in on. */
    focus: KitPart | null;
    /**
     * ESC lesson: the speed signal sent to the close-up motor (0..1), whether two of its wires are
     * swapped, and how many switching steps the ESC has made so far (it only counts up).
     */
    escDemo: { throttle: number; swapped: boolean; step: number } | null;
    sandbox: { dirs: Record<number, SpinDirection>; flying: boolean } | null;
    /**
     * Direction lesson: the board direction being tried, in degrees clockwise from the nose. The
     * yellow arrow shows where Betaflight would take the board's arrow to point.
     */
    alignSetting: number;
    /** Gyro game: the attitude to match (degrees, Betaflight convention), and whether it is matched. */
    ghost: { roll: number; pitch: number } | null;
    ghostMatched: boolean;
}

export interface LabelAnchor {
    part: KitPart;
    x: number;
    y: number;
    visible: boolean;
}

type ExplodeKey = "lid" | "fc" | "pdb" | "esc" | "motor" | "arm" | "receiver" | "battery";
type Overlay = "gimbal" | "gravity" | "align" | "spinArrows" | "labels" | "chip" | "wires";

interface Shot {
    /**
     * Camera as an orbit around `target`: azimuth 0 looks from behind the drone (+z, so the nose
     * points into the screen like Betaflight's model), 90 from its right side. Degrees and mm.
     */
    orbit: { azimuth: number; elevation: number; distance: number };
    target: [number, number, number];
    explode: Partial<Record<ExplodeKey, number>>;
    overlays: Overlay[];
    /** How the drone's attitude is driven in this shot. */
    motion: "rest" | "live" | "sandbox";
    /** Fade the lifted lid so the camera can look inside. */
    seeInside?: boolean;
}

const SHOTS: Record<ShotName, Shot> = {
    axes: {
        orbit: { azimuth: 22, elevation: 26, distance: 1120 },
        target: [0, 15, 0],
        explode: {},
        overlays: [],
        motion: "rest",
    },
    hero: {
        orbit: { azimuth: 38, elevation: 24, distance: 980 },
        target: [0, 10, 0],
        explode: {},
        overlays: [],
        motion: "rest",
    },
    meet: {
        orbit: { azimuth: 35, elevation: 30, distance: 1180 },
        target: [0, 30, 0],
        explode: { lid: 1, fc: 1, pdb: 1, esc: 1, motor: 1, arm: 1, receiver: 1, battery: 1 },
        overlays: ["labels"],
        motion: "rest",
    },
    gyro: {
        orbit: { azimuth: 0, elevation: 32, distance: 400 },
        target: [0, 58, 0],
        explode: { lid: 1, fc: 0.75 },
        overlays: ["gimbal", "chip"],
        motion: "live",
        seeInside: true,
    },
    align: {
        orbit: { azimuth: 28, elevation: 46, distance: 900 },
        target: [0, 20, -40],
        explode: { lid: 1, fc: 0.35 },
        overlays: ["align"],
        motion: "rest",
        seeInside: true,
    },
    level: {
        orbit: { azimuth: 90, elevation: 10, distance: 860 },
        target: [0, -5, 0],
        explode: {},
        overlays: ["gravity"],
        motion: "live",
    },
    esc: {
        orbit: { azimuth: 45, elevation: 26, distance: 360 },
        target: [100, 42, -100],
        explode: { esc: 0.7, motor: 0.9 },
        overlays: ["wires", "spinArrows"],
        motion: "rest",
    },
    sandbox: {
        orbit: { azimuth: 30, elevation: 22, distance: 1050 },
        target: [0, 80, 0],
        explode: {},
        overlays: ["spinArrows"],
        motion: "sandbox",
    },
    safety: {
        orbit: { azimuth: 32, elevation: 24, distance: 960 },
        target: [0, 20, 0],
        explode: {},
        overlays: [],
        motion: "rest",
    },
    spin: {
        orbit: { azimuth: 0, elevation: 60, distance: 940 },
        target: [0, 10, 0],
        explode: {},
        overlays: ["spinArrows"],
        motion: "rest",
    },
    gyroGame: {
        orbit: { azimuth: 0, elevation: 20, distance: 820 },
        target: [0, 15, 0],
        explode: {},
        overlays: [],
        motion: "live",
    },
    done: {
        orbit: { azimuth: 35, elevation: 18, distance: 980 },
        target: [0, 12, 0],
        explode: {},
        overlays: [],
        motion: "rest",
    },
};

function orbitPosition(shot: Shot, out: THREE.Vector3): THREE.Vector3 {
    const { azimuth, elevation, distance } = shot.orbit;
    const az = azimuth * DEG;
    const el = elevation * DEG;
    return out.set(
        shot.target[0] + Math.sin(az) * Math.cos(el) * distance,
        shot.target[1] + Math.sin(el) * distance,
        shot.target[2] + Math.cos(az) * Math.cos(el) * distance,
    );
}

// Exploded-view displacement at amount 1, in millimetres.
const EXPLODE_LIFT: Record<ExplodeKey, number> = {
    lid: 110,
    fc: 58,
    pdb: 26,
    esc: 22,
    motor: 40,
    arm: 0,
    receiver: 18,
    battery: -48,
};
const EXPLODE_OUT: Partial<Record<ExplodeKey, number>> = { arm: 20, esc: 20, motor: 20, receiver: 70 };

// Quarter turns for each arm copy, and which motor (1-based) sits on that arm. Arm 0 in the CAD
// is the front-left one (-x, -z); each copy turns it 90 degrees counter-clockwise seen from above.
const ARM_SLOTS: { quarter: number; motor: number }[] = [
    { quarter: 0, motor: 4 }, // front left
    { quarter: 1, motor: 3 }, // back left
    { quarter: 2, motor: 1 }, // back right
    { quarter: 3, motor: 2 }, // front right
];

const DEG = Math.PI / 180;
/** The motor in the ESC close-up: front right, nearest the camera. */
/** How dark the parts that are not picked get in the parts lesson (fraction of their colour removed). */
const DIM_DEPTH = 0.86;
/** How far a picked part's colour moves towards the pick colour. Blue on blue did not read. */
const PICK_TINT = 0.55;
const PICK_COLOUR = new THREE.Color(KIT_COLOURS.pick);

/**
 * Recolour a material from the colour it was built with (kept on first use): move it towards the
 * pick colour by `towards`, then darken it to `factor`.
 */
function tint(material: THREE.MeshStandardMaterial, factor: number, towards = 0): void {
    const base = (material.userData.baseColour as THREE.Color | undefined) ?? material.color.clone();
    material.userData.baseColour = base;
    material.color.copy(base).lerp(PICK_COLOUR, towards).multiplyScalar(factor);
}

/**
 * Parts lesson camera for each part: how high it looks from, and whether it swings round to the
 * part's own side of the drone (arm parts) or keeps looking from where it is (parts in the middle).
 * `turn` swings past the arm line so the motor at the tip does not hide the ESC behind it, and
 * `seeInside` fades the lifted lid, which otherwise sits right between the camera and the boards.
 */
const FOCUS_VIEWS: Record<KitPart, { elevation: number; outward: boolean; turn?: number; seeInside?: boolean }> = {
    frame: { elevation: 30, outward: false },
    fc: { elevation: 62, outward: false, seeInside: true },
    pdb: { elevation: 66, outward: false, seeInside: true },
    esc: { elevation: 40, outward: true, turn: 55 },
    motor: { elevation: 24, outward: true },
    prop: { elevation: 50, outward: true },
    receiver: { elevation: 34, outward: true },
    battery: { elevation: 2, outward: false },
};
/** Camera distance per millimetre of the part's bounding radius: the part fills about a third of the view. */
const FOCUS_FILL = 7.5;
const FOCUS_MIN_DISTANCE = 230;

export const ESC_DEMO_MOTOR = 2;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** The ESC demo has switched at least once, by throttle or one step at a time. */
function escStarted(demo: { throttle: number; step: number }): boolean {
    return demo.throttle > 0 || demo.step > 0;
}

/** Critically damped approach: frame-rate independent smoothing towards a target. */
function approach(current: number, target: number, rate: number, dt: number): number {
    return target + (current - target) * Math.exp(-rate * dt);
}

function angleApproach(current: number, target: number, rate: number, dt: number): number {
    let delta = (target - current) % (Math.PI * 2);
    if (delta > Math.PI) {
        delta -= Math.PI * 2;
    } else if (delta < -Math.PI) {
        delta += Math.PI * 2;
    }
    return current + delta * (1 - Math.exp(-rate * dt));
}

/**
 * The y rotation that points a createFlatArrow() (tip towards +z, the tail) `heading` radians
 * clockwise from the nose, seen from above: 0 points it at the nose (-z), 90 degrees to the right.
 */
function flatArrowYaw(heading: number): number {
    return Math.PI - heading;
}

/**
 * Critically damped spring towards a target (Game Programming Gems 4, 1.10). Unlike a plain
 * exponential it starts from the current velocity, so moves ease in as well as out.
 */
function smoothDamp(current: number, target: number, state: { v: number }, smoothTime: number, dt: number): number {
    const omega = 2 / Math.max(smoothTime, 0.0001);
    const x = omega * dt;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = current - target;
    const temp = (state.v + omega * change) * dt;
    state.v = (state.v - omega * temp) * decay;
    return target + (change + temp) * decay;
}

/** Whether new stage input is worth rendering: attitude jitter under a fifth of a degree is not. */
function inputChanged(before: StageInput, after: StageInput): boolean {
    for (const key of Object.keys(after) as (keyof StageInput)[]) {
        const a = before[key];
        const b = after[key];
        if (a === b) continue;
        if (key === "attitude") {
            const x = a as StageInput["attitude"];
            const y = b as StageInput["attitude"];
            if (
                Math.abs(x.roll - y.roll) > 0.2 ||
                Math.abs(x.pitch - y.pitch) > 0.2 ||
                Math.abs(x.heading - y.heading) > 0.2
            ) {
                return true;
            }
            continue;
        }
        if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return true;
        if (JSON.stringify(a) !== JSON.stringify(b)) return true;
    }
    return false;
}

interface MotorSlot {
    number: number;
    direction: SpinDirection;
    arm: THREE.Group;
    esc: THREE.Group;
    motor: MotorRig;
    motorHolder: THREE.Group;
    prop: THREE.Group;
    propHolder: THREE.Group;
    blur: THREE.Mesh;
    arrows: Record<SpinDirection, THREE.Group>;
    ring: THREE.Mesh;
    /** Unit vector from the centre towards this arm, in the drone's xz plane. */
    outward: THREE.Vector3;
    wires: THREE.Mesh[];
    angle: number;
    spinAngle: number;
    spinSpeed: number;
}

export class KitStage {
    readonly renderer: THREE.WebGLRenderer;
    private readonly scene = new THREE.Scene();
    private readonly environmentTarget: THREE.WebGLRenderTarget;
    private rig?: AssemblyRig;
    private readonly key = new THREE.DirectionalLight(0xfff4e3, 2.4);
    private readonly camera = new THREE.PerspectiveCamera(32, 1, 5, 6000);
    private readonly clock = new THREE.Clock();
    private running = false;
    private settleRemaining = 0;
    private lastFrame = 0;
    private reducedMotion = false;
    private readonly sharedGeometries: Set<THREE.BufferGeometry>;
    private readonly axisGuide = createGimbal(215);
    private readonly axisShaft = new THREE.Mesh(
        new THREE.CylinderGeometry(1.3, 1.3, 490, 8),
        glow(KIT_COLOURS.accent, 0.8),
    );
    private readonly scratchBase = new THREE.Vector3();
    private readonly scratchAcross = new THREE.Vector3();
    private readonly scratchEsc = new THREE.Vector3();
    private readonly scratchMotor = new THREE.Vector3();
    private readonly scratchFocus = new THREE.Vector3();
    private readonly scratchCentre = new THREE.Vector3();
    private readonly focusBox = new THREE.Box3();
    private readonly meshBox = new THREE.Box3();
    /** Parts of a focus target the framing leaves out, such as the propeller riding on a motor. */
    private readonly focusSkip = new Map<THREE.Object3D, THREE.Object3D>();
    private readonly focusSphere = new THREE.Sphere();
    /** Every object a part lesson pick can frame, with the label marker on it, in the same order. */
    private readonly focusTargets = new Map<KitPart, THREE.Object3D[]>();
    private readonly anchorChoices = new Map<KitPart, THREE.Object3D[]>();
    private focusPart: KitPart | null = null;
    private focusObject: THREE.Object3D | null = null;
    private focusAzimuth = 0;
    private lastHighlight: KitPart | null = null;
    /** 1 right after a part is picked, fading to 0: a short glow that draws the eye to it. */
    private pickFlash = 0;
    private readonly cameraPos = orbitPosition(SHOTS.hero, new THREE.Vector3());
    private readonly cameraTarget = new THREE.Vector3(...SHOTS.hero.target);

    /** Yaw lives on the outer group and pitch/roll on the inner one, like Betaflight's model. */
    private readonly yawGroup = new THREE.Group();
    private readonly tiltGroup = new THREE.Group();
    private readonly lift = new THREE.Group();

    private readonly parts = {} as Record<ExplodeKey, THREE.Object3D[]>;
    private readonly explode = {} as Record<ExplodeKey, number>;
    private readonly slots: MotorSlot[] = [];
    private readonly materials = new Map<KitPart, THREE.MeshStandardMaterial[]>();
    private readonly anchors = new Map<KitPart, THREE.Object3D>();

    private lidMaterials: THREE.MeshStandardMaterial[] = [];
    private lidGroup!: THREE.Group;
    private fcGroup!: THREE.Group;
    private chip!: THREE.Mesh;
    private gimbal!: ReturnType<typeof createGimbal>;
    private gravity!: THREE.Group;
    private alignGhost!: THREE.Mesh;
    private alignReal!: THREE.Mesh;
    private frontArrow!: THREE.Mesh;
    private receiver!: THREE.Group;
    private battery!: THREE.Group;
    private shadow!: THREE.Mesh;
    private readonly overlayOpacity = new Map<Overlay, number>();

    private input: StageInput = {
        shot: "hero",
        build: null,
        axisDemo: null,
        assembly: 1,
        attitude: { roll: 0, pitch: 0, heading: 0 },
        liveTilt: false,
        spinningMotor: null,
        virtualMotors: false,
        spinLevel: 1,
        selectedMotor: null,
        revealedMotors: [],
        propsOn: true,
        batteryIn: true,
        highlight: null,
        dimOthers: false,
        focus: null,
        escDemo: null,
        sandbox: null,
        alignSetting: 0,
        ghost: null,
        ghostMatched: false,
    };

    private lidFade = 1;
    private headingZero: number | null = null;
    private yaw = 0;
    private pitch = 0;
    private roll = 0;
    /** The real drone's tilt, kept apart from lesson motion so each eases at its own pace. */
    private liveRoll = 0;
    private livePitch = 0;
    /** How fast the drone is turning (rad/s, smoothed): what a gyro actually measures. */
    private turnRate = 0;
    private altitude = 0;
    private readonly springs = new Map<string, { v: number }>();
    private orbitAzimuth = 0;
    private orbitElevation = 0;
    private orbitZoom = 1;
    private orbitVelocity = { az: 0, el: 0 };
    private dragging = false;
    private readonly ghostOuter = new THREE.Group();
    private readonly ghostInner = new THREE.Group();
    private readonly ghostMaterial = new THREE.MeshBasicMaterial({
        color: KIT_COLOURS.accent,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
    });
    private stickYaw = 0;
    private propsShown = 1;
    private batteryShown = 1;
    /** Where the yellow alignment arrow points now, radians clockwise from the nose. */
    private alignAngle = 0;
    private sandboxClock = 0;
    /** ESC close-up: the switching step last seen, and where the bell is heading. */
    private escStepSeen: number | null = null;
    private escRotorTarget = 0;
    private sandboxFlying = false;
    private time = 0;
    /** 0..1, how far the parts lesson has darkened the parts that are not picked. */
    private dimmed = 0;
    private unowned: THREE.MeshStandardMaterial[] | null = null;
    private frameId = 0;
    private disposed = false;
    private readonly projected = new THREE.Vector3();

    private waitingForCamera = false;
    onBuildFramed: ((id: BuildView["id"]) => void) | null = null;
    onBuildPins: ((pins: BuildPin[]) => void) | null = null;
    onAnchors: ((anchors: LabelAnchor[]) => void) | null = null;

    constructor(
        private readonly canvas: HTMLCanvasElement,
        private readonly geometries: KitGeometries,
    ) {
        this.sharedGeometries = new Set(Object.values(geometries));
        this.renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: true,
            powerPreference: "high-performance",
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 0.94;
        this.scene.environmentIntensity = 0.46;
        this.renderer.setClearColor(0x000000, 0);

        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const room = new RoomEnvironment();
        this.environmentTarget = pmrem.fromScene(room, 0.04);
        this.scene.environment = this.environmentTarget.texture;
        room.dispose();
        pmrem.dispose();

        const key = this.key;
        key.position.set(-260, 510, 325);
        if (this.renderer.shadowMap) {
            this.renderer.shadowMap.enabled = true;
            this.renderer.shadowMap.type = THREE.PCFShadowMap;
            key.castShadow = true;
            key.shadow.mapSize.set(1024, 1024);
            Object.assign(key.shadow.camera, { left: -285, right: 285, bottom: -285, top: 285, near: 250, far: 1100 });
            key.shadow.camera.updateProjectionMatrix();
            key.shadow.normalBias = 0.34;
            key.shadow.bias = -0.00016;
            key.shadow.radius = 2;
        }
        const rim = new THREE.DirectionalLight(0x8dbdff, 2.25);
        rim.position.set(400, 150, -500);
        const bounce = new THREE.DirectionalLight(0xb4dcff, 1.05);
        bounce.position.set(100, -330, 220);
        this.scene.add(key, rim, bounce, new THREE.HemisphereLight(0xdfe9ff, 0x0b1a33, 0.5));

        this.scene.add(this.yawGroup);
        this.yawGroup.add(this.lift);
        this.lift.add(this.tiltGroup);

        for (const k of Object.keys(EXPLODE_LIFT) as ExplodeKey[]) {
            this.parts[k] = [];
            this.explode[k] = 0;
        }

        this.buildFrame(geometries);
        this.buildMotors(geometries);
        this.buildElectronics();
        this.tiltGroup.traverse((obj) => {
            if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
                obj.castShadow = obj.receiveShadow = true;
            }
        });
        this.buildOverlays();
        this.buildShadow();
        this.scene.add(this.axisGuide.group, this.axisShaft);
        this.axisGuide.group.visible = this.axisShaft.visible = false;
        this.camera.position.copy(this.cameraPos);
    }

    // --- building ---------------------------------------------------------------------------

    private partMaterial(part: KitPart, colour: number, roughness = 0.55, metalness = 0): THREE.MeshStandardMaterial {
        const material = surface(colour, roughness, metalness);
        material.emissive = new THREE.Color(KIT_COLOURS.accent);
        material.emissiveIntensity = 0;
        const list = this.materials.get(part) ?? [];
        list.push(material);
        this.materials.set(part, list);
        return material;
    }

    /**
     * A label marker for a part, and the object the camera frames when the part is picked. Parts
     * that come four times (motors, props, ESCs) register each copy; the first one holds the label
     * until a pick moves it to the copy the camera turns to.
     */
    private anchor(
        part: KitPart,
        parent: THREE.Object3D,
        x: number,
        y: number,
        z: number,
        target: THREE.Object3D = parent,
    ): THREE.Object3D {
        const marker = new THREE.Object3D();
        marker.position.set(x, y, z);
        parent.add(marker);
        if (!this.anchors.has(part)) this.anchors.set(part, marker);
        this.focusTargets.set(part, [...(this.focusTargets.get(part) ?? []), target]);
        this.anchorChoices.set(part, [...(this.anchorChoices.get(part) ?? []), marker]);
        return marker;
    }

    private buildFrame(g: KitGeometries): void {
        const white = this.partMaterial("frame", KIT_COLOURS.plaWhite, 0.62);
        const blue = this.partMaterial("frame", KIT_COLOURS.plaBlue, 0.5);

        const body = new THREE.Mesh(g.body, white);
        this.tiltGroup.add(body);
        this.anchor("frame", body, 52, 26, 30);

        this.lidGroup = new THREE.Group();
        const lidWhite = surface(KIT_COLOURS.plaWhite, 0.62);
        const latchBlack = surface(KIT_COLOURS.tpuBlack, 0.8);
        for (const m of [lidWhite, latchBlack]) {
            m.transparent = true;
        }
        this.lidMaterials = [lidWhite, latchBlack];
        // The lid and latches are printed with the body, so they light up with the frame.
        this.materials.get("frame")?.push(lidWhite, latchBlack);
        this.lidGroup.add(new THREE.Mesh(g.lid, lidWhite), new THREE.Mesh(g.latches, latchBlack));
        this.tiltGroup.add(this.lidGroup);
        this.parts.lid.push(this.lidGroup);

        this.fcGroup = new THREE.Group();
        const fc = circuitBoard(g.fc, 19.5);
        this.materials.set("fc", [fc.material]);
        const screws = new THREE.Mesh(g.screws, surface(KIT_COLOURS.steel, 0.3, 1));
        this.fcGroup.add(fc, screws);
        this.tiltGroup.add(this.fcGroup);
        this.parts.fc.push(this.fcGroup);
        this.anchor("fc", this.fcGroup, 20, 22, -6);

        const pdbGroup = new THREE.Group();
        const pdb = circuitBoard(g.pdb, 8);
        this.materials.set("pdb", [pdb.material]);
        pdbGroup.add(pdb);
        pdbGroup.add(new THREE.Mesh(g.standoffs, surface(KIT_COLOURS.tpuBlack, 0.7)));
        this.tiltGroup.add(pdbGroup);
        this.parts.pdb.push(pdbGroup);
        this.anchor("pdb", pdbGroup, -20, 8, 10);

        for (const { quarter } of ARM_SLOTS) {
            const arm = new THREE.Group();
            arm.rotation.y = quarter * (Math.PI / 2);
            arm.add(new THREE.Mesh(g.arm, blue));
            this.tiltGroup.add(arm);
            this.parts.arm.push(arm);
        }

        // Gyro game: a see-through copy of the frame showing the pose to copy.
        this.ghostOuter.add(this.ghostInner);
        this.ghostOuter.visible = false;
        this.scene.add(this.ghostOuter);
        this.ghostInner.add(new THREE.Mesh(g.body, this.ghostMaterial));
        for (const { quarter } of ARM_SLOTS) {
            const ghostArm = new THREE.Mesh(g.arm, this.ghostMaterial);
            ghostArm.rotation.y = quarter * (Math.PI / 2);
            this.ghostInner.add(ghostArm);
        }
    }

    private buildMotors(g: KitGeometries): void {
        const mountMaterial = surface(KIT_COLOURS.plaBlue, 0.5);
        const escMaterial = this.partMaterial("esc", KIT_COLOURS.escShrink, 0.35, 0.1);

        for (const { quarter, motor: number } of ARM_SLOTS) {
            const kitMotor = DRONOBOX_KIT.motors.find((m) => m.number === number);
            const direction: SpinDirection = kitMotor?.direction ?? "cw";

            const angle = quarter * (Math.PI / 2);
            const outward = new THREE.Vector3(-1, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle).normalize();
            const mount = new THREE.Vector3(-MOTOR_MOUNT.offset, MOTOR_MOUNT.top, -MOTOR_MOUNT.offset).applyAxisAngle(
                new THREE.Vector3(0, 1, 0),
                angle,
            );

            const esc = new THREE.Group();
            esc.rotation.y = angle;
            esc.add(new THREE.Mesh(g.esc, mountMaterial));
            const escBody = createEsc(escMaterial);
            escBody.position.set(ESC_MOUNT.x, ESC_MOUNT.top + 2.6, ESC_MOUNT.z);
            // The ESC model runs along +x with its motor end first; turn it to face the arm tip.
            escBody.rotation.y = (3 * Math.PI) / 4;
            esc.add(escBody);
            this.tiltGroup.add(esc);
            const wires = PHASE_COLOURS.map((colour) => {
                const wire = createWire(colour);
                (wire.material as THREE.MeshStandardMaterial).emissive = new THREE.Color(KIT_COLOURS.gravity);
                this.tiltGroup.add(wire);
                return wire;
            });
            this.parts.esc.push(esc);

            const motorHolder = new THREE.Group();
            motorHolder.position.copy(mount);
            const motor = createMotor();
            motor.group.traverse((o) => {
                if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
                    o.material.emissive = new THREE.Color(KIT_COLOURS.accent);
                    o.material.emissiveIntensity = 0;
                    const list = this.materials.get("motor") ?? [];
                    list.push(o.material);
                    this.materials.set("motor", list);
                }
            });
            motorHolder.add(motor.group);
            this.tiltGroup.add(motorHolder);
            this.parts.motor.push(motorHolder);

            const propHolder = new THREE.Group();
            const prop = createProp(direction);
            prop.traverse((o) => {
                if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
                    const list = this.materials.get("prop") ?? [];
                    if (!list.includes(o.material)) {
                        o.material.emissive = new THREE.Color(KIT_COLOURS.accent);
                        o.material.emissiveIntensity = 0;
                        list.push(o.material);
                    }
                    this.materials.set("prop", list);
                }
            });
            propHolder.add(prop);
            const blur = createPropBlur();
            propHolder.add(blur);
            motor.propMount.add(propHolder);

            const arrows = {
                cw: createSpinArrow(46, "cw", KIT_COLOURS.accent),
                ccw: createSpinArrow(46, "ccw", KIT_COLOURS.ccw),
            };
            for (const arrow of Object.values(arrows)) {
                arrow.position.y = 30;
                arrow.visible = false;
                motorHolder.add(arrow);
            }

            const ring = new THREE.Mesh(new THREE.TorusGeometry(30, 1.6, 8, 64), glow(KIT_COLOURS.accent, 0));
            ring.rotation.x = Math.PI / 2;
            ring.position.y = 2;
            motorHolder.add(ring);

            const markers = {
                motor: this.anchor("motor", motorHolder, 0, 24, 0, motor.group),
                prop: this.anchor("prop", propHolder, 70, 4, 0, prop),
                esc: this.anchor("esc", esc, -74, 17, -74, escBody),
            };
            this.focusSkip.set(motor.group, motor.propMount);
            if (number === 2) {
                for (const [part, marker] of Object.entries(markers)) this.anchors.set(part as KitPart, marker);
            }

            this.slots.push({
                number,
                direction,
                arm: this.parts.arm[this.slots.length] as THREE.Group,
                esc,
                motor,
                motorHolder,
                prop,
                propHolder,
                blur,
                arrows,
                ring,
                outward,
                wires,
                angle,
                spinAngle: Math.random() * Math.PI,
                spinSpeed: 0,
            });
        }
    }

    private buildElectronics(): void {
        this.receiver = createReceiver();
        this.receiver.position.set(0, 3, 33);
        this.receiver.traverse((o) => {
            if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
                o.material.emissive = new THREE.Color(KIT_COLOURS.accent);
                o.material.emissiveIntensity = 0;
                const list = this.materials.get("receiver") ?? [];
                list.push(o.material);
                this.materials.set("receiver", list);
            }
        });
        this.tiltGroup.add(this.receiver);
        this.parts.receiver.push(this.receiver);
        this.anchor("receiver", this.receiver, 12, 2, 6);

        this.battery = createBattery();
        this.battery.position.set(0, -15, 0);
        this.battery.traverse((o) => {
            if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
                o.material.emissive = new THREE.Color(KIT_COLOURS.accent);
                o.material.emissiveIntensity = 0;
                o.material.transparent = true;
                const list = this.materials.get("battery") ?? [];
                list.push(o.material);
                this.materials.set("battery", list);
            }
        });
        this.tiltGroup.add(this.battery);
        this.parts.battery.push(this.battery);
        this.anchor("battery", this.battery, 54, -4, 18);
    }

    private buildOverlays(): void {
        // The gyro chip sits in the middle of the F4V3S, on top of the board.
        this.chip = new THREE.Mesh(new THREE.BoxGeometry(5, 1.6, 5), glow(KIT_COLOURS.gyro, 0));
        this.chip.position.set(0, 22.4, 0);
        this.fcGroup.add(this.chip);

        this.gimbal = createGimbal(40);
        this.gimbal.group.position.set(0, 23, 0);
        this.fcGroup.add(this.gimbal.group);

        this.gravity = createGravityArrow(115);
        this.gravity.renderOrder = 10;
        this.gravity.traverse((child) => {
            if (child instanceof THREE.Mesh) {
                // Drawn through the body: the point is where gravity pulls, not what hides it.
                (child.material as THREE.MeshBasicMaterial).depthTest = false;
                child.renderOrder = 10;
            }
        });
        this.gravity.position.set(0, -2, 0);
        this.scene.add(this.gravity);

        // Direction lesson, drawn on top of the flight controller: the white arrow is the one printed
        // on the board, pointing to the drone's left (the board sits 270 degrees clockwise from the
        // nose); the yellow one is where the setting being tried tells Betaflight it points.
        this.alignReal = createFlatArrow(30, 16, 0xffffff, 0);
        this.alignReal.position.set(0, 23.5, 0);
        this.alignReal.rotation.y = flatArrowYaw(270 * DEG);
        this.fcGroup.add(this.alignReal);
        this.alignGhost = createFlatArrow(30, 16, KIT_COLOURS.gravity, 0);
        this.alignGhost.position.set(0, 24, 0);
        this.alignGhost.rotation.y = flatArrowYaw(0);
        this.fcGroup.add(this.alignGhost);
        // Out in front of the nose, pointing the way the drone flies.
        this.frontArrow = createFlatArrow(60, 34, KIT_COLOURS.accent, 0);
        this.frontArrow.position.set(0, 2, -230);
        this.frontArrow.rotation.y = flatArrowYaw(0);
        this.tiltGroup.add(this.frontArrow);

        for (const key of ["gimbal", "gravity", "align", "spinArrows", "labels", "chip", "wires"] as Overlay[]) {
            this.overlayOpacity.set(key, 0);
        }
    }

    private buildShadow(): void {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (ctx) {
            const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
            gradient.addColorStop(0, "rgba(0,0,0,0.55)");
            gradient.addColorStop(0.55, "rgba(0,0,0,0.22)");
            gradient.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, size, size);
        }
        const texture = new THREE.CanvasTexture(canvas);
        this.shadow = new THREE.Mesh(
            new THREE.PlaneGeometry(520, 520),
            new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
        );
        this.shadow.rotation.x = -Math.PI / 2;
        this.shadow.position.y = -42;
        this.scene.add(this.shadow);
    }

    // --- public API -------------------------------------------------------------------------

    update(input: Partial<StageInput>): void {
        const previous = this.input;
        const previousShot = previous.shot;
        this.input = { ...previous, ...input };
        // Attitude arrives 20 times a second with sensor noise; a drone lying still on the table
        // should not keep the GPU busy.
        if (inputChanged(previous, this.input)) this.wake();
        if (this.input.build && !this.rig) {
            this.rig = new AssemblyRig(this.geometries);
            this.scene.add(this.rig.root);
        }
        if (
            previous.build?.id !== this.input.build?.id ||
            previous.build?.angle !== this.input.build?.angle ||
            previous.build?.circuit !== this.input.build?.circuit
        ) {
            this.resetView();
        }
        if (input.shot && input.shot !== previousShot) {
            // A new lesson starts from a level, untilted drone facing the camera's way.
            this.headingZero = null;
            this.sandboxClock = 0;
            this.escStepSeen = null;
            this.orbitAzimuth = 0;
            this.orbitElevation = 0;
            this.orbitZoom = 1;
            this.orbitVelocity = { az: 0, el: 0 };
        }
    }

    /** Dragging orbits the camera around the drone, in any direction. */
    drag(dx: number, dy: number): void {
        this.wake();
        this.dragging = true;
        this.orbitVelocity.az = -dx * 0.35;
        this.orbitVelocity.el = dy * 0.25;
        this.orbitAzimuth += this.orbitVelocity.az;
        this.orbitElevation += this.orbitVelocity.el;
    }

    endDrag(): void {
        this.dragging = false;
        this.wake();
    }

    /** Wheel or pinch: positive zooms out. */
    zoom(delta: number): void {
        this.wake();
        this.orbitZoom = THREE.MathUtils.clamp(this.orbitZoom * Math.exp(delta * 0.0012), 0.5, 1.7);
    }

    private spring(key: string): { v: number } {
        let state = this.springs.get(key);
        if (!state) {
            state = { v: 0 };
            this.springs.set(key, state);
        }
        return state;
    }

    resize(width: number, height: number): void {
        if (width <= 0 || height <= 0) return;
        // Bound fill rate on large / high-DPI workshop displays.
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2, Math.sqrt(1_600_000 / (width * height))));
        this.renderer.setSize(width, height, false);
        this.camera.aspect = width / Math.max(height, 1);
        // Keep the drone filling narrow (portrait) stages too.
        this.camera.fov = this.camera.aspect < 1 ? 32 / Math.max(this.camera.aspect, 0.55) : 32;
        this.camera.updateProjectionMatrix();
        this.wake();
    }

    /**
     * Point the camera at a newly picked part. Of a part that comes four times it takes the copy
     * nearest to where the camera already looks from, so the view swings as little as possible,
     * and moves the part's label onto that copy.
     */
    private setFocus(part: KitPart | null, shot: Shot): void {
        const lookingFrom = (this.focusPart ? this.focusAzimuth : shot.orbit.azimuth) + this.orbitAzimuth;
        this.focusPart = part;
        this.focusObject = null;
        this.orbitAzimuth = this.orbitElevation = 0;
        this.orbitZoom = 1;
        this.orbitVelocity = { az: 0, el: 0 };
        this.wake();
        if (!part) return;

        const view = FOCUS_VIEWS[part];
        const targets = this.focusTargets.get(part) ?? [];
        this.tiltGroup.getWorldPosition(this.scratchCentre);
        let best = 0;
        let bestTurn = Infinity;
        let bestAzimuth = lookingFrom;
        targets.forEach((target, i) => {
            this.boundsOf(target).getCenter(this.scratchFocus);
            const outward =
                Math.atan2(this.scratchFocus.x - this.scratchCentre.x, this.scratchFocus.z - this.scratchCentre.z) /
                DEG;
            const turn = Math.abs(((outward - lookingFrom + 540) % 360) - 180);
            if (turn < bestTurn) {
                best = i;
                bestTurn = turn;
                bestAzimuth = outward;
            }
        });
        this.focusObject = targets[best] ?? null;
        if (view.outward) {
            // Swing past the arm line on whichever side the camera is coming from.
            const side = ((lookingFrom - bestAzimuth + 540) % 360) - 180 >= 0 ? 1 : -1;
            this.focusAzimuth = bestAzimuth + side * (view.turn ?? 0);
        } else {
            this.focusAzimuth = lookingFrom;
        }
        const marker = this.anchorChoices.get(part)?.[best];
        if (marker) this.anchors.set(part, marker);
    }

    /** World bounds of the visible meshes in a focus target, minus whatever it rides along with. */
    private boundsOf(target: THREE.Object3D): THREE.Box3 {
        const skip = this.focusSkip.get(target);
        this.focusBox.makeEmpty();
        target.updateWorldMatrix(true, true);
        const visit = (o: THREE.Object3D): void => {
            if (o === skip || !o.visible) return;
            if (o instanceof THREE.Mesh) {
                if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
                this.meshBox.copy(o.geometry.boundingBox!).applyMatrix4(o.matrixWorld);
                this.focusBox.union(this.meshBox);
            }
            o.children.forEach(visit);
        };
        visit(target);
        return this.focusBox;
    }

    resetView(): void {
        this.waitingForCamera = !!this.input.build;
        this.wake();
        this.orbitAzimuth = this.orbitElevation = 0;
        this.orbitZoom = 1;
        this.orbitVelocity = { az: 0, el: 0 };
        this.dragging = false;
    }

    setReducedMotion(value: boolean): void {
        this.reducedMotion = value;
        this.wake();
        this.orbitVelocity = { az: 0, el: 0 };
    }

    private wake(): void {
        this.settleRemaining = 2.4;
        if (this.running && !this.disposed && !this.frameId) {
            this.clock.start();
            this.lastFrame = 0;
            this.frameId = requestAnimationFrame(this.tick);
        }
    }

    private readonly tick = (now: number): void => {
        this.frameId = 0;
        if (!this.running || this.disposed) return;
        // Cap fast displays; settled explanations do no GPU work until input changes.
        if (now - this.lastFrame >= 1000 / 60 - 1) {
            this.lastFrame = now;
            const dt = Math.min(this.clock.getDelta(), 0.1);
            this.frame(dt);
            this.settleRemaining -= dt;
        }
        const continuous =
            !this.reducedMotion &&
            ((this.input.shot === "esc" && (this.input.escDemo?.throttle ?? 0) > 0) ||
                this.input.spinningMotor !== null ||
                (this.input.shot === "sandbox" && this.input.sandbox?.flying));
        if (continuous || this.dragging || this.settleRemaining > 0) {
            this.frameId = requestAnimationFrame(this.tick);
        }
    };

    start(): void {
        if (this.running || this.disposed) return;
        this.running = true;
        this.wake();
    }

    stop(): void {
        this.running = false;
        cancelAnimationFrame(this.frameId);
        this.frameId = 0;
        this.clock.stop();
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.stop();
        const geometries = new Set<THREE.BufferGeometry>();
        const materials = new Set<THREE.Material>();
        const textures = new Set<THREE.Texture>();
        this.scene.traverse((o) => {
            if (o instanceof THREE.Mesh) {
                if (o instanceof THREE.InstancedMesh) o.dispose();
                if (!this.sharedGeometries.has(o.geometry)) geometries.add(o.geometry);
                for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
                    materials.add(material);
                    const map = (material as THREE.Material & { map?: THREE.Texture | null }).map;
                    if (map) textures.add(map);
                }
            }
        });
        geometries.forEach((geometry) => geometry.dispose());
        materials.forEach((material) => material.dispose());
        textures.forEach((texture) => texture.dispose());
        this.key.shadow.dispose();
        this.environmentTarget.dispose();
        this.renderer.dispose();
    }

    // --- per frame --------------------------------------------------------------------------

    private frame(dt: number): void {
        if (!this.reducedMotion) this.time += dt;
        const build = this.input.build;
        if (build && this.rig) this.rig.pose(build.id, build.spread, build.circuit);
        const shot = build
            ? { ...SHOTS.hero, ...buildCamera(build, this.camera.aspect, this.rig?.guide.shot) }
            : SHOTS[this.input.shot];

        // A flick keeps turning for a moment after the finger lets go.
        if (!this.dragging && !this.reducedMotion) {
            this.orbitAzimuth += this.orbitVelocity.az * dt * 60;
            this.orbitElevation += this.orbitVelocity.el * dt * 60;
            const fade = Math.exp(-6 * dt);
            this.orbitVelocity.az *= fade;
            this.orbitVelocity.el *= fade;
        }
        // Parts lesson: a picked part pulls the camera in on it. The frame is the whole drone.
        const focusPart = this.input.shot === "meet" && this.input.focus !== "frame" ? this.input.focus : null;
        if (focusPart !== this.focusPart) this.setFocus(focusPart, shot);
        this.cameraTarget.set(...shot.target);
        let azimuth = shot.orbit.azimuth;
        let baseElevation = shot.orbit.elevation;
        let distance = shot.orbit.distance;
        if (this.focusPart && this.focusObject) {
            this.boundsOf(this.focusObject).getBoundingSphere(this.focusSphere);
            this.cameraTarget.copy(this.focusSphere.center);
            azimuth = this.focusAzimuth;
            baseElevation = FOCUS_VIEWS[this.focusPart].elevation;
            distance = THREE.MathUtils.clamp(
                this.focusSphere.radius * FOCUS_FILL,
                FOCUS_MIN_DISTANCE,
                shot.orbit.distance,
            );
        }
        const elevation = THREE.MathUtils.clamp(baseElevation + this.orbitElevation, build ? -88 : -8, 88);
        this.orbitElevation = elevation - baseElevation;
        distance *= this.orbitZoom;
        orbitPosition(
            {
                ...shot,
                target: [this.cameraTarget.x, this.cameraTarget.y, this.cameraTarget.z],
                orbit: { azimuth: azimuth + this.orbitAzimuth, elevation, distance },
            },
            this.cameraPos,
        );
        const smooth = this.reducedMotion
            ? 0.001
            : this.dragging
              ? 0.08
              : build
                ? this.rig?.guide.shot
                    ? 0.16
                    : 0.26
                : 0.48;
        this.camera.position.set(
            smoothDamp(this.camera.position.x, this.cameraPos.x, this.spring("cx"), smooth, dt),
            smoothDamp(this.camera.position.y, this.cameraPos.y, this.spring("cy"), smooth, dt),
            smoothDamp(this.camera.position.z, this.cameraPos.z, this.spring("cz"), smooth, dt),
        );
        const look = (this.camera.userData.look as THREE.Vector3 | undefined) ?? this.cameraTarget.clone();
        look.set(
            smoothDamp(look.x, this.cameraTarget.x, this.spring("lx"), smooth, dt),
            smoothDamp(look.y, this.cameraTarget.y, this.spring("ly"), smooth, dt),
            smoothDamp(look.z, this.cameraTarget.z, this.spring("lz"), smooth, dt),
        );
        this.camera.userData.look = look;
        this.camera.lookAt(look);

        this.yawGroup.visible = !build;
        if (this.rig) this.rig.root.visible = !!build;
        this.shadow.visible = !build || ["Overview", "Done", "Gather", "Four"].includes(build.id);
        if (build && this.rig) {
            for (const marker of this.rig.guide.markers) marker.quaternion.copy(this.camera.quaternion);
            this.gravity.visible = false;
        } else {
            this.updateExplode(shot, dt);
            this.updateMotion(shot, dt);
            this.updateMotors(shot, dt);
            this.updateOverlays(shot, dt);
            this.updateHighlight(dt);
        }

        this.renderer.render(this.scene, this.camera);
        if (build && this.rig) {
            // Start the step from the first rendered close-up, even if loading the mesh took a while.
            if (
                this.waitingForCamera &&
                this.camera.position.distanceTo(this.cameraPos) < distance * 0.015 &&
                look.distanceTo(this.cameraTarget) < distance * 0.01
            ) {
                this.waitingForCamera = false;
                this.onBuildFramed?.(build.id);
            }
            this.onBuildPins?.(this.rig.pins(build.id, this.camera, this.canvas.clientWidth, this.canvas.clientHeight));
        } else this.emitAnchors();
    }

    private updateExplode(shot: Shot, dt: number): void {
        for (const key of Object.keys(this.explode) as ExplodeKey[]) {
            this.explode[key] = smoothDamp(
                this.explode[key],
                (shot.explode[key] ?? 0) * (this.input.shot === "meet" ? this.input.assembly : 1),
                this.spring(`e-${key}`),
                this.reducedMotion ? 0.001 : 0.38,
                dt,
            );
        }
        const amount = this.explode;

        this.lidGroup.position.y = EXPLODE_LIFT.lid * amount.lid;
        const lookingInside = this.focusPart !== null && FOCUS_VIEWS[this.focusPart].seeInside === true;
        this.lidFade = approach(this.lidFade, lookingInside ? 0.06 : shot.seeInside ? 0.15 : 1, 4, dt);
        const lidFade = this.lidFade;
        for (const m of this.lidMaterials) {
            m.opacity = lidFade;
            m.depthWrite = lidFade > 0.95;
        }
        this.lidGroup.visible = lidFade > 0.02;

        this.fcGroup.position.y = EXPLODE_LIFT.fc * amount.fc;
        for (const p of this.parts.pdb) {
            p.position.y = EXPLODE_LIFT.pdb * amount.pdb;
        }

        this.slots.forEach((slot) => {
            const out = slot.outward;
            slot.arm.position.copy(out).multiplyScalar((EXPLODE_OUT.arm ?? 0) * amount.arm);
            slot.esc.position
                .copy(out)
                .multiplyScalar((EXPLODE_OUT.esc ?? 0) * amount.esc + (EXPLODE_OUT.arm ?? 0) * amount.arm * 0.5);
            slot.esc.position.y = EXPLODE_LIFT.esc * amount.esc;
            const base = this.scratchBase
                .set(-MOTOR_MOUNT.offset, MOTOR_MOUNT.top, -MOTOR_MOUNT.offset)
                .applyAxisAngle(Y_AXIS, slot.arm.rotation.y);
            slot.motorHolder.position
                .copy(base)
                .addScaledVector(
                    out,
                    (EXPLODE_OUT.motor ?? 0) * amount.motor * 0.6 + (EXPLODE_OUT.arm ?? 0) * amount.arm,
                );
            slot.motorHolder.position.y = MOTOR_MOUNT.top + EXPLODE_LIFT.motor * amount.motor;

            // Phase wires run from the ESC's outer end to the foot of its motor.
            const wiresShown = (this.overlayOpacity.get("wires") ?? 0) > 0.02;
            const across = this.scratchAcross.set(-out.z, 0, out.x);
            const swapped = this.input.shot === "esc" && slot.number === ESC_DEMO_MOTOR && this.input.escDemo?.swapped;
            slot.wires.forEach((wire, i) => {
                wire.visible = wiresShown;
                if (!wiresShown) {
                    return;
                }
                const side = (i - 1) * 3.2;
                const motorSide = ((swapped && i < 2 ? 1 - i : i) - 1) * 3.2;
                const escEnd = this.scratchEsc
                    .set(ESC_MOUNT.x, ESC_MOUNT.top + 2.6, ESC_MOUNT.z)
                    .applyAxisAngle(Y_AXIS, slot.angle)
                    .add(slot.esc.position)
                    .addScaledVector(out, 14)
                    .addScaledVector(across, side);
                const motorFoot = this.scratchMotor
                    .copy(slot.motorHolder.position)
                    .addScaledVector(out, -15)
                    .addScaledVector(across, motorSide)
                    .setY(slot.motorHolder.position.y + 3);
                placeWire(wire, escEnd, motorFoot);
            });
        });

        this.receiver.position.y = 3 + EXPLODE_LIFT.receiver * amount.receiver;
        this.receiver.position.z = 33 + (EXPLODE_OUT.receiver ?? 0) * amount.receiver;

        this.batteryShown = approach(this.batteryShown, this.input.batteryIn ? 1 : 0, 3, dt);
        this.battery.position.y = -15 + EXPLODE_LIFT.battery * amount.battery - 70 * (1 - this.batteryShown);
        this.battery.position.x = 260 * (1 - this.batteryShown);
        this.battery.visible = this.batteryShown > 0.02;
        for (const m of this.materials.get("battery") ?? []) {
            m.opacity = this.batteryShown;
        }
    }

    private updateMotion(shot: Shot, dt: number): void {
        let targetRoll = 0;
        let targetPitch = 0;
        let targetAltitude = 0;
        let yawRate = 0;
        const input = this.input;

        const demo = input.shot === "axes" ? input.axisDemo : null;
        const live = !demo && (shot.motion === "live" || input.liveTilt);
        let liveYaw = 0;
        if (live) {
            this.headingZero ??= input.attitude.heading;
            liveYaw = -(input.attitude.heading - this.headingZero) * DEG;
        }
        const liveRate = this.reducedMotion ? 25 : 14;
        const lastRoll = this.liveRoll;
        const lastPitch = this.livePitch;
        this.liveRoll = approach(this.liveRoll, live ? -input.attitude.roll * DEG : 0, liveRate, dt);
        this.livePitch = approach(this.livePitch, live ? -input.attitude.pitch * DEG : 0, liveRate, dt);

        if (demo) {
            targetRoll = demo.axis === "roll" ? -demo.angle * DEG : 0;
            targetPitch = demo.axis === "pitch" ? -demo.angle * DEG : 0;
        } else if (shot.motion === "sandbox") {
            const result = this.sandboxStep(dt);
            targetRoll = result.roll;
            targetPitch = result.pitch;
            targetAltitude = result.altitude;
            yawRate = result.yawRate;
        }

        const lastYaw = this.yaw;
        if (demo) {
            this.yaw = angleApproach(this.yaw, demo.axis === "yaw" ? -demo.angle * DEG : 0, 18, dt);
        } else if (shot.motion === "sandbox") {
            this.stickYaw += yawRate * dt;
            this.yaw = angleApproach(this.yaw, liveYaw + this.stickYaw, 10, dt);
        } else {
            this.stickYaw = 0;
            this.yaw = angleApproach(this.yaw, liveYaw, live ? 12 : 3, dt);
        }

        const rate = demo || this.reducedMotion ? 25 : 4;
        this.roll = approach(this.roll, targetRoll, rate, dt);
        this.pitch = approach(this.pitch, targetPitch, rate, dt);
        this.altitude = approach(this.altitude, targetAltitude, shot.motion === "sandbox" ? 2.2 : 3, dt);

        if (dt > 0) {
            const turned =
                Math.abs(this.liveRoll - lastRoll) +
                Math.abs(this.livePitch - lastPitch) +
                Math.abs(this.yaw - lastYaw);
            this.turnRate = approach(this.turnRate, turned / dt, 10, dt);
        }

        this.yawGroup.rotation.y = this.yaw;
        this.tiltGroup.rotation.set(this.pitch + this.livePitch, 0, this.roll + this.liveRoll);
        this.lift.position.y = this.altitude;

        // The ghost follows the drone's heading (only roll and pitch are being matched).
        const ghost = input.ghost;
        const ghostTarget = demo
            ? 0.1
            : this.input.shot === "gyroGame" && ghost
              ? input.ghostMatched
                  ? 0.36
                  : 0.24
              : 0;
        this.ghostMaterial.opacity = approach(this.ghostMaterial.opacity, ghostTarget, 6, dt);
        this.ghostMaterial.color.setHex(input.ghostMatched ? KIT_COLOURS.axisPitch : KIT_COLOURS.accent);
        this.ghostOuter.visible = this.ghostMaterial.opacity > 0.01;
        if (demo) {
            this.ghostOuter.rotation.set(0, 0, 0);
            this.ghostOuter.position.y = 0;
            this.ghostInner.rotation.set(0, 0, 0);
        } else if (ghost) {
            this.ghostOuter.rotation.y = this.yaw;
            this.ghostOuter.position.y = this.altitude;
            this.ghostInner.rotation.x = smoothDamp(
                this.ghostInner.rotation.x,
                -ghost.pitch * DEG,
                this.spring("gx"),
                0.35,
                dt,
            );
            this.ghostInner.rotation.z = smoothDamp(
                this.ghostInner.rotation.z,
                -ghost.roll * DEG,
                this.spring("gz"),
                0.35,
                dt,
            );
        }

        // The contact shadow fades and spreads as the drone climbs.
        const height = Math.max(0, this.altitude);
        this.shadow.scale.setScalar(1 + height / 260);
        (this.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.15, 1 - height / 200);
    }

    /**
     * Motor-direction sandbox: the four directions decide what happens on take-off. Matching the
     * kit's layout hovers; more props one way than the other spins the body the other way
     * (Newton's third law); balanced but not in diagonal pairs wobbles and flips, because the
     * flight controller's yaw corrections then push the wrong motors.
     */
    private sandboxStep(dt: number): { roll: number; pitch: number; altitude: number; yawRate: number } {
        const sandbox = this.input.sandbox;
        const flying = !!sandbox?.flying;
        if (flying !== this.sandboxFlying) {
            this.sandboxFlying = flying;
            this.sandboxClock = 0;
        }
        if (!this.reducedMotion) this.sandboxClock += dt;
        if (!sandbox || !flying) {
            return { roll: 0, pitch: 0, altitude: 0, yawRate: 0 };
        }
        const t = this.reducedMotion ? 2.3 : this.sandboxClock;
        const outcome = sandboxOutcome(sandbox.dirs);
        if (outcome === "stable") {
            return {
                roll: Math.sin(t * 0.9) * 1.5 * DEG,
                pitch: Math.cos(t * 0.8) * 1.5 * DEG,
                altitude: 110 + Math.sin(t * 1.3) * 5,
                yawRate: 0,
            };
        }
        if (outcome === "spinCcw" || outcome === "spinCw") {
            const sign = outcome === "spinCcw" ? 1 : -1;
            return {
                roll: Math.sin(t * 5) * 4 * DEG,
                pitch: Math.cos(t * 4.3) * 4 * DEG,
                altitude: 70,
                yawRate: this.reducedMotion ? 0 : sign * Math.min(9, 1.5 + t * 3),
            };
        }
        // Unstable: a growing wobble, then it rolls over and drops onto its back.
        if (t < 1.6) {
            const wobble = Math.min(1, t / 1.6) * 22 * DEG;
            return { roll: Math.sin(t * 9) * wobble, pitch: Math.cos(t * 7) * wobble * 0.8, altitude: 55, yawRate: 0 };
        }
        const fall = Math.min(1, (t - 1.6) / 0.7);
        return { roll: fall * 170 * DEG, pitch: 10 * DEG * fall, altitude: 55 * (1 - fall) + 40 * fall, yawRate: 0 };
    }

    private updateMotors(shot: Shot, dt: number): void {
        const input = this.input;
        this.propsShown = approach(this.propsShown, input.propsOn ? 1 : 0, 3, dt);

        let poweredSpeed = 0;
        if (shot.motion === "sandbox" && this.sandboxFlying) {
            poweredSpeed = 1;
        }
        const escDemo = input.shot === "esc" ? input.escDemo : null;

        for (const slot of this.slots) {
            const revealed = input.revealedMotors.includes(slot.number);
            const realSpin = input.spinningMotor === slot.number;
            const sandboxDirection = input.sandbox?.dirs[slot.number];
            const escMotor = escDemo && slot.number === ESC_DEMO_MOTOR ? escDemo : null;
            let direction = shot.motion === "sandbox" && sandboxDirection ? sandboxDirection : slot.direction;
            if (escMotor?.swapped) direction = direction === "cw" ? "ccw" : "cw";

            // Real motor test: until the participant has answered, the drawing must not show which
            // way the motor should turn, so the bell only shivers.
            let target = poweredSpeed * 60;
            if (realSpin) {
                target = revealed || input.virtualMotors ? 3 + 13 * input.spinLevel : 0;
            }
            const sign = direction === "cw" ? -1 : 1; // positive rotation.y is counter-clockwise from above
            if (escMotor) {
                // The bell follows the ESC's switching one step (a sixth of a turn) at a time, slowed
                // right down so the lesson can show which wire pulls when.
                if (this.escStepSeen === null) {
                    this.escRotorTarget = slot.spinAngle;
                } else if (escMotor.step > this.escStepSeen) {
                    this.escRotorTarget += sign * (escMotor.step - this.escStepSeen) * (Math.PI / 3);
                }
                this.escStepSeen = escMotor.step;
                slot.spinSpeed = 0;
                slot.spinAngle = this.reducedMotion
                    ? this.escRotorTarget
                    : approach(slot.spinAngle, this.escRotorTarget, 9, dt);
            } else {
                slot.spinSpeed = approach(slot.spinSpeed, target, target > slot.spinSpeed ? 2.5 : 1.6, dt);
                if (!this.reducedMotion) slot.spinAngle += sign * slot.spinSpeed * dt;
            }
            slot.motor.rotor.rotation.y = slot.spinAngle;
            const shiver = realSpin && !revealed && !input.virtualMotors ? Math.sin(this.time * 90) * 0.6 : 0;
            slot.motor.group.position.x = shiver;

            // Phase wires light as the ESC switches them: bright on battery plus, dimmer on minus,
            // dark while off. Swapping two wires changes which coil gets which, not what the ESC sends.
            const levels = escMotor && escStarted(escMotor) ? commutationStep(escMotor.step) : null;
            slot.wires.forEach((wire, i) => {
                const material = wire.material as THREE.MeshStandardMaterial;
                const level = levels?.[i] ?? 0;
                const glowTarget = level > 0 ? 1 : level < 0 ? 0.35 : 0;
                material.emissiveIntensity = approach(material.emissiveIntensity, glowTarget, 18, dt);
            });

            const fast = slot.spinSpeed > 25 || (this.reducedMotion && slot.spinSpeed > 0.1);
            const blurMaterial = slot.blur.material as THREE.MeshBasicMaterial;
            blurMaterial.opacity = approach(blurMaterial.opacity, fast ? 0.16 * this.propsShown : 0, 6, dt);
            slot.prop.visible = this.propsShown > 0.02 && !fast;
            slot.propHolder.position.y = (1 - this.propsShown) * 70;
            slot.prop.traverse((o) => {
                if (o instanceof THREE.Mesh) {
                    (o.material as THREE.MeshStandardMaterial).opacity = this.propsShown;
                }
            });

            const showArrows = (this.overlayOpacity.get("spinArrows") ?? 0) > 0.02;
            const arrowDirection = shot.motion === "sandbox" || escMotor ? direction : slot.direction;
            // The ESC close-up shows only its own motor's direction, and only while it turns.
            const showThis = escDemo
                ? !!escMotor && escStarted(escMotor)
                : showArrows && (shot.motion === "sandbox" || revealed);
            slot.arrows.cw.visible = showThis && arrowDirection === "cw";
            slot.arrows.ccw.visible = showThis && arrowDirection === "ccw";

            const ringMaterial = slot.ring.material as THREE.MeshBasicMaterial;
            const ringTarget =
                input.selectedMotor === slot.number ? 0.9 : realSpin ? 0.6 + Math.sin(this.time * 8) * 0.3 : 0;
            ringMaterial.opacity = approach(ringMaterial.opacity, shot.motion === "rest" ? ringTarget : 0, 8, dt);
            ringMaterial.transparent = true;
        }
    }

    private updateOverlays(shot: Shot, dt: number): void {
        const demo = this.input.shot === "axes" ? this.input.axisDemo : null;
        this.axisGuide.group.visible = this.axisShaft.visible = !!demo;
        if (demo) {
            for (const axis of ["roll", "pitch", "yaw"] as const) {
                (this.axisGuide[axis].material as THREE.MeshBasicMaterial).opacity = demo.axis === axis ? 0.8 : 0.08;
            }
            this.axisShaft.rotation.set(
                demo.axis === "roll" ? Math.PI / 2 : 0,
                0,
                demo.axis === "pitch" ? Math.PI / 2 : 0,
            );
            (this.axisShaft.material as THREE.MeshBasicMaterial).color.setHex(
                KIT_COLOURS[demo.axis === "roll" ? "axisRoll" : demo.axis === "pitch" ? "axisPitch" : "axisYaw"],
            );
        }
        for (const [key, value] of this.overlayOpacity) {
            this.overlayOpacity.set(key, approach(value, shot.overlays.includes(key) ? 1 : 0, 4, dt));
        }
        const o = (key: Overlay) => this.overlayOpacity.get(key) ?? 0;

        // Gyro: the rings follow the drone, and each ring brightens with motion about its axis.
        const gimbal = o("gimbal");
        this.gimbal.group.visible = gimbal > 0.02;
        this.gimbal.group.scale.setScalar(0.6 + 0.4 * gimbal);
        const activity = [Math.abs(this.roll + this.liveRoll), Math.abs(this.pitch + this.livePitch), 0];
        (this.gimbal.roll.material as THREE.MeshBasicMaterial).opacity =
            gimbal * (0.45 + Math.min(0.55, activity[0] * 3));
        (this.gimbal.pitch.material as THREE.MeshBasicMaterial).opacity =
            gimbal * (0.45 + Math.min(0.55, activity[1] * 3));
        (this.gimbal.yaw.material as THREE.MeshBasicMaterial).opacity = gimbal * 0.7;

        const chip = o("chip");
        // The chip lights up while the drone turns: a gyroscope measures turning, not tilt.
        (this.chip.material as THREE.MeshBasicMaterial).opacity = chip * (0.35 + Math.min(0.65, this.turnRate * 0.6));
        (this.chip.material as THREE.MeshBasicMaterial).transparent = true;

        // Accelerometer: gravity always points straight down, whatever the drone does.
        const gravity = o("gravity");
        this.gravity.visible = gravity > 0.02;
        this.gravity.position.set(0, 18 + this.altitude, 0);
        this.gravity.traverse((child) => {
            if (child instanceof THREE.Mesh) {
                (child.material as THREE.MeshBasicMaterial).opacity = gravity * 0.95;
                (child.material as THREE.MeshBasicMaterial).transparent = true;
            }
        });

        // Direction: the yellow arrow turns the short way round to the setting being tried.
        const align = o("align");
        this.alignAngle = angleApproach(
            this.alignAngle,
            this.input.alignSetting * DEG,
            this.reducedMotion ? 60 : 9,
            dt,
        );
        this.alignGhost.rotation.y = flatArrowYaw(this.alignAngle);
        (this.alignGhost.material as THREE.MeshBasicMaterial).opacity = align * 0.95;
        (this.alignReal.material as THREE.MeshBasicMaterial).opacity = align * 0.55;
        (this.frontArrow.material as THREE.MeshBasicMaterial).opacity = align * 0.85;
        for (const m of [this.alignGhost, this.alignReal, this.frontArrow]) {
            (m.material as THREE.MeshBasicMaterial).transparent = true;
            m.visible = align > 0.02;
        }

        for (const slot of this.slots) {
            for (const arrow of Object.values(slot.arrows)) {
                arrow.traverse((child) => {
                    if (child instanceof THREE.Mesh) {
                        (child.material as THREE.MeshBasicMaterial).opacity = o("spinArrows") * 0.95;
                        (child.material as THREE.MeshBasicMaterial).transparent = true;
                    }
                });
            }
        }
    }

    private updateHighlight(dt: number): void {
        const spotlight = this.input.dimOthers && this.input.highlight !== null;
        if (this.input.highlight !== this.lastHighlight) {
            this.lastHighlight = this.input.highlight;
            this.pickFlash = this.reducedMotion || !this.input.highlight ? 0 : 1;
        }
        this.pickFlash = Math.max(0, this.pickFlash - dt * 1.3);
        const glowLevel = (spotlight ? 0.22 : 0.45) + 0.55 * this.pickFlash * this.pickFlash;
        this.dimmed = approach(this.dimmed, spotlight ? 1 : 0, 6, dt);
        const darker = 1 - DIM_DEPTH * this.dimmed;
        for (const [part, list] of this.materials) {
            const lit = this.input.highlight === part;
            for (const m of list) {
                m.emissive.setHex(KIT_COLOURS.pick);
                m.emissiveIntensity = approach(m.emissiveIntensity, lit ? glowLevel : 0, 10, dt);
                tint(m, lit ? 1 : darker, lit ? PICK_TINT * this.dimmed : 0);
            }
        }
        for (const m of this.unownedMaterials()) {
            tint(m, darker);
        }
    }

    /** Materials that belong to no lesson part (wires, screws, standoffs): they dim with the rest. */
    private unownedMaterials(): THREE.MeshStandardMaterial[] {
        if (this.unowned) return this.unowned;
        const owned = new Set<THREE.Material>([...this.materials.values()].flat());
        const found = new Set<THREE.MeshStandardMaterial>();
        this.tiltGroup.traverse((o) => {
            if (!(o instanceof THREE.Mesh)) return;
            for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
                if (m instanceof THREE.MeshStandardMaterial && !owned.has(m)) found.add(m);
            }
        });
        this.unowned = [...found];
        return this.unowned;
    }

    private emitAnchors(): void {
        if (!this.onAnchors) {
            return;
        }
        const show = !this.input.build && (this.overlayOpacity.get("labels") ?? 0) > 0.5 && this.input.assembly > 0.65;
        const width = this.renderer.domElement.clientWidth;
        const height = this.renderer.domElement.clientHeight;
        const anchors: LabelAnchor[] = [];
        for (const part of KIT_PARTS) {
            const marker = this.anchors.get(part);
            if (!marker) {
                continue;
            }
            marker.getWorldPosition(this.projected);
            this.projected.project(this.camera);
            anchors.push({
                part,
                x: (this.projected.x * 0.5 + 0.5) * width,
                y: (-this.projected.y * 0.5 + 0.5) * height,
                visible: show && this.projected.z < 1,
            });
        }
        this.onAnchors(anchors);
    }
}
