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

import type { BuildId } from "./assembly";

export type Circuit = "Power" | "Signal" | "Motor";
// A phase frames all matching parts in one shot. Cable pairs share a side of the body.
function phase(label: string, ms: number, items = [0]) {
    return { label, ms, items };
}
function pairs(label: string, ms: number) {
    return [phase(label, ms, [0, 1]), phase(label, ms, [2, 3])];
}

const corners = [0, 1, 2, 3];
const sequences: Partial<Record<BuildId, ReturnType<typeof phase>[]>> = {
    Route: [phase("Thin", 2550), phase("Thick", 2850)],
    EscBolts: [phase("PlaceEsc", 1750), phase("Screw", 2300, [0, 1])],
    Seat: [phase("ThreadMotor", 2750), phase("LowerMotor", 2000)],
    Rings: [phase("Ring", 2350, corners)],
    MotorBolts: [phase("Screw", 2600, corners)],
    Couple: [phase("PlugMotor", 2250)],
    Main: [phase("MainLead", 3950)],
    Pairs: pairs("Small", 2350),
    Posts: [phase("LowerBoard", 1750), phase("Post", 2300, corners), phase("TightenPost", 1450, corners)],
    Fasten: [phase("StartScrew", 2300, corners), phase("Tighten", 1550, corners)],
    Pins: [phase("Supply", 3450)],
    Join: [phase("Arm", 4100), phase("OtherArms", 3350, [1, 2, 3])],
    Plugs: pairs("Connect", 2250),
    Signal: pairs("Control", 4250),
    Close: [phase("Lid", 2600), phase("Lock", 1900, corners)],
};

const fallback = [phase("", 2750)];
export function motion(id: BuildId, spread: number) {
    const sequence = sequences[id] ?? fallback;
    const duration = sequence.reduce((ms, a) => ms + a.ms, 0);
    const time = (1 - spread) * duration;
    let index = 0,
        start = 0;
    while (index < sequence.length - 1 && time + 1e-6 >= start + sequence[index].ms) {
        start += sequence[index++].ms;
    }
    const action = sequence[index];
    // Allow time to reframe between groups. Keep the end of each action still for inspection.
    const lead = index === 0 ? 100 : Math.min(550, action.ms * 0.2);
    const t = Math.max(0, Math.min(1, (time - start - lead) / (action.ms - lead - 200)));
    const progress = t * t * (3 - 2 * t);
    const at = (n: number) => (n < index ? 1 : n === index ? progress : 0);
    return {
        ...action,
        index,
        duration,
        progress,
        count: sequence.length,
        at,
        // For phases that divide a set of parts between separate camera shots.
        part: (i: number) => at(sequence.findIndex((a) => a.items.includes(i))),
        seek: (n: number) => 1 - sequence.slice(0, Math.max(0, n)).reduce((ms, a) => ms + a.ms, 0) / duration,
    };
}
export type Motion = ReturnType<typeof motion>;
