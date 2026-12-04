<template>
    <div class="align-lesson">
        <fieldset class="align-lesson__dial">
            <legend>{{ $t("dronobox:alignDialLabel") }}</legend>
            <div class="align-lesson__face">
                <label
                    v-for="turn in ALIGN_TURNS"
                    :key="turn"
                    class="align-lesson__pos"
                    :class="[
                        `is-at-${turn}`,
                        {
                            'is-picked': choice === turn,
                            'is-right': results[turn] === 'forward',
                            'is-wrong': results[turn] && results[turn] !== 'forward',
                        },
                    ]"
                >
                    <input
                        class="sr-only"
                        type="radio"
                        :name="groupName"
                        :value="turn"
                        :checked="choice === turn"
                        @change="emit('update:choice', turn)"
                    />
                    <span class="align-lesson__deg">
                        {{ turn }}°
                        <UIcon
                            v-if="results[turn]"
                            :name="results[turn] === 'forward' ? 'i-lucide-check' : 'i-lucide-x'"
                        />
                    </span>
                    <small v-if="boardTurn === turn">{{ $t("dronobox:alignNow") }}</small>
                    <span v-if="results[turn]" class="sr-only">{{ $t(`dronobox:alignResult_${results[turn]}`) }}</span>
                </label>

                <svg class="align-lesson__drone" viewBox="-60 -60 120 120" aria-hidden="true">
                    <circle r="56" class="align-lesson__ring" />
                    <path d="M 0 -56 V -50 M 56 0 H 50 M 0 56 V 50 M -56 0 H -50" class="align-lesson__ticks" />
                    <path d="M -30 -30 L 30 30 M 30 -30 L -30 30" class="align-lesson__arms" />
                    <circle cx="-30" cy="-30" r="11" class="align-lesson__prop" />
                    <circle cx="30" cy="-30" r="11" class="align-lesson__prop" />
                    <circle cx="-30" cy="30" r="11" class="align-lesson__prop" />
                    <circle cx="30" cy="30" r="11" class="align-lesson__prop" />
                    <rect x="-10" y="-17" width="20" height="34" rx="5" class="align-lesson__body" />
                    <path d="M -5 -21 L 0 -26 L 5 -21" class="align-lesson__nose" />
                    <text y="-41" class="align-lesson__nose-label">{{ $t("dronobox:alignNose") }}</text>
                    <rect x="-7" y="-7" width="14" height="14" rx="2" class="align-lesson__board" />
                    <g class="align-lesson__needle" :style="{ transform: `rotate(${needle}deg)` }">
                        <path d="M 0 6 V -27" />
                        <path d="M -6 -25 L 0 -37 L 6 -25 Z" />
                    </g>
                </svg>
            </div>
        </fieldset>

        <div v-if="relevel" class="align-lesson__relevel" role="status">
            <i :style="{ '--fill': relevel.progress / 100 }"></i>
            <strong>{{ $t("dronobox:relevelTitle") }}</strong>
            <span>{{ $t(`dronobox:still_${relevel.state}`) }}</span>
        </div>
        <p v-else class="align-lesson__verdict" :class="`is-${verdict.tone}`" role="status">
            <UIcon :name="VERDICT_ICONS[verdict.tone]" />
            <span>{{ $t(`dronobox:alignVerdict_${verdict.key}`) }}</span>
        </p>

        <div v-if="!saved && found && choice === KIT_TURN" class="align-lesson__save">
            <UButton
                icon="i-lucide-save"
                :loading="saving"
                :disabled="!loaded"
                :label="$t('dronobox:alignApply', { setting: settingLabel(KIT_TURN) })"
                @click="emit('save')"
            />
            <p>{{ $t("dronobox:alignSaveHint") }}</p>
        </div>
        <p v-if="saved && !relevel" class="dbx__note is-ok">
            <UIcon name="i-lucide-check-circle-2" />
            {{ $t("dronobox:alignSaved", { setting: settingLabel(KIT_TURN) }) }}
        </p>
        <p v-if="error" class="dbx__note is-bad">{{ error }}</p>
        <p v-else-if="alignment === null && loaded" class="dbx__hint">{{ $t("dronobox:alignUnknown") }}</p>

        <section v-if="found || saved" class="dbx__why">
            <h2>{{ $t("dronobox:whyTitle") }}</h2>
            <p>{{ $t("dronobox:alignWhy") }}</p>
        </section>

        <footer class="dbx__actions">
            <UButton
                size="lg"
                trailing-icon="i-lucide-arrow-right"
                :disabled="!ready"
                :label="$t('dronobox:next')"
                @click="emit('finish')"
            />
        </footer>
    </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, useId, watch } from "vue";
import { DRONOBOX_KIT } from "@/dronobox/kit";
import {
    ALIGN_TURNS,
    alignmentName,
    alignmentTurn,
    previewTilt,
    tipDirection,
    type AlignTurn,
    type Tilt,
    type TipDirection,
} from "@/dronobox/alignment";

