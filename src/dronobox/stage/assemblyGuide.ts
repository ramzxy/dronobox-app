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
import type { Point } from "./assemblyHardware";

export interface TrackingShot {
    target: Point;
    orbit: { azimuth: number; elevation: number; distance: number };
}

// A high-contrast circle remains readable against both the blue arm and the white shell.
// The stage turns it towards the camera, so edge-on slots are still visible.
export class AssemblyGuide {
    readonly markers: T.Group[] = [];
    private active = 0;
    shot?: TrackingShot;
    private readonly lit = new Set<T.MeshStandardMaterial>();
    private readonly ghosted = new Set<T.MeshStandardMaterial>();

    constructor() {
        const marker = new T.Group();
        for (const [inner, outer, color, order] of [
            [0.88, 1.12, 0x102338, 10],
            [0.93, 1.07, 0x56ffcf, 11],
        ]) {
            const rim = new T.Mesh(
                new T.RingGeometry(inner, outer, 64),
                new T.MeshBasicMaterial({
                    color,
                    transparent: true,
                    depthTest: false,
                    depthWrite: false,
                    toneMapped: false,
                }),
            );
            rim.renderOrder = order;
            marker.add(rim);
        }
        marker.visible = false;
        this.markers.push(marker, marker.clone(), marker.clone(), marker.clone());
    }

    reset() {
        this.shot = undefined;
        this.active = 0;
        for (const marker of this.markers) marker.visible = false;
        for (const material of this.lit) material.emissive.set(0);
        for (const material of this.ghosted) {
            material.transparent = false;
            material.depthWrite = true;
            material.opacity = 1;
            material.needsUpdate = true;
        }
        this.lit.clear();
        this.ghosted.clear();
    }

    ghost(mesh: T.Object3D) {
        if (!(mesh instanceof T.Mesh) || !(mesh.material instanceof T.MeshStandardMaterial)) return;
        const material = mesh.material;
        material.transparent = true;
        material.opacity = 0.13;
        material.depthWrite = false;
        material.needsUpdate = true;
        this.ghosted.add(material);
    }

    light(obj: T.Object3D, color = 0x17836e) {
        obj.traverseVisible((mesh) => {
            if (mesh instanceof T.Mesh && mesh.material instanceof T.MeshStandardMaterial) {
                mesh.material.emissive.setHex(color);
                this.lit.add(mesh.material);
            }
        });
    }

    follow(
        obj: T.Object3D,
        source: Point,
        destination: Point,
        radius: number,
        azimuth: number,
        elevation: number,
        distance: number,
        weight = 0.45,
    ) {
        const center = new T.Vector3(...source).lerp(new T.Vector3(...destination), 1 - weight);
        // Track the centre of the moving set, keeping a separate ring on each seat.
        if (this.shot) center.lerp(new T.Vector3(...this.shot.target), this.active / (this.active + 1));
        this.shot = { target: center.toArray(), orbit: { azimuth, elevation, distance } };
        const marker = this.markers[this.active++];
        marker.position.set(...destination);
        marker.scale.setScalar(radius);
        marker.visible = true;
        this.light(obj);
    }
}
