<template>
    <aside class="vdrone" :aria-label="$t('dronobox:virtualTitle')" @pointerdown.stop @wheel.stop>
        <header class="vdrone__head">
            <div class="vdrone__title">
                <strong>{{ $t("dronobox:virtualTitle") }}</strong>
                <span :class="{ 'is-held': !drone.onTable }">
                    {{ drone.onTable ? $t("dronobox:virtualOnTable") : $t("dronobox:virtualInHand") }}
                </span>
            </div>
            <UButton
                size="xs"
                color="neutral"
                variant="outline"
                icon="i-lucide-arrow-down-to-line"
                :disabled="drone.onTable"
                :label="$t('dronobox:virtualPutDown')"
                @click="drone.putDown()"
            />
        </header>

        <div class="vdrone__body">
            <div
                ref="pad"
                class="vdrone__pad"
                :class="{ 'is-turning': mode === 'turn', 'is-tilting': mode === 'tilt' }"
                tabindex="0"
                role="application"
                :aria-label="$t('dronobox:virtualPadLabel')"
                :aria-describedby="keysId"
                @pointerdown="onPointerDown"
                @pointermove="onPointerMove"
                @pointerup="onPointerUp"
                @pointercancel="onPointerUp"
                @lostpointercapture="onPointerUp"
                @keydown="onKeyDown"
                @keyup="onKeyUp"
                @dblclick="drone.putDown()"
            >
                <svg class="vdrone__dial" viewBox="-100 -100 200 200" aria-hidden="true">
                    <circle r="92" class="vdrone__ring" />
                    <g class="vdrone__ticks">
                        <line
                            v-for="tick in TICKS"
                            :key="tick"
                            :transform="`rotate(${tick})`"
                            y1="-98"
                            :y2="tick % 90 === 0 ? -86 : -90"
                        />
                    </g>
                    <circle r="60" class="vdrone__zone" />
                    <circle :r="SETTLE_R" class="vdrone__flat" />
                    <circle r="30" class="vdrone__zone is-inner" />
                    <path d="M -78 0 H 78 M 0 -78 V 78" class="vdrone__cross" />
                    <line v-if="tiltVisible" :x2="puck.x" :y2="puck.y" class="vdrone__lean" />
                    <circle v-if="tiltVisible" :cx="puck.x" :cy="puck.y" r="6" class="vdrone__puck" />
                    <g :transform="`rotate(${drone.pose.yaw})`">
                        <path d="M 0 -99 L 6 -86 L -6 -86 Z" class="vdrone__heading" />
                    </g>
                </svg>
                <div
                    class="vdrone__shadow"
                    :style="{
                        transform: `translate(${-puck.x * 0.12}px, ${-puck.y * 0.12 + 3}px) scale(${drone.onTable ? 0.92 : 1.08})`,
                        opacity: drone.onTable ? 0.75 : 0.4,
                    }"
                ></div>
                <div class="vdrone__craft" :style="{ transform: craftTransform }">
                    <svg viewBox="-50 -50 100 100" aria-hidden="true">
                        <g class="vdrone__props">
                            <circle cx="-29" cy="-29" r="17" />
                            <circle cx="29" cy="-29" r="17" />
                            <circle cx="-29" cy="29" r="17" />
                            <circle cx="29" cy="29" r="17" />
                        </g>
                        <path d="M -29 -29 L 29 29 M 29 -29 L -29 29" class="vdrone__arms" />
                        <rect x="-12" y="-19" width="24" height="38" rx="5" class="vdrone__body-shell" />
                        <rect x="-7" y="-7" width="14" height="14" rx="2" class="vdrone__fc" />
                        <g class="vdrone__motors">
                            <circle cx="-29" cy="-29" r="7" class="is-front" />
                            <circle cx="29" cy="-29" r="7" class="is-front" />
                            <circle cx="-29" cy="29" r="7" />
                            <circle cx="29" cy="29" r="7" />
                        </g>
                        <path d="M -6 -24 L 0 -31 L 6 -24" class="vdrone__nose" />
                    </svg>
                </div>
            </div>

            <dl class="vdrone__readout" aria-live="off">
                <div>
                    <dt>{{ $t("dronobox:virtualNose") }}</dt>
                    <dd>{{ tiltWords(drone.pose.pitch) }}</dd>
                </div>
                <div>
                    <dt>{{ $t("dronobox:virtualRightSide") }}</dt>
                    <dd>{{ tiltWords(drone.pose.roll) }}</dd>
                </div>
                <div>
                    <dt>{{ $t("dronobox:virtualTurned") }}</dt>
                    <dd>{{ turnWords }}</dd>
                </div>
            </dl>
        </div>

        <p v-if="hint" class="vdrone__hint">{{ hint }}</p>
        <p :id="keysId" class="vdrone__keys">{{ $t("dronobox:virtualKeys") }}</p>
    </aside>
