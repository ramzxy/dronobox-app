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
import { KIT_COLOURS as C, surface } from "./kitParts";
import { powerPlug, Wire, type Point } from "./assemblyHardware";

// The two mirrored arm pairs use the same local route from the window to the body.
const diagonal = Math.SQRT1_2;
function local(x: number, y: number, z: number): Point {
    return [(x + z) * diagonal, y, (z - x) * diagonal];
}

const phase = (t: number, a: number, b: number) => T.MathUtils.smoothstep(t, a, b);

export class ArmWiring {
    readonly group = new T.Group();
    readonly motor = new T.Group();
    readonly plug = powerPlug(0.94);
    readonly signalPlug = new T.Mesh(new T.BoxGeometry(1.95, 4.8, 5.5), surface(C.wireBlack));
    readonly power = [new Wire(1.12, C.wireBlack), new Wire(1.12, C.wireRed)];
    readonly signal = [new Wire(0.54, C.wireBlack), new Wire(0.54, C.jst)];
    readonly phases = [new Wire(1, C.wireBlack), new Wire(1, C.wireBlack), new Wire(1, C.wireBlack)];
    readonly ends = new T.Group();
    readonly sockets = new T.Group();

    constructor() {
        this.group.add(...this.signal, ...this.power, this.plug, this.signalPlug);
        this.motor.add(...this.phases, this.ends, this.sockets);
        const gold = surface(0xdca045, 0.26, 0.8);
        for (const z of [-2.85, 0, 2.85]) {
            const pair = new T.Group();
            this.ends.add(pair);
            const sleeve = new T.Mesh(new T.CylinderGeometry(1.39, 1.39, 5, 16), surface(C.jst));
            sleeve.rotation.z = Math.PI / 2;
            sleeve.position.set(3.5, 0, z);
            const pin = new T.Mesh(new T.CylinderGeometry(1.19, 1.19, 7, 16), gold);
            pin.position.set(-2.5, 0, z);
            pin.rotation.z = Math.PI / 2;
            pair.add(sleeve, pin);
            const socket = new T.Mesh(new T.CylinderGeometry(1.39, 1.39, 6, 16), gold);
            socket.position.set(133, 11, z);
            socket.rotation.z = Math.PI / 2;
            const tail = new Wire(1, C.wireBlack);
            tail.bend([
                [117, 12.6, z],
                [123, 12, z],
                [131, 11, z],
            ]);
            this.sockets.add(socket, tail);
        }
    }

    // In the parts layout the harness lies beside the foot, still attached to the ESC.
    layOut() {
        this.plug.position.set(86, 12.6, 29);
        this.signalPlug.position.set(94, 12.6, 36);
        this.plug.rotation.set(0, 0, 0);
        this.signalPlug.rotation.set(0, 0, 0);
        for (const [i, k] of [-1, 1].entries()) {
            this.power[i].bend([
                [94, 13.1, k * 2],
                [90, 12.6, k * 2],
                [86 + 2 * k, 12.6, 6],
                [86 + 2 * k, 12.6, 26],
            ]);
            this.signal[i].bend([
                [94, 13.1, 4.65 + k * 0.68],
                [94, 12.6 + k, 8],
                [94, 12.6 + k, 34],
            ]);
        }
    }

