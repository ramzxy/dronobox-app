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

import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import {
    ALIGN_TURNS,
    alignmentName,
    alignmentTurn,
    boardFromCraft,
    craftFromBoard,
    previewTilt,
    tipDirection,
    type Tilt,
} from "../../src/dronobox/alignment";
import { DRONOBOX_KIT } from "../../src/dronobox/kit";
import { useVirtualDroneStore } from "../../src/stores/dronoboxVirtual";

const SETTINGS = ["DEFAULT", "CW0", "CW90", "CW180", "CW270", "CW0FLIP", "CW90FLIP", "CW180FLIP", "CW270FLIP"];
const TILTS: Tilt[] = [
    { roll: 0, pitch: 0 },
    { roll: 20, pitch: 0 },
    { roll: 0, pitch: -35 },
    { roll: 30, pitch: 25 },
    { roll: -60, pitch: 40 },
    { roll: 150, pitch: -10 },
];

function expectTilt(actual: Tilt, expected: Tilt): void {
    expect(actual.roll).toBeCloseTo(expected.roll, 6);
    expect(actual.pitch).toBeCloseTo(expected.pitch, 6);
}

describe("board direction", () => {
    // The kit's board points its arrow at the drone's left. Seen from the board, the drone's nose is
    // on its right and the drone's right side is behind it.
    it("sees the kit's nose going down as its own right side going down", () => {
        expectTilt(boardFromCraft({ roll: 0, pitch: 20 }, "CW270"), { roll: 20, pitch: 0 });
    });

    it("sees the kit's right side going down as its own nose coming up", () => {
        expectTilt(boardFromCraft({ roll: 20, pitch: 0 }, "CW270"), { roll: 0, pitch: -20 });
    });

    it("gives each setting its own wrong answer for a nose-down tip, and only CW 270 tips forward", () => {
        // What a fresh kit reports for a nose-down tip, with nothing set yet.
        const reported = boardFromCraft({ roll: 0, pitch: 20 }, DRONOBOX_KIT.gyroAlignCli);
        const tips = ALIGN_TURNS.map((turn) => tipDirection(previewTilt(reported, "DEFAULT", alignmentName(turn))));
        expect(tips).toEqual(["right", "back", "left", "forward"]);
    });

    it("previews what the board would report once the setting is saved, from any setting it has now", () => {
        for (const current of SETTINGS) {
            for (const craft of TILTS) {
                const board = boardFromCraft(craft, "CW270");
                const reportedNow = craftFromBoard(board, current);
                for (const candidate of SETTINGS) {
                    expectTilt(previewTilt(reportedNow, current, candidate), craftFromBoard(board, candidate));
                }
            }
        }
    });

    it("changes nothing when the setting tried is the one already on the board", () => {
        for (const setting of SETTINGS) {
            for (const tilt of TILTS) {
                expectTilt(previewTilt(tilt, setting, setting), tilt);
            }
        }
    });

    it("keeps a big single-axis tip exact, not only small ones", () => {
        expectTilt(previewTilt({ roll: 60, pitch: 0 }, "DEFAULT", "CW270"), { roll: 0, pitch: 60 });
        expectTilt(previewTilt({ roll: 0, pitch: 70 }, "DEFAULT", "CW90"), { roll: 70, pitch: 0 });
        expectTilt(previewTilt({ roll: 50, pitch: 0 }, "DEFAULT", "CW180"), { roll: -50, pitch: 0 });
    });

    it("turns a flipped board upside down rather than ignoring the flip", () => {
        // A board mounted upside down reads level as 180 degrees of roll.
        expect(Math.abs(boardFromCraft({ roll: 0, pitch: 0 }, "CW0FLIP").roll)).toBeCloseTo(180, 6);
        expectTilt(boardFromCraft({ roll: 20, pitch: 0 }, "CW0FLIP"), { roll: 160, pitch: 0 });
    });

    it("treats an unreadable setting as the default", () => {
        expectTilt(previewTilt({ roll: 20, pitch: 0 }, null, "CW270"), { roll: 0, pitch: 20 });
        expectTilt(previewTilt({ roll: 20, pitch: 0 }, "CUSTOM", "CW270"), { roll: 0, pitch: 20 });
    });

    it("names the four quarter turns and nothing else", () => {
        expect(alignmentTurn("DEFAULT")).toBe(0);
        expect(alignmentTurn("CW270")).toBe(270);
        expect(alignmentTurn("CW90FLIP")).toBeNull();
        expect(alignmentTurn("CUSTOM")).toBeNull();
        expect(alignmentTurn(null)).toBeNull();
        expect(alignmentName(270)).toBe(DRONOBOX_KIT.gyroAlignCli);
    });
});

describe("tipDirection", () => {
    it("waits until the drone is clearly tipped", () => {
        expect(tipDirection({ roll: 8, pitch: -9 })).toBeNull();
    });

    it("names the axis that leans furthest, nose down as forward", () => {
        expect(tipDirection({ roll: 3, pitch: 20 })).toBe("forward");
        expect(tipDirection({ roll: 3, pitch: -20 })).toBe("back");
        expect(tipDirection({ roll: 25, pitch: 20 })).toBe("right");
        expect(tipDirection({ roll: -25, pitch: 20 })).toBe("left");
    });
});

describe("virtual drone and the lesson's preview", () => {
    beforeEach(() => {
        sessionStorage.clear();
        setActivePinia(createPinia());
    });

    it("reports the preview's answer once CW 270 is saved", () => {
        const drone = useVirtualDroneStore();
        drone.reset();
        drone.calibrateAcc();
        drone.tiltTo(4, 25);

        const before = drone.reported(false);
        expect(tipDirection(before)).toBe("right");
        const preview = previewTilt(before, "DEFAULT", DRONOBOX_KIT.gyroAlignCli);

        drone.setAlignment("CW270");
        const after = drone.reported(false);
        expect(after.roll).toBeCloseTo(preview.roll, 0);
        expect(after.pitch).toBeCloseTo(preview.pitch, 0);
        expect(after.roll).toBeCloseTo(4, 0);
        expect(after.pitch).toBeCloseTo(25, 0);
    });
});
