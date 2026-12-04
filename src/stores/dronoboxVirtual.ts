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

import { defineStore } from "pinia";
import { reactive, ref, watch } from "vue";
import { bit_clear, bit_set } from "@/js/bit";
import { DRONOBOX_KIT } from "@/dronobox/kit";
import { boardFromCraft, craftFromBoard } from "@/dronobox/alignment";
import { useFlightControllerStore } from "./fc";

/**
 * A pretend DronoBox for people without a kit at hand. Betaflight's virtual flight controller only
 * fills in a static configuration, so this store plays the parts the lessons need from a real
 * board: an attitude that follows how the drone is held, a flight controller mounted turned in the
 * body (so the direction lesson goes wrong first, as on a fresh kit) and an accelerometer that is
 * a little off until it is calibrated.
 *
 * Angles use Betaflight's attitude convention, the same one the 3D stage reads: roll is positive
 * with the right side down, pitch with the nose down, and yaw turns clockwise seen from above.
 */

export type VirtualAlignment = "DEFAULT" | "CW270";

interface Tilt {
    roll: number;
    pitch: number;
}

interface SavedState {
    alignment: VirtualAlignment;
    zero: Tilt;
    calibrated: boolean;
}

/** Furthest the control tilts the drone, in degrees. */
export const VIRTUAL_MAX_TILT = 45;
/** Let go this close to flat and the drone settles on the table. Matches the level lesson's "flat". */
export const VIRTUAL_SETTLE_DEG = 8;

const STATE_KEY = "dronoboxVirtualDrone";
// What an uncalibrated accelerometer reads on a flat table, in the board's frame: enough to see
// the bubble sit off-centre before the level lesson, small enough to still count as flat.
const SENSOR_ERROR: Tilt = { roll: 2.6, pitch: -1.9 };
// Held in a hand the drone is never perfectly still. Kept well under the 5° the tilt game allows.
const HAND_SHAKE_DEG = 0.25;
const NOISE_DEG = 0.08;
const ACC_PROBLEM_BIT = 0;
const MSP_ALIGN_INDEX: Record<VirtualAlignment, number> = { DEFAULT: 0, CW270: DRONOBOX_KIT.gyroAlignMsp };

function readState(): SavedState | null {
    try {
        const raw = sessionStorage.getItem(STATE_KEY);
        return raw ? (JSON.parse(raw) as SavedState) : null;
    } catch {
        return null;
    }
}

