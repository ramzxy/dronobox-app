<template>
    <div class="motor-phases" :class="{ 'is-running': running }">
        <figure class="motor-phases__figure">
            <svg class="motor-phases__motor" viewBox="-74 -74 148 148" role="img" :aria-label="motorLabel">
                <circle r="56" class="motor-phases__stator" />
                <!-- Each coil is drawn pointing up, then turned into place; its labels turn back upright. -->
                <g
                    v-for="coil in coils"
                    :key="coil.index"
                    :transform="`rotate(${coil.rotate})`"
                    class="motor-phases__coil"
                    :class="[`is-wire-${coil.wire}`, `is-${coil.state}`]"
                >
                    <rect x="-9" y="-53" width="18" height="17" rx="3" class="motor-phases__winding" />
                    <rect x="-13" y="-36" width="26" height="9" rx="2.5" class="motor-phases__face" />
                    <text y="-28.6" class="motor-phases__pole" :transform="`rotate(${-coil.rotate} 0 -31.5)`">
                        {{ coil.pole }}
                    </text>
                    <text y="-62" class="motor-phases__coil-label" :transform="`rotate(${-coil.rotate} 0 -65.5)`">
                        {{ WIRE_NAMES[coil.wire] }}
                    </text>
                </g>
                <g class="motor-phases__rotor" :style="{ transform: `rotate(${needle}deg)` }">
                    <rect x="0" y="-7.5" width="23" height="15" rx="3" class="is-north" />
                    <rect x="-23" y="-7.5" width="23" height="15" rx="3" class="is-south" />
                    <text x="12" y="3.6" class="motor-phases__magnet" :transform="`rotate(${-needle} 12 0)`">
                        {{ POLE_N }}
                    </text>
                    <text x="-12" y="3.6" class="motor-phases__magnet" :transform="`rotate(${-needle} -12 0)`">
                        {{ POLE_S }}
                    </text>
                </g>
                <circle r="2.5" class="motor-phases__hub" />
            </svg>
            <figcaption class="motor-phases__legend">
                <span class="is-north">{{ POLE_N }}</span>
                <span class="is-south">{{ POLE_S }}</span>
                {{ $t("dronobox:escOpposites") }}
            </figcaption>
        </figure>
        <div class="motor-phases__traces">
            <div v-for="(row, wire) in traces" :key="wire" class="motor-phases__row" :class="`is-wire-${wire}`">
                <span class="motor-phases__wire">{{ WIRE_NAMES[wire] }}</span>
                <svg viewBox="0 0 120 24" preserveAspectRatio="none" aria-hidden="true">
                    <rect :x="column * 10" y="0" width="10" height="24" class="motor-phases__now" />
                    <line x1="0" x2="120" y1="12" y2="12" class="motor-phases__zero" />
                    <path :d="row" class="motor-phases__trace" />
                </svg>
                <span class="motor-phases__level">{{ levelText(levels[wire]) }}</span>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { i18n } from "@/js/localization";
import type { SpinDirection } from "@/dronobox/kit";
import { COMMUTATION, coilAngle, commutationStep, fieldAngle, wireForCoil } from "@/dronobox/esc";

const props = defineProps<{
    /** Switching steps so far; only counts up. */
    step: number;
    swapped: boolean;
    /** The way the motor turns with its wires as built. */
    direction: SpinDirection;
    running: boolean;
}>();

const WIRE_NAMES = ["A", "B", "C"] as const;
const POLE_N = i18n.getMessage("dronobox:escPoleN");
const POLE_S = i18n.getMessage("dronobox:escPoleS");
const levels = computed(() => commutationStep(props.step));
const column = computed(() => ((props.step % 12) + 12) % 12);

function levelText(level: number): string {
    if (level > 0) return "+";
    if (level < 0) return "−";
    return i18n.getMessage("dronobox:escOff");
}

function stateOf(level: number): "plus" | "minus" | "off" {
    if (level > 0) return "plus";
    if (level < 0) return "minus";
    return "off";
}

// The magnet's N end points along the pull, towards the coil on plus. So the plus coil's face
// must be S (it attracts N) and the minus coil's face N (it attracts the magnet's S end).
const POLE_FOR_STATE = { plus: POLE_S, minus: POLE_N, off: "" } as const;

const coils = computed(() =>
    [0, 1, 2].map((index) => {
        const wire = wireForCoil(index, props.swapped);
        const state = stateOf(levels.value[wire]);
        return {
            index,
            wire,
            state,
            pole: POLE_FOR_STATE[state],
            // SVG turns clockwise from straight up; coil angles count counter-clockwise from the right.
            rotate: 90 - coilAngle(index, props.direction),
        };
    }),
);

const traces = computed(() =>
    [0, 1, 2].map((wire) => {
        const y = (level: number) => 12 - level * 9;
        let d = `M 0 ${y(COMMUTATION[0][wire])}`;
        for (let col = 0; col < 12; col++) {
            const level = COMMUTATION[col % 6][wire];
            d += ` V ${y(level)} H ${(col + 1) * 10}`;
        }
        return d;
    }),
);

