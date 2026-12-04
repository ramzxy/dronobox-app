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

/**
 * Board direction (gyro_1_sensor_align): how Betaflight turns what the flight controller measures
 * into the drone's frame. The direction lesson uses it to show, before anything is saved, what the
 * drone would report with another setting.
 *
 * Tilts use Betaflight's attitude convention, the one MSP_ATTITUDE reports and the 3D stage reads:
 * roll is positive with the right side down, pitch with the nose down. Betaflight works the angles
 * out from the "up" direction in the board's frame (roll = atan2(up.y, up.z), pitch = asin(-up.x))
 * and turns the sensor axes with alignSensorViaRotation(), so a preview rebuilds that up vector,
 * turns it the same way and reads the angles back. That is exact for any tilt, not only small ones.
 */

/** The four settings the lesson offers, in degrees clockwise from the nose (seen from above). */
export const ALIGN_TURNS = [0, 90, 180, 270] as const;
export type AlignTurn = (typeof ALIGN_TURNS)[number];

export interface Tilt {
    roll: number;
    pitch: number;
}

/** Which way a tilt leans: "forward" is nose down. */
export type TipDirection = "forward" | "back" | "left" | "right";

interface Rotation {
    turn: AlignTurn;
    flip: boolean;
}

type Vector = [number, number, number];

const DEG = Math.PI / 180;
const NONE: Rotation = { turn: 0, flip: false };

/**
 * A setting as the CLI names it ("DEFAULT", "CW270", "CW90FLIP"). DEFAULT is taken as CW0, the
 * arrow on the board pointing at the nose. Null when there is no setting or it is not one of these.
 */
export function parseAlignment(name: string | null): Rotation | null {
    if (name === "DEFAULT") {
        return NONE;
    }
    const match = name ? /^CW(0|90|180|270)(FLIP)?$/.exec(name) : null;
    return match ? { turn: Number(match[1]) as AlignTurn, flip: match[2] !== undefined } : null;
}

/** The CLI name of a quarter-turn setting: 270 is "CW270". */
export function alignmentName(turn: AlignTurn): string {
    return `CW${turn}`;
}

/** The quarter turn a setting stands for, or null for an unknown or flipped one. */
export function alignmentTurn(name: string | null): AlignTurn | null {
    const rotation = parseAlignment(name);
    return rotation && !rotation.flip ? rotation.turn : null;
}

/** Betaflight's alignSensorViaRotation(): a vector in the board's frame into the drone's. */
function rotate(v: Vector, { turn, flip }: Rotation): Vector {
    const [x, y, z]: Vector = flip ? [-v[0], v[1], -v[2]] : v;
    switch (turn) {
        case 90:
            return [y, -x, z];
        case 180:
            return [-x, -y, z];
        case 270:
            return [-y, x, z];
        default:
            return [x, y, z];
    }
}

/** The way back: a vector in the drone's frame into the board's. */
function unrotate(v: Vector, { turn, flip }: Rotation): Vector {
    const [x, y, z] = v;
    let board: Vector;
    switch (turn) {
        case 90:
            board = [-y, x, z];
            break;
        case 180:
            board = [-x, -y, z];
            break;
        case 270:
            board = [y, -x, z];
            break;
        default:
            board = [x, y, z];
    }
    return flip ? [-board[0], board[1], -board[2]] : board;
}

function upFromTilt({ roll, pitch }: Tilt): Vector {
    const r = roll * DEG;
    const p = pitch * DEG;
    return [-Math.sin(p), Math.cos(p) * Math.sin(r), Math.cos(p) * Math.cos(r)];
}

function tiltFromUp([x, y, z]: Vector): Tilt {
    return {
        roll: Math.atan2(y, z) / DEG,
        pitch: Math.asin(Math.max(-1, Math.min(1, -x))) / DEG,
    };
}

/**
 * What Betaflight reports with `alignment` set, given the tilt the board measures in its own frame.
 * An unknown setting counts as DEFAULT.
 */
export function craftFromBoard(board: Tilt, alignment: string | null): Tilt {
    return tiltFromUp(rotate(upFromTilt(board), parseAlignment(alignment) ?? NONE));
}

/** The tilt the board measures in its own frame, given what Betaflight reports with `alignment` set. */
export function boardFromCraft(craft: Tilt, alignment: string | null): Tilt {
    return tiltFromUp(unrotate(upFromTilt(craft), parseAlignment(alignment) ?? NONE));
}

/**
 * What Betaflight would report with `candidate` saved instead of `current`, from what it reports
 * now: the reading is turned back into the board's frame and out again with the other setting.
 */
export function previewTilt(reported: Tilt, current: string | null, candidate: string): Tilt {
    return craftFromBoard(boardFromCraft(reported, current), candidate);
}

/** Which way a tilt leans once it is past `threshold` degrees; null while it is about flat. */
export function tipDirection(tilt: Tilt, threshold = 12): TipDirection | null {
    const roll = Math.abs(tilt.roll);
    const pitch = Math.abs(tilt.pitch);
    if (Math.max(roll, pitch) < threshold) {
        return null;
    }
    if (pitch >= roll) {
        return tilt.pitch > 0 ? "forward" : "back";
    }
    return tilt.roll > 0 ? "right" : "left";
}
