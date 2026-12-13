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

import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { motion, type Motion, type Circuit } from "../assemblyMotion";
import { AssemblyGuide, type TrackingShot } from "./assemblyGuide";
import type { BuildId } from "../assembly";
import { createFlatArrow, createMotor, createEsc, KIT_COLOURS as C, surface } from "./kitParts";
import { circuitBoard, flatWasher, Wire, powerPlug, socketScrew } from "./assemblyHardware";
import { ArmWiring } from "./armWiring";
import type { KitGeometries } from "./kitMesh";

export interface BuildPin {
    label: string;
    x: number;
    y: number;
    dx: number;
    dy: number;
}
export interface BuildView {
    id: BuildId;
    spread: number;
    circuit?: Circuit;
    angle: "auto" | "top" | "bottom";
}

type Point = [number, number, number];
type Camera = [azimuth: number, elevation: number, distance: number, target: Point];
const full: Camera = [16, 29, 1000, [0, 21, 0]];
const bench: Camera = [29, 42, 309, [0, 35, 0]];
const plugs: Camera = [72, 60, 309, [0, 14, 0]];
const views: Record<BuildId, Camera> = {
    Overview: full,
    Sort: [24, -27, 395, [90, 16, -90]],
    Route: [16, -22, 162, [69, 14, -39]],
    EscBolts: [38, -62, 142, [74, 6, -74]],
    Seat: [1, 22, 223, [132, 45, -132]],
    Rings: [45, -82, 102, [140, 17, -140]],
    MotorBolts: [43, -74, 112, [140, 14, -140]],
    Couple: [30, -50, 152, [99, 12, -99]],
    Four: [0, -72, 872, [0, 15, 0]],
    Board: bench,
    Main: [32, -40, 186, [0, -3, 32]],
    Pairs: plugs,
    Posts: [20, 60, 220, [0, 20, 0]],
    Align: [90, 77, 207, [0, 24, 0]],
    Fasten: [61, 54, 164, [0, 29, 0]],
    Pins: [43, 48, 142, [-4, 25, 10]],
    Gather: full,
    Join: [145, 38, 255, [39, 51, -45]],
    Plugs: [23, 49, 161, [0, 16, 68]],
    Signal: [90, 67, 241, [0, 22, 0]],
    Close: [16, 43, 366, [0, 64, 0]],
    Done: [12, 37, 850, [0, 13, 0]],
};

export function buildCamera(view: BuildView, aspect: number, tracking?: TrackingShot) {
    const [azimuth, elevation, distance, target] = views[view.id];
    if (view.id === "Route" && view.angle !== "auto") {
        return { target, orbit: { azimuth: 45, elevation: view.angle === "top" ? 83 : -78, distance: 177 } };
    }
    if (view.circuit && view.id === "Done") {
        const motor = view.circuit === "Motor";
        const power = view.circuit === "Power";
        return {
            target: (motor ? [104, 15, -104] : [0, 16, 0]) as Point,
            orbit: {
                azimuth: motor ? 35 : power ? 65 : 90,
                elevation: view.angle === "auto" ? (motor ? -57 : power ? 42 : 68) : view.angle === "top" ? 83 : -78,
                distance: motor ? 240 : power ? 410 : 383,
            },
        };
    }
    if (view.angle === "auto" && tracking) return tracking;
    const wide = ["Sort", "Overview", "Four", "Gather", "Done"].includes(view.id);
    const scale = wide ? Math.max(1, 1.14 / Math.max(1, aspect)) : 1;
    return {
        target,
        orbit: {
            azimuth,
            elevation: view.angle === "auto" ? elevation : view.angle === "top" ? 83 : -78,
            distance: distance * scale * (wide && view.angle !== "auto" ? 1.2 : 1),
        },
    };
}

const motorSeat = 29.85;
const washerSeat = 23.5;
const washerHeight = 0.68;
const sides = [-1, 1];
const channels = [1, 0, 2, 3];
const black = C.wireBlack;
const steel = C.steel;
const halfTurn = Math.PI;
const quarterTurn = halfTurn / 2;

function placed<TObj extends T.Object3D>(group: T.Group, obj: TObj, x: number, y: number, z: number) {
    obj.position.set(x, y, z);
    group.add(obj);
    return obj;
}