</template>

<script setup lang="ts">
import { computed, ref, useId } from "vue";
import { i18n } from "@/js/localization";
import type { DronoBoxStep } from "@/stores/dronobox";
import { useVirtualDroneStore, VIRTUAL_MAX_TILT, VIRTUAL_SETTLE_DEG } from "@/stores/dronoboxVirtual";

/**
 * The participant's hands when there is no real drone: a top view of the virtual DronoBox.
 * Pressing inside the circle tips the drone towards that point (towards the nose puts the nose
 * down); the outer ring turns it on the table. The drone drawn here is the real one; the 3D model
 * next to it shows what the flight controller makes of it, so the two can disagree, which is the
 * point of the direction lesson.
 */

const props = defineProps<{ step: DronoBoxStep }>();

const drone = useVirtualDroneStore();
const keysId = useId();
const pad = ref<HTMLElement | null>(null);
const mode = ref<"tilt" | "turn" | null>(null);

const TICKS = Array.from({ length: 24 }, (_, i) => i * 15);
/** Dial units (the SVG is 200 across) from the centre to full tilt. */
const TILT_R = 60;
const RING_INNER = 80;
const SETTLE_R = (VIRTUAL_SETTLE_DEG / VIRTUAL_MAX_TILT) * TILT_R;
const DEG = Math.PI / 180;
const KEY_TILT = 3;
const KEY_TURN = 10;

/** Screen directions of the drone's nose and right side, as it is turned on the table. */
function axes(): { nose: [number, number]; right: [number, number] } {
    const yaw = drone.pose.yaw * DEG;
    return { nose: [Math.sin(yaw), -Math.cos(yaw)], right: [Math.cos(yaw), Math.sin(yaw)] };
}

const puck = computed(() => {
    const { nose, right } = axes();
    const k = TILT_R / VIRTUAL_MAX_TILT;
    return {
        x: (nose[0] * drone.pose.pitch + right[0] * drone.pose.roll) * k,
        y: (nose[1] * drone.pose.pitch + right[1] * drone.pose.roll) * k,
    };
});
const tiltVisible = computed(() => Math.hypot(drone.pose.roll, drone.pose.pitch) > 0.5);

// Nose down tips the top edge away from the viewer (rotateX), right side down tips the right edge
// away (rotateY); then the whole drone turns on the table.
const craftTransform = computed(
    () =>
        `rotate(${drone.pose.yaw}deg) rotateX(${drone.pose.pitch}deg) rotateY(${drone.pose.roll}deg) scale(${
            drone.onTable ? 1 : 1.06
        })`,
);

function tiltWords(angle: number): string {
    const n = Math.round(Math.abs(angle));
    if (n === 0) {
        return i18n.getMessage("dronobox:virtualLevel");
    }
    return i18n.getMessage(angle > 0 ? "dronobox:virtualDown" : "dronobox:virtualUp", { n });
}

const turnWords = computed(() => {
    const yaw = ((((drone.pose.yaw + 180) % 360) + 360) % 360) - 180;
    const n = Math.round(Math.abs(yaw));
    if (n === 0) {
        return i18n.getMessage("dronobox:virtualNotTurned");
    }
    return i18n.getMessage(yaw > 0 ? "dronobox:virtualTurnRight" : "dronobox:virtualTurnLeft", { n });
});

const HINT_STEPS: readonly DronoBoxStep[] = ["level", "align", "gyro", "done"];
const hint = computed(() =>
    HINT_STEPS.includes(props.step) ? i18n.getMessage(`dronobox:virtualHint_${props.step}`) : "",
);

