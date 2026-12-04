<template>
    <figure class="gyro-trace">
        <svg viewBox="0 0 240 84" preserveAspectRatio="none" role="img" :aria-label="$t('dronobox:gyroTraceLabel')">
            <line x1="0" x2="240" y1="42" y2="42" class="gyro-trace__zero" />
            <path v-for="axis in GYRO_AXES" :key="axis" :d="paths[axis]" :class="`gyro-trace__line is-${axis}`" />
        </svg>
        <figcaption>
            <span v-for="axis in GYRO_AXES" :key="axis" :class="`is-${axis}`">
                {{ $t(`dronobox:axis${axis.charAt(0).toUpperCase()}${axis.slice(1)}`) }}
            </span>
        </figcaption>
    </figure>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { GYRO_AXES, type GyroAxis } from "@/composables/dronobox/useGyroLesson";

/** A few seconds of turn rate per axis, newest on the right. Flat means the drone is not turning. */

const props = defineProps<{ history: Record<GyroAxis, number[]> }>();

/** Rate at the top and bottom edge, degrees per second; faster turns clip. */
const FULL_SCALE = 160;
const SAMPLES = 120;

const paths = computed(() => {
    const out = {} as Record<GyroAxis, string>;
    for (const axis of GYRO_AXES) {
        const values = props.history[axis];
        const offset = SAMPLES - values.length;
        out[axis] = values
            .map((rate, i) => {
                const x = ((offset + i) / (SAMPLES - 1)) * 240;
                const y = 42 - (Math.max(-FULL_SCALE, Math.min(FULL_SCALE, rate)) / FULL_SCALE) * 38;
                return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
            })
            .join(" ");
    }
    return out;
});
</script>

<style lang="less">
.gyro-trace {
    display: grid;
    gap: 0.4rem;
    margin: 0;
    padding: 0.75rem 0.85rem 0.6rem;
    border-radius: 0.9rem;
    background: var(--dronobox-bg-2);
    box-shadow: inset 0 0 0 1px var(--dronobox-line);

    svg {
        display: block;
        width: 100%;
        height: 5.5rem;
        overflow: visible;
    }
    &__zero {
        stroke: var(--dronobox-line-strong);
        stroke-dasharray: 2 4;
        vector-effect: non-scaling-stroke;
    }
    &__line {
        fill: none;
        stroke-width: 2;
        stroke-linejoin: round;
        stroke-linecap: round;
        vector-effect: non-scaling-stroke;

        &.is-roll {
            stroke: var(--dronobox-roll);
        }
        &.is-pitch {
            stroke: var(--dronobox-pitch);
        }
        &.is-yaw {
            stroke: var(--dronobox-yaw);
        }
    }
    figcaption {
        display: flex;
        gap: 0.9rem;
        font-family: var(--dronobox-font-mono);
        font-size: 0.68rem;
        color: var(--dronobox-ink-faint);

        span::before {
            content: "";
            display: inline-block;
            width: 0.8rem;
            margin-right: 0.35rem;
            vertical-align: middle;
            border-top: 2px solid currentColor;
        }
        .is-roll::before {
            color: var(--dronobox-roll);
        }
        .is-pitch::before {
            color: var(--dronobox-pitch);
        }
        .is-yaw::before {
            color: var(--dronobox-yaw);
        }
    }
}
</style>