// Arm-local +x runs from the body to the motor. Measurements are from the V2
// mesh, including the four recessed washer seats on a 19 mm bolt circle.
function armRig(g: KitGeometries) {
    const group = new T.Group();
    const print = surface(C.plaBlue, 0.46);
    const silver = surface(steel, 0.27, 0.85);
    const oxide = surface(0x636e7d, 0.34, 0.68);
    const frame = new T.Mesh(g.arm, print);
    frame.rotation.y = (-3 * halfTurn) / 4;
    group.add(frame);
    const motor = createMotor(false);
    motor.propMount.visible = false;
    // The socket narrows to a 26.6 mm opening at the seating lip.
    motor.group.scale.set(0.82, 0.86, 0.82);
    placed(group, motor.group, 198, motorSeat, 0);
    const esc = new T.Group();
    group.add(esc);
    const plate = new T.Mesh(g.esc, surface(0x202530));
    plate.rotation.y = frame.rotation.y;
    // Leave clearance between the rounded plate edges and the printed rails.
    const mount = new T.Group();
    mount.scale.z = 0.975;
    mount.add(plate);
    esc.add(mount);
    placed(esc, createEsc(surface(0x273446, 0.41), false), 105.2, 12.6, 0);
    const short = socketScrew(8),
        long = socketScrew(30),
        washer = flatWasher();
    const rings = new T.Group(),
        bolts = new T.Group(),
        escBolts = new T.Group(),
        joint = new T.Group();
    group.add(rings, bolts, escBolts, joint);
    const gold = surface(0xe3aa54, 0.26, 0.78);
    for (const s of sides) {
        placed(group, new T.Mesh(new T.CylinderGeometry(2.12, 2.12, 0.8, 24), gold), 105.2, 17.2, s * 10.4);
        placed(escBolts, new T.Mesh(short, silver), 105.2, 15.2, s * 10.4).rotation.x = halfTurn;
        for (const t of sides) {
            const x = 198 + s * 6.72,
                z = t * 6.72;
            const ring = placed(rings, new T.Mesh(washer, silver), x, washerSeat, z);
            ring.rotation.x = halfTurn;
            ring.scale.set(0.94, 1, 0.94);
            placed(bolts, new T.Mesh(short, oxide), x, washerSeat - washerHeight, z).rotation.x = halfTurn;
        }
    }
    placed(joint, new T.Mesh(washer, silver), 49.5, 34, 0);
    placed(joint, new T.Mesh(long, silver), 49.5, 34.68, 0);
    return { group, esc, motor: motor.group, rings, bolts, escBolts, joint };
}

// Keep the heavy geometry (including the threads) shared across all four copies.
function cloneArm(arm: ReturnType<typeof armRig>): ReturnType<typeof armRig> {
    const group = arm.group.clone();
    const child = (obj: T.Group) => group.children[arm.group.children.indexOf(obj)] as T.Group;
    return {
        group,
        esc: child(arm.esc),
        motor: child(arm.motor),
        rings: child(arm.rings),
        bolts: child(arm.bolts),
        escBolts: child(arm.escBolts),
        joint: child(arm.joint),
    };
}

// Workshop markings from figures 18, 20 and 26. The pin headers plug into
// the through-holes on the bare CAD board and travel with it during assembly.
function populateBoard(board: T.Mesh) {
    const gold = surface(0xf7c464, 0.28, 0.76);
    const contacts: T.BufferGeometry[] = [];
    const ring = new T.TorusGeometry(0.77, 0.12, 6, 16).rotateX(quarterTurn);
    for (let i = 0; i < 9; i++) {
        for (const z of [-16.1, -13.6, -11.1]) contacts.push(ring.clone().translate(-11 + 2.54 * i, 19.58, z));
    }
    const pin = new T.BoxGeometry(0.64, 5.4, 0.64);
    const cap = new T.BoxGeometry(2.4, 2.1, 2.4);
    const colors = [surface(black), surface(C.wireRed), surface(C.jst)];
    const header = (x: number, z: number, color: number) => {
        const block = new T.Mesh(cap, colors[color]);
        block.position.set(x, 20.56, z);
        const post = new T.Mesh(pin, gold);
        post.position.set(x, 22.4, z);
        board.add(block, post);
    };
    header(0.66, -11.1, 2);
    header(4.5, 13.6, 1);
    header(4.5, 16.1, 0);
    for (let i = 0; i < 5; i++) {
        const x = -9.5 + 2.54 * i;
        header(x, -16.1, 0);
        header(x, -13.6, i === 4 ? 1 : 2);
    }
    const traces = new T.Mesh(mergeGeometries(contacts), gold);
    board.add(traces);
    const arrow = createFlatArrow(5, 3, C.jst);
    arrow.rotation.y = halfTurn;
    arrow.position.set(-7, 21.8, 4);
    board.add(arrow);
}