// The magnet turns the short way to each new pull, so it keeps going round instead of unwinding.
const needle = ref(-fieldAngle(props.step, props.swapped, props.direction));
watch(
    () => fieldAngle(props.step, props.swapped, props.direction),
    (angle) => {
        const target = -angle;
        let delta = (target - needle.value) % 360;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        needle.value += delta;
    },
);

const motorLabel = computed(() =>
    i18n.getMessage("dronobox:escMotorLabel", {
        plus: WIRE_NAMES[levels.value.indexOf(1)],
        minus: WIRE_NAMES[levels.value.indexOf(-1)],
    }),
);
</script>

<style lang="less">
.motor-phases {
    display: grid;
    grid-template-columns: 12.5rem minmax(0, 1fr);
    align-items: center;
    gap: 1.25rem;

    .is-wire-0 {
        --wire: var(--dronobox-wire-a);
    }
    .is-wire-1 {
        --wire: var(--dronobox-wire-b);
    }
    .is-wire-2 {
        --wire: var(--dronobox-wire-c);
    }

    &__figure {
        display: grid;
        gap: 0.5rem;
        margin: 0;
    }
    &__motor {
        width: 100%;
        overflow: visible;
    }
    &__stator {
        fill: none;
        stroke: var(--dronobox-line-strong);
        stroke-width: 6;
    }

    // A coil: its winding shows which wire feeds it and whether current flows; its face, towards
    // the magnet, shows which pole the current makes.
    &__winding {
        fill: transparent;
        stroke: var(--wire);
        stroke-width: 1.5;
        transition: fill 0.18s var(--dronobox-ease-soft);
    }
    &__face {
        fill: var(--dronobox-panel-raised);
        stroke: var(--dronobox-line-strong);
        stroke-width: 1;
        transition: fill 0.18s var(--dronobox-ease-soft);
    }
    &__coil.is-plus,
    &__coil.is-minus {
        .motor-phases__winding {
            fill: var(--wire);
        }
    }
    &__coil.is-plus .motor-phases__face {
        fill: var(--dronobox-pole-s);
        stroke: none;
    }
    &__coil.is-minus .motor-phases__face {
        fill: var(--dronobox-pole-n);
        stroke: none;
    }
    &__coil.is-off {
        opacity: 0.5;
    }
    &__pole,
    &__magnet {
        font-family: var(--dronobox-font-mono);
        font-size: 8px;
        font-weight: 700;
        text-anchor: middle;
        fill: var(--dronobox-on-accent);
    }
    &__magnet {
        font-size: 9px;
    }
    &__coil-label {
        font-family: var(--dronobox-font-mono);
        font-size: 10px;
        font-weight: 600;
        text-anchor: middle;
        fill: var(--wire);
    }
    &__rotor {
        transform-box: view-box;
        transform-origin: 0 0;
        transition: transform 0.35s var(--dronobox-ease-out);

        .is-north {
            fill: var(--dronobox-pole-n);
        }
        .is-south {
            fill: var(--dronobox-pole-s);
        }
    }
    &__hub {
        fill: var(--dronobox-bg-0);
    }

    &__legend {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.4rem;
        font-size: 0.75rem;
        color: var(--dronobox-ink-soft);

        span {
            display: grid;
            place-items: center;
            width: 1.1rem;
            height: 1.1rem;
            border-radius: 0.3rem;
            font-family: var(--dronobox-font-mono);
            font-size: 0.68rem;
            font-weight: 700;
            color: var(--dronobox-on-accent);
        }
        .is-north {
            background: var(--dronobox-pole-n);
        }
        .is-south {
            margin-right: 0.2rem;
            background: var(--dronobox-pole-s);
        }
    }

    &__traces {
        display: grid;
        gap: 0.55rem;
    }
    &__row {
        display: grid;
        grid-template-columns: 1.25rem minmax(0, 1fr) 1.75rem;
        align-items: center;
        gap: 0.5rem;

        svg {
            display: block;
            width: 100%;
            height: 1.6rem;
            overflow: visible;
        }
    }
    &__wire {
        display: grid;
        place-items: center;
        width: 1.25rem;
        height: 1.25rem;
        border-radius: 999px;
        background: var(--wire);
        color: var(--dronobox-on-accent);
        font-family: var(--dronobox-font-mono);
        font-size: 0.7rem;
        font-weight: 700;
    }
    &__trace {
        fill: none;
        stroke: var(--wire);
        stroke-width: 2;
        stroke-linejoin: round;
        vector-effect: non-scaling-stroke;
    }
    &__zero {
        stroke: var(--dronobox-line-strong);
        stroke-dasharray: 2 3;
        vector-effect: non-scaling-stroke;
    }
    &__now {
        fill: color-mix(in srgb, var(--dronobox-ink) 8%, transparent);
        transition: x 0.12s linear;
    }
    &.is-running &__now {
        fill: color-mix(in srgb, var(--dronobox-ink) 16%, transparent);
    }
    &__level {
        font-family: var(--dronobox-font-mono);
        font-size: 0.78rem;
        color: var(--dronobox-ink-soft);
        text-align: right;
    }

    @media (prefers-reduced-motion: reduce) {
        &__rotor {
            transition: none;
        }
    }

    @media (max-width: 520px) {
        grid-template-columns: 1fr;

        &__figure {
            max-width: 13rem;
            justify-self: center;
        }
    }
}
</style>
