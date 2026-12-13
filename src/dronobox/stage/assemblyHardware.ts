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
import { surface, KIT_COLOURS } from "./kitParts";

// The seat is at y=0. The socket is cut through the cap down to the shaft.
export function socketScrew(length: number): T.BufferGeometry {
    const cap = new T.Shape();
    cap.absarc(0, 0, 2.52, 0, Math.PI * 2, false);
    const socket = new T.Path();
    for (let i = 0; i < 6; i++) {
        const angle = (-i * Math.PI) / 3;
        const x = 1.38 * Math.cos(angle),
            y = 1.38 * Math.sin(angle);
        if (i === 0) socket.moveTo(x, y);
        else socket.lineTo(x, y);
    }
    socket.closePath();
    cap.holes.push(socket);
    const head = new T.ExtrudeGeometry(cap, {
        depth: 2.55,
        bevelSegments: 2,
        bevelSize: 0.14,
        bevelThickness: 0.15,
        curveSegments: 12,
    });
    head.rotateX(-Math.PI / 2).translate(0, 0.15, 0);
    const shaft = new T.CylinderGeometry(1.43, 1.31, length + 1, 24).translate(0, (1 - length) / 2, 0);
    const points: T.Vector3[] = [];
    const turns = Math.min(13, Math.round(length / 0.55));
    for (let i = 0; i <= turns * 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        points.push(new T.Vector3(1.39 * Math.cos(a), -length + 0.25 + (i / 14) * 0.52, 1.39 * Math.sin(a)));
    }
    const ridge = new T.TubeGeometry(new T.CatmullRomCurve3(points), turns * 14, 0.14, 4);
    return mergeGeometries([head, shaft.toNonIndexed(), ridge.toNonIndexed()]);
}

export function flatWasher(): T.BufferGeometry {
    return new T.LatheGeometry(
        [
            [1.65, 0],
            [3.32, 0],
            [3.48, 0.12],
            [3.48, 0.54],
            [3.32, 0.68],
            [1.65, 0.68],
            [1.65, 0],
        ].map(([x, y]) => new T.Vector2(x, y)),
        36,
    );
}

// The CAD export contains the solder pads, chip packages and ports in a single mesh.
// Colour their heights once, keeping the shared source mesh intact for other views.
export function circuitBoard(source: T.BufferGeometry, top: number) {
    const geometry = source.clone();
    const position = geometry.getAttribute("position");
    const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
    const mask = new T.Color(top > 10 ? 0x18283c : 0x123c61),
        gold = new T.Color(0xe8b268),
        chip = new T.Color(0x191b21),
        metal = new T.Color(0xa6b1bf);
    for (let i = 0; i < position.count; i++) {
        const h = position.getY(i) - top;
        const c = h < 0.022 ? mask : h < 0.1 ? gold : h < 0.45 || h > 1.3 ? metal : chip;
        colors.setXYZ(i, c.r, c.g, c.b);
    }
    geometry.setAttribute("color", colors);
    return new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.32, roughness: 0.42 }));
}

export type Point = [number, number, number];
const rings = 48;
const facets = 8;

// Sweep the same indexed tube along a changing centreline, keeping the cross-section
// perpendicular to the local tangent. No geometry uploads when only the camera moves.
export class Wire extends T.Mesh<T.TubeGeometry, T.MeshStandardMaterial> {
    private path = new T.CatmullRomCurve3();
    constructor(
        private radius: number,
        color: number,
    ) {
        super(
            new T.TubeGeometry(new T.LineCurve3(new T.Vector3(), new T.Vector3(1, 0, 0)), rings, radius, facets),
            surface(color, 0.42),
        );
        this.frustumCulled = false;
    }

    bend(points: Point[]) {
        this.path.points = points.map((p) => new T.Vector3(...p));
        const { position, normal } = this.geometry.attributes;
        const center = new T.Vector3(),
            tangent = new T.Vector3(),
            n = new T.Vector3(0, 1, 0),
            b = new T.Vector3();
        for (let i = 0; i <= rings; i++) {
            this.path.getPoint(i / rings, center);
            this.path.getTangent(i / rings, tangent);
            b.crossVectors(tangent, n).normalize();
            n.crossVectors(b, tangent).normalize();
            for (let j = 0; j <= facets; j++) {
                const k = i * (facets + 1) + j;
                const angle = (j * Math.PI * 2) / facets;
                const cos = -Math.cos(angle),
                    sin = Math.sin(angle);
                const x = n.x * cos + b.x * sin,
                    y = n.y * cos + b.y * sin,
                    z = n.z * cos + b.z * sin;
                normal.setXYZ(k, x, y, z);
                position.setXYZ(k, center.x + this.radius * x, center.y + this.radius * y, center.z + this.radius * z);
            }
        }
        position.needsUpdate = normal.needsUpdate = true;
    }
}

export function powerPlug(scale = 1): T.Group {
    const group = new T.Group();
    const yellow = surface(KIT_COLOURS.xt60, 0.43);
    group.add(new T.Mesh(new T.BoxGeometry(9, 5.6, 9), yellow));
    const collar = new T.Mesh(new T.BoxGeometry(10, 6.6, 1.6), yellow);
    collar.position.z = -3;
    group.add(collar);
    for (const x of [-2, 2]) {
        const pin = new T.Mesh(new T.CylinderGeometry(1.3, 1.3, 2, 16, 1, true), surface(0xb67827, 0.24, 0.7));
        pin.material.side = T.DoubleSide;
        pin.rotation.x = Math.PI / 2;
        pin.position.set(x, 0, 4.6);
        group.add(pin);
    }
    group.scale.setScalar(scale);
    return group;
}
