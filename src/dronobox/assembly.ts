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

export const chapters = ["Arm", "Power", "Controller", "Frame", "Cover"] as const;
export const assemblySteps = [
    {
        chapter: "Arm",
        id: "Sort",
        figures: [1],
        parts: [
            ["Kit", 1],
            ["ESC", 1],
            ["Motor", 1],
            ["Short", 6],
            ["Washer", 4],
        ],
    },
    { chapter: "Arm", id: "Route", figures: [2, 3], parts: [] },
    { chapter: "Arm", id: "EscBolts", figures: [4], parts: [["Short", 2]] },
    { chapter: "Arm", id: "Seat", figures: [5, 6], parts: [] },
    { chapter: "Arm", id: "Rings", figures: [7], parts: [["Washer", 4]] },
    { chapter: "Arm", id: "MotorBolts", figures: [8], parts: [["Short", 4]] },
    { chapter: "Arm", id: "Couple", figures: [9], parts: [] },
    { chapter: "Arm", id: "Four", figures: [10], parts: [] },
    {
        chapter: "Power",
        id: "Board",
        figures: [11],
        parts: [
            ["Body", 1],
            ["PDB", 1],
            ["Standoff", 4],
        ],
    },
    { chapter: "Power", id: "Main", figures: [12], parts: [] },
    { chapter: "Power", id: "Pairs", figures: [13, 14], parts: [] },
    { chapter: "Power", id: "Posts", figures: [15, 16], parts: [["Standoff", 4]] },
    {
        chapter: "Controller",
        id: "Align",
        figures: [17, 18],
        parts: [
            ["Base", 1],
            ["FC", 1],
            ["Short", 4],
        ],
    },
    { chapter: "Controller", id: "Fasten", figures: [19], parts: [["Short", 4]] },
    { chapter: "Controller", id: "Pins", figures: [20, 21], parts: [] },
    {
        chapter: "Frame",
        id: "Gather",
        figures: [22],
        parts: [
            ["Base", 1],
            ["Arms", 4],
            ["Long", 4],
            ["Washer", 4],
        ],
    },
    {
        chapter: "Frame",
        id: "Join",
        figures: [23],
        parts: [
            ["Long", 4],
            ["Washer", 4],
        ],
    },
    { chapter: "Frame", id: "Plugs", figures: [24], parts: [] },
    { chapter: "Frame", id: "Signal", figures: [25, 26], parts: [] },
    { chapter: "Cover", id: "Close", figures: [29], parts: [["Lid", 1]] },
    { chapter: "Cover", id: "Done", figures: [29], parts: [] },
] as const;
export type BuildId = (typeof assemblySteps)[number]["id"] | "Overview";
export const figurePages: Record<number, number> = {
    1: 2,
    2: 3,
    3: 3,
    4: 4,
    5: 4,
    6: 5,
    7: 5,
    8: 6,
    9: 6,
    10: 7,
    11: 8,
    12: 9,
    13: 9,
    14: 10,
    15: 10,
    16: 11,
    17: 12,
    18: 13,
    19: 13,
    20: 14,
    21: 14,
    22: 15,
    23: 16,
    24: 16,
    25: 17,
    26: 17,
    29: 18,
};