function powerRig() {
    const main = new T.Group(),
        pairs = new T.Group(),
        returnLead = new T.Group();
    const plug = powerPlug(1.32);
    main.add(plug);
    const feed = placed(returnLead, new T.Mesh(new T.BoxGeometry(2.5, 6, 5), surface(black)), 4.5, 24.6, 14.85);
    const trunk = [new Wire(1.75, black), new Wire(1.75, C.wireRed)];
    const supply = [new Wire(0.68, black), new Wire(0.68, C.wireRed)];
    main.add(...trunk);
    returnLead.add(...supply);
    const outlets = sides.flatMap((side) =>
        sides.map((end) => {
            const small = placed(pairs, powerPlug(), side * 9, 19, end * 67);
            small.rotation.y = end < 0 ? halfTurn : 0;
            const leads = [new Wire(1.22, black), new Wire(1.22, C.wireRed)];
            pairs.add(...leads);
            return { small, side, end, leads, order: (end > 0 ? 0 : 2) + (side === end ? 1 : 0) };
        }),
    );
    const phase = T.MathUtils.smoothstep;
    function pose(id: BuildId, s: number, lift: number, action: Motion) {
        const loose = id === "Board" || id === "Main";
        const progress = id === "Main" ? 1 - s : id === "Board" ? 0 : 1;
        const exit = phase(progress, 0.62, 1);
        // Keep the collar vertical until the entire plug has cleared the floor.
        plug.position.set(0, 14 + lift - (29 + lift) * phase(progress, 0, 0.62), 28.3 + 40.7 * exit);
        plug.rotation.x = quarterTurn * (1 - phase(progress, 0.62, 0.86));
        const connect = id === "Pins" ? 1 - s : loose || ["Pairs", "Posts", "Align", "Fasten"].includes(id) ? 0 : 1;
        const reach = phase(connect, 0, 0.63);
        feed.position.set(-29 + 33.5 * reach, 34 + lift - 9.4 * phase(connect, 0.63, 1), 10 + 4.85 * reach);
        for (const [i, k] of sides.entries()) {
            const end = new T.Vector3(k * 2.64, 0, -4.5).applyQuaternion(plug.quaternion).add(plug.position);
            const points: Point[] = [
                [k * 3, 9 + lift, 14],
                [k * 3, 10 + lift, 22],
            ];
            if (end.y < 7 + lift) points.push([k * 3, 8 + lift, 28.3]);
            if (end.y < 0) points.push([k * 3, 1, 28.3]);
            if (end.z > 40) points.push([k * 3, -9, 29]);
            points.push([end.x, end.y, end.z]);
            trunk[i].bend(points);
            supply[i].bend([
                [-14, 9 + lift, 10 - k],
                [-22, 14 + lift, 11 - k],
                [-24, 29 + lift, 12 - k],
                [-20 - 9 * (1 - reach), 35 + lift + 4 * (1 - reach), 10 + 3 * reach - k],
                [feed.position.x, feed.position.y + 6, feed.position.z - k * 1.25],
                [feed.position.x, feed.position.y + 2, feed.position.z - k * 1.25],
            ]);
        }
        for (const { small, side, end, leads, order } of outlets) {
            const threaded = loose ? 0 : id === "Pairs" ? action.part(order) : 1;
            small.position.set(side * 9, 19 + Math.max(0, lift - 5), end * (39 + 28 * threaded));
            for (const [i, k] of sides.entries()) {
                const x = side * (9 - k * 2);
                leads[i].bend([
                    [x, 9 + lift, end * 14],
                    [x, 13 + lift, end * 24],
                    [x, small.position.y, end * 31],
                    [x, small.position.y, small.position.z - end * 3.5],
                ]);
            }
        }
    }
    return { main, pairs, returnLead, pose, plug, feed, outlets };
}

// The CAD file combines the four fasteners in a single indexed mesh.
function separatePosts(source: T.BufferGeometry) {
    const group = new T.Group();
    const indices = source.getIndex()!;
    const vertices = source.getAttribute("position");
    const plastic = surface(C.tpuBlack, 0.6);
    for (const x of sides)
        for (const z of sides) {
            const faces: number[] = [];
            for (let i = 0; i < indices.count; i += 3) {
                const v = indices.getX(i);
                if (vertices.getX(v) * x > 0 && vertices.getZ(v) * z > 0)
                    faces.push(v, indices.getX(i + 1), indices.getX(i + 2));
            }
            const geom = source.clone();
            geom.setIndex(faces);
            geom.translate(-x * 15.25, 0, -z * 15.25);
            placed(group, new T.Mesh(geom, plastic), x * 15.25, 0, z * 15.25);
        }
    return group;
}

