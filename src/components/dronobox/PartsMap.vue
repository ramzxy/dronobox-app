<template>
    <figure class="parts-map" :class="{ 'has-active': active !== null }">
        <svg viewBox="0 0 440 156" role="group" :aria-label="$t('dronobox:meetMapLabel')">
            <defs>
                <marker
                    v-for="kind in KINDS"
                    :id="`${uid}-${kind}`"
                    :key="kind"
                    viewBox="0 0 8 8"
                    refX="6"
                    refY="4"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                >
                    <path d="M 0 0.5 L 7 4 L 0 7.5 Z" :class="`parts-map__head is-${kind}`" />
                </marker>
            </defs>

            <!-- The frame holds everything, so it is drawn around everything. -->
            <rect x="4" y="26" width="432" height="124" rx="16" class="parts-map__frame" :class="nodeState('frame')" />

            <g class="parts-map__edges">
                <path
                    v-for="edge in EDGES"
                    :key="`${edge.from}-${edge.to}`"
                    :d="edge.d"
                    class="parts-map__edge"
                    :class="[`is-${edge.kind}`, { 'is-live': edgeLive(edge) }]"
                    :marker-end="`url(#${uid}-${edge.kind})`"
                />
                <text x="176" y="93" class="parts-map__edge-label" :class="{ 'is-live': edgeLive(EDGES[4]) }">5 V</text>
            </g>

            <g
                v-for="node in NODES"
                :key="node.part"
                class="parts-map__node"
                :class="nodeState(node.part)"
                role="button"
                tabindex="0"
                :aria-pressed="active === node.part"
                :aria-label="nodeLabel(node.part)"
                @click="emit('pick', node.part)"
                @keydown.enter.prevent="emit('pick', node.part)"
                @keydown.space.prevent="emit('pick', node.part)"
                @mouseenter="emit('hover', node.part)"
                @mouseleave="emit('hover', null)"
            >
                <rect :x="node.x - node.w / 2" :y="node.y - 14" :width="node.w" height="28" rx="14" />
                <text :x="node.x" :y="node.y + 4">
                    {{ $t(`dronobox:${partKey(node.part)}`) }}
                    <tspan v-if="node.many" class="parts-map__many">×4</tspan>
                </text>
                <g
                    v-if="checked.includes(node.part)"
                    class="parts-map__tick"
                    :transform="`translate(${node.x + node.w / 2 - 3} ${node.y - 12})`"
                >
                    <circle r="6.5" />
                    <path d="M -3 0 L -0.8 2.2 L 3 -2" />
                </g>
            </g>
        </svg>
        <figcaption class="parts-map__legend">
            <span class="is-power">{{ $t("dronobox:meetMapPower") }}</span>
            <span class="is-signal">{{ $t("dronobox:meetMapSignal") }}</span>
        </figcaption>
    </figure>
</template>

<script setup lang="ts">
import { useId } from "vue";
import { i18n } from "@/js/localization";
import type { KitPart } from "@/dronobox/stage/KitStage";

/**
 * The parts lesson's index: the eight parts drawn as the system they form. Power runs from the
 * battery through the power board and the ESCs into the motors; signals run from the receiver
 * through the flight controller to the ESCs. Picking a part lights it and the lines it sits on.
 */

const props = defineProps<{
    active: KitPart | null;
    checked: readonly string[];
}>();

const emit = defineEmits<{
    pick: [part: KitPart];
    hover: [part: KitPart | null];
}>();

type EdgeKind = "power" | "signal" | "drive";

interface Edge {
    from: KitPart;
    to: KitPart;
    kind: EdgeKind;
    d: string;
}

const uid = useId();
const KINDS: readonly EdgeKind[] = ["power", "signal", "drive"];

// Positions in the 440 x 156 drawing. Row one carries the power, row two the signals.
const NODES: readonly { part: KitPart; x: number; y: number; w: number; many?: boolean }[] = [
    { part: "frame", x: 52, y: 26, w: 72 },
    { part: "battery", x: 52, y: 60, w: 80 },
    { part: "pdb", x: 168, y: 60, w: 104 },
    { part: "esc", x: 282, y: 60, w: 70, many: true },
    { part: "motor", x: 382, y: 60, w: 84, many: true },
    { part: "receiver", x: 52, y: 122, w: 80 },
    { part: "fc", x: 178, y: 122, w: 128 },
    { part: "prop", x: 382, y: 122, w: 96, many: true },
];

// Each line stops short of the part it points at, leaving room for the arrowhead.
const EDGES: readonly Edge[] = [
    { from: "battery", to: "pdb", kind: "power", d: "M 92 60 H 113" },
    { from: "pdb", to: "esc", kind: "power", d: "M 220 60 H 244" },
    { from: "esc", to: "motor", kind: "power", d: "M 317 60 H 337" },
    { from: "motor", to: "prop", kind: "drive", d: "M 382 74 V 105" },
    { from: "pdb", to: "fc", kind: "power", d: "M 168 74 V 105" },
    { from: "receiver", to: "fc", kind: "signal", d: "M 92 122 H 111" },
    { from: "fc", to: "esc", kind: "signal", d: "M 242 122 H 282 V 77" },
];

