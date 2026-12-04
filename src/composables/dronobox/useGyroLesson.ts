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

import { computed, onBeforeUnmount, reactive, ref, shallowRef } from "vue";

/**
 * The gyroscope lesson: how fast the drone is turning about each axis, a few seconds of that as a
 * trace, and the "Match the tilt" game. Turn rates come from the attitude the flight controller
 * reports (or the virtual drone), sampled on the tab's clock.
 *
 * The point the lesson makes: a gyroscope feels turning, not tilt. Hold the drone still at an
 * angle and every rate drops back to zero.
 */

export const GYRO_AXES = ["roll", "pitch", "yaw"] as const;
export type GyroAxis = (typeof GYRO_AXES)[number];

export interface Attitude {
    roll: number;
    pitch: number;
    heading: number;
}

/** A pose for the tilt game, in Betaflight's convention (roll + right side down, pitch + nose down). */
export interface TiltPose {
    roll: number;
    pitch: number;
    /** How close counts as a match, in degrees on each axis. */
    tolerance: number;
}

export type TiltHint = "hold" | "rightDown" | "leftDown" | "noseDown" | "noseUp";

/** Turning this fast about an axis, in degrees per second, ticks it off. A calm, deliberate turn. */
export const AXIS_RATE_TARGET = 40;
/** Samples kept for the trace: six seconds at the tab's 20 Hz clock. */
const HISTORY = 120;
const HOLD_MS = 800;
const COUNTDOWN_FROM = 3;
const BEST_KEY = "dronoboxTiltBest";

function readBest(): number | null {
    try {
        const raw = sessionStorage.getItem(BEST_KEY);
        return raw ? Number(raw) : null;
    } catch {
        return null;
    }
}

function writeBest(seconds: number): void {
    try {
        sessionStorage.setItem(BEST_KEY, String(seconds));
    } catch {
        // Blocked storage: the best time lasts until the page reloads.
    }
}

/** Six rounds that get a little harder: bigger tilts, both axes at once, a tighter match. */
function makeRounds(): TiltPose[] {
    const side = () => (Math.random() < 0.5 ? -1 : 1);
    return [
        { roll: 20 * side(), pitch: 0, tolerance: 6 },
        { roll: 0, pitch: 18 * side(), tolerance: 6 },
        { roll: 28 * side(), pitch: 0, tolerance: 5 },
        { roll: 0, pitch: 26 * side(), tolerance: 5 },
        { roll: 16 * side(), pitch: 16 * side(), tolerance: 5 },
        { roll: 24 * side(), pitch: 18 * side(), tolerance: 4 },
    ];
}

