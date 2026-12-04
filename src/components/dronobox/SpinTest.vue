<template>
    <div class="spin-test">
        <div class="spin-test__lock" :class="{ 'is-on': unlocked }">
            <UIcon :name="unlocked ? 'i-lucide-zap' : 'i-lucide-lock'" />
            <div>
                <strong>{{ unlocked ? $t("dronobox:motorsOn") : $t("dronobox:motorsOff") }}</strong>
                <span>{{ $t("dronobox:motorsEnableHelp") }}</span>
            </div>
            <USwitch
                :model-value="unlocked"
                size="xl"
                :disabled="!ready"
                :aria-label="$t('dronobox:motorsEnable')"
                @update:model-value="emit('update:unlocked', $event)"
            />
        </div>

        <div class="spin-test__main">
            <MotorMap
                :motors="motors"
                :checks="checks"
                :selected="selected"
                :spinning="spinning"
                :reveal-all="revealAll"
                @select="emit('select', $event)"
            />
            <div v-if="selected !== null && kitMotor" class="spin-test__panel">
                <p class="spin-test__which">
                    <strong>M{{ selected }}</strong>
                    {{ $t(`dronobox:pos${kitMotor.position.charAt(0).toUpperCase()}${kitMotor.position.slice(1)}`) }}
                </p>

                <template v-if="check?.answer == null">
                    <SpinThrottle
                        :key="selected"
                        :label="$t('dronobox:spinSlide', { n: selected })"
                        :max-label="`${MAX_PERCENT}%`"
                        :disabled="!unlocked"
                        @level="onLevel"
                    />
                    <p class="spin-test__hint">
                        {{ unlocked ? $t("dronobox:spinLetGo") : $t("dronobox:motorsUnlockFirst") }}
                    </p>
                    <Transition name="dbx-fade">
                        <div v-if="watched.has(selected)" class="spin-test__question">
                            <p>{{ $t("dronobox:motorsQuestion") }}</p>
                            <div class="spin-test__answers">
                                <button type="button" @click="emit('answer', 'cw')">
                                    <UIcon name="i-lucide-rotate-cw" />
                                    {{ $t("dronobox:motorsCw") }}
                                </button>
                                <button type="button" @click="emit('answer', 'ccw')">
                                    <UIcon name="i-lucide-rotate-ccw" />
                                    {{ $t("dronobox:motorsCcw") }}
                                </button>
                            </div>
                        </div>
                    </Transition>
                </template>

                <div v-else class="spin-test__result">
                    <p v-if="check.correct" class="dbx__note is-ok">
                        <UIcon name="i-lucide-check-circle-2" />
                        {{ $t("dronobox:motorsCorrect", { n: selected }) }}
                    </p>
                    <template v-else>
                        <p class="dbx__note is-bad">
                            <UIcon name="i-lucide-circle-x" />
                            {{ $t("dronobox:motorsWrong", { n: selected }) }}
                        </p>
                        <UButton
                            color="neutral"
                            variant="outline"
                            icon="i-lucide-refresh-ccw"
                            :label="$t('dronobox:motorsRetry')"
                            @click="retry"
                        />
                    </template>
                </div>
            </div>
        </div>

        <footer class="dbx__actions">
            <span class="dbx__count">
                {{ $t("dronobox:motorsProgress", { done: correctCount, total: motors.length }) }}
            </span>
            <UButton
                size="lg"
                trailing-icon="i-lucide-arrow-right"
                :disabled="correctCount < motors.length && !canSkip"
                :label="$t('dronobox:motorsDone')"
                @click="emit('finish')"
            />
        </footer>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import MotorMap from "./MotorMap.vue";
import SpinThrottle from "./SpinThrottle.vue";
import { DRONOBOX_KIT, type KitMotor, type SpinDirection } from "@/dronobox/kit";
import type { MotorCheck } from "@/stores/dronobox";

/**
 * The real motor test: pick a motor on the map, hold the slider to spin it, then say which way it
 * turned. The question only appears once the motor has really run for a moment, so it cannot be
 * answered without looking.
 */

const props = defineProps<{
    motors: readonly KitMotor[];
    checks: Record<number, MotorCheck>;
    selected: number | null;
    spinning: number | null;
    /** The motor test switch (Betaflight's "I understand the risks"). */
    unlocked: boolean;
    /** Motor settings have loaded, so the test can be switched on. */
    ready: boolean;
    revealAll: boolean;
    canSkip: boolean;
}>();

const emit = defineEmits<{
    "update:unlocked": [value: boolean];
    select: [number: number];
    /** Spin the selected motor at this share of the test throttle; 0 stops it. */
    level: [number: number, value: number];
    answer: [direction: SpinDirection];
    retry: [number: number];
    finish: [];
}>();