    // The V2 side window spans x=68.8..81.4, y=10.3..17.9 in arm coordinates.
    // Keep the crossing fixed even as the ESC lifts or the plug meets the body.
    route(t: number, drop: number, unplug: number, thread: number, channel = 0) {
        const thin = phase(t, 0, 0.42),
            thick = phase(t, 0.42, 0.88);
        const bend = phase(t, 0.8, 1);
        const front = 7 + 32 * thick;
        // Translate along the mating axis, keeping the contacts centred on their XT30.
        const reach = 67 + 4.5 + 4.5 * 0.94 + 14 * unplug;
        const endX = 76 + ((reach + 9) * diagonal - 76) * bend;
        const endZ = front + ((reach - 9) * diagonal - 39) * bend;
        this.plug.position.set(endX, 14.1 + 4.9 * bend, endZ);
        this.plug.rotation.y = ((-3 * Math.PI) / 4) * bend;
        const through = phase(thin, 0.7, 1);
        const align = phase(thread, 0, 0.2);
        const insert = phase(thread, 0.2, 0.47);
        const rise = phase(thread, 0.47, 0.64);
        const cross = phase(thread, 0.64, 0.86);
        const seat = phase(thread, 0.86, 1);
        const side = channel % 2 === 0 ? -1 : 1;
        const end = channel < 2 ? -1 : 1;
        const headerX = side * (-9.5 + 2.54 * channel);
        const headerZ = end * -14.85;
        if (thread === 0) {
            this.signalPlug.position.set(69.95 - 9.85 * through, 14.1 + 7.9 * through, 7 + 23.4 * thin);
        } else {
            this.signalPlug.position.set(
                ...local(
                    21 - 12 * align + (headerX - 9) * cross,
                    22 + 5 * phase(align, 0, 0.42) * (1 - phase(insert, 0.18, 0.34)) + 13 * rise - 10.4 * seat,
                    64 - 30 * insert - 7 * rise + (headerZ - 27) * cross,
                ),
            );
        }
        this.signalPlug.rotation.set(
            (Math.PI / 2) * rise,
            ((-3 * Math.PI) / 4) * align,
            (Math.PI / 2) * (align + rise * end),
            "YXZ",
        );
        // When turned over the pins, the black lead goes to the outer row.
        for (let i = 0; i < 2; i++) {
            const k = i * 2 - 1;
            const sx = 69.95;
            const sy = 14.1 + k * 1.03;
            const terminal = new T.Vector3(0, k * 1.1, -2.4)
                .applyQuaternion(this.signalPlug.quaternion)
                .add(this.signalPlug.position);
            const length = this.signalPlug.position.z - 2;
            const signalPath: Point[] = [
                [94, 13.1 - drop, 4.65 + k * 0.68],
                [85, 15 - drop * 0.18, 5 + k * 0.8],
                [77, 15.1 + k * 0.86, -2],
                [sx, sy, 1],
            ];
            if (thread || length > 11) signalPath.push([sx, sy, 10]);
            if (thread || length > 19) signalPath.push([sx, sy, 18.5]);
            if (thread > 0) {
                if (align > 0) signalPath.push(local(21, 22 + k + 4 * align, 63 + 4 * align));
                if (insert > 0) signalPath.push(local(9 + k * 1.1, 26, 63));
                if (insert > 0.3) signalPath.push(local(9 + k * 1.1, 22, 56));
                if (insert > 0.65) signalPath.push(local(9 + k * 1.1, 22, 46));
                if (rise > 0) signalPath.push(local(9 + k * 1.1, 22, 37));
                if (cross > 0) signalPath.push(local(9 + k * 1.1, 32, 28));
                if (seat > 0) signalPath.push(local(headerX, 32 + 6 * (1 - seat), headerZ + k * 1.1 * end));
            }
            signalPath.push(terminal.toArray());
            this.signal[i].bend(signalPath);

            const x = 76 + 2 * k;
            const wire: Point[] = [
                [94, 13.1 - drop, k * 2],
                [85, 11 - drop * 0.45, k * 2],
                [x + 2, 11.1, -3 + 2 * k],
                [x, 11.25, 2 * k],
            ];
            if (front > 14) wire.push([x, 14.1, 9]);
            if (front > 24) wire.push([x, 14.1, 18.5]);
            if (front > 32) wire.push([x - 3 * bend, 14.1 + 2 * bend, 26]);
            const port = new T.Vector3(k * 2, 0, -3.3).applyQuaternion(this.plug.quaternion).add(this.plug.position);
            if (bend > 0) {
                // Both cables enter the back of the housing, with the red cable on
                // the outside of the bend. The collar turns only after clearing the arm.
                const arc = [
                    local(23, 19, reach + 6 + 2 * k),
                    local(14 - 2 * k, 19, reach + 10 + 2 * k),
                    local(9 - 2 * k, 19, reach + 7),
                ];
                for (const [j, p] of arc.entries()) {
                    wire.push([
                        T.MathUtils.lerp(x, p[0], bend),
                        T.MathUtils.lerp(14.1, p[1], bend),
                        T.MathUtils.lerp(28 + 2 * j, p[2], bend),
                    ]);
                }
            }
            wire.push([port.x, port.y, port.z]);
            this.power[i].bend(wire);
        }
    }

    seat(lift: number, drop: number, showMotor: boolean, part: { progress: number; separation: number }) {
        this.sockets.position.y = -drop;
        this.ends.visible = showMotor;
        for (const wire of this.phases) wire.visible = showMotor;
        if (!showMotor) return;
        // The connectors enter the sloped channel end first. They only turn toward
        // the ESC once the trailing insulation has cleared the bottom of the arm.
        for (const [i, pair] of this.ends.children.entries()) {
            const feed = phase(part.progress, 0, 0.46);
            const swing = phase(part.progress, 0.46, 0.69);
            const slide = phase(part.progress, 0.69, 1);
            const y = 44 - 33 * feed;
            pair.rotation.z = Math.atan2(1, 0.66) * (1 - swing);
            pair.position.set(180 + (y - 23) * 0.66 + (139.5 + part.separation - 172.08) * slide, y, 0);
            const z = (i - 1) * 2.85;
            const tail = new T.Vector3(5, 0, z).applyQuaternion(pair.quaternion).add(pair.position);
            const path: Point[] = [[186, 32 + lift, z]];
            if (tail.y < 35) path.push([184.3, 33, z]);
            if (tail.y < 26) path.push([181, 25, z]);
            if (tail.y < 19) path.push([177, 18, z]);
            if (tail.x < 165) path.push([167, 11.5, z]);
            path.push(tail.toArray());
            this.phases[i].bend(path);
        }
    }
}