export function useGyroLesson() {
    // --- turn rates ------------------------------------------------------------------------------

    /** Signed turn rate about each axis, degrees per second, lightly smoothed. */
    const rates = reactive<Record<GyroAxis, number>>({ roll: 0, pitch: 0, yaw: 0 });
    /** The fastest turn seen about each axis so far. */
    const peaks = reactive<Record<GyroAxis, number>>({ roll: 0, pitch: 0, yaw: 0 });
    /** Recent rates for the trace, oldest first. Replaced as a whole so the trace redraws once per sample. */
    const history = shallowRef<Record<GyroAxis, number[]>>({ roll: [], pitch: [], yaw: [] });
    let last: (Attitude & { at: number }) | null = null;

    const axisDone = (axis: GyroAxis) => peaks[axis] >= AXIS_RATE_TARGET;
    const doneCount = computed(() => GYRO_AXES.filter(axisDone).length);
    const allAxesDone = computed(() => doneCount.value === GYRO_AXES.length);

    function sampleRates(value: Attitude, now: number): void {
        if (last) {
            const dt = Math.max(0.02, (now - last.at) / 1000);
            const raw: Record<GyroAxis, number> = {
                roll: (value.roll - last.roll) / dt,
                pitch: (value.pitch - last.pitch) / dt,
                // Heading wraps at 360, so take the short way round.
                yaw: (((value.heading - last.heading + 540) % 360) - 180) / dt,
            };
            const next = { ...history.value };
            for (const axis of GYRO_AXES) {
                rates[axis] += (raw[axis] - rates[axis]) * 0.5;
                if (Math.abs(rates[axis]) < 0.5) rates[axis] = 0;
                peaks[axis] = Math.max(peaks[axis], Math.abs(rates[axis]));
                next[axis] = [...next[axis].slice(-(HISTORY - 1)), rates[axis]];
            }
            history.value = next;
        }
        last = { ...value, at: now };
    }

    function resetRates(): void {
        Object.assign(rates, { roll: 0, pitch: 0, yaw: 0 });
        Object.assign(peaks, { roll: 0, pitch: 0, yaw: 0 });
        history.value = { roll: [], pitch: [], yaw: [] };
        last = null;
    }

    // --- Match the tilt ------------------------------------------------------------------------

    const game = reactive({
        state: "idle" as "idle" | "countdown" | "playing" | "done",
        countdown: COUNTDOWN_FROM,
        rounds: [] as TiltPose[],
        index: 0,
        matched: false,
        /** 0..1, how long the current pose has been held. */
        hold: 0,
        /** Seconds since the first round started. */
        elapsed: 0,
        /** Seconds each finished round took. */
        splits: [] as number[],
        total: 0,
        best: readBest(),
        newBest: false,
    });
    const tilt = ref<{ roll: number; pitch: number }>({ roll: 0, pitch: 0 });
    let roundStarted = 0;
    let gameStarted = 0;
    let matchedSince: number | null = null;
    let countdownTimer = 0;

    const target = computed<TiltPose | null>(() =>
        game.state === "playing" || game.state === "countdown" ? (game.rounds[game.index] ?? null) : null,
    );

    /** What to do next, from whichever axis is furthest off. */
    const hint = computed<TiltHint>(() => {
        const pose = target.value;
        if (!pose) return "hold";
        const offRoll = pose.roll - tilt.value.roll;
        const offPitch = pose.pitch - tilt.value.pitch;
        if (Math.abs(offRoll) < pose.tolerance && Math.abs(offPitch) < pose.tolerance) return "hold";
        if (Math.abs(offRoll) >= Math.abs(offPitch)) return offRoll > 0 ? "rightDown" : "leftDown";
        return offPitch > 0 ? "noseDown" : "noseUp";
    });

    function startGame(): void {
        clearInterval(countdownTimer);
        Object.assign(game, {
            state: "countdown",
            countdown: COUNTDOWN_FROM,
            rounds: makeRounds(),
            index: 0,
            matched: false,
            hold: 0,
            elapsed: 0,
            splits: [],
            total: 0,
            newBest: false,
        });
        matchedSince = null;
        countdownTimer = window.setInterval(() => {
            game.countdown -= 1;
            if (game.countdown <= 0) {
                clearInterval(countdownTimer);
                game.state = "playing";
                gameStarted = roundStarted = performance.now();
            }
        }, 700);
    }

    function stopGame(): void {
        clearInterval(countdownTimer);
        Object.assign(game, { state: "idle", matched: false, hold: 0 });
    }

    function updateGame(value: Attitude, now: number): void {
        tilt.value = { roll: value.roll, pitch: value.pitch };
        if (game.state !== "playing") return;
        game.elapsed = (now - gameStarted) / 1000;
        const pose = game.rounds[game.index];
        game.matched =
            Math.abs(value.roll - pose.roll) < pose.tolerance && Math.abs(value.pitch - pose.pitch) < pose.tolerance;
        if (!game.matched) {
            matchedSince = null;
            game.hold = 0;
            return;
        }
        matchedSince ??= now;
        game.hold = Math.min(1, (now - matchedSince) / HOLD_MS);
        if (game.hold < 1) return;

        game.splits = [...game.splits, (now - roundStarted) / 1000];
        matchedSince = null;
        game.hold = 0;
        game.matched = false;
        if (game.index + 1 < game.rounds.length) {
            game.index += 1;
            roundStarted = now;
            return;
        }
        game.state = "done";
        game.total = (now - gameStarted) / 1000;
        if (game.best === null || game.total < game.best) {
            game.newBest = game.best !== null;
            game.best = game.total;
            writeBest(game.total);
        }
    }

    function sample(value: Attitude, now: number): void {
        sampleRates(value, now);
        updateGame(value, now);
    }

    onBeforeUnmount(() => clearInterval(countdownTimer));

    return {
        rates,
        peaks,
        history,
        axisDone,
        doneCount,
        allAxesDone,
        resetRates,
        sample,
        game,
        tilt,
        target,
        hint,
        startGame,
        stopGame,
    };
}

export type GyroLesson = ReturnType<typeof useGyroLesson>;
