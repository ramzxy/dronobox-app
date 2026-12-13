<!--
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
-->
<template>
    <div class="workshop dark dronobox-backdrop">
        <header class="workshop__header">
            <button
                type="button"
                class="workshop__brand"
                :aria-label="$t('dronobox:logoByline') + ' · ' + $t('dronobox:buildOverview')"
                @click="navigate(-1)"
            >
                <DronoBoxLogo />
                <small>{{ $t("dronobox:welcomeModel") }}</small>
            </button>
            <nav :aria-label="$t('dronobox:stepsLabel')">
                <button type="button" :aria-current="!step && !setup ? 'step' : undefined" @click="navigate(-1)">
                    {{ $t("dronobox:buildOverview") }}
                </button>
                <button
                    type="button"
                    :aria-current="step && !setup ? 'step' : undefined"
                    @click="navigate(Math.max(resume, 0))"
                >
                    {{ $t("dronobox:buildAssembly") }}
                </button>
                <button type="button" :aria-current="setup ? 'step' : undefined" @click="connect">
                    {{ $t("dronobox:buildConnect") }}
                </button>
            </nav>
            <div class="workshop__utility">
                <button type="button" :aria-label="$t('dronobox:welcomeLanguage')" @click="switchLanguage">
                    <UIcon name="i-lucide-globe" />{{ language === "nl" ? "NL" : "EN" }}
                </button>
                <button
                    v-if="!review"
                    type="button"
                    :aria-label="$t('dronobox:instructorMenu')"
                    :title="$t('dronobox:instructorMenu')"
                    @click="$emit('instructor')"
                >
                    <UIcon name="i-lucide-graduation-cap" />
                </button>
                <button v-else type="button" :aria-label="$t('dronobox:buildBack')" @click="connect">
                    <UIcon name="i-lucide-x" />
                </button>
            </div>
        </header>
        <div class="workshop__main">
            <section class="workshop__panel">
                <div ref="copy" class="workshop__copy">
                    <template v-if="setup">
                        <slot />
                    </template>
                    <template v-else-if="!step">
                        <h1>{{ $t("dronobox:buildTitle") }}</h1>
                        <p>{{ $t("dronobox:buildLead") }}</p>
                        <ol class="workshop__chapters">
                            <li v-for="(chapter, i) of chapters" :key="chapter">
                                <button
                                    type="button"
                                    @click="navigate(assemblySteps.findIndex((item) => item.chapter === chapter))"
                                >
                                    <UIcon :name="icons[i]" />
                                    <strong>{{ $t("dronobox:build" + chapter) }}</strong>
                                    <small>{{
                                        $t("dronobox:buildSteps", {
                                            n: assemblySteps.filter((item) => item.chapter === chapter).length,
                                        })
                                    }}</small>
                                    <UIcon name="i-lucide-chevron-right" />
                                </button>
                            </li>
                        </ol>
                    </template>
                    <template v-else>
                        <div class="workshop__chapter">
                            <button type="button" @click="navigate(-1)">
                                <UIcon name="i-lucide-list" />{{ $t("dronobox:build" + step.chapter) }}
                            </button>
                            <span>{{ $t("dronobox:buildGroup", { n: index + 1, total: assemblySteps.length }) }}</span>
                        </div>
                        <div class="workshop__rail">
                            <button
                                v-for="(item, i) in assemblySteps"
                                :key="item.id"
                                type="button"
                                :class="{ 'is-seen': i <= index }"
                                :aria-label="$t('dronobox:build' + item.id + 'Title')"
                                :title="$t('dronobox:build' + item.id + 'Title')"
                                :aria-current="i === index ? 'step' : undefined"
                                @click="navigate(i)"
                            ></button>
                        </div>
                        <div :key="step.id" aria-live="polite">
                            <h1>{{ $t("dronobox:build" + step.id + "Title") }}</h1>
                            <p>{{ $t("dronobox:build" + step.id + "Text") }}</p>
                        </div>
                        <section v-if="step.parts.length" class="workshop__parts">
                            <h2>{{ $t("dronobox:buildParts") }}</h2>
                            <ul>
                                <li v-for="[part, n] in step.parts" :key="part">
                                    <span>{{ n }}×</span>{{ $t("dronobox:build" + part) }}
                                </li>
                            </ul>
                        </section>
                        <p v-if="step.id === 'Sort' || step.id === 'Route' || wiring" class="workshop__note">
                            <UIcon name="i-lucide-info" />{{
                                $t(
                                    step.id === "Sort" || step.id === "Route"
                                        ? "dronobox:buildRepeat"
                                        : "dronobox:buildHint",
                                )
                            }}
                        </p>
                        <section v-if="step.id === 'Done'" class="workshop__trace">
                            <h2>{{ $t("dronobox:traceTitle") }}</h2>
                            <div>
                                <button
                                    v-for="choice in circuits"
                                    :key="choice"
                                    type="button"
                                    :aria-pressed="choice === (circuit ?? 'Frame')"
                                    @click="trace(choice === 'Frame' ? undefined : choice)"
                                >
                                    {{ $t("dronobox:trace" + choice) }}
                                </button>
                            </div>
                            <p aria-live="polite">{{ $t("dronobox:trace" + (circuit ?? "Frame") + "Text") }}</p>
                        </section>
                        <div class="workshop__photos">
                            <button
                                v-for="fig of step.figures"
                                :key="fig"
                                type="button"
                                :aria-label="$t('dronobox:buildOpen') + ' ' + fig"
                                @click="showPhoto(fig)"
                            >
                                <img :src="photoUrl(fig)" alt="" /><span
                                    >{{ $t("dronobox:buildPhoto") }} {{ fig }} <UIcon name="i-lucide-expand"
                                /></span>
                            </button>
                        </div>
                    </template>
                </div>
                <footer v-if="!setup" class="workshop__actions">
                    <button
                        v-if="step"
                        type="button"
                        class="workshop__back"
                        :aria-label="$t('dronobox:buildBack')"
                        @click="navigate(index - 1)"
                    >
                        <UIcon name="i-lucide-arrow-left" />
                    </button>
                    <button class="workshop__next" type="button" @click="advance">
                        {{
                            $t(
                                "dronobox:build" +
                                    (step
                                        ? index === assemblySteps.length - 1
                                            ? "Finish"
                                            : "Forward"
                                        : resume >= 0
                                          ? "Continue"
                                          : "Start"),
                            )
                        }}
                        <UIcon name="i-lucide-arrow-right" />
                    </button>
                    <button v-if="!step" type="button" class="workshop__skip" @click="connect">
                        {{ $t(review ? "dronobox:buildBack" : "dronobox:buildReady") }}
                    </button>
                </footer>
            </section>
            <KitStageView
                ref="stage"
                class="workshop__stage"
                @chapter="openChapter"
                @framed="framed"
                :input="{ shot: 'hero', build: setup ? { id: 'Done', spread: 0, angle: 'auto' } : build }"
            >
                <div v-if="!setup" class="workshop__views" @pointerdown.stop>
                    <button
                        v-for="mode of modes"
                        :key="mode.id"
                        type="button"
                        :aria-pressed="angle === mode.id"
                        :aria-label="$t('dronobox:build' + mode.text)"
                        :title="$t('dronobox:build' + mode.text)"
                        @click="setAngle(mode.id)"
                    >
                        <UIcon :name="mode.icon" /><span>{{ $t("dronobox:build" + mode.text) }}</span>
                    </button>
                </div>
                <div
                    v-if="!setup && !circuit && step?.id !== 'Four'"
                    class="workshop__player"
                    @pointerdown.stop
                    @wheel.stop
                >
                    <button
                        class="workshop__play"
                        type="button"
                        :title="$t(playing ? 'dronobox:buildPause' : 'dronobox:buildPlay')"
                        :aria-label="$t(playing ? 'dronobox:buildPause' : 'dronobox:buildPlay')"
                        @click="play"
                    >
                        <UIcon
                            :name="
                                playing ? 'i-lucide-pause' : spread < 0.015 ? 'i-lucide-rotate-ccw' : 'i-lucide-play'
                            "
                        />
                        <span>{{
                            $t(
                                playing
                                    ? "dronobox:buildPause"
                                    : spread < 0.015
                                      ? "dronobox:buildReplay"
                                      : "dronobox:buildWatch",
                            )
                        }}</span>
                    </button>
                    <div>
                        <input
                            class="appearance-none"
                            type="range"
                            min="0"
                            max="1"
                            step="0.005"
                            :value="1 - spread"
                            :style="{ '--progress': (1 - spread) * 100 + '%' }"
                            :aria-label="$t('dronobox:buildPosition')"
                            @input="scrub"
                        />
                        <div v-if="action.label" class="workshop__cue">
                            <button
                                v-if="action.count > 1"
                                type="button"
                                :disabled="action.index === 0"
                                :title="$t('dronobox:cuePrev')"
                                :aria-label="$t('dronobox:cuePrev')"
                                @click="jump(-1)"
                            >
                                <UIcon name="i-lucide-chevron-left" />
                            </button>
                            <span aria-live="polite">{{
                                $t("dronobox:cue" + action.label, { n: action.index + 1, total: action.count })
                            }}</span>
                            <button
                                v-if="action.count > 1"
                                type="button"
                                :disabled="action.index === action.count - 1"
                                :title="$t('dronobox:cueNext')"
                                :aria-label="$t('dronobox:cueNext')"
                                @click="jump(1)"
                            >
                                <UIcon name="i-lucide-chevron-right" />
                            </button>
                        </div>
                        <div v-else>
                            <button
                                type="button"
                                @click="
                                    stop();
                                    spread = 1;
                                "
                            >
                                {{ $t("dronobox:buildSeparate") }}
                            </button>
                            <button
                                type="button"
                                @click="
                                    stop();
                                    spread = 0;
                                "
                            >
                                {{ $t("dronobox:buildFit") }}
                            </button>
                        </div>
                    </div>
                </div>
                <span v-if="!setup" class="workshop__rotate"
                    ><UIcon name="i-lucide-rotate-3d" />{{ $t("dronobox:buildMove") }}</span
                >
            </KitStageView>
        </div>
        <dialog
            ref="modal"
            class="workshop__dialog"
            :aria-label="$t('dronobox:buildPhoto')"
            @click.self="modal?.close()"
        >
            <template v-if="step">
                <header>
                    <span>{{ $t("dronobox:buildSource", { figure: photo, page: figurePages[photo] }) }}</span>
                    <button type="button" :aria-label="$t('dronobox:buildClose')" @click="modal?.close()">
                        <UIcon name="i-lucide-x" />
                    </button>
                </header>
                <img :src="photoUrl(photo)" :alt="$t('dronobox:build' + step.id + 'Title')" />
                <div>
                    <button
                        v-if="step.figures.length > 1"
                        type="button"
                        :aria-label="$t('dronobox:buildPrevious')"
                        @click="cyclePhoto(-1)"
                    >
                        <UIcon name="i-lucide-arrow-left" />
                    </button>
                    <p>{{ $t("dronobox:build" + step.id + "Text") }}</p>
                    <button
                        v-if="step.figures.length > 1"
                        type="button"
                        :aria-label="$t('dronobox:buildNext')"
                        @click="cyclePhoto(1)"
                    >
                        <UIcon name="i-lucide-arrow-right" />
                    </button>
                </div>
            </template>
        </dialog>
    </div>
