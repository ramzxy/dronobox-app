<template>
    <div class="gyro-lesson">
        <div class="gyro-lesson__axes" role="group" :aria-label="$t('dronobox:exploreAxes')">
            <button
                v-for="axis in GYRO_AXES"
                :key="axis"
                type="button"
                class="gyro-lesson__axis"
                :class="[
                    `is-${axis}`,
                    {
                        'is-moving': Math.abs(rates[axis]) > 12,
                        'is-done': axisDone(axis),
                        'is-demo': demoAxis === axis,
                    },
                ]"
                :style="{ '--level': Math.min(1, Math.abs(rates[axis]) / 120) }"
                :aria-pressed="demoAxis === axis"
                @click="emit('showAxis', axis)"
                @keydown.left.prevent="emit('turn', -5)"
                @keydown.down.prevent="emit('turn', -5)"
                @keydown.right.prevent="emit('turn', 5)"
                @keydown.up.prevent="emit('turn', 5)"
            >
                <span class="gyro-lesson__axis-head">
                    <svg viewBox="0 0 28 28" aria-hidden="true">
                        <template v-if="axis === 'roll'">
                            <path d="M 4 18 L 24 14" class="is-body" />
                            <path d="M 6 10 A 9 9 0 0 1 22 9" class="is-turn" />
                            <path d="M 19.5 6.5 L 22 9 L 18.7 10" class="is-turn" />
                        </template>
                        <template v-else-if="axis === 'pitch'">
                            <path d="M 5 13 L 23 18" class="is-body" />
                            <circle cx="23" cy="18" r="1.8" class="is-nose" />
                            <path d="M 7 8 A 9 9 0 0 1 22 9" class="is-turn" />
                            <path d="M 19.5 6.5 L 22 9 L 18.7 10" class="is-turn" />
                        </template>
                        <template v-else>
                            <path d="M 9 9 L 19 19 M 19 9 L 9 19" class="is-body" />
                            <path d="M 14 3 A 11 11 0 1 1 3.5 11" class="is-turn" />
                            <path d="M 2 8 L 3.5 11 L 6.6 9.8" class="is-turn" />
                        </template>
                    </svg>
                    {{ $t(`dronobox:${axisKey(axis)}`) }}
                    <UIcon v-if="axisDone(axis)" name="i-lucide-check" />
                </span>
                <strong>
                    {{ Math.round(Math.abs(rates[axis])) }}<small>{{ $t("dronobox:gyroRateUnit") }}</small>
                </strong>
                <span class="gyro-lesson__axis-move">{{ $t(`dronobox:${axisKey(axis)}Move`) }}</span>
                <i class="gyro-lesson__axis-meter"></i>
            </button>
        </div>

        <GyroTrace :history="history" />
        <p class="dbx__hint">{{ demoAxis ? $t("dronobox:axisDemoHint") : $t("dronobox:gyroStillHint") }}</p>

        <section class="gyro-lesson__game" :class="`is-${game.state}`">
            <template v-if="game.state === 'idle' || game.state === 'done'">
                <div class="gyro-lesson__game-intro">
                    <h2>{{ $t("dronobox:gameTitle") }}</h2>
                    <p v-if="game.state === 'done'" class="gyro-lesson__score">
                        {{ $t("dronobox:gameDone", { seconds: game.total.toFixed(1) }) }}
                        <span v-if="game.newBest">{{ $t("dronobox:gameNewBest") }}</span>
                    </p>
                    <p v-else>{{ $t("dronobox:gameLead") }}</p>
                    <p v-if="game.best !== null" class="gyro-lesson__best">
                        {{ $t("dronobox:gameBest", { seconds: game.best.toFixed(1) }) }}
                    </p>
                </div>
                <UButton
                    color="neutral"
                    variant="outline"
                    icon="i-lucide-play"
                    :label="game.state === 'done' ? $t('dronobox:gameAgain') : $t('dronobox:gameStart')"
                    @click="lesson.startGame()"
                />
            </template>
            <template v-else>
                <header class="gyro-lesson__game-bar">
                    <span>{{ $t("dronobox:gameRound", { n: game.index + 1, total: game.rounds.length }) }}</span>
                    <span class="gyro-lesson__clock">{{ game.elapsed.toFixed(1) }} s</span>
                    <UButton
                        size="xs"
                        color="neutral"
                        variant="ghost"
                        :label="$t('dronobox:gameStop')"
                        @click="lesson.stopGame()"
                    />
                </header>
                <div class="gyro-lesson__play">
                    <TiltTarget :tilt="tilt" :target="target" :hold="game.hold" :matched="game.matched" />
                    <div class="gyro-lesson__call" role="status">
                        <strong v-if="game.state === 'countdown'" :key="game.countdown" class="gyro-lesson__count">
                            {{ game.countdown }}
                        </strong>
                        <strong v-else :class="{ 'is-ok': hint === 'hold' }">
                            {{ $t(`dronobox:gameHint_${hint}`) }}
                        </strong>
                        <ol class="gyro-lesson__pips" aria-hidden="true">
                            <li
                                v-for="(round, index) in game.rounds"
                                :key="index"
                                :class="{ 'is-done': index < game.index, 'is-now': index === game.index }"
                            ></li>
                        </ol>
                    </div>
                </div>
            </template>
        </section>

        <section class="dbx__why">
            <h2>{{ $t("dronobox:whyTitle") }}</h2>
            <p>{{ $t("dronobox:gyroWhy") }}</p>
        </section>

        <footer class="dbx__actions">
            <UButton
                size="lg"
                trailing-icon="i-lucide-arrow-right"
                :disabled="!allAxesDone && !canSkip"
                :label="allAxesDone ? $t('dronobox:gyroConfirm') : $t('dronobox:gyroWaiting')"
                @click="emit('next')"
            />
            <span v-if="!allAxesDone" class="dbx__count">
                {{ $t("dronobox:gyroAxesDone", { done: doneCount, total: GYRO_AXES.length }) }}
            </span>
        </footer>
    </div>