export const useVirtualDroneStore = defineStore("dronoboxVirtual", () => {
    const fcStore = useFlightControllerStore();
    const saved = readState();

    /** How the participant holds the drone. */
    const pose = reactive({ roll: 0, pitch: 0, yaw: 0 });
    /** Lying on the table: perfectly still. Otherwise it is in someone's hand. */
    const onTable = ref(true);
    const dragging = ref(false);

    const alignment = ref<VirtualAlignment>(saved?.alignment === "CW270" ? "CW270" : "DEFAULT");
    const zero = reactive<Tilt>({ roll: saved?.zero?.roll ?? 0, pitch: saved?.zero?.pitch ?? 0 });
    const calibrated = ref(saved?.calibrated === true);

    let settleFrame = 0;

    /**
     * The tilt the board's accelerometer measures in its own frame. The flight controller sits
     * turned 270° clockwise in the body, so a nose-down tilt reaches it as a roll.
     */
    function boardTilt(withNoise: boolean): Tilt {
        const t = performance.now() / 1000;
        const shake = onTable.value || dragging.value || !withNoise ? 0 : HAND_SHAKE_DEG;
        const noise = () => (withNoise ? (Math.random() - 0.5) * NOISE_DEG : 0);
        const roll = pose.roll + shake * (Math.sin(t * 1.3) + 0.5 * Math.sin(t * 3.1 + 1)) + noise();
        const pitch = pose.pitch + shake * (Math.sin(t * 1.1 + 2) + 0.5 * Math.sin(t * 2.7)) + noise();
        // The reading that the kit's setting turns back into the drone's own tilt.
        const board = boardFromCraft({ roll, pitch }, DRONOBOX_KIT.gyroAlignCli);
        return { roll: board.roll + SENSOR_ERROR.roll, pitch: board.pitch + SENSOR_ERROR.pitch };
    }

    /** What the flight controller reports: the board's reading minus its zero, turned by the alignment setting. */
    function reported(withNoise = true): { roll: number; pitch: number; heading: number } {
        const board = boardTilt(withNoise);
        const level = { roll: board.roll - zero.roll, pitch: board.pitch - zero.pitch };
        const craft = craftFromBoard(level, alignment.value);
        return {
            roll: Math.round(craft.roll * 10) / 10,
            pitch: Math.round(craft.pitch * 10) / 10,
            heading: Math.round((((pose.yaw % 360) + 360) % 360) * 10) / 10,
        };
    }

    /** Called on the attitude poll's clock instead of asking a board for MSP_ATTITUDE. */
    function tick(): void {
        const now = reported();
        fcStore.sensorData.kinematics = [now.roll, now.pitch, now.heading];
    }

    /** Betaflight's virtual config resets on every connect; put this drone's own state back. */
    function attach(): void {
        const problems = fcStore.config.configurationProblems ?? 0;
        fcStore.config.configurationProblems = calibrated.value
            ? bit_clear(problems, ACC_PROBLEM_BIT)
            : bit_set(problems, ACC_PROBLEM_BIT);
        fcStore.sensorAlignment.gyro_1_align = MSP_ALIGN_INDEX[alignment.value];
        tick();
    }

    /** Whatever the board reads right now becomes level, as on a real board. */
    function calibrateAcc(): void {
        const board = boardTilt(false);
        zero.roll = board.roll;
        zero.pitch = board.pitch;
        calibrated.value = true;
        fcStore.config.configurationProblems = bit_clear(fcStore.config.configurationProblems ?? 0, ACC_PROBLEM_BIT);
    }

    function setAlignment(value: VirtualAlignment): void {
        alignment.value = value;
        fcStore.sensorAlignment.gyro_1_align = MSP_ALIGN_INDEX[value];
    }

    // --- handling the drone -------------------------------------------------------------------

    function grab(): void {
        cancelAnimationFrame(settleFrame);
        dragging.value = true;
        onTable.value = false;
    }

    /** Tilt to an angle; the combined tilt is capped so a corner drag cannot flip it. */
    function tiltTo(roll: number, pitch: number): void {
        const size = Math.hypot(roll, pitch);
        const scale = size > VIRTUAL_MAX_TILT ? VIRTUAL_MAX_TILT / size : 1;
        pose.roll = roll * scale;
        pose.pitch = pitch * scale;
    }

    function tiltBy(roll: number, pitch: number): void {
        cancelAnimationFrame(settleFrame);
        onTable.value = false;
        tiltTo(pose.roll + roll, pose.pitch + pitch);
        if (Math.hypot(pose.roll, pose.pitch) < 0.5) {
            pose.roll = 0;
            pose.pitch = 0;
            onTable.value = true;
        }
    }

    function turnBy(degrees: number): void {
        pose.yaw += degrees;
    }

    /** Let go: close to flat it settles on the table, otherwise it stays held at that angle. */
    function release(): void {
        dragging.value = false;
        if (Math.hypot(pose.roll, pose.pitch) < VIRTUAL_SETTLE_DEG) {
            putDown();
        }
    }

    /** Lay it flat on the table, with a short ease so the 3D drone and the gyro see it move. */
    function putDown(): void {
        cancelAnimationFrame(settleFrame);
        dragging.value = false;
        const from = { roll: pose.roll, pitch: pose.pitch };
        if (Math.hypot(from.roll, from.pitch) < 0.01) {
            onTable.value = true;
            return;
        }
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const duration = reduced ? 0 : 420;
        const started = performance.now();
        const step = (now: number): void => {
            const t = duration ? Math.min(1, (now - started) / duration) : 1;
            const eased = 1 - (1 - t) ** 3;
            pose.roll = from.roll * (1 - eased);
            pose.pitch = from.pitch * (1 - eased);
            if (t < 1) {
                settleFrame = requestAnimationFrame(step);
            } else {
                onTable.value = true;
            }
        };
        settleFrame = requestAnimationFrame(step);
    }

    /** A fresh kit again: board direction not set, accelerometer not calibrated. */
    function reset(): void {
        cancelAnimationFrame(settleFrame);
        Object.assign(pose, { roll: 0, pitch: 0, yaw: 0 });
        onTable.value = true;
        dragging.value = false;
        alignment.value = "DEFAULT";
        Object.assign(zero, { roll: 0, pitch: 0 });
        calibrated.value = false;
    }

    // sessionStorage, like the lesson progress: the "reboot" after saving the board direction has
    // to keep it, the next group on the same laptop starts with a fresh kit.
    watch(
        [alignment, zero, calibrated],
        () => {
            try {
                sessionStorage.setItem(
                    STATE_KEY,
                    JSON.stringify({ alignment: alignment.value, zero: { ...zero }, calibrated: calibrated.value }),
                );
            } catch {
                // Blocked storage: the virtual drone then forgets its settings on reload.
            }
        },
        { deep: true },
    );

    return {
        pose,
        onTable,
        dragging,
        alignment,
        calibrated,
        reported,
        tick,
        attach,
        calibrateAcc,
        setAlignment,
        grab,
        tiltTo,
        tiltBy,
        turnBy,
        release,
        putDown,
        reset,
    };
});
