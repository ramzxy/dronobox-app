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

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { assemblySteps, figurePages } from "../../src/dronobox/assembly";
import { motion, type Circuit } from "../../src/dronobox/assemblyMotion";
import { AssemblyRig, buildCamera } from "../../src/dronobox/stage/AssemblyRig";
import { ArmWiring } from "../../src/dronobox/stage/armWiring";
import { Wire } from "../../src/dronobox/stage/assemblyHardware";
import { parseKitMesh } from "../../src/dronobox/stage/kitMesh";

const bytes = readFileSync("src/public/dronobox/dronobox-v2.bin");
const kit = parseKitMesh(Uint8Array.from(bytes).buffer);
const rig = new AssemblyRig(kit);

describe("DronoBox V2 assembly", () => {
    it("feeds the signal lead before the power lead and keeps both inside the V2 window", () => {
        const harness = new ArmWiring();
        const point = new THREE.Vector3();
        for (const side of [-1, 1]) {
            harness.group.scale.z = side;
            for (let frame = 0; frame <= 50; frame++) {
                const t = frame / 50;
                harness.route(t, 12 - 6 * t, 1, 0);
                harness.group.updateMatrixWorld(true);
                let crossing = 0;
                harness.group.traverseVisible((o) => {
                    if (!(o instanceof THREE.Mesh)) return;
                    const coords = o.geometry.getAttribute("position");
                    let inWindow = false;
                    for (let i = 0; i < coords.count; i++) {
                        point.fromBufferAttribute(coords, i).applyMatrix4(o.matrixWorld);
                        const z = point.z * side;
                        if (z < 13.45 || z > 16.9) continue;
                        // Reject a wire or plug face entering the solid wall or the landing leg.
                        if (point.x < 68.75 || point.x > 81.45 || point.y < 10.3 || point.y > 17.9)
                            throw Error(`Outside arm port at ${t}: ${point.toArray()}`);
                        inWindow = true;
                    }
                    if (o instanceof Wire && inWindow) crossing++;
                });
                if (t === 0) expect(crossing).toBe(0);
                if (t === 0.4) expect(crossing).toBe(2);
                if (t === 1) expect(crossing).toBe(4);
            }
        }
    });
    function visibleMeshes(id: (typeof assemblySteps)[number]["id"], spread: number, circuit?: Circuit) {
        rig.pose(id, spread, circuit);
        rig.root.updateMatrixWorld(true);
        const meshes: THREE.Mesh[] = [];
        rig.root.traverseVisible((node) => {
            if (node instanceof THREE.Mesh && !(node instanceof THREE.InstancedMesh)) meshes.push(node);
        });
        return meshes;
    }

    it("seats every washer on the first ledge visible from below, with the screw head against it", () => {
        const parts = visibleMeshes("MotorBolts", 0);
        const arm = parts.find((m) => m.geometry === kit.arm)!;
        const rings = parts.filter((m) => m.geometry instanceof THREE.LatheGeometry && m.rotation.x === Math.PI);
        expect(rings).toHaveLength(4);
        for (const ring of rings) {
            const center = ring.getWorldPosition(new THREE.Vector3());
            // Sample the flat part of the annulus, clear of the bore and the rounded outer lip.
            const ray = new THREE.Raycaster(
                new THREE.Vector3(center.x + 2.6, -40, center.z),
                new THREE.Vector3(0, 1, 0),
            );
            const ledge = ray.intersectObject(arm, false)[0].point.y;
            const bounds = new THREE.Box3().setFromObject(ring, true);
            expect(bounds.max.y).toBeCloseTo(ledge, 1);
            const seat = new THREE.Vector3(center.x, bounds.min.y, center.z);
            expect(parts.some((m) => m.getWorldPosition(new THREE.Vector3()).distanceTo(seat) < 0.01)).toBe(true);
        }
    });

    it("keeps all four dovetails clear of the body while translating sideways", () => {
        for (let i = 0; i <= 30; i++) {
            const parts = visibleMeshes("Join", i / 30);
            const body = parts.find((m) => m.geometry === kit.body)!;
            const rim = new THREE.Box3().setFromObject(body, true).max.y;
            for (const arm of parts.filter((m) => m.geometry === kit.arm)) {
                const offset = arm.getWorldPosition(new THREE.Vector3());
                if (Math.hypot(offset.x, offset.z) < 0.01) continue;
                // The tongue starts at the inboard end of the print. Exclude the landing foot.
                const p = new THREE.Vector3();
                const coords = arm.geometry.getAttribute("position");
                for (let j = 0; j < coords.count; j++) {
                    p.fromBufferAttribute(coords, j);
                    if (Math.hypot(p.x, p.z) < 55 && p.applyMatrix4(arm.matrixWorld).y < rim)
                        throw new Error("Arm crosses the wall before its dovetail is aligned");
                }
            }
        }
    });

    it("mates the four yellow connector faces and keeps them connected while routing signals", () => {
        for (const [id, s] of [
            ["Plugs", 0],
            ["Signal", 1],
            ["Signal", 0.5],
            ["Close", 0],
        ] as const) {
            const faces = visibleMeshes(id, s)
                .filter((m) => m.geometry instanceof THREE.BoxGeometry && m.geometry.parameters.depth === 9)
                .map((m) => m.localToWorld(new THREE.Vector3(0, 0, 4.5)))
                .filter((p) => p.y > 0);
            expect(faces).toHaveLength(8);
            for (const face of faces) {
                expect(faces.filter((p) => p !== face && p.distanceTo(face) < 0.01)).toHaveLength(1);
            }
        }
    });

    it("routes the four signal plugs through the body windows before seating them on separate pairs", () => {
        const windows = new Set<string>();
        let previous: THREE.Vector3[] = [];
        const point = new THREE.Vector3();
        for (let i = 0; i <= 320; i++) {
            const plugs = visibleMeshes("Signal", 1 - i / 320).filter(
                (m) => m.geometry instanceof THREE.BoxGeometry && m.geometry.parameters.depth === 5.5,
            );
            expect(plugs).toHaveLength(4);
            const current = plugs.map((m) => m.getWorldPosition(new THREE.Vector3()));
            const moving = previous.flatMap((v, j) => (v.distanceTo(current[j]) > 1e-6 ? [j] : []));
            if (moving.length) expect(moving).toEqual(i <= 160 ? [0, 1] : [2, 3]);
            previous = current;
            for (const plug of plugs) {
                const coords = plug.geometry.getAttribute("position");
                for (let j = 0; j < coords.count; j++) {
                    point.fromBufferAttribute(coords, j).applyMatrix4(plug.matrixWorld);
                    if (Math.abs(point.z) < 49.05 || Math.abs(point.z) > 52.25) continue;
                    windows.add([Math.sign(point.x), Math.sign(point.z)].join());
                    if (Math.abs(point.x) < 3.5 || Math.abs(point.x) > 15.1 || point.y < 14.7 || point.y > 23.7)
                        throw new Error("Signal plug intersects the body wall");
                }
            }
            if (i === 320) {
                const centers = plugs.map((m) => m.getWorldPosition(new THREE.Vector3())).sort((a, b) => a.x - b.x);
                centers.forEach((v, j) => {
                    expect(v.x).toBeCloseTo(-9.5 + 2.54 * j);
                    expect(v.z).toBeCloseTo(-14.85);
                    expect(v.y).toBeCloseTo(24.6);
                });
            }
        }
        expect(windows.size).toBe(4);
    });

    it("frames the four washers together and marks each seat, even after rewinding", () => {
        for (const spread of [1, 0.5, 0.75]) {
            const parts = visibleMeshes("Rings", spread);
            const washers = parts.filter((m) => m.geometry instanceof THREE.LatheGeometry && m.rotation.x === Math.PI);
            expect(washers).toHaveLength(4);
            const { markers, shot } = rig.guide;
            const mean = new THREE.Vector3();
            for (const [i, washer] of washers.entries()) {
                const center = washer.getWorldPosition(new THREE.Vector3());
                mean.addScaledVector(center, 0.25);
                expect(markers[i].visible).toBe(true);
                expect(markers[i].position.x).toBeCloseTo(center.x);
                expect(markers[i].position.z).toBeCloseTo(center.z);
                expect(markers[i].position.y).toBeGreaterThan(center.y);
            }
            expect(shot?.target[0]).toBeCloseTo(mean.x);
            expect(shot?.target[2]).toBeCloseTo(mean.z);
            expect(shot?.target[1]).toBeGreaterThan(mean.y);
            expect(shot?.target[1]).toBeLessThan(markers[0].position.y);
        }
        rig.pose("Rings", 0);
        expect(rig.guide.markers.some((m) => m.visible)).toBe(false);
    });
    it("isolates each circuit and restores the frame and wiring on exit", () => {
        for (const circuit of ["Power", "Signal", "Motor", undefined] as const) {
            const parts = visibleMeshes("Done", 0, circuit);
            const body = parts.find((m) => m.geometry === kit.body)!;
            expect((body.material as THREE.Material).transparent).toBe(Boolean(circuit));
            expect(parts.some((m) => m.geometry === kit.lid)).toBe(!circuit);
            const plugs = (depth: number) =>
                parts.filter((m) => m.geometry instanceof THREE.BoxGeometry && m.geometry.parameters.depth === depth);
            expect(plugs(5.5)).toHaveLength(!circuit || circuit === "Signal" ? 4 : 0);
            expect(plugs(9)).toHaveLength(!circuit || circuit === "Power" ? 9 : 0);
        }
    });
    it("keeps every figure in the updated manual and its localized instructions", () => {
        const figures = new Set(assemblySteps.flatMap((step) => [...step.figures]));
        expect([...figures]).toEqual([...Array.from({ length: 26 }, (_, i) => i + 1), 29]);
        for (const n of figures) {
            expect(figurePages[n]).toBeGreaterThan(1);
            expect(readFileSync(`src/public/dronobox/assembly/${n}.jpg`).readUInt16BE()).toBe(0xffd8);
        }
        for (const lang of ["en", "nl"]) {
            const messages = JSON.parse(readFileSync(`locales/${lang}/dronobox.json`, "utf8"));
            for (const step of assemblySteps) {
                for (const key of [
                    step.chapter,
                    `${step.id}Title`,
                    `${step.id}Text`,
                    ...step.parts.map(([part]) => part),
                ]) {
                    expect(messages[`build${key}`]?.message).toBeTruthy();
                }
            }
        }
    });
    it("shows one arm, four loose arms, a bare body, then the joined frame, even when skipping backwards", () => {
        for (const [id, arms, body, lid] of [
            ["Done", 4, 1, 1],
            ["Rings", 1, 0, 0],
            ["Four", 4, 0, 0],
            ["Posts", 0, 1, 0],
            ["Join", 4, 1, 0],
        ] as const) {
            rig.pose(id, 0);
            const visible: THREE.BufferGeometry[] = [];
            rig.root.traverseVisible((o) => {
                if (o instanceof THREE.Mesh) visible.push(o.geometry);
            });
            for (const [geometry, n] of [
                [kit.arm, arms],
                [kit.body, body],
                [kit.lid, lid],
            ] as const) {
                expect(visible.filter((g) => g === geometry)).toHaveLength(n);
            }
        }
    });
    it("keeps the active geometry finite at both limits of every motion and every camera angle", () => {
        for (const { id } of assemblySteps) {
            for (const spread of [1, 0.5, 0]) {
                rig.pose(id, spread);
                rig.root.updateMatrixWorld(true);
                let meshes = 0;
                rig.root.traverseVisible((o) => {
                    if (!(o instanceof THREE.Mesh)) return;
                    meshes++;
                    if (!o.matrixWorld.elements.every(Number.isFinite)) throw Error(id);
                });
                expect(meshes).toBeGreaterThan(0);
                for (const angle of ["auto", "top", "bottom"] as const) {
                    const { orbit } = buildCamera({ id, spread, angle }, 0.68);
                    expect(orbit.distance).toBeGreaterThan(0);
                    if (angle === "bottom") expect(orbit.elevation).toBeLessThan(0);
                }
            }
        }
    });
    it("seats four controller screws on the same axes as the standoff holes", () => {
        const heads = (spread: number) => {
            rig.pose("Fasten", spread);
            rig.root.updateMatrixWorld(true);
            const coords: THREE.Vector3[] = [];
            rig.root.traverseVisible((o) => {
                if (o instanceof THREE.Mesh && !(o.geometry instanceof THREE.RingGeometry)) {
                    const v = o.getWorldPosition(new THREE.Vector3());
                    if (v.y > 0 && Math.abs(v.x) === 15.25 && Math.abs(v.z) === 15.25) coords.push(v);
                }
            });
            return coords;
        };
        const pass = motion("Fasten", 1);
        expect(pass.count).toBe(2);
        expect(heads(1)).toHaveLength(4);
        const before = heads(pass.seek(1)),
            after = heads(0);
        expect(after).toHaveLength(4);
        for (const [i, p] of after.entries()) {
            expect(p.y).toBeCloseTo(19.5);
            expect(before[i].y).toBeGreaterThan(p.y);
            expect(before[i].x).toBe(p.x);
            expect(before[i].z).toBe(p.z);
        }
    });
});