function locks(source: T.BufferGeometry) {
    // Isolate each latch around its pivot so it can swing independently of the lid.
    const index = source.getIndex();
    if (!index) return [];
    const positions = source.getAttribute("position");
    return [0, 1, 2, 3].map((i) => {
        const angle = i * quarterTurn;
        const pivot = new T.Vector3(0, 0, 48.2).applyAxisAngle(new T.Vector3(0, 1, 0), angle);
        const indices = [];
        for (let j = 0; j < index.count; j += 3) {
            const v = index.getX(j);
            if (positions.getX(v) * pivot.x + positions.getZ(v) * pivot.z > 1500)
                indices.push(index.getX(j), index.getX(j + 1), index.getX(j + 2));
        }
        const geom = source.clone();
        geom.setIndex(indices);
        geom.translate(-pivot.x, 0, -pivot.z);
        // The small clearance at the tip lets the tab swing over the raised lid edge.
        const tab = geom.getAttribute("position");
        const direction = pivot.clone().normalize();
        const point = new T.Vector3();
        for (let n = 0; n < tab.count; n++) {
            point.fromBufferAttribute(tab, n);
            const reach = point.dot(direction);
            if (reach > 5) {
                point.addScaledVector(direction, -0.16 * (reach - 5));
                tab.setXYZ(n, point.x, point.y, point.z);
            }
        }
        geom.computeVertexNormals();
        const latch = new T.Mesh(geom, surface(C.tpuBlack, 0.62));
        const bolt = new T.Mesh(socketScrew(8), surface(steel, 0.3, 0.83));
        bolt.position.y = 37.6;
        latch.add(bolt);
        latch.position.copy(pivot);
        return latch;
    });
}

export class AssemblyRig {
    readonly root = new T.Group();
    readonly guide = new AssemblyGuide();
    private readonly arms: ReturnType<typeof armRig>[] = [];
    private readonly wiring: ArmWiring[] = [];
    private lastPose?: { id: BuildId; s: number; circuit?: Circuit };
    private readonly body: T.Mesh;
    private readonly lid: T.Mesh;
    private readonly latches: T.Mesh[];
    private readonly pdb: T.Mesh;
    private readonly posts: T.Group;
    private readonly fc: T.Mesh;
    private readonly screws = new T.Group();
    private readonly leads = powerRig();
    private readonly guides = new T.Group();
    private readonly floorArrow = createFlatArrow(12, 6, C.plaBlue);