/** Full slider travel, as throttle: the kit's motor test offset over the 1000-step range. */
const MAX_PERCENT = DRONOBOX_KIT.motorTestOffset / 10;
/** Held at least this far for this long counts as having watched the motor turn. */
const WATCH_LEVEL = 0.5;
const WATCH_MS = 600;

const kitMotor = computed(() => props.motors.find((motor) => motor.number === props.selected));
const check = computed(() => (props.selected === null ? null : props.checks[props.selected]));
const correctCount = computed(() => Object.values(props.checks).filter((c) => c.correct).length);

const watched = ref(new Set<number>());
let spinningSince: number | null = null;

function onLevel(value: number): void {
    const motor = props.selected;
    if (motor === null) return;
    emit("level", motor, value);
    const now = performance.now();
    if (value >= WATCH_LEVEL) {
        spinningSince ??= now;
    } else if (spinningSince !== null) {
        if (now - spinningSince >= WATCH_MS) {
            watched.value = new Set([...watched.value, motor]);
        }
        spinningSince = null;
    }
}

function retry(): void {
    if (props.selected === null) return;
    const remaining = new Set(watched.value);
    remaining.delete(props.selected);
    watched.value = remaining;
    emit("retry", props.selected);
}
</script>

<style lang="less">
.spin-test {
    display: grid;
    gap: 1.1rem;

    &__lock {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        align-items: center;
        gap: 0.85rem;
        padding: 0.8rem 1rem;
        border-radius: 1rem;
        background: var(--dronobox-panel);
        box-shadow: inset 0 0 0 1px var(--dronobox-line);
        transition: box-shadow 0.3s var(--dronobox-ease-soft);

        > .iconify {
            width: 1.3rem;
            height: 1.3rem;
            color: var(--dronobox-ink-faint);
        }
        div {
            display: grid;
            gap: 0.1rem;
        }
        strong {
            font-size: 0.95rem;
        }
        span {
            font-size: 0.8rem;
            color: var(--dronobox-ink-faint);
        }
        &.is-on {
            background: color-mix(in srgb, var(--dronobox-warn) 10%, transparent);
            box-shadow: inset 0 0 0 1.5px var(--dronobox-warn);

            > .iconify {
                color: var(--dronobox-warn);
            }
        }
        // The switch in the motor test's own warning colour, on the dark stage.
        button[role="switch"] {
            background: var(--dronobox-line-strong);
            box-shadow: inset 0 0 0 1px var(--dronobox-ink-faint);
        }
        button[role="switch"][data-state="checked"] {
            background: var(--dronobox-warn);
            box-shadow: none;
        }
        button[role="switch"] [data-slot="thumb"] {
            background: var(--dronobox-ink);
        }
        button[role="switch"][data-state="checked"] [data-slot="thumb"] {
            background: var(--dronobox-on-accent);
        }
    }

    &__main {
        display: grid;
        grid-template-columns: minmax(0, 12rem) minmax(0, 1fr);
        align-items: start;
        gap: 1.25rem;

        .dronobox-motor-map {
            max-width: 12rem;
        }
    }
    &__panel {
        display: grid;
        gap: 0.7rem;
    }
    &__which {
        display: flex;
        align-items: baseline;
        gap: 0.5rem;
        margin: 0;
        color: var(--dronobox-ink-soft);

        strong {
            font-family: var(--dronobox-font-mono);
            font-size: 1.5rem;
            color: var(--dronobox-ink);
        }
    }
    &__hint {
        margin: -0.2rem 0 0;
        font-size: 0.82rem;
        color: var(--dronobox-ink-faint);
    }
    &__question {
        display: grid;
        gap: 0.5rem;
        padding-top: 0.6rem;
        border-top: 1px solid var(--dronobox-line);

        p {
            margin: 0;
            font-weight: 600;
        }
    }
    &__answers {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.5rem;

        button {
            display: grid;
            justify-items: center;
            gap: 0.35rem;
            padding: 0.8rem 0.5rem;
            border: 0;
            border-radius: 0.85rem;
            background: var(--dronobox-bg-2);
            box-shadow: inset 0 0 0 1px var(--dronobox-line-strong);
            color: var(--dronobox-ink);
            font: inherit;
            font-size: 0.85rem;
            font-weight: 600;
            cursor: pointer;
            transition: box-shadow 0.2s var(--dronobox-ease-soft);

            .iconify {
                width: 1.8rem;
                height: 1.8rem;
                color: var(--dronobox-accent);
            }
            &:hover,
            &:focus-visible {
                box-shadow: inset 0 0 0 1.5px var(--dronobox-accent);
            }
        }
    }
    &__result {
        display: grid;
        gap: 0.6rem;
        justify-items: start;
    }

    @media (max-width: 560px) {
        &__main {
            grid-template-columns: 1fr;
            justify-items: center;
        }
        &__panel {
            width: 100%;
        }
    }
}
</style>