function partKey(part: KitPart): string {
    return `part${part.charAt(0).toUpperCase()}${part.slice(1)}`;
}

function edgeLive(edge: Edge): boolean {
    return props.active !== null && (edge.from === props.active || edge.to === props.active);
}

function linked(part: KitPart): boolean {
    return EDGES.some((edge) => edgeLive(edge) && (edge.from === part || edge.to === part));
}

function nodeState(part: KitPart): Record<string, boolean> {
    return {
        "is-active": props.active === part,
        "is-linked": props.active !== part && linked(part),
        "is-checked": props.checked.includes(part),
    };
}

function nodeLabel(part: KitPart): string {
    const name = i18n.getMessage(`dronobox:${partKey(part)}`);
    return props.checked.includes(part) ? `${name}, ${i18n.getMessage("dronobox:meetChecked")}` : name;
}
</script>

<style lang="less">
.parts-map {
    margin: 0;

    svg {
        display: block;
        width: 100%;
        height: auto;
        overflow: visible;
    }

    &__frame {
        fill: none;
        stroke: var(--dronobox-line-strong);
        stroke-width: 1;
        stroke-dasharray: 3 5;
        transition: stroke 0.3s var(--dronobox-ease-soft);

        &.is-active {
            stroke: var(--dronobox-pick);
            stroke-width: 1.5;
            stroke-dasharray: none;
        }
    }

    &__edge {
        fill: none;
        stroke-width: 1.6;
        opacity: 0.55;
        transition: opacity 0.3s var(--dronobox-ease-soft);

        &.is-power {
            stroke: var(--dronobox-power);
        }
        &.is-signal {
            stroke: var(--dronobox-accent);
            stroke-dasharray: 3 3;
        }
        &.is-drive {
            stroke: var(--dronobox-ink-faint);
        }
    }
    &.has-active &__edge {
        opacity: 0.18;
    }
    &.has-active &__edge.is-live {
        opacity: 1;
        stroke-width: 2;
        // Dashes travel along the line, so it reads which way power and signals go.
        stroke-dasharray: 6 4;
        animation: parts-map-flow 0.9s linear infinite;
    }
    &.has-active &__edge.is-signal.is-live {
        stroke-dasharray: 2 4;
    }
    &__head {
        &.is-power {
            fill: var(--dronobox-power);
        }
        &.is-signal {
            fill: var(--dronobox-accent);
        }
        &.is-drive {
            fill: var(--dronobox-ink-faint);
        }
    }
    &__edge-label {
        font-family: var(--dronobox-font-mono);
        font-size: 10px;
        fill: var(--dronobox-ink-faint);

        &.is-live {
            fill: var(--dronobox-power);
        }
    }

    &__node {
        cursor: pointer;
        outline: none;

        rect {
            fill: var(--dronobox-panel);
            stroke: var(--dronobox-line-strong);
            stroke-width: 1;
            transition:
                fill 0.25s var(--dronobox-ease-soft),
                stroke 0.25s var(--dronobox-ease-soft);
        }
        text {
            font-family: var(--dronobox-font-sans);
            font-size: 12px;
            font-weight: 560;
            text-anchor: middle;
            fill: var(--dronobox-ink-soft);
            transition: fill 0.25s var(--dronobox-ease-soft);
        }
        &:hover rect,
        &:focus-visible rect {
            stroke: var(--dronobox-ink-soft);
        }
        &:focus-visible rect {
            stroke: var(--dronobox-accent);
            stroke-width: 2;
        }
        &:hover text {
            fill: var(--dronobox-ink);
        }
        &.is-linked {
            rect {
                stroke: var(--dronobox-ink-faint);
            }
            text {
                fill: var(--dronobox-ink);
            }
        }
        &.is-active {
            rect {
                fill: var(--dronobox-pick);
                stroke: var(--dronobox-pick);
            }
            text {
                fill: var(--dronobox-on-accent);
            }
            .parts-map__many {
                fill: var(--dronobox-on-accent);
            }
        }
    }
    &__many {
        font-family: var(--dronobox-font-mono);
        font-size: 10px;
        fill: var(--dronobox-ink-faint);
    }
    &__tick {
        pointer-events: none;

        circle {
            fill: var(--dronobox-ok);
            stroke: var(--dronobox-bg-0);
            stroke-width: 2;
        }
        path {
            fill: none;
            stroke: var(--dronobox-on-accent);
            stroke-width: 1.6;
            stroke-linecap: round;
            stroke-linejoin: round;
        }
    }

    &__legend {
        display: flex;
        justify-content: flex-end;
        gap: 1rem;
        margin-top: 0.35rem;
        font-family: var(--dronobox-font-mono);
        font-size: 0.68rem;
        color: var(--dronobox-ink-faint);

        span::before {
            content: "";
            display: inline-block;
            width: 1rem;
            margin-right: 0.4rem;
            vertical-align: middle;
            border-top: 2px solid var(--dronobox-power);
        }
        .is-signal::before {
            border-top-style: dashed;
            border-top-color: var(--dronobox-accent);
        }
    }

    @media (prefers-reduced-motion: reduce) {
        &.has-active &__edge.is-live {
            animation: none;
        }
    }
}

@keyframes parts-map-flow {
    to {
        stroke-dashoffset: -10;
    }
}
</style>