/**
 * The direction lesson. The participant turns a yellow arrow to where the arrow on their flight
 * controller points and tips the nose down; the 3D model (fed by the parent with the same preview)
 * shows what Betaflight would make of that with each setting, before anything is saved. Only the
 * kit's own setting can be saved, and only once it has been seen to work.
 */

type StillState = "tilted" | "moving" | "holding" | "ready" | "calibrating";
type Tone = "idle" | "warn" | "ok" | "bad";

const props = defineProps<{
    /** The setting being tried, degrees clockwise. */
    choice: AlignTurn;
    /** The attitude as the flight controller reports it, with the setting it has now. */
    attitude: Tilt;
    /** The setting on the flight controller now, as the CLI names it; null when unknown. */
    alignment: string | null;
    loaded: boolean;
    saving: boolean;
    error: string;
    /** Saved, and levelling again for the new direction: how far along the stillness check is. */
    relevel: { state: StillState; progress: number } | null;
    /** The participant may move on. */
    ready: boolean;
}>();

const emit = defineEmits<{
    "update:choice": [turn: AlignTurn];
    /** Save the kit's setting; the board restarts. */
    save: [];
    finish: [];
}>();

const VERDICT_ICONS: Record<Tone, string> = {
    idle: "i-lucide-arrow-down-right",
    warn: "i-lucide-triangle-alert",
    ok: "i-lucide-check-circle-2",
    bad: "i-lucide-circle-x",
};
const KIT_TURN: AlignTurn = alignmentTurn(DRONOBOX_KIT.gyroAlignCli) ?? 270;
const groupName = useId();

function settingLabel(turn: AlignTurn): string {
    return `CW ${turn}°`;
}

const boardTurn = computed(() => alignmentTurn(props.alignment));
const saved = computed(() => props.alignment === DRONOBOX_KIT.gyroAlignCli);

// Start from what the board has now, so the first tip shows the problem.
watch(
    boardTurn,
    (turn) => {
        if (turn !== null) emit("update:choice", turn);
    },
    { immediate: true },
);

// What the drone really does, taking its board to sit the way the kit's does, and what the
// model shows with the setting being tried.
const realTip = computed(() => tipDirection(previewTilt(props.attitude, props.alignment, DRONOBOX_KIT.gyroAlignCli)));
const modelTip = computed(() =>
    tipDirection(previewTilt(props.attitude, props.alignment, alignmentName(props.choice))),
);

/** What the model did with each setting while the nose was down. */
const results = reactive<Partial<Record<AlignTurn, TipDirection>>>({});
watch([realTip, modelTip], ([real, model]) => {
    if (real === "forward" && model) results[props.choice] = model;
});
const found = computed(() => results[KIT_TURN] === "forward");

const verdict = computed<{ key: string; tone: Tone }>(() => {
    if (!props.loaded) return { key: "loading", tone: "idle" };
    if (!realTip.value || !modelTip.value) return { key: "flat", tone: "idle" };
    if (realTip.value !== "forward") return { key: "wrongTip", tone: "warn" };
    return { key: modelTip.value, tone: modelTip.value === "forward" ? "ok" : "bad" };
});

// The needle turns the short way round, so 270 to 0 is a quarter turn, not three.
const needle = ref<number>(props.choice);
watch(
    () => props.choice,
    (next, previous) => {
        needle.value += ((next - previous + 540) % 360) - 180;
    },
);
</script>