    constructor(g: KitGeometries) {
        const white = surface(0xbcc4cc, 0.59);
        this.body = new T.Mesh(g.body, white);
        this.lid = new T.Mesh(g.lid, white);
        this.latches = locks(g.latches);
        this.fc = circuitBoard(g.fc, 19.5);
        populateBoard(this.fc);
        this.pdb = circuitBoard(g.pdb, 8);
        this.posts = separatePosts(g.standoffs);
        const bolt = socketScrew(8),
            metal = surface(steel, 0.3, 0.89);
        for (const x of sides)
            for (const z of sides) {
                placed(this.screws, new T.Mesh(bolt, metal), x * 15.25, 19.5, z * 15.25);
            }
        this.floorArrow.rotation.y = halfTurn;
        this.floorArrow.position.set(30, 3.28, 4);
        this.root.add(
            this.floorArrow,
            this.body,
            this.lid,
            ...this.latches,
            this.pdb,
            this.posts,
            this.fc,
            this.screws,
            this.leads.main,
            this.leads.pairs,
            this.leads.returnLead,
            this.guides,
        );
        const arm = armRig(g);
        for (let i = 0; i < 4; i++) {
            const copy = i === 0 ? arm : cloneArm(arm);

            copy.group.rotation.y = halfTurn / 4 + i * quarterTurn;
            this.arms.push(copy);
            this.root.add(copy.group);
        }
        for (const arm of this.arms) {
            const harness = new ArmWiring();
            arm.group.add(harness.group, harness.motor);
            this.wiring.push(harness);
        }
        this.root.traverse((o) => {
            if (o instanceof T.Mesh) o.castShadow = o.receiveShadow = true;
        });
        this.root.add(...this.guide.markers);
        // Keep emissive highlights local when multiple fasteners share the same steel finish.
        for (const holder of [
            this.posts,
            this.screws,
            arm.escBolts,
            arm.rings,
            arm.bolts,
            ...this.arms.map((a) => a.joint),
            ...this.wiring.map((w) => w.ends),
        ]) {
            holder.traverse((o) => {
                if (o instanceof T.Mesh) o.material = o.material.clone();
            });
        }
        const dash = new T.CylinderGeometry(0.16, 0.16, 1, 5);
        const ink = new T.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.85 });
        for (let n = 0; n < 8; n++) this.guides.add(new T.InstancedMesh(dash, ink, 18));
    }

    pins(id: BuildId, camera: T.Camera, width: number, height: number): BuildPin[] {
        const pins: BuildPin[] = [];
        if (width < 540 || height < 385) return pins;
        const point = new T.Vector3();
        const mark = (label: string, obj: T.Object3D, local: Point, dx: number, dy: number) => {
            obj.localToWorld(point.set(...local)).project(camera);
            const x = ((point.x + 1) * width) / 2,
                y = ((1 - point.y) * height) / 2;
            if (point.z > 1 || x < 0 || x > width || y < 0 || y > height) return;
            const tx = T.MathUtils.clamp(x + dx, 88, width - 88),
                ty = T.MathUtils.clamp(y + dy, 98, height - 155);
            if (
                Math.hypot(tx - x, ty - y) < 65 ||
                pins.some((p) => Math.abs(p.x + p.dx - tx) < 148 && Math.abs(p.y + p.dy - ty) < 44)
            )
                return;
            pins.push({ label, x, y, dx: tx - x, dy: ty - y });
        };
        const a = this.arms[0];
        if (id === "Overview") {
            mark("Cover", this.lid, [0, 52, 0], -121, -79);
            mark("Controller", this.fc, [12, 21, 0], 143, -80);
            mark("Arm", this.arms[2].group, [143, 34, 0], -42, -107);
            mark("Power", this.pdb, [-10, 9, 10], -83, 153);
            mark("Frame", this.body, [41, 21, 5], 147, 44);
        } else if (id === "Sort") {
            mark("Motor", a.motor, [0, 9, 0], -90, -80);
            mark("ESC", a.esc, [105, 10, 0], -119, 67);
            mark("Washer", a.rings, [204.72, washerSeat - 0.68, 9.2], 94, 62);
        } else if (id === "Board") {
            mark("Standoff", this.posts, [15, 16, -15], 115, -61);
            mark("PDB", this.pdb, [-12, 8, 3], -115, -58);
        } else if (id === "Align") mark("FC", this.fc, [-5, 20, 11], -119, -68);
        else if (id === "Gather") mark("Long", a.joint, [49, 37, 0], 101, -77);
        return pins;
    }

    private track(id: BuildId, action: Motion, i: number) {
        const p = action.progress;
        const a = this.arms[0],
            wires = this.wiring[0];
        const world = (obj: T.Object3D, ...point: Point): Point => obj.localToWorld(new T.Vector3(...point)).toArray();
        const arm = (x: number, y: number, z: number): Point => world(a.group, x, y, z);
        const focus = this.guide.follow.bind(this.guide);
        const ease = T.MathUtils.smoothstep;
        switch (id) {
            case "Route": {
                const plug = action.index ? wires.plug : wires.signalPlug;
                focus(
                    plug,
                    world(plug, 0, 0, 0),
                    arm(action.index ? 76 : 70, 14.1, 16),
                    action.index ? 6.6 : 3.9,
                    17,
                    -20,
                    action.index ? 147 : 111,
                );
                break;
            }
            case "EscBolts": {
                if (action.index === 0) {
                    focus(a.esc, world(a.esc, 105.2, 12.6, 0), arm(105.2, 16.8, 0), 14, 38, -62, 142);
                    break;
                }
                const screw = a.escBolts.children[i];
                focus(screw, world(screw, 0, 0, 0), arm(105.2, 15.2, screw.position.z), 3.7, 30, -57, 118);
                break;
            }
            case "Seat": {
                if (action.index === 1) {
                    focus(a.motor, world(a.motor, 0, 6, 0), arm(198, motorSeat, 0), 14, 9, 25, 180);
                    break;
                }
                const pair = wires.ends.children[1];
                const underneath = ease(p, 0.12, 0.52);
                focus(
                    wires.ends,
                    world(pair, -4, 0, 0),
                    arm(183 - 8 * underneath, 31 - 13 * underneath, 0),
                    5.2,
                    3,
                    28 - 68 * underneath,
                    137,
                    0.53,
                );
                break;
            }
            case "Rings":
            case "MotorBolts": {
                const ring = id === "Rings";
                const obj = (ring ? a.rings : a.bolts).children[i];
                focus(
                    obj,
                    world(obj, 0, 0, 0),
                    arm(obj.position.x, washerSeat - (ring ? 0 : washerHeight), obj.position.z),
                    3.8,
                    8,
                    ring ? -71 : -68,
                    114,
                );
                break;
            }
            case "Couple": {
                const pair = wires.ends.children[1];
                focus(wires.ends, world(pair, -6, 0, 0), arm(136, 11, 0), 5, 35, -69, 76);
                break;
            }
            case "Main": {
                const follow = ease(p, 0, 0.42);
                focus(
                    this.leads.plug,
                    world(this.leads.plug, 0, 0, 0),
                    [0, 2, 28.3],
                    10,
                    32,
                    56 - 96 * follow,
                    216 - 32 * follow,
                );
                break;
            }
            case "Pairs": {
                const { small, side, end } = this.leads.outlets.find((o) => o.order === i)!;
                focus(small, world(small, 0, 0, 0), [9 * side, 19, 51 * end], 7, 90 - 30 * end, 44, 180);
                break;
            }
            case "Posts":
            case "Fasten": {
                const post = id === "Posts";
                if (post && !action.index) {
                    focus(this.pdb, world(this.pdb, 0, 8, 0), [0, 6.8, 0], 24, 20, 60, 205);
                    break;
                }
                const obj = (post ? this.posts : this.screws).children[i];
                focus(
                    obj,
                    world(obj, 0, post ? 13 : 0, 0),
                    [obj.position.x, post ? 8 : 19.5, obj.position.z],
                    4.1,
                    45,
                    56,
                    post ? 193 : 184,
                );
                break;
            }
            case "Pins": {
                const plug = this.leads.feed;
                focus(plug, world(plug, 0, 0, 0), [4.5, 23, 14.85], 3.8, 43, 48, 139 - 36 * p);
                break;
            }
            case "Join": {
                const { joint, group } = this.arms[i];
                const groupShot = action.index === 1;
                const sliding = p > 0.21 && p < 0.48;
                const screw = joint.children[1];
                const seat = world(group, 49.5, 34, 0);
                const angle = group.rotation.y;
                const socket: Point = [49.5 * Math.cos(angle), 34, -49.5 * Math.sin(angle)];
                focus(
                    screw,
                    world(screw, 0, 0, 0),
                    sliding ? socket : seat,
                    sliding ? 9 : 5,
                    groupShot ? 175 : 200,
                    groupShot ? 68 : 44,
                    groupShot ? 510 - 145 * ease(p, 0.35, 0.88) : 213 - 70 * ease(p, 0.72, 1),
                );
                break;
            }
            case "Plugs": {
                const plug = this.wiring[i].plug;
                const x = i === 0 || i === 3 ? 9 : -9,
                    z = i < 2 ? -71.5 : 71.5;
                focus(plug, world(plug, 0, 0, 0), [x, 19, z], 6.3, 90 - Math.sign(z) * 39, 43, 144);
                break;
            }
            case "Signal": {
                const plug = this.wiring[channels.indexOf(i)].signalPlug;
                const inside = ease(p, 0.4, 0.74);
                const atPins = p >= 0.46;
                const source = plug.getWorldPosition(new T.Vector3());
                // Adjacent pins are only 2.54 mm apart. Follow the midpoint and circle the pair once.
                if (atPins) {
                    if (i % 2) break;
                    const other = this.wiring[channels.indexOf(i + 1)].signalPlug;
                    this.guide.light(other);
                    source.lerp(other.getWorldPosition(new T.Vector3()), 0.5);
                }
                const pin: Point = [-9.5 + 2.54 * (i + 0.5), 23, -14.85];
                const port: Point = [i % 2 === 0 ? -9 : 9, 22, i < 2 ? -51 : 51];
                focus(
                    plug,
                    source.toArray(),
                    atPins ? pin : port,
                    atPins ? 3.65 : 5.8,
                    90 + 38 * inside,
                    58,
                    180 - 79 * inside,
                    0.68,
                );
                break;
            }
            case "Close": {
                if (!action.index) {
                    focus(this.lid, world(this.lid, 0, 40, 0), [0, 34, 0], 49, 16, 43, 386);
                    break;
                }
                const lock = this.latches[i];
                const angle = i * quarterTurn;
                focus(lock, world(lock, 0, 37, 0), [42 * Math.sin(angle), 36, 42 * Math.cos(angle)], 6, 33, 60, 295);
                break;
            }
        }
    }

    private trace(circuit: Circuit) {
        this.guide.ghost(this.body);
        for (const arm of this.arms) this.guide.ghost(arm.group.children[0]);
        const color = { Power: 0xf29124, Signal: 0x1de0c2, Motor: 0x5daaff }[circuit];
        const light = (part: T.Object3D) => this.guide.light(part, color);
        const { main, pairs, returnLead } = this.leads;
        main.visible = pairs.visible = returnLead.visible = circuit === "Power";
        if (circuit === "Power") {
            this.guide.ghost(this.fc);
            [main, pairs, returnLead].forEach(light);
        }
        for (const w of this.wiring) {
            w.group.visible = circuit !== "Motor";
            for (const obj of [w.plug, ...w.power]) obj.visible = circuit === "Power";
            for (const obj of [w.signalPlug, ...w.signal]) obj.visible = circuit === "Signal";
            w.motor.visible = circuit === "Motor";
            light(w.motor.visible ? w.motor : w.group);
        }
    }

    pose(id: BuildId, s: number, circuit?: Circuit) {
        if (this.lastPose?.id === id && this.lastPose.s === s && this.lastPose.circuit === circuit) return;
        this.guide.reset();
        if (this.lastPose?.circuit) {
            for (const w of this.wiring) for (const obj of w.group.children) obj.visible = true;
        }
        this.lastPose = { id, s, circuit };
        const action = motion(id, s);
        if (id === "Main" || id === "Pins") s = 1 - action.progress;
        const overview = id === "Overview";
        const single = ["Sort", "Route", "EscBolts", "Seat", "Rings", "MotorBolts", "Couple"].includes(id);
        const loose = id === "Four";
        const frame = ["Gather", "Join", "Plugs", "Signal", "Close", "Done"].includes(id);
        const board = ["Board", "Main", "Pairs", "Posts"].includes(id);
        const base = !(single || loose);
        const whole = overview || id === "Close" || id === "Done";
        const spread = id === "Done" || overview ? s : 0;
        this.body.visible = this.pdb.visible = base;
        this.lid.visible = whole && !circuit;
        this.lid.position.y =
            id === "Close" ? 100 * (1 - action.at(0)) : 134 * T.MathUtils.clamp((spread - 0.25) / 0.75, 0, 1);
        for (const latch of this.latches) {
            latch.visible = base && !circuit;
            latch.rotation.y =
                id === "Close"
                    ? halfTurn * action.at(1)
                    : whole
                      ? halfTurn * (1 - T.MathUtils.smoothstep(s, 0, 0.25))
                      : 0;
        }
        const boardLift =
            id === "Board"
                ? 39 + 11 * s
                : id === "Main"
                  ? 5 + 34 * s
                  : id === "Pairs"
                    ? 5
                    : id === "Posts"
                      ? 5 * (1 - action.at(0))
                      : 0;
        const stack = T.MathUtils.smoothstep(spread, 0.35, 1);
        this.pdb.position.y = boardLift + stack * 32;
        this.posts.visible = base && (!board || id === "Posts" || id === "Board");
        this.posts.position.y = this.pdb.position.y + (id === "Board" ? 18 + s * 6 : 0);
        for (const post of this.posts.children) {
            post.visible = id !== "Posts" || action.index >= 1;
            post.position.y = id === "Posts" ? 22 - 19 * action.at(1) - 3 * action.at(2) : 0;
            post.rotation.y = (post.position.y * halfTurn * 2) / 3;
        }
        this.floorArrow.visible = id === "Align";
        this.fc.visible = base && !board;
        this.fc.position.y = stack * 66 + (id === "Align" ? s * 43 : 0);
        this.screws.visible = this.fc.visible && id !== "Align";
        this.screws.position.y = this.fc.position.y + stack * 24;
        for (const screw of this.screws.children) {
            const lift = id === "Fasten" ? 24 - 21 * action.at(0) - 3 * action.at(1) : 0;
            screw.position.y = 19.5 + lift;
            screw.rotation.y = (lift * halfTurn * 2) / 3 + stack * halfTurn * 5;
        }
        const { main, pairs, returnLead } = this.leads;
        main.visible = pairs.visible = returnLead.visible = base && spread < 0.12;
        if (main.visible) this.leads.pose(id, s, boardLift, action);
        let count = 0;
        const guide = (x: number, z: number, start: number, end: number) => {
            if (Math.abs(end - start) < 1) return;
            const line = this.guides.children[count++] as T.InstancedMesh;
            const step = (end - start) / line.count;
            const m = new T.Matrix4().makeScale(1, Math.abs(step) * 0.54, 1);
            for (let i = 0; i < line.count; i++) line.setMatrixAt(i, m.setPosition(x, start + step * i, z));
            line.instanceMatrix.needsUpdate = true;
            line.frustumCulled = false;
        };
        if (overview || id === "Align" || id === "Board") {
            for (const x of sides)
                for (const z of sides)
                    guide(x * 15.25, z * 15.25, 8, Math.max(this.posts.position.y + 10, this.screws.position.y + 14));
        }
        this.arms.forEach((a, i) => {
            a.group.visible = single ? i === 0 : !base || frame || overview;
            if (!a.group.visible) return;
            const angle = a.group.rotation.y;
            const join = id === "Join" ? 1 - action.part(i) : 0;
            const gap = overview
                ? 58 * T.MathUtils.smoothstep(s, 0.4, 1)
                : id === "Gather"
                  ? 36 + 22 * s
                  : id === "Join"
                    ? 36 * T.MathUtils.smoothstep(join, 0.56, 0.79)
                    : loose
                      ? 26
                      : 0;
            // The dovetail is wider than the mouth of the slot. Align it above the body
            // and slide it down before tightening the screw.
            const height =
                id === "Gather"
                    ? 30
                    : id === "Join"
                      ? 30 * T.MathUtils.smoothstep(join, 0.27, 0.56)
                      : overview
                        ? 30 * T.MathUtils.smoothstep(s, 0.15, 0.4)
                        : 0;
            a.group.position.set(Math.cos(angle) * gap, height, -Math.sin(angle) * gap);
            const sort = id === "Sort";
            const wiring = this.wiring[i];
            const drop = sort
                ? 12 + s * 17
                : id === "Route"
                  ? 12 - 6 * action.at(1)
                  : id === "EscBolts"
                    ? 6 * (1 - action.at(0))
                    : spread * 24;
            a.esc.position.y = -drop;
            wiring.group.visible = spread < 0.15;
            wiring.group.position.y = sort ? -drop : 0;
            wiring.group.scale.z = single || i % 2 === 1 ? 1 : -1;
            const unplug = id === "Plugs" ? 1 - action.part(i) : whole || id === "Signal" ? 0 : 1;
            if (wiring.group.visible) {
                const channel = channels[i];
                const thread = id === "Signal" ? action.part(channel) : whole ? 1 : 0;
                if (sort) wiring.layOut();
                else
                    wiring.route(
                        id === "Route" ? 0.42 * action.at(0) + 0.58 * action.at(1) : 1,
                        drop,
                        unplug,
                        thread,
                        channel,
                    );
            }
            a.escBolts.visible = id !== "Route";
            a.escBolts.position.y = sort ? a.esc.position.y - 13 - 5 * s : 0;
            for (const bolt of a.escBolts.children) {
                bolt.visible = id !== "EscBolts" || action.index >= 1;
                const remaining = id === "EscBolts" ? 19 * (1 - action.at(1)) : 0;
                bolt.position.y = 15.2 - remaining;
                bolt.rotation.y = remaining * 0.85;
            }
            a.motor.visible = id !== "Route" && id !== "EscBolts";
            const lift = sort ? 35 + 7 * s : id === "Seat" ? 35 * (1 - action.at(1)) : spread * 32;
            a.motor.position.y = motorSeat + lift;
            wiring.motor.visible = spread < 0.12;
            if (wiring.motor.visible)
                wiring.seat(lift, drop, a.motor.visible, {
                    progress: sort ? 0 : id === "Seat" ? action.at(0) : 1,
                    separation: id === "Couple" ? 12 * (1 - action.at(0)) : single ? 12 : 0,
                });
            a.rings.visible = !single || sort || id === "Rings" || id === "MotorBolts" || id === "Couple";
            a.rings.position.y = -(sort ? 13 + 5 * s : spread * 17);
            a.bolts.visible = a.rings.visible && id !== "Rings";
            a.bolts.position.y = a.rings.position.y - (sort ? 14 + 6 * s : spread * 12);
            for (const [j, ring] of a.rings.children.entries()) {
                const bolt = a.bolts.children[j];
                const remaining = id === "MotorBolts" ? 20 * (1 - action.at(0)) : 0;
                ring.position.y = washerSeat - (id === "Rings" ? 18 * (1 - action.at(0)) : 0);
                bolt.position.y = washerSeat - washerHeight - remaining;
                bolt.rotation.y = remaining * 0.8;
            }
            a.joint.visible = (frame || overview) && (id !== "Join" || i === 0 || action.index === 1);
            a.joint.position.y =
                id === "Join"
                    ? 6 * T.MathUtils.smoothstep(join, 0, 0.27) + 27 * T.MathUtils.smoothstep(join, 0.79, 1)
                    : id === "Gather"
                      ? 33 + 5 * s
                      : spread * 36;
            a.joint.children[1].rotation.y = a.joint.position.y * 0.62;
            if (i === 0 && sort) {
                for (const t of sides) {
                    guide(
                        105.2 * Math.SQRT1_2 + t * 7.35,
                        -105.2 * Math.SQRT1_2 + t * 7.35,
                        16,
                        15 + a.escBolts.position.y,
                    );
                    for (const u of sides) {
                        const shift = a.bolts.position.y;
                        guide(140 + (u + t) * 4.75, -140 + (t - u) * 4.75, washerSeat, washerSeat + shift);
                    }
                }
            }
            if (overview || id === "Gather")
                guide(
                    (49.5 + gap) * Math.cos(angle),
                    -(49.5 + gap) * Math.sin(angle),
                    34 + height,
                    34 + height + a.joint.position.y,
                );
        });
        this.guides.children.forEach((o, i) => (o.visible = i < count));
        if (circuit) this.trace(circuit);
        else if (action.label) {
            // The body rim and lid latch otherwise hide the plugs as they pass through the ports.
            if (id === "Pairs" || id === "Signal") {
                this.guide.ghost(this.body);
                for (const latch of this.latches) latch.traverse((part) => this.guide.ghost(part));
            }
            for (const i of action.items) this.track(id, action, i);
            if (action.index === action.count - 1 && action.progress === 1) {
                const shot = this.guide.shot;
                this.guide.reset();
                this.guide.shot = shot;
            }
        }
    }
}