</template>
<script setup lang="ts">
import { ref, computed, nextTick } from "vue";
import { i18n } from "@/js/localization";
import { assemblySteps, chapters, figurePages } from "@/dronobox/assembly";
import { useAssembly } from "@/composables/dronobox/useAssembly";
import DronoBoxLogo from "./DronoBoxLogo.vue";
import KitStageView from "./KitStageView.vue";

const props = defineProps<{ review?: boolean; startAtSetup?: boolean }>();
const emit = defineEmits<{ instructor: []; return: [] }>();
const circuits = ["Frame", "Power", "Signal", "Motor"] as const;
const { index, step, build, action, jump, trace, circuit, spread, angle, playing, play, stop, go, resume, framed } =
    useAssembly();
const setup = ref(props.startAtSetup ?? false);
const stage = ref<InstanceType<typeof KitStageView>>();
const language = ref(i18n.getCurrentLocale().split("-")[0]);
const modal = ref<HTMLDialogElement>();
const photo = ref(1);
const copy = ref<HTMLElement>();
const icons = ["i-lucide-component", "i-lucide-zap", "i-lucide-cpu", "i-lucide-combine", "i-lucide-circle-check"];
const modes = [
    { id: "auto", icon: "i-lucide-box", text: "Model" },
    { id: "top", icon: "i-lucide-arrow-down-to-line", text: "Top" },
    { id: "bottom", icon: "i-lucide-arrow-up-to-line", text: "Under" },
] as const;
const wiring = computed(
    () => step.value && ["Seat", "Couple", "Main", "Pairs", "Pins", "Plugs", "Signal"].includes(step.value.id),
);
function openChapter(chapter: string) {
    navigate(assemblySteps.findIndex((item) => item.chapter === chapter));
}
function switchLanguage() {
    language.value = language.value === "nl" ? "en" : "nl";
    i18n.changeLanguage(language.value);
}
function setAngle(mode: typeof angle.value) {
    angle.value = mode;
    stage.value?.resetView();
}
function photoUrl(n: number) {
    return `./dronobox/assembly/${n}.jpg`;
}
function showPhoto(n: number) {
    stop();
    photo.value = n;
    modal.value?.showModal();
}
function cyclePhoto(delta: number) {
    const figs: readonly number[] = step.value?.figures ?? [];
    if (!figs.length) return;
    photo.value = figs[(figs.indexOf(photo.value) + delta + figs.length) % figs.length];
}
function scrub(e: Event) {
    stop();
    spread.value = 1 - (e.target as HTMLInputElement).valueAsNumber;
}
function resetScroll() {
    copy.value?.scrollTo({ top: 0 });
    document.getElementById("content")?.scrollTo({ top: 0 });
}
function navigate(i: number) {
    setup.value = false;
    go(i);
    stage.value?.resetView();
    photo.value = step.value?.figures[0] ?? 1;
    void nextTick(resetScroll);
}
function connect() {
    stop();
    if (props.review) {
        emit("return");
        return;
    }
    setup.value = true;
    void nextTick(resetScroll);
}
function advance() {
    if (!step.value) navigate(Math.max(resume.value, 0));
    else if (index.value === assemblySteps.length - 1) connect();
    else navigate(index.value + 1);
}
</script>
<style lang="less">
.workshop {
    --pad: clamp(1.35rem, 3vw, 3.8rem);
    --edge: 1px solid var(--dronobox-line);
    --ui-primary: var(--dronobox-accent);
    width: 100%;
    display: grid;
    grid-template-rows: 4.25rem minmax(0, 1fr);
    height: 100dvh;
    min-height: 30rem;
    color: var(--dronobox-ink);
    background: var(--dronobox-bg-2);
    :where(button:not([data-slot]):not(.kit-stage__label):not([class*="sidebar-connect"])) {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.55rem;
        cursor: pointer;
        font: inherit;
        color: inherit;
        border: 0;
        background: transparent;
        padding: 0;
        &:hover {
            color: var(--dronobox-accent);
        }
    }
    :focus-visible {
        outline: 2px solid var(--dronobox-accent);
        outline-offset: 3px;
    }
    .iconify {
        flex: none;
        width: 1.15rem;
        height: 1.15rem;
    }
    &__header,
    &__utility,
    &__header nav {
        display: flex;
        align-items: center;
    }
    &__header {
        background: var(--dronobox-bg-0);
        border-bottom: var(--edge);
        padding: 0 var(--pad);
        position: relative;
        justify-content: space-between;
        nav {
            position: absolute;
            left: 50%;
            transform: translateX(-50%);
            height: 100%;
            color: var(--dronobox-ink-faint);
            font-size: 0.92rem;
            font-weight: 560;
            gap: 2rem;
            button {
                height: 100%;
                position: relative;
            }
            button[aria-current="step"] {
                color: var(--dronobox-ink);
                &::after {
                    content: "";
                    position: absolute;
                    inset: auto 0 0;
                    height: 2px;
                    background: var(--dronobox-accent);
                }
            }
        }
    }
    &__brand {
        min-height: 2.75rem;
        small {
            padding-left: 1rem;
            margin-left: 0.25rem;
            border-left: 1px solid var(--dronobox-line-strong);
            font-size: 0.92rem;
            font-weight: 560;
            line-height: 1.65rem;
            color: var(--dronobox-ink-soft);
        }
    }
    @media (max-width: 960px) {
        &__brand small {
            display: none;
        }
        &__brand {
            --team-logo-height: 2rem;
        }
    }
    &__utility {
        font-size: 0.8rem;
        color: var(--dronobox-ink-soft);
        gap: 1.4rem;
        button {
            min-width: 2rem;
            height: 2.5rem;
        }
    }
    &__main {
        display: grid;
        grid-template-columns: clamp(24rem, 35vw, 35rem) minmax(0, 1fr);
        min-height: 0;
    }
    &__panel {
        display: flex;
        flex-direction: column;
        min-height: 0;
        border-right: var(--edge);
        background: var(--dronobox-bg-0);
    }
    &__copy {
        overscroll-behavior: contain;
        padding: clamp(1.5rem, 5vh, 4rem) var(--pad) 1rem;
        overflow: auto;
        scrollbar-width: thin;
        min-height: 0;
        flex: 1;
        h1 {
            font-size: clamp(2.25rem, 3.35vw, 3.55rem);
            line-height: 1.04;
            margin: 0 0 1rem;
        }
        p {
            font-size: 1rem;
            color: var(--dronobox-ink-soft);
            line-height: 1.6;
            margin: 0;
        }
    }
    &__chapters {
        list-style: none;
        padding: 0;
        margin: clamp(1.2rem, 4vh, 3rem) 0 0;
        li + li {
            border-top: var(--edge);
        }
        button {
            width: 100%;
            min-height: clamp(2.95rem, 7.3vh, 4.65rem);
            text-align: left;
            .iconify:first-child {
                color: var(--dronobox-ink-soft);
                margin-right: 0.45rem;
            }
            .iconify:last-child {
                width: 0.95rem;
                color: var(--dronobox-ink-faint);
            }
            &:is(:hover, :focus-visible) .iconify {
                color: var(--dronobox-accent);
            }
        }
        strong {
            font-size: 1.03rem;
            font-weight: 580;
            margin-right: auto;
        }
        small {
            color: var(--dronobox-ink-faint);
            font-size: 0.85rem;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
        }
    }
    &__actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.65rem;
        align-items: center;
        padding: 1rem var(--pad) 1.45rem;
        background: var(--dronobox-bg-0);
        button.workshop__next {
            flex: 1;
            min-height: 3.3rem;
            background: var(--dronobox-accent);
            color: var(--dronobox-on-accent);
            font-weight: 680;
            border-radius: 1rem;
            gap: 1rem;
            &:hover {
                background: var(--dronobox-ink);
            }
        }
        button.workshop__skip {
            width: 100%;
            font-size: 0.87rem;
            color: var(--dronobox-ink-soft);
            min-height: 2rem;
            &:hover {
                color: var(--dronobox-ink);
                text-decoration: underline;
                text-underline-offset: 0.2rem;
            }
        }
        button.workshop__back {
            width: 3.3rem;
            height: 3.3rem;
            border: 1px solid var(--dronobox-line-strong);
            border-radius: 1rem;
        }
    }
    &__chapter {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 0.86rem;
        color: var(--dronobox-accent);
        span:last-child {
            font-variant-numeric: tabular-nums;
            font-size: 0.85rem;
            color: var(--dronobox-ink-soft);
        }
    }
    &__rail {
        display: flex;
        margin: 0.25rem 0 1.6rem;
        button {
            flex: 1;
            height: 1.75rem;
            &::before {
                content: "";
                height: 4px;
                width: calc(100% - 3px);
                border-radius: 1rem;
                background: var(--dronobox-line-strong);
            }
            &.is-seen::before {
                background: var(--dronobox-accent);
            }
            &[aria-current="step"]::before {
                height: 0.5rem;
                background: var(--dronobox-ink);
            }
            &:is(:hover, :focus-visible)::before {
                background: var(--dronobox-ink);
            }
        }
    }
    &__rail + div h1 {
        font-size: clamp(2rem, 3vw, 3rem);
    }
    &__parts {
        margin: 1.6rem 0;
        h2 {
            font-size: 1rem;
            margin: 0 0 0.65rem;
            font-weight: 620;
        }
        ul {
            list-style: none;
            padding: 0;
            margin: 0;
        }
        li {
            display: flex;
            align-items: center;
            gap: 0.9rem;
            font-size: 0.95rem;
            color: var(--dronobox-ink-soft);
            min-height: 1.95rem;
        }
        span {
            min-width: 1.25rem;
            font-family: var(--dronobox-font-mono);
            color: var(--dronobox-ink);
            font-size: 0.85rem;
        }
    }
    p.workshop__note {
        display: flex;
        gap: 0.65rem;
        font-size: 0.87rem;
        line-height: 1.45;
        margin: 1.15rem 0;
        color: var(--dronobox-ink-soft);
        .iconify {
            color: var(--dronobox-accent);
            margin-top: 0.08rem;
        }
    }
    &__photos {
        display: flex;
        gap: 1rem;
        margin: 1.5rem 0 0;
        button {
            flex: 1;
            min-width: 0;
            max-width: 13rem;
            flex-direction: column;
            gap: 0.4rem;
            color: var(--dronobox-ink-soft);
            &:is(:hover, :focus-visible) img {
                outline: 1px solid var(--dronobox-accent);
            }
            img {
                width: 100%;
                height: clamp(6.5rem, 14vh, 9.5rem);
                object-fit: contain;
                background: var(--dronobox-panel);
                border-radius: 0.5rem;
            }
            > span {
                width: 100%;
                display: flex;
                justify-content: space-between;
                align-items: center;
                font-size: 0.82rem;
                font-weight: 540;
                .iconify {
                    width: 0.9rem;
                    height: 0.9rem;
                }
            }
        }
    }
    &__dialog {
        width: min(92vw, 48rem);
        max-height: 92dvh;
        border: var(--edge);
        border-radius: 1rem;
        overflow: auto;
        background: var(--dronobox-panel);
        color: var(--dronobox-ink);
        padding: 0;
        margin: auto;
        &::backdrop {
            background: rgba(0, 0, 0, 0.8);
        }
        header,
        > div {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 0.75rem 1rem;
            gap: 1rem;
        }
        header {
            font-family: var(--dronobox-font-mono);
            font-size: 0.8rem;
        }
        p {
            line-height: 1.5;
            margin: 0;
            font-size: 0.94rem;
        }
        button {
            min-width: 2.7rem;
            height: 2.7rem;
        }
        img {
            display: block;
            width: 100%;
            max-height: 62dvh;
            object-fit: contain;
            background: var(--dronobox-bg-0);
        }
    }
    &__stage {
        min-height: 0;
        isolation: isolate;
        background: radial-gradient(ellipse at 50% 43%, var(--dronobox-studio), var(--dronobox-bg-2) 76%);
        .kit-stage__canvas {
            position: relative;
        }
        .kit-stage__hint {
            visibility: hidden;
        }
        .kit-stage__toolbar {
            z-index: 1;
        }

        .kit-stage__tools {
            background: var(--dronobox-panel);
            box-shadow: 0 0 0 1px var(--dronobox-line-strong);
        }
    }
    &__views,
    &__player {
        z-index: 2;
        display: flex;
        align-items: center;
        position: absolute;
        border-radius: 2rem;
        padding: 0.25rem;
        background: var(--dronobox-chip);
        border: 1px solid var(--dronobox-line-strong);
        cursor: default;
    }
    &__views {
        top: 1.2rem;
        left: 1.2rem;
        button {
            height: 2.5rem;
            min-width: 2.5rem;
            border-radius: 1.5rem;
            span:not(.iconify) {
                display: none;
                font-size: 0.82rem;
            }
            &[aria-pressed="true"] {
                background: var(--dronobox-panel-raised);
                color: var(--dronobox-accent);
                padding: 0 0.9rem;
                span:not(.iconify) {
                    display: inline;
                }
            }
        }
    }
    &__player {
        bottom: clamp(2.6rem, 6.6vh, 5rem);
        left: 50%;
        transform: translateX(-50%);
        width: min(80%, 27rem);
        gap: 1rem;
        padding: 0.7rem 1.25rem 0.7rem 0.75rem;
        border-radius: 1.25rem;
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.22);
        button.workshop__play {
            border-radius: 0.85rem;
            background: var(--dronobox-panel-raised);
            padding: 0 0.9rem;
            font-weight: 580;
            font-size: 0.86rem;
            min-width: 5.75rem;
            height: 2.75rem;
            color: var(--dronobox-accent);
        }
        > div {
            flex: 1;
            min-width: 0;
        }
        > div > div {
            display: flex;
            justify-content: space-between;
            font-size: 0.75rem;
            color: var(--dronobox-ink-soft);
        }
        input {
            cursor: pointer;
            appearance: none;
            width: 100%;
            height: 1.4rem;
            display: block;
            margin: 0;
            border: 0;
            padding: 0;
            background-color: transparent;
            background-image: linear-gradient(
                to right,
                var(--dronobox-accent) var(--progress),
                var(--dronobox-line-strong) var(--progress)
            );
            background-position: center;
            background-size: 100% 4px;
            background-repeat: no-repeat;
            &::-webkit-slider-thumb {
                appearance: none;
                width: 0.9rem;
                height: 0.9rem;
                border-radius: 50%;
                background: var(--dronobox-ink);
                box-shadow: 0 0 0 3px var(--dronobox-studio);
            }
        }
    }
    &__player > div > div.workshop__cue {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 0.84rem;
        line-height: 1.2;
        font-variant-numeric: tabular-nums;
        color: var(--dronobox-ink);
        span:only-child {
            margin: auto;
        }
        button {
            width: 2.1rem;
            min-height: 1.8rem;
            flex: none;
            color: var(--dronobox-accent);
            &:disabled {
                opacity: 0.38;
                cursor: default;
            }
        }
    }
    &__trace {
        margin-block: 1.4rem;
        > div {
            display: flex;
            flex-wrap: wrap;
            gap: 0.25rem;
            margin: 0.65rem 0;
        }
        button {
            border-radius: 0.5rem;
            padding: 0.55rem 0.7rem;
            color: var(--dronobox-ink-soft);
            font-size: 0.88rem;
            &[aria-pressed="true"] {
                background: var(--dronobox-panel-raised);
                color: var(--dronobox-accent);
                box-shadow: inset 0 0 0 1px var(--dronobox-line-strong);
            }
        }
        p {
            font-size: 0.94rem;
            line-height: 1.55;
            color: var(--dronobox-ink-soft);
        }
    }
    &__rotate {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        position: absolute;
        bottom: 1rem;
        left: 1.4rem;
        font-size: 0.78rem;
        color: var(--dronobox-ink-soft);
        padding: 0.25rem 0.45rem;
        background: var(--dronobox-chip);
        border-radius: 0.4rem;
        pointer-events: none;
    }
    @media (min-width: 851px) and (max-height: 840px) {
        &__rail {
            margin-bottom: 0.6rem;
        }
        &__copy {
            padding-top: 1.75rem;
        }
        &__parts {
            margin: 1rem 0;
        }
        &__parts li {
            min-height: 1.7rem;
        }
        &__photos {
            margin-top: 1rem;
        }
        &__actions {
            padding-bottom: 1rem;
        }
    }
    @media (max-width: 850px) {
        --pad: 1.25rem;
        grid-template-rows: 3.5rem minmax(0, 1fr);
        &__main {
            display: flex;
            flex-direction: column;
        }
        &__stage {
            order: -1;
            flex: 0 0 clamp(14rem, 40dvh, 26rem);
            min-height: 0;
        }
        &__main:has(.workshop__chapters, .dronobox-welcome) &__stage {
            flex-basis: clamp(13rem, 34dvh, 22rem);
        }
        &__chapters {
            margin-top: 0.9rem;
            button {
                min-height: 2.75rem;
            }
            strong {
                font-size: 0.96rem;
            }
        }
        &__parts {
            margin: 1rem 0;
        }
        &__photos {
            margin-top: 1rem;
        }
        &__panel {
            flex: 1;
            border: 0;
            border-top: var(--edge);
        }
        &__copy {
            padding-top: 1rem;
            h1 {
                font-size: 1.95rem;
                margin-bottom: 0.75rem;
            }
            p {
                font-size: 0.94rem;
            }
        }
        &__actions {
            padding: 0.75rem var(--pad);
            border-top: var(--edge);
            gap: 0.35rem;
            button.workshop__next {
                min-height: 2.85rem;
            }
            button.workshop__back {
                height: 2.85rem;
            }
        }
        &__rotate {
            display: none;
        }
        &__rail {
            margin: 0 0 0.5rem;
        }
        &__header nav {
            gap: 1rem;
            font-size: 0.82rem;
        }
        &__stage .kit-stage__toolbar {
            inset: 0.55rem 0.65rem auto;
        }
        &__views {
            top: 0.5rem;
            left: 0.65rem;
        }
        &__views button,
        &__stage .kit-stage__tools button {
            min-width: 2.1rem;
            min-height: 2.1rem;
            height: 2.1rem;
        }
        &__views button[aria-pressed="true"] {
            padding: 0;
            span:not(.iconify) {
                display: none;
            }
        }
        &__player {
            bottom: 0.45rem;
            gap: 0.55rem;
            padding: 0.15rem 0.8rem 0.15rem 0.2rem;
            width: min(94%, 24rem);
            > div > div.workshop__cue {
                font-size: 0.76rem;
            }
            button.workshop__play {
                padding: 0 0.5rem;
                min-width: 4.7rem;
                font-size: 0.78rem;
                gap: 0.3rem;
                height: 2.15rem;
            }
            > div > div {
                display: none;
            }
        }
    }
    @media (max-width: 620px) {
        --pad: 1rem;
        &__header nav {
            position: static;
            transform: none;
            gap: clamp(0.35rem, 3vw, 0.9rem);
        }
        &__utility {
            gap: 0.15rem;
            button .iconify:first-child:not(:only-child) {
                display: none;
            }
        }
    }
}
</style>