</template>

<script setup lang="ts">
import GyroTrace from "./GyroTrace.vue";
import TiltTarget from "./TiltTarget.vue";
import { GYRO_AXES, type GyroAxis, type GyroLesson } from "@/composables/dronobox/useGyroLesson";

const props = defineProps<{
    lesson: GyroLesson;
    /** The axis the model is demonstrating, if any. */
    demoAxis: GyroAxis | null;
    canSkip: boolean;
}>();

const emit = defineEmits<{
    showAxis: [axis: GyroAxis];
    turn: [delta: number];
    next: [];
}>();

// Pulled out so the template unwraps the refs.
const { rates, history, axisDone, doneCount, allAxesDone, game, tilt, target, hint } = props.lesson;

function axisKey(axis: GyroAxis): string {
    return `axis${axis.charAt(0).toUpperCase()}${axis.slice(1)}`;
}
</script>

<style lang="less">
.gyro-lesson {
    display: grid;
    gap: 1rem;

    &__axes {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0.5rem;
    }
    &__axis {
        --axis: var(--dronobox-accent);
        --level: 0;
        position: relative;
        display: grid;
        gap: 0.15rem;
        align-content: start;
        padding: 0.7rem 0.75rem 0.95rem;
        border: 0;
        border-radius: 0.9rem;
        background: transparent;
        box-shadow: inset 0 0 0 1px var(--dronobox-line);
        color: var(--dronobox-ink);
        text-align: left;
        cursor: pointer;
        overflow: hidden;
        transition:
            box-shadow 0.3s var(--dronobox-ease-soft),
            background-color 0.3s var(--dronobox-ease-soft);

        &.is-roll {
            --axis: var(--dronobox-roll);
        }
        &.is-pitch {
            --axis: var(--dronobox-pitch);
        }
        &.is-yaw {
            --axis: var(--dronobox-yaw);
        }
        &:focus-visible {
            outline: 2px solid var(--axis);
            outline-offset: 2px;
        }
        &.is-moving,
        &.is-demo {
            background: color-mix(in srgb, var(--axis) 12%, transparent);
            box-shadow: inset 0 0 0 1.5px var(--axis);
        }
        &.is-done {
            box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--axis) 55%, transparent);
        }

        strong {
            font-family: var(--dronobox-font-mono);
            font-size: 1.35rem;
            font-weight: 600;
            font-variant-numeric: tabular-nums;
            color: var(--axis);

            small {
                margin-left: 0.15rem;
                font-size: 0.7rem;
                font-weight: 500;
                color: var(--dronobox-ink-faint);
            }
        }
    }
    &__axis-head {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        font-size: 0.85rem;
        font-weight: 600;

        svg {
            width: 1.35rem;
            height: 1.35rem;
            flex: none;
        }
        .is-body {
            fill: none;
            stroke: var(--dronobox-ink-soft);
            stroke-width: 2.2;
            stroke-linecap: round;
        }
        .is-nose {
            fill: var(--dronobox-ink-soft);
        }
        .is-turn {
            fill: none;
            stroke: var(--axis);
            stroke-width: 1.8;
            stroke-linecap: round;
            stroke-linejoin: round;
        }
        .iconify {
            margin-left: auto;
            color: var(--axis);
        }
    }
    &__axis-move {
        font-size: 0.75rem;
        line-height: 1.3;
        color: var(--dronobox-ink-faint);
    }
    // The bar at the bottom of a tile shows how fast it is turning right now.
    &__axis-meter {
        position: absolute;
        inset: auto 0 0;
        height: 3px;
        background: var(--axis);
        transform: scaleX(var(--level));
        transform-origin: left;
        transition: transform 0.1s linear;
    }

    &__game {
        display: grid;
        gap: 0.75rem;
        padding: 1rem 1.1rem;
        border-radius: 1rem;
        background: var(--dronobox-panel);
        box-shadow: inset 0 0 0 1px var(--dronobox-line);

        &.is-idle,
        &.is-done {
            grid-template-columns: minmax(0, 1fr) auto;
            align-items: center;
        }
        h2 {
            margin: 0 0 0.25rem;
            font-size: 1.05rem;
            font-weight: 620;
        }
        p {
            margin: 0;
            font-size: 0.9rem;
            line-height: 1.45;
            color: var(--dronobox-ink-soft);
        }
        .gyro-lesson__score {
            color: var(--dronobox-ink);
            font-weight: 600;

            span {
                margin-left: 0.4rem;
                color: var(--dronobox-ok);
            }
        }
        .gyro-lesson__best {
            margin-top: 0.2rem;
            font-family: var(--dronobox-font-mono);
            font-size: 0.75rem;
            color: var(--dronobox-ink-faint);
        }
    }
    &__game-bar {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        font-family: var(--dronobox-font-mono);
        font-size: 0.78rem;
        color: var(--dronobox-ink-soft);

        button {
            margin-left: auto;
        }
    }
    &__clock {
        font-variant-numeric: tabular-nums;
        color: var(--dronobox-ink);
    }
    &__play {
        display: grid;
        grid-template-columns: minmax(0, 15rem) minmax(0, 1fr);
        align-items: center;
        gap: 1.1rem;
    }
    &__call {
        display: grid;
        gap: 0.9rem;

        strong {
            font-size: 1.25rem;
            font-weight: 640;
            line-height: 1.2;
            color: var(--dronobox-pick);

            &.is-ok {
                color: var(--dronobox-ok);
            }
        }
        .gyro-lesson__count {
            font-family: var(--dronobox-font-mono);
            font-size: 2.75rem;
            color: var(--dronobox-ink);
            animation: gyro-lesson-count 0.7s var(--dronobox-ease-out);
        }
    }
    &__pips {
        display: flex;
        gap: 0.3rem;
        margin: 0;
        padding: 0;
        list-style: none;

        li {
            width: 1.1rem;
            height: 0.35rem;
            border-radius: 999px;
            background: var(--dronobox-line-strong);

            &.is-done {
                background: var(--dronobox-ok);
            }
            &.is-now {
                background: var(--dronobox-pick);
            }
        }
    }

    @media (max-width: 520px) {
        &__play {
            grid-template-columns: 1fr;
            justify-items: center;
        }
    }
    @media (prefers-reduced-motion: reduce) {
        &__call .gyro-lesson__count {
            animation: none;
        }
    }
}

@keyframes gyro-lesson-count {
    from {
        opacity: 0;
        transform: scale(1.4);
    }
}
</style>
