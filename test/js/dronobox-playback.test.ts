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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp, type App } from "vue";
import { useAssembly, resetAssembly } from "../../src/composables/dronobox/useAssembly";

describe("DronoBox step playback", () => {
    let app: App;
    let playback: ReturnType<typeof useAssembly>;
    const media = { matches: false };
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal("matchMedia", () => media);
        vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) =>
            setTimeout(() => fn(performance.now()), 16),
        );
        vi.stubGlobal("cancelAnimationFrame", clearTimeout);
        app = createApp({
            setup() {
                playback = useAssembly();
                return () => null;
            },
        });
        app.mount(document.createElement("div"));
    });
    afterEach(() => {
        app.unmount();
        media.matches = false;
        resetAssembly();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });
    it("waits for the correct shot and plays only once", () => {
        playback.go(1);
        playback.framed("Sort");
        vi.advanceTimersByTime(6000);
        expect(playback.spread.value).toBe(1);
        playback.framed("Route");
        vi.advanceTimersByTime(2500);
        expect(playback.spread.value).toBeGreaterThan(0);
        expect(playback.spread.value).toBeLessThan(1);
        playback.framed("Route");
        vi.advanceTimersByTime(5000);
        expect(playback.spread.value).toBe(0);
        expect(playback.playing.value).toBe(false);
    });
    it("respects pause while framing, cancels playback when leaving and allows manual replay", () => {
        playback.go(2);
        playback.play();
        playback.framed("EscBolts");
        vi.advanceTimersByTime(3500);
        expect(playback.spread.value).toBe(1);
        playback.play();
        vi.advanceTimersByTime(8200);
        expect(playback.spread.value).toBe(0);
        playback.play();
        vi.advanceTimersByTime(400);
        expect(playback.spread.value).toBeGreaterThan(0);
        playback.go(-1);
        vi.advanceTimersByTime(3000);
        expect(playback.spread.value).toBe(0.78);
    });
    it("stays paused between groups and resumes from the chosen action", () => {
        playback.go(11);
        playback.framed("Posts");
        vi.advanceTimersByTime(1600);
        playback.stop();
        playback.jump(1);
        expect(playback.action.value.index).toBe(1);
        vi.advanceTimersByTime(3000);
        expect(playback.action.value.progress).toBe(0);
        playback.play();
        vi.advanceTimersByTime(3000);
        expect(playback.action.value.index).toBe(2);
        playback.jump(-1);
        expect(playback.action.value.index).toBe(1);
        expect(playback.playing.value).toBe(true);
        playback.go(20);
        playback.trace("Signal");
        expect(playback.build.value.circuit).toBe("Signal");
        playback.go(18);
        expect(playback.build.value.circuit).toBeUndefined();
    });
    it("leaves reduced motion and inspection steps under manual control", () => {
        media.matches = true;
        playback.go(1);
        playback.framed("Route");
        expect(playback.playing.value).toBe(false);
        media.matches = false;
        for (const i of [7, 20]) {
            playback.go(i);
            expect(playback.playing.value).toBe(false);
        }
    });
});
