<template>
    <div class="direction-puzzle">
        <div class="direction-puzzle__board">
            <MotorMap
                :motors="motors"
                :checks="{}"
                :selected="null"
                :spinning="null"
                :directions="dirs"
                :twist="net"
                :disabled="flying"
                @select="emit('flip', $event)"
            />
            <div class="direction-puzzle__side">
                <div class="direction-puzzle__tally">
                    <span class="is-cw">
                        <UIcon name="i-lucide-rotate-cw" />
                        <strong>{{ cwCount }}</strong>
                        {{ $t("dronobox:motorsCw") }}
                    </span>
                    <span class="is-ccw">
                        <UIcon name="i-lucide-rotate-ccw" />
                        <strong>{{ motors.length - cwCount }}</strong>
                        {{ $t("dronobox:motorsCcw") }}
                    </span>
                </div>
                <div class="direction-puzzle__twist" :style="{ '--twist': net / motors.length }">
                    <span>{{ $t("dronobox:twistLabel") }}</span>
                    <div class="direction-puzzle__track"><i></i></div>
                    <strong :class="{ 'is-ok': net === 0 }">{{ $t(`dronobox:twist_${twist}`) }}</strong>
                </div>
            </div>
        </div>

        <Transition name="dbx-fade" mode="out-in">
            <p
                v-if="flying || landed"
                :key="outcome"
                class="dbx__note"
                :class="outcome === 'stable' ? 'is-ok' : 'is-warn'"
            >
                <UIcon :name="outcome === 'stable' ? 'i-lucide-check-circle-2' : 'i-lucide-triangle-alert'" />
                <span>
                    {{ $t(`dronobox:sandbox_${outcome}`) }}
                    <template v-if="hint">{{ $t(`dronobox:sandboxHint_${hint}`) }}</template>
                </span>
            </p>
        </Transition>

        <section class="dbx__why">
            <h2>{{ $t("dronobox:whyTitle") }}</h2>
            <p>{{ $t("dronobox:motorsWhy") }}</p>
        </section>

        <footer class="dbx__actions">
            <UButton
                size="lg"
                :color="stableFlown && !flying ? 'neutral' : 'primary'"
                :variant="flying || stableFlown ? 'outline' : 'solid'"
                :icon="flying ? 'i-lucide-arrow-down-to-line' : 'i-lucide-arrow-up-from-line'"
                :label="flying ? $t('dronobox:sandboxLand') : $t('dronobox:sandboxTakeOff')"
                @click="emit('toggle')"
            />
            <UButton
                v-if="stableFlown || canSkip"
                size="lg"
                trailing-icon="i-lucide-arrow-right"
                :label="$t('dronobox:next')"
                @click="emit('finish')"
            />
        </footer>
    </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import MotorMap from "./MotorMap.vue";
import type { KitMotor, SpinDirection } from "@/dronobox/kit";
import type { SandboxOutcome } from "@/dronobox/sandbox";

/**
 * The direction puzzle: every motor starts clockwise, so the first take-off spins. Tapping a motor
 * flips it; the arrows round the body and the meter show the twist the props put on the frame.
 */

const props = defineProps<{
    motors: readonly KitMotor[];
    dirs: Record<number, SpinDirection>;
    flying: boolean;
    landed: boolean;
    outcome: SandboxOutcome;
    hint: string | null;
    stableFlown: boolean;
    canSkip: boolean;
}>();

const emit = defineEmits<{
    flip: [number: number];
    toggle: [];
    finish: [];
}>();

const cwCount = computed(() => props.motors.filter((m) => props.dirs[m.number] === "cw").length);
/** Clockwise props minus counter-clockwise ones. */
const net = computed(() => 2 * cwCount.value - props.motors.length);
// Props turning clockwise twist the frame counter-clockwise, and the other way round.
const twist = computed(() => (net.value === 0 ? "balanced" : net.value > 0 ? "ccw" : "cw"));
</script>

<style lang="less">
.direction-puzzle {
    display: grid;
    gap: 1.1rem;

    &__board {
        display: grid;
        grid-template-columns: minmax(0, 15rem) minmax(0, 1fr);
        align-items: center;
        gap: 1.25rem;

        .dronobox-motor-map {
            max-width: 15rem;
        }
    }
    &__side {
        display: grid;
        gap: 1rem;
    }
    &__tally {
        display: grid;
        gap: 0.4rem;

        span {
            display: flex;
            align-items: center;
            gap: 0.45rem;
            font-size: 0.88rem;
            color: var(--dronobox-ink-soft);
        }
        strong {
            font-family: var(--dronobox-font-mono);
            font-size: 1.15rem;
            color: var(--dronobox-ink);
        }
        .iconify {
            width: 1.1rem;
            height: 1.1rem;
        }
        .is-cw .iconify {
            color: var(--dronobox-cw);
        }
        .is-ccw .iconify {
            color: var(--dronobox-ccw);
        }
    }
    &__twist {
        --twist: 0;
        display: grid;
        gap: 0.4rem;

        > span {
            font-family: var(--dronobox-font-mono);
            font-size: 0.7rem;
            color: var(--dronobox-ink-faint);
        }
        strong {
            font-size: 0.95rem;
            line-height: 1.3;

            &.is-ok {
                color: var(--dronobox-ok);
            }
        }
    }
    // A centre-zero meter: the dot slides left for a clockwise twist, right for counter-clockwise.
    &__track {
        position: relative;
        height: 0.4rem;
        border-radius: 999px;
        background: var(--dronobox-line-strong);

        &::after {
            content: "";
            position: absolute;
            left: 50%;
            top: -0.25rem;
            bottom: -0.25rem;
            width: 1px;
            background: var(--dronobox-ink-faint);
        }
        i {
            position: absolute;
            top: 50%;
            left: calc(50% + var(--twist) * 50%);
            width: 1rem;
            height: 1rem;
            margin: -0.5rem 0 0 -0.5rem;
            border-radius: 999px;
            background: var(--dronobox-button);
            box-shadow: 0 0 0 3px var(--dronobox-bg-0);
            transition: left 0.35s var(--dronobox-ease-out);
        }
    }

    @media (max-width: 560px) {
        &__board {
            grid-template-columns: 1fr;
            justify-items: center;
        }
        &__side {
            width: 100%;
        }
    }
}
</style>
