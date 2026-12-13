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

import { computed, onBeforeUnmount, ref } from "vue";
import { assemblySteps, type BuildId } from "@/dronobox/assembly";
import { motion, type Circuit } from "@/dronobox/assemblyMotion";
import type { BuildView } from "@/dronobox/stage/AssemblyRig";

const key = "dronobox:build:v2";
export function resetAssembly() {
    try {
        sessionStorage.removeItem(key);
    } catch {
        /* Storage may be disabled. */
    }
}

export function useAssembly() {
    let saved: string | null = null;
    try {
        saved = sessionStorage.getItem(key);
    } catch {
        /* Keep the step in memory. */
    }
    const resume = ref(assemblySteps.findIndex((step) => step.id === saved));
    const index = ref(-1);
    const step = computed(() => assemblySteps[index.value] ?? null);
    const spread = ref(0.78);
    const angle = ref<BuildView["angle"]>("auto");
    const circuit = ref<Circuit>();
    const build = computed<BuildView>(() => ({
        id: step.value?.id ?? "Overview",
        spread: spread.value,
        angle: angle.value,
        circuit: circuit.value,
    }));
    const action = computed(() => motion(build.value.id, spread.value));
    const playing = ref(false);
    function jump(delta: number) {
        const resume = playing.value;
        stop();
        spread.value = action.value.seek(action.value.index + delta);
        if (resume) animate();
    }
    function trace(value?: Circuit) {
        stop();
        spread.value = 0;
        angle.value = "auto";
        circuit.value = value;
    }
    let frame = 0;
    let pending: BuildId | null = null;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    function framed(id: BuildId) {
        if (pending !== id || !playing.value) return;
        pending = null;
        animate();
    }
    function stop() {
        pending = null;
        cancelAnimationFrame(frame);
        playing.value = false;
    }
    function play() {
        if (playing.value) {
            stop();
            return;
        }
        animate();
    }
    function animate() {
        if (spread.value < 0.015) spread.value = 1;
        const duration = action.value.duration;
        let last = performance.now();
        let elapsed = 0;
        const from = spread.value;
        playing.value = true;
        const tick = (now: number) => {
            // A background tab or a slow frame must not skip the demonstration.
            if (!document.hidden) elapsed += Math.max(0, Math.min(100, now - last));
            last = now;
            const progress = Math.min(1, elapsed / (duration * from));
            spread.value = from * (1 - progress);
            if (progress === 1) stop();
            else frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
    }
    function go(next: number) {
        stop();
        circuit.value = undefined;
        index.value = next >= 0 && next < assemblySteps.length ? next : -1;
        angle.value = "auto";
        spread.value = step.value ? (step.value.id === "Done" ? 0 : 1) : 0.78;
        if (!step.value) return;
        if (!reduced.matches && step.value.id !== "Four" && step.value.id !== "Done") {
            pending = step.value.id;
            playing.value = true;
        }
        resume.value = index.value;
        try {
            sessionStorage.setItem(key, step.value.id);
        } catch {
            /* Private browsing. */
        }
    }

    onBeforeUnmount(stop);
    return { index, step, build, action, jump, trace, circuit, spread, angle, playing, play, stop, go, resume, framed };
}