// --- pointer ----------------------------------------------------------------------------------

let lastTurnAngle = 0;

/** Pointer position in dial units, centre at 0. */
function dialPoint(event: PointerEvent): { x: number; y: number } {
    const rect = pad.value!.getBoundingClientRect();
    const scale = 200 / rect.width;
    return {
        x: (event.clientX - rect.left - rect.width / 2) * scale,
        y: (event.clientY - rect.top - rect.height / 2) * scale,
    };
}

function angleOf(point: { x: number; y: number }): number {
    return Math.atan2(point.x, -point.y) / DEG;
}

function tiltToward(point: { x: number; y: number }): void {
    const { nose, right } = axes();
    const k = VIRTUAL_MAX_TILT / TILT_R;
    drone.tiltTo((point.x * right[0] + point.y * right[1]) * k, (point.x * nose[0] + point.y * nose[1]) * k);
}

function onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    pad.value?.setPointerCapture(event.pointerId);
    const point = dialPoint(event);
    if (Math.hypot(point.x, point.y) >= RING_INNER) {
        mode.value = "turn";
        lastTurnAngle = angleOf(point);
        return;
    }
    mode.value = "tilt";
    drone.grab();
    tiltToward(point);
}

function onPointerMove(event: PointerEvent): void {
    if (!mode.value) return;
    const point = dialPoint(event);
    if (mode.value === "turn") {
        const angle = angleOf(point);
        drone.turnBy(((angle - lastTurnAngle + 540) % 360) - 180);
        lastTurnAngle = angle;
        return;
    }
    tiltToward(point);
}

function onPointerUp(): void {
    if (mode.value === "tilt") {
        drone.release();
    }
    mode.value = null;
}

// --- keyboard ---------------------------------------------------------------------------------

const TILT_KEYS: Record<string, [number, number]> = {
    ArrowUp: [0, KEY_TILT],
    ArrowDown: [0, -KEY_TILT],
    ArrowLeft: [-KEY_TILT, 0],
    ArrowRight: [KEY_TILT, 0],
};

function onKeyDown(event: KeyboardEvent): void {
    const tilt = TILT_KEYS[event.key];
    const big = event.shiftKey ? 3 : 1;
    if (tilt) {
        drone.tiltBy(tilt[0] * big, tilt[1] * big);
    } else if (event.key === "q" || event.key === "Q") {
        drone.turnBy(-KEY_TURN * big);
    } else if (event.key === "e" || event.key === "E") {
        drone.turnBy(KEY_TURN * big);
    } else if (event.key === " " || event.key === "Home") {
        drone.putDown();
    } else {
        return;
    }
    event.preventDefault();
}

function onKeyUp(event: KeyboardEvent): void {
    if (TILT_KEYS[event.key]) {
        drone.release();
    }
}
</script>