<style lang="less">
.align-lesson {
    display: grid;
    gap: 1.1rem;

    &__dial {
        min-width: 0;
        margin: 0;
        padding: 0.9rem 0.75rem 1rem;
        border: 0;
        border-radius: 1rem;
        background: var(--dronobox-bg-2);
        box-shadow: inset 0 0 0 1px var(--dronobox-line);

        legend {
            float: left;
            width: 100%;
            margin: 0 0 0.5rem;
            padding: 0 0.25rem;
            font-family: var(--dronobox-font-mono);
            font-size: 0.74rem;
            color: var(--dronobox-ink-faint);
        }
    }

    &__face {
        clear: both;
        display: grid;
        grid-template-columns: 4rem minmax(0, 12rem) 4rem;
        grid-template-areas:
            ". top ."
            "left drone right"
            ". bottom .";
        justify-content: center;
        align-items: center;
        justify-items: center;
        gap: 0.35rem;
    }

    &__drone {
        grid-area: drone;
        width: 100%;
        height: auto;
        overflow: visible;
    }

    &__pos {
        position: relative;
        display: grid;
        justify-items: center;
        gap: 0.1rem;
        min-width: 3.75rem;
        min-height: 2.75rem;
        padding: 0.4rem 0.55rem;
        border-radius: 0.75rem;
        box-shadow: inset 0 0 0 1px var(--dronobox-line-strong);
        color: var(--dronobox-ink-soft);
        cursor: pointer;
        user-select: none;
        transition:
            box-shadow 0.25s var(--dronobox-ease-soft),
            background-color 0.25s var(--dronobox-ease-soft),
            color 0.25s var(--dronobox-ease-soft),
            transform 0.4s var(--dronobox-ease-out);

        &.is-at-0 {
            grid-area: top;
        }
        &.is-at-90 {
            grid-area: right;
        }
        &.is-at-180 {
            grid-area: bottom;
        }
        &.is-at-270 {
            grid-area: left;
        }
        &:active {
            transform: scale(0.96);
            transition-duration: 0.08s;
        }
        &:has(input:focus-visible) {
            outline: 2px solid var(--dronobox-accent);
            outline-offset: 2px;
        }
        @media (hover: hover) and (pointer: fine) {
            &:hover {
                color: var(--dronobox-ink);
                box-shadow: inset 0 0 0 1px var(--dronobox-ink-faint);
            }
        }
        &.is-picked {
            color: var(--dronobox-ink);
            background: color-mix(in srgb, var(--dronobox-warn) 12%, transparent);
            box-shadow: inset 0 0 0 1px var(--dronobox-warn);
        }
        &.is-wrong .iconify {
            color: var(--dronobox-bad);
        }
        &.is-right .iconify {
            color: var(--dronobox-ok);
        }
        small {
            font-family: var(--dronobox-font-mono);
            font-size: 0.64rem;
            line-height: 1;
            color: var(--dronobox-ink-faint);
        }
    }

    &__deg {
        display: inline-flex;
        align-items: center;
        gap: 0.2rem;
        font-family: var(--dronobox-font-mono);
        font-size: 0.95rem;
        font-variant-numeric: tabular-nums;

        .iconify {
            width: 0.95rem;
            height: 0.95rem;
        }
    }

    &__ring {
        fill: none;
        stroke: var(--dronobox-line-strong);
    }
    &__ticks {
        stroke: var(--dronobox-ink-faint);
        stroke-width: 1.5;
    }
    &__arms {
        stroke: var(--dronobox-line-strong);
        stroke-width: 4;
        stroke-linecap: round;
    }
    &__prop {
        fill: none;
        stroke: var(--dronobox-line-strong);
        stroke-dasharray: 3 3;
    }
    &__body {
        fill: var(--dronobox-panel-raised);
        stroke: var(--dronobox-line-strong);
    }
    &__nose {
        fill: none;
        stroke: var(--dronobox-accent);
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    &__nose-label {
        fill: var(--dronobox-accent);
        font-family: var(--dronobox-font-mono);
        font-size: 7px;
        text-anchor: middle;
    }
    &__board {
        fill: var(--dronobox-bg-0);
        stroke: var(--dronobox-ink-faint);
    }
    &__needle {
        transition: transform 0.5s var(--dronobox-ease-out);

        path:first-child {
            stroke: var(--dronobox-warn);
            stroke-width: 3.5;
            stroke-linecap: round;
        }
        path:last-child {
            fill: var(--dronobox-warn);
        }
        @media (prefers-reduced-motion: reduce) {
            transition: none;
        }
    }

    &__verdict {
        display: flex;
        align-items: flex-start;
        gap: 0.55rem;
        min-height: 2.9em;
        margin: 0;
        font-weight: 560;
        line-height: 1.45;
        color: var(--dronobox-ink);

        .iconify {
            flex: none;
            width: 1.25rem;
            height: 1.25rem;
            margin-top: 0.1rem;
        }
        &.is-idle {
            font-weight: 500;
            color: var(--dronobox-ink-soft);

            .iconify {
                color: var(--dronobox-ink-faint);
            }
        }
        &.is-warn .iconify {
            color: var(--dronobox-warn);
        }
        &.is-bad .iconify {
            color: var(--dronobox-bad);
        }
        &.is-ok .iconify {
            color: var(--dronobox-ok);
        }
    }

    &__save {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem 0.9rem;

        p {
            flex: 1 1 12rem;
            margin: 0;
            font-size: 0.85rem;
            line-height: 1.45;
            color: var(--dronobox-ink-faint);
        }
    }

    &__relevel {
        display: grid;
        gap: 0.2rem;
        padding: 0.7rem 0.85rem 0.8rem;
        border-radius: 0.75rem;
        background: var(--dronobox-bg-2);
        box-shadow: inset 0 0 0 1px var(--dronobox-line);

        i {
            order: 3;
            height: 3px;
            margin-top: 0.4rem;
            border-radius: 999px;
            background: linear-gradient(var(--dronobox-accent), var(--dronobox-accent)) 0 0 /
                calc(var(--fill, 0) * 100%) 100% no-repeat var(--dronobox-line-strong);
        }
        strong {
            font-size: 0.92rem;
        }
        span {
            font-size: 0.88rem;
            color: var(--dronobox-ink-soft);
        }
    }
}
</style>
