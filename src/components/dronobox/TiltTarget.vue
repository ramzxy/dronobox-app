<template>
    <svg class="tilt-target" :class="{ 'is-matched': matched }" viewBox="-100 -100 200 200" aria-hidden="true">
        <circle r="92" class="tilt-target__face" />
        <circle v-for="ring in RINGS" :key="ring" :r="ring * SCALE" class="tilt-target__ring" />
        <path d="M -92 0 H 92 M 0 -92 V 92" class="tilt-target__cross" />
        <text y="-79" class="tilt-target__nose">{{ $t("dronobox:gameNose") }}</text>

        <g v-if="target" :transform="`translate(${target.roll * SCALE} ${-target.pitch * SCALE})`">
            <circle :r="targetRadius" class="tilt-target__goal" />
            <circle
                :r="targetRadius + 5"
                pathLength="100"
                class="tilt-target__hold"
                :style="{ strokeDashoffset: 100 - hold * 100 }"
                transform="rotate(-90)"
            />
        </g>

        <line :x2="dot.x" :y2="dot.y" class="tilt-target__lean" />
        <circle :cx="dot.x" :cy="dot.y" r="7" class="tilt-target__dot" />
    </svg>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { TiltPose } from "@/composables/dronobox/useGyroLesson";

/**
 * The tilt game's instrument, seen from above with the nose at the top: the dot is how the drone
 * is tilted (towards the nose means nose down), the ring is the pose to match. Same layout as the
 * virtual drone's control, so the two read the same way.
 */

const props = defineProps<{
    tilt: { roll: number; pitch: number };
    target: TiltPose | null;
    /** 0..1, how long the match has been held. */
    hold: number;
    matched: boolean;
}>();

/** Degrees of tilt at the edge of the face. */
const RANGE = 36;
const SCALE = 92 / RANGE;
const RINGS = [10, 20, 30];

const targetRadius = computed(() => Math.max(9, (props.target?.tolerance ?? 5) * SCALE));
const dot = computed(() => {
    const x = props.tilt.roll * SCALE;
    const y = -props.tilt.pitch * SCALE;
    const size = Math.hypot(x, y);
    const k = size > 92 ? 92 / size : 1;
    return { x: x * k, y: y * k };
});
</script>

<style lang="less">
.tilt-target {
    display: block;
    width: 100%;
    max-width: 15rem;
    overflow: visible;

    &__face {
        fill: var(--dronobox-bg-2);
        stroke: var(--dronobox-line-strong);
        stroke-width: 1.5;
    }
    &__ring {
        fill: none;
        stroke: var(--dronobox-line);
        stroke-width: 1;
    }
    &__cross {
        stroke: var(--dronobox-line);
        stroke-width: 1;
    }
    &__nose {
        font-family: var(--dronobox-font-mono);
        font-size: 9px;
        text-anchor: middle;
        fill: var(--dronobox-ink-faint);
    }
    &__goal {
        fill: color-mix(in srgb, var(--dronobox-pick) 14%, transparent);
        stroke: var(--dronobox-pick);
        stroke-width: 2;
        stroke-dasharray: 4 3;
        transition:
            fill 0.2s var(--dronobox-ease-soft),
            stroke 0.2s var(--dronobox-ease-soft);
    }
    &__hold {
        fill: none;
        stroke: var(--dronobox-ok);
        stroke-width: 3;
        stroke-linecap: round;
        stroke-dasharray: 100 100;
    }
    &.is-matched &__goal {
        fill: color-mix(in srgb, var(--dronobox-ok) 22%, transparent);
        stroke: var(--dronobox-ok);
        stroke-dasharray: none;
    }
    &__lean {
        stroke: var(--dronobox-ink-faint);
        stroke-width: 1.5;
        stroke-linecap: round;
    }
    &__dot {
        fill: var(--dronobox-button);
        stroke: var(--dronobox-bg-0);
        stroke-width: 2;
    }
}
</style>