<style lang="less">
.vdrone {
    position: absolute;
    right: 1.25rem;
    bottom: 1.25rem;
    z-index: 3;
    display: grid;
    gap: 0.75rem;
    width: min(23rem, calc(100% - 2.5rem));
    padding: 0.9rem 1rem 0.85rem;
    border-radius: 1rem;
    background: var(--dronobox-chip);
    box-shadow:
        inset 0 0 0 1px var(--dronobox-line-strong),
        0 1.5rem 3rem -1.5rem rgba(0, 0, 0, 0.7);
    backdrop-filter: blur(14px);
    color: var(--dronobox-ink);
    cursor: default;

    &__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
    }
    &__title {
        display: grid;
        line-height: 1.15;

        strong {
            font-size: 0.95rem;
            font-weight: 640;
        }
        span {
            font-family: var(--dronobox-font-mono);
            font-size: 0.7rem;
            color: var(--dronobox-ink-faint);
            transition: color 0.25s var(--dronobox-ease-soft);
        }
        span.is-held {
            color: var(--dronobox-accent);
        }
    }
    &__body {
        display: flex;
        align-items: center;
        gap: 1rem;
    }
    &__pad {
        position: relative;
        flex: none;
        width: 10.5rem;
        aspect-ratio: 1;
        border-radius: 50%;
        cursor: crosshair;
        touch-action: none;
        perspective: 22rem;
        outline: none;

        &:focus-visible {
            box-shadow: 0 0 0 2px var(--dronobox-accent);
        }
        &.is-turning {
            cursor: grabbing;
        }
    }
    &__dial {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        overflow: visible;
    }
    &__ring {
        fill: none;
        stroke: var(--dronobox-panel-raised);
        stroke-width: 14;
        cursor: grab;
    }
    &__ticks line {
        stroke: var(--dronobox-line-strong);
        stroke-width: 1.5;
    }
    &__zone {
        fill: none;
        stroke: var(--dronobox-line);
        stroke-width: 1;

        &.is-inner {
            stroke-dasharray: 2 4;
        }
    }
    &__flat {
        fill: var(--dronobox-panel);
        stroke: none;
    }
    &__cross {
        stroke: var(--dronobox-line);
        stroke-width: 1;
    }
    &__lean {
        stroke: var(--dronobox-accent);
        stroke-width: 1.5;
        stroke-linecap: round;
        opacity: 0.6;
    }
    &__puck {
        fill: var(--dronobox-accent);
    }
    &__heading {
        fill: var(--dronobox-accent);
    }
    &__shadow {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 44%;
        height: 44%;
        margin: -22% 0 0 -22%;
        border-radius: 50%;
        background: radial-gradient(closest-side, rgba(0, 0, 0, 0.85), transparent);
        pointer-events: none;
        transition:
            transform 0.12s linear,
            opacity 0.3s var(--dronobox-ease-soft);
    }
    &__craft {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 52%;
        height: 52%;
        margin: -26% 0 0 -26%;
        pointer-events: none;
        transform-style: preserve-3d;
        transition: transform 0.08s linear;

        svg {
            width: 100%;
            height: 100%;
            overflow: visible;
        }
    }
    &__props circle {
        fill: var(--dronobox-ink);
        opacity: 0.06;
    }
    &__arms {
        stroke: var(--dronobox-ink-faint);
        stroke-width: 6;
        stroke-linecap: round;
    }
    &__body-shell {
        fill: var(--dronobox-panel-raised);
        stroke: var(--dronobox-ink-faint);
        stroke-width: 1.5;
    }
    &__fc {
        fill: var(--dronobox-bg-2);
        stroke: var(--dronobox-line-strong);
        stroke-width: 1;
    }
    &__motors circle {
        fill: var(--dronobox-panel-raised);
        stroke: var(--dronobox-ink-soft);
        stroke-width: 2;

        &.is-front {
            stroke: var(--dronobox-accent);
        }
    }
    &__nose {
        fill: none;
        stroke: var(--dronobox-accent);
        stroke-width: 3;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    &__readout {
        display: grid;
        flex: 1;
        gap: 0.55rem;
        margin: 0;
        min-width: 0;

        div {
            display: grid;
            gap: 0.05rem;
        }
        dt {
            font-size: 0.72rem;
            color: var(--dronobox-ink-faint);
        }
        dd {
            margin: 0;
            font-family: var(--dronobox-font-mono);
            font-size: 0.9rem;
            font-variant-numeric: tabular-nums;
            color: var(--dronobox-ink);
            white-space: nowrap;
        }
    }
    &__hint {
        margin: 0;
        padding-top: 0.7rem;
        border-top: 1px solid var(--dronobox-line);
        font-size: 0.82rem;
        line-height: 1.45;
        color: var(--dronobox-ink-soft);
    }
    &__keys {
        margin: -0.35rem 0 0;
        font-family: var(--dronobox-font-mono);
        font-size: 0.66rem;
        color: var(--dronobox-ink-faint);
    }

    @media (prefers-reduced-motion: reduce) {
        &__craft,
        &__shadow {
            transition: none;
        }
    }

    // On a phone the stage is a short strip at the top; the controls sit at the bottom of the screen.
    @media (max-width: 960px) {
        position: fixed;
        right: 0.75rem;
        bottom: 0.75rem;
        left: 0.75rem;
        width: auto;
        padding: 0.7rem 0.8rem;

        &__pad {
            width: 8rem;
        }
        &__keys {
            display: none;
        }
    }
}
</style>
