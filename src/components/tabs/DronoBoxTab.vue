<template>
    <BaseTab tab-name="dronobox">
        <AssemblyWorkshop v-if="reviewBuild" review @return="reviewBuild = false" />
        <div v-show="!reviewBuild" class="dbx dark dronobox-backdrop">
            <header class="dbx__bar">
                <div class="dbx__brand">
                    <DronoBoxLogo />
                    <span v-if="isVirtual" class="dbx__virtual">
                        <UIcon name="i-lucide-monitor" />{{ $t("dronobox:virtualTitle") }}
                    </span>
                    <span v-else>{{ DRONOBOX_KIT.name }}</span>
                </div>
                <p class="dbx__where">
                    <span>{{ $t("dronobox:stepOf", { n: store.stepIndex + 1, total: DRONOBOX_STEPS.length }) }}</span>
                    {{ $t(`dronobox:${stepKey(store.step)}`) }}
                </p>
                <nav class="dbx__progress" :aria-label="$t('dronobox:stepsLabel')">
                    <button
                        v-for="(name, index) in DRONOBOX_STEPS"
                        :key="name"
                        type="button"
                        class="dbx__seg"
                        :class="{ 'is-active': store.step === name, 'is-done': store.isCompleted(name) }"
                        :disabled="!store.canOpen(name)"
                        :aria-current="store.step === name ? 'step' : undefined"
                        :aria-label="`${index + 1}. ${$t(`dronobox:${stepKey(name)}`)}`"
                        :title="$t(`dronobox:${stepKey(name)}`)"
                        @click="store.goTo(name)"
                    >
                        <span class="dbx__seg-fill"></span>
                        <UIcon v-if="store.isCompleted(name) && store.step !== name" name="i-lucide-check" />
                        <span v-else class="dbx__seg-number">{{ index + 1 }}</span>
                    </button>
                </nav>
                <div class="dbx__bar-actions">
                    <UBadge
                        v-if="isDevBuild && !store.instructorUnlocked"
                        color="neutral"
                        variant="subtle"
                        label="dev"
                    />
                    <UButton
                        v-if="store.canSkip && store.step !== 'done'"
                        size="xs"
                        color="neutral"
                        variant="ghost"
                        trailing-icon="i-lucide-skip-forward"
                        :label="$t('dronobox:skipStep')"
                        @click="onSkip"
                    />
                    <UButton
                        size="xs"
                        color="neutral"
                        variant="ghost"
                        :icon="store.instructorUnlocked ? 'i-lucide-lock' : 'i-lucide-graduation-cap'"
                        :aria-label="
                            store.instructorUnlocked ? $t('dronobox:instructorLock') : $t('dronobox:instructorMenu')
                        "
                        :title="
                            store.instructorUnlocked ? $t('dronobox:instructorLock') : $t('dronobox:instructorMenu')
                        "
                        @click="store.instructorUnlocked ? store.lock() : (instructorOpen = true)"
                    />
                    <UButton
                        size="xs"
                        color="neutral"
                        variant="outline"
                        icon="i-lucide-unplug"
                        :label="$t('disconnect')"
                        @click="onDisconnect"
                    />
                </div>
            </header>

            <div class="dbx__main">
                <section ref="lesson" class="dbx__lesson">
                    <p v-if="loadFailed" class="dbx__note is-bad">{{ $t("dronobox:loadFailed") }}</p>
                    <Transition name="dbx-swap" mode="out-in">
                        <div :key="`${store.step}-${motorPhase}`" class="dbx__lesson-inner">
                            <!-- 1. Check the parts: the map picks a part, the card stays put and explains it -->
                            <template v-if="store.step === 'meet'">
                                <h1>{{ $t("dronobox:meetTitle") }}</h1>
                                <p class="dbx__lead">{{ $t("dronobox:meetLead") }}</p>
                                <UButton
                                    size="sm"
                                    color="neutral"
                                    variant="outline"
                                    icon="i-lucide-box"
                                    :label="$t('dronobox:buildSetupHint')"
                                    @click="reviewBuild = true"
                                />
                                <PartsMap
                                    :active="activePart"
                                    :checked="store.checkedParts"
                                    @pick="pickPart"
                                    @hover="hoverPart = $event"
                                />
                                <article v-if="pickedPart" class="dbx__partcard">
                                    <header class="dbx__partcard-head">
                                        <span>{{
                                            $t("dronobox:meetPartOf", {
                                                n: KIT_PARTS.indexOf(pickedPart) + 1,
                                                total: KIT_PARTS.length,
                                            })
                                        }}</span>
                                        <UButton
                                            size="xs"
                                            color="neutral"
                                            variant="ghost"
                                            icon="i-lucide-chevron-left"
                                            :aria-label="$t('dronobox:meetPrevious')"
                                            @click="stepPart(-1)"
                                        />
                                        <UButton
                                            size="xs"
                                            color="neutral"
                                            variant="ghost"
                                            icon="i-lucide-chevron-right"
                                            :aria-label="$t('dronobox:meetNext')"
                                            @click="stepPart(1)"
                                        />
                                    </header>
                                    <Transition name="dbx-fade" mode="out-in">
                                        <div :key="pickedPart" class="dbx__partcard-body" aria-live="polite">
                                            <h2>
                                                {{ $t(`dronobox:${partKey(pickedPart)}`) }}
                                                <span v-if="isChecked(pickedPart)" class="dbx__partcard-done">
                                                    <UIcon name="i-lucide-check" />{{ $t("dronobox:meetChecked") }}
                                                </span>
                                            </h2>
                                            <p class="dbx__partcard-what">
                                                {{ $t(`dronobox:${partKey(pickedPart)}Fact`) }}
                                            </p>
                                            <p class="dbx__partcard-links">
                                                {{ $t(`dronobox:${partKey(pickedPart)}Links`) }}
                                            </p>
                                            <section class="dbx__partcard-check">
                                                <h3>{{ $t("dronobox:meetCheckLabel") }}</h3>
                                                <p>{{ $t(`dronobox:${partKey(pickedPart)}Check`) }}</p>
                                            </section>
                                        </div>
                                    </Transition>
                                    <footer class="dbx__partcard-actions">
                                        <UButton
                                            :color="isChecked(pickedPart) ? 'neutral' : 'primary'"
                                            :variant="isChecked(pickedPart) ? 'outline' : 'solid'"
                                            :icon="isChecked(pickedPart) ? 'i-lucide-check' : undefined"
                                            :trailing-icon="isChecked(pickedPart) ? undefined : 'i-lucide-arrow-right'"
                                            :label="
                                                isChecked(pickedPart)
                                                    ? $t('dronobox:meetChecked')
                                                    : $t('dronobox:meetLooksRight')
                                            "
                                            @click="confirmPart(pickedPart)"
                                        />
                                        <small>{{ $t("dronobox:meetNotRight") }}</small>
                                    </footer>
                                </article>
                                <p v-else-if="allPartsChecked" class="dbx__note is-ok">
                                    <UIcon name="i-lucide-check-circle-2" />{{ $t("dronobox:meetAllChecked") }}
                                </p>
                                <footer class="dbx__actions">
                                    <span class="dbx__count">
                                        {{
                                            $t("dronobox:meetProgress", {
                                                done: checkedCount,
                                                total: KIT_PARTS.length,
                                            })
                                        }}
                                    </span>
                                    <UButton
                                        size="lg"
                                        trailing-icon="i-lucide-arrow-right"
                                        :disabled="!allPartsChecked && !store.canSkip"
                                        :label="$t('dronobox:meetDone')"
                                        @click="store.completeAndAdvance('meet')"
                                    />
                                </footer>
                            </template>

                            <!-- 2. Gyroscope: how fast the drone turns, and the tilt game -->
                            <template v-else-if="store.step === 'gyro'">
                                <h1>{{ $t("dronobox:gyroTitle") }}</h1>
                                <p class="dbx__lead">{{ $t("dronobox:gyroLead") }}</p>
                                <GyroLesson
                                    :lesson="gyro"
                                    :demo-axis="axisDemo?.axis ?? null"
                                    :can-skip="store.canSkip"
                                    @show-axis="showAxis"
                                    @turn="turnAxis"
                                    @next="store.completeAndAdvance('gyro')"
                                />
                            </template>

                            <!-- 3. Board direction: turn the arrow, tip the nose down, save what works -->
                            <template v-else-if="store.step === 'align'">
                                <h1>{{ $t("dronobox:alignTitle") }}</h1>
                                <p class="dbx__lead">{{ $t("dronobox:alignLead") }}</p>
                                <AlignLesson
                                    v-model:choice="alignChoice"
                                    :attitude="attitude"
                                    :alignment="alignment"
                                    :loaded="loaded"
                                    :saving="alignmentBusy"
                                    :error="alignmentError"
                                    :relevel="relevelling ? { state: relevelState, progress: levelProgress } : null"
                                    :ready="(alignmentIsKit && !store.relevel) || store.canSkip"
                                    @save="onApplyAlignment"
                                    @finish="store.completeAndAdvance('align')"
                                />
                            </template>

                            <!-- 4. Accelerometer: a bubble level that calibrates once the drone is flat and still -->
                            <template v-else-if="store.step === 'level'">
                                <h1>{{ $t("dronobox:levelTitle") }}</h1>
                                <p class="dbx__lead">{{ $t("dronobox:levelLead") }}</p>
                                <div class="dbx__level" :class="`is-${levelState}`">
                                    <svg viewBox="-64 -64 128 128" aria-hidden="true">
                                        <circle r="58" class="dbx__level-ring" />
                                        <circle
                                            r="58"
                                            pathLength="100"
                                            class="dbx__level-progress"
                                            :style="{ strokeDashoffset: 100 - levelRing }"
                                        />
                                        <circle :r="LEVEL_ZONE_R" class="dbx__level-zone" />
                                        <path d="M -58 0 H 58 M 0 -58 V 58" class="dbx__level-cross" />
                                        <circle
                                            r="8"
                                            class="dbx__level-bubble"
                                            :style="{ transform: `translate(${levelBubble.x}px, ${levelBubble.y}px)` }"
                                        />
                                    </svg>
                                    <div class="dbx__level-text" role="status">
                                        <Transition name="dbx-fade" mode="out-in">
                                            <strong :key="levelState">{{ $t(`dronobox:still_${levelState}`) }}</strong>
                                        </Transition>
                                        <span>{{ $t("dronobox:levelTask") }}</span>
                                    </div>
                                </div>
                                <section class="dbx__why">
                                    <h2>{{ $t("dronobox:whyTitle") }}</h2>
                                    <p>{{ $t("dronobox:levelWhy") }}</p>
                                </section>
                                <footer class="dbx__actions">
                                    <UButton
                                        size="lg"
                                        trailing-icon="i-lucide-arrow-right"
                                        :disabled="!levelDone && !store.canSkip"
                                        :label="$t('dronobox:next')"
                                        @click="store.completeAndAdvance('level')"
                                    />
                                    <UButton
                                        v-if="levelDone || levelAutoTried"
                                        color="neutral"
                                        variant="ghost"
                                        icon="i-lucide-crosshair"
                                        :loading="calibratingAcc"
                                        :disabled="!loaded || (levelPosture !== 'ready' && !store.canSkip)"
                                        :label="$t('dronobox:levelAgain')"
                                        @click="onCalibrate"
                                    />
                                </footer>
                            </template>

                            <!-- 5a. The ESC: how it switches three wires to turn the motor -->
                            <template v-else-if="store.step === 'motors' && motorPhase === 'esc'">
                                <h1>{{ $t("dronobox:escTitle") }}</h1>
                                <p class="dbx__lead">{{ $t("dronobox:escLead") }}</p>
                                <EscLesson
                                    v-model:throttle="escThrottle"
                                    v-model:swapped="escSwapped"
                                    :step="escStep"
                                    :direction="escBaseDirection"
                                    :ready="(escTried.speed && escTried.swap) || store.canSkip"
                                    @step="stepEsc"
                                    @finish="motorPhase = 'sandbox'"
                                />
                            </template>

                            <!-- 5b. Direction puzzle: make the simulated drone hover -->
                            <template v-else-if="store.step === 'motors'">
                                <h1>{{ $t("dronobox:sandboxTitle") }}</h1>
                                <p class="dbx__lead">{{ $t("dronobox:sandboxLead") }}</p>
                                <DirectionPuzzle
                                    :motors="DRONOBOX_KIT.motors"
                                    :dirs="sandboxDirs"
                                    :flying="sandboxFlying"
                                    :landed="sandboxLanded"
                                    :outcome="sandboxOutcomeNow"
                                    :hint="sandboxHint"
                                    :stable-flown="sandboxStableFlown"
                                    :can-skip="store.canSkip"
                                    @flip="flipSandboxMotor"
                                    @toggle="toggleSandboxFlight"
                                    @finish="finishMotorLesson"
                                />
                            </template>

                            <!-- 6. Safety gate -->
                            <template v-else-if="store.step === 'safety'">
                                <h1>{{ $t("dronobox:safetyTitle") }}</h1>
                                <p class="dbx__note is-warn">
                                    <UIcon name="i-lucide-triangle-alert" />
                                    {{ $t("dronobox:safetyLead") }}
                                </p>
                                <div class="dbx__checks">
                                    <UCheckbox v-model="propsOff" size="lg" :label="$t('dronobox:safetyPropsOff')" />
                                    <UCheckbox
                                        v-model="watcherPresent"
                                        size="lg"
                                        :label="$t('dronobox:safetyWatcher')"
                                    />
                                    <UCheckbox
                                        v-model="batteryConnected"
                                        size="lg"
                                        :disabled="!propsOff"
                                        :label="$t('dronobox:safetyBattery')"
                                        :description="$t('dronobox:safetyBatteryHelp')"
                                    />
                                </div>
                                <footer class="dbx__actions">
                                    <UButton
                                        size="lg"
                                        trailing-icon="i-lucide-arrow-right"
                                        :disabled="!safetyReady"
                                        :label="$t('dronobox:safetyContinue')"
                                        @click="store.completeAndAdvance('safety')"
                                    />
                                </footer>
                            </template>

                            <!-- 7. Real motor test, one motor at a time -->
                            <template v-else-if="store.step === 'spin'">
                                <h1>{{ $t("dronobox:motorsTitle") }}</h1>
                                <p class="dbx__lead">
                                    {{ isVirtual ? $t("dronobox:motorsLeadVirtual") : $t("dronobox:motorsLead") }}
                                </p>
                                <SpinTest
                                    v-model:unlocked="motorsTestingEnabled"
                                    :motors="DRONOBOX_KIT.motors"
                                    :checks="store.motors"
                                    :selected="selectedMotor"
                                    :spinning="spinningMotor"
                                    :ready="motorStateReady"
                                    :reveal-all="store.instructorUnlocked"
                                    :can-skip="store.canSkip"
                                    @select="selectMotor"
                                    @level="onSpinLevel"
                                    @answer="answer"
                                    @retry="store.resetMotor($event)"
                                    @finish="finishMotors"
                                />
                            </template>

                            <!-- 8. Done -->
                            <template v-else>
                                <h1>{{ $t("dronobox:doneTitle") }}</h1>
                                <p class="dbx__lead">{{ $t("dronobox:doneLead") }}</p>
                                <ul class="dbx__checklist">
                                    <li><UIcon name="i-lucide-unplug" />{{ $t("dronobox:doneDisconnect") }}</li>
                                    <li><UIcon name="i-lucide-fan" />{{ $t("dronobox:doneProps") }}</li>
                                    <li><UIcon name="i-lucide-arrow-up-from-line" />{{ $t("dronobox:doneHover") }}</li>
                                </ul>
                            </template>
                        </div>
                    </Transition>

                    <section v-if="store.instructorUnlocked" class="dbx__instructor">
                        <h2>{{ $t("dronobox:instructorTools") }}</h2>
                        <div class="dbx__actions is-start">
                            <UButton
                                size="sm"
                                color="neutral"
                                variant="outline"
                                icon="i-lucide-rotate-ccw"
                                :label="$t('dronobox:instructorResetProgress')"
                                @click="onResetProgress"
                            />
                            <UButton
                                size="sm"
                                color="warning"
                                variant="outline"
                                icon="i-lucide-package-check"
                                :disabled="!baselineAvailable || baselineBusy"
                                :loading="baselineBusy"
                                :label="$t('dronobox:instructorBaseline')"
                                @click="onApplyBaseline"
                            />
                        </div>
                        <p v-if="!baselineAvailable" class="dbx__hint">
                            {{ $t("dronobox:instructorBaselineMissing") }}
                        </p>
                        <p v-if="baselineMessage" class="dbx__hint">{{ baselineMessage }}</p>
                    </section>
                </section>

                <KitStageView
                    class="dbx__stage"
                    :input="stageInput"
                    :highlight="stageHighlight"
                    :dim-labels="store.step === 'meet'"
                    @turn="turnAxis"
                    @pick="pickPart"
                    @hover="hoverPart = $event"
                >
                    <div v-if="store.step === 'meet'" class="dbx__stage-assembly" @pointerdown.stop>
                        <label for="dbx-assembly">{{ $t("dronobox:assemblyLabel") }}</label>
                        <span>{{ $t("dronobox:assemblyClosed") }}</span>
                        <input id="dbx-assembly" v-model.number="assembly" type="range" min="0" max="1" step="0.01" />
                        <span>{{ $t("dronobox:assemblyOpen") }}</span>
                    </div>
                    <p v-if="axisDemo && store.step === 'gyro'" class="dbx__stage-caption">
                        {{ $t("dronobox:axisReference") }}
                    </p>
                    <VirtualDroneDock v-if="isVirtual && showDock" :step="store.step" />
                    <dl v-if="showHud" class="dbx__hud">
                        <div class="is-roll">
                            <dt>{{ $t("dronobox:axisRoll") }}</dt>
                            <dd>{{ wholeDegrees(shownAttitude.roll) }}°</dd>
                        </div>
                        <div class="is-pitch">
                            <dt>{{ $t("dronobox:axisPitch") }}</dt>
                            <dd>{{ wholeDegrees(shownAttitude.pitch) }}°</dd>
                        </div>
                        <div class="is-yaw">
                            <dt>{{ $t("dronobox:axisYaw") }}</dt>
                            <dd>{{ wholeDegrees(attitude.heading) }}°</dd>
                        </div>
                    </dl>
                </KitStageView>
            </div>
        </div>
        <InstructorDialog v-model:open="instructorOpen" />
    </BaseTab>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import BaseTab from "./BaseTab.vue";
import DronoBoxLogo from "@/components/dronobox/DronoBoxLogo.vue";
import AssemblyWorkshop from "@/components/dronobox/AssemblyWorkshop.vue";
import KitStageView from "@/components/dronobox/KitStageView.vue";
import EscLesson from "@/components/dronobox/EscLesson.vue";
import AlignLesson from "@/components/dronobox/AlignLesson.vue";
import InstructorDialog from "@/components/dronobox/InstructorDialog.vue";
import VirtualDroneDock from "@/components/dronobox/VirtualDroneDock.vue";
import PartsMap from "@/components/dronobox/PartsMap.vue";
import GyroLesson from "@/components/dronobox/GyroLesson.vue";
import DirectionPuzzle from "@/components/dronobox/DirectionPuzzle.vue";
import SpinTest from "@/components/dronobox/SpinTest.vue";
import { useGyroLesson, type GyroAxis } from "@/composables/dronobox/useGyroLesson";
import { i18n } from "@/js/localization";
import { disconnect } from "@/js/serial_backend";
import { useDialog } from "@/composables/useDialog";
import { useDronoBoxFc } from "@/composables/dronobox/useDronoBoxFc";
import { useVirtualDroneStore } from "@/stores/dronoboxVirtual";
import DeviceHandler from "@/js/device_handler";
import { DRONOBOX_STEPS, useDronoBoxStore, type DronoBoxStep } from "@/stores/dronobox";
import { DRONOBOX_KIT, type SpinDirection } from "@/dronobox/kit";
import {
    ESC_DEMO_MOTOR,
    KIT_PARTS,
    type KitPart,
    type ShotName,
    type StageInput,
    type AxisDemo,
} from "@/dronobox/stage/KitStage";
import { sandboxOutcome } from "@/dronobox/sandbox";
import { alignmentName, previewTilt, type AlignTurn } from "@/dronobox/alignment";

const reviewBuild = ref(false);
const store = useDronoBoxStore();
const dialog = useDialog();
const instructorOpen = ref(false);
const isDevBuild = import.meta.env.DEV;
const lesson = ref<HTMLElement | null>(null);
const assembly = ref(1);
function scrollLessonToStart(): void {
    lesson.value?.scrollTo({ top: 0 });
    if (window.matchMedia("(max-width: 960px)").matches) {
        document.getElementById("content")?.scrollTo({ top: 0 });
    }
}
const axisDemo = ref<AxisDemo | null>(null);
let demoTween = 0;
function turnAxis(delta: number): void {
    if (!axisDemo.value) return;
    cancelAnimationFrame(demoTween);
    axisDemo.value = { ...axisDemo.value, angle: Math.max(-45, Math.min(45, axisDemo.value.angle + delta)) };
}
watch(axisDemo, (demo) => {
    if (demo) gyro.stopGame();
});

const {
    isVirtual,
    loaded,
    load,
    attitude,
    startAttitudePolling,
    alignment,
    alignmentIsKit,
    alignmentBusy,
    applyKitAlignment,
    calibratingAcc,
    accNeedsCalibration,
    calibrateAccelerometer,
    motorsTestingEnabled,
    motorStateReady,
    spinningMotor,
    spinLevel,
    spinMotor,
    stopMotors,
    baselineAvailable,
    applyBaseline,
} = useDronoBoxFc((message) => dialog.openInfo(i18n.getMessage("warningTitle"), message));

const loadFailed = ref(false);
let mounted = false;

// A run with the virtual drone keeps its own progress, so trying it never ticks off steps on a
// real kit (or the other way round).
store.selectProgress(isVirtual.value ? "virtual" : "real");
const virtualDrone = useVirtualDroneStore();

function capitalize(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Rounded for display, without the "-0" a reading just under zero would show. */
function wholeDegrees(value: number): string {
    return String(Math.round(value) || 0);
}

function stepKey(step: DronoBoxStep): string {
    return `step${capitalize(step)}`;
}

function partKey(part: KitPart): string {
    return `part${capitalize(part)}`;
}

// --- 1. check the parts: what each one does, and whether it is fitted right ---------------------

const pickedPart = ref<KitPart | null>(null);
const hoverPart = ref<KitPart | null>(null);
const activePart = computed(() => hoverPart.value ?? pickedPart.value);
const checkedCount = computed(() => KIT_PARTS.filter((part) => isChecked(part)).length);
const allPartsChecked = computed(() => checkedCount.value === KIT_PARTS.length);

function isChecked(part: KitPart): boolean {
    return store.checkedParts.includes(part);
}

function pickPart(part: KitPart): void {
    assembly.value = 1;
    pickedPart.value = part;
}

/** Tick a part off and move on to the next one; ticking a checked part again unticks it. */
function confirmPart(part: KitPart): void {
    if (isChecked(part)) {
        store.checkedParts = store.checkedParts.filter((checked) => checked !== part);
        return;
    }
    store.checkedParts = [...store.checkedParts, part];
    const start = KIT_PARTS.indexOf(part);
    const next = [...KIT_PARTS.slice(start + 1), ...KIT_PARTS.slice(0, start)].find((other) => !isChecked(other));
    pickedPart.value = next ?? null;
}

/** Previous or next part in checklist order, wrapping round. */
function stepPart(delta: number): void {
    const from = pickedPart.value ? KIT_PARTS.indexOf(pickedPart.value) : -1;
    pickPart(KIT_PARTS[(from + delta + KIT_PARTS.length) % KIT_PARTS.length]);
}

/** The checklist opens on the first part still to check. */
function openFirstUnchecked(): void {
    pickedPart.value = KIT_PARTS.find((part) => !isChecked(part)) ?? null;
}

// --- 2. gyro: how fast the drone turns about each axis, then the tilt game ----------------------

const gyro = useGyroLesson();
let demoStart: { roll: number; pitch: number } | null = null;

/** Show one axis on the model: it rocks once each way, then stays tilted for dragging. */
function showAxis(axis: GyroAxis): void {
    cancelAnimationFrame(demoTween);
    if (axisDemo.value?.axis === axis) {
        axisDemo.value = null;
        return;
    }
    demoStart = { roll: attitude.value.roll, pitch: attitude.value.pitch };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        axisDemo.value = { axis, angle: 20 };
        return;
    }
    const keys = [0, 30, -30, 20];
    const started = performance.now();
    const step = (now: number): void => {
        const t = Math.min(1, (now - started) / 2400) * (keys.length - 1);
        const i = Math.min(keys.length - 2, Math.floor(t));
        const f = t - i;
        const eased = f * f * (3 - 2 * f);
        axisDemo.value = { axis, angle: keys[i] + (keys[i + 1] - keys[i]) * eased };
        if (t < keys.length - 1) demoTween = requestAnimationFrame(step);
    };
    axisDemo.value = { axis, angle: 0 };
    demoTween = requestAnimationFrame(step);
}

function sampleGyro(value: { roll: number; pitch: number; heading: number }, now: number): void {
    gyro.sample(value, now);
    // Picking the drone up again leaves the demo and goes back to the real thing.
    if (
        axisDemo.value &&
        demoStart &&
        (Math.abs(value.roll - demoStart.roll) > 8 || Math.abs(value.pitch - demoStart.pitch) > 8)
    ) {
        cancelAnimationFrame(demoTween);
        axisDemo.value = null;
    }
}

// --- 3. alignment: try a board direction on the model, then save the one that works -------------

const alignmentError = ref("");
/** The board direction being tried, degrees clockwise; AlignLesson starts it at the board's own. */
const alignChoice = ref<AlignTurn>(0);
// While a direction is being tried, the model and the readout show what Betaflight would report
// with it, worked out from the live reading; nothing is sent to the board until it is saved.
const shownAttitude = computed(() =>
    store.step === "align"
        ? {
              ...previewTilt(attitude.value, alignment.value, alignmentName(alignChoice.value)),
              heading: attitude.value.heading,
          }
        : attitude.value,
);

async function onApplyAlignment(): Promise<void> {
    alignmentError.value = "";
    // The board restarts and the tab mounts again, so the store has to know about the re-level first.
    store.relevel = store.isCompleted("level");
    const ok = await applyKitAlignment();
    if (!ok) {
        store.relevel = false;
        alignmentError.value = i18n.getMessage("dronobox:alignFailed");
    }
}

// --- 4. accelerometer: calibrates by itself once the drone has been flat and still for a moment ----

const STILL_MS = 2000;
const STILL_DEG = 0.5;
const FLAT_DEG = 8;
/** Bubble level scale, pixels per degree of tilt. */
const LEVEL_SCALE = 2.6;
const LEVEL_ZONE_R = FLAT_DEG * LEVEL_SCALE;
const levelDone = ref(store.isCompleted("level"));
const levelAutoTried = ref(false);
const levelProgress = ref(0);
const levelPosture = ref<"tilted" | "moving" | "holding" | "ready">("moving");
let stillSince: number | null = null;
let lastSample: { roll: number; pitch: number } | null = null;
let levelMotion = 0;
const levelBubble = computed(() => {
    const clamp = (v: number) => Math.max(-21, Math.min(21, v)) * LEVEL_SCALE;
    return { x: clamp(attitude.value.roll), y: clamp(-attitude.value.pitch) };
});
const levelState = computed(() => {
    if (calibratingAcc.value) return "calibrating";
    if (levelDone.value) return "done";
    return levelPosture.value;
});
const levelRing = computed(() => (levelDone.value ? 100 : levelProgress.value));

async function onCalibrate(): Promise<void> {
    await calibrateAccelerometer();
    levelDone.value = !accNeedsCalibration.value;
}

// The accelerometer's zero is stored in the board's frame. After the board direction changes, the
// old zero points the wrong way, so the align lesson levels the drone once more.
const relevelling = computed(() => store.step === "align" && store.relevel && alignmentIsKit.value && loaded.value);
const relevelState = computed(() => (calibratingAcc.value ? "calibrating" : levelPosture.value));
let relevelBusy = false;

async function onRelevel(): Promise<void> {
    relevelBusy = true;
    try {
        await calibrateAccelerometer();
        if (!accNeedsCalibration.value) {
            store.relevel = false;
        }
    } finally {
        relevelBusy = false;
        resetStillness();
    }
}

function resetStillness(): void {
    stillSince = null;
    lastSample = null;
    levelMotion = 0;
    levelProgress.value = 0;
}

function onStill(): void {
    if (!loaded.value || calibratingAcc.value) return;
    if (store.step === "level" && !levelDone.value && !levelAutoTried.value) {
        levelAutoTried.value = true;
        void onCalibrate();
    } else if (relevelling.value && !relevelBusy) {
        void onRelevel();
    }
}

function sampleLevel(value: { roll: number; pitch: number }, now: number): void {
    const moved = lastSample
        ? Math.max(Math.abs(value.roll - lastSample.roll), Math.abs(value.pitch - lastSample.pitch))
        : 0;
    lastSample = { roll: value.roll, pitch: value.pitch };
    // Smoothed, so one noisy reading neither resets the hold nor counts as stillness.
    levelMotion = levelMotion * 0.6 + moved * 0.4;
    if (Math.abs(value.roll) > FLAT_DEG || Math.abs(value.pitch) > FLAT_DEG) {
        levelPosture.value = "tilted";
    } else if (levelMotion > STILL_DEG) {
        levelPosture.value = "moving";
    } else {
        stillSince ??= now;
        const held = now - stillSince;
        levelProgress.value = Math.min(100, (held / STILL_MS) * 100);
        levelPosture.value = held >= STILL_MS ? "ready" : "holding";
        if (levelPosture.value === "ready") {
            onStill();
        }
        return;
    }
    stillSince = null;
    levelProgress.value = 0;
}

// Sampled on a clock rather than on change: a drone lying perfectly still reports the same
// angles over and over, and still has to count as still.
let sampler = 0;
function sampleAttitude(): void {
    const now = performance.now();
    if (store.step === "gyro") {
        sampleGyro(attitude.value, now);
    } else if (store.step === "level" || relevelling.value) {
        sampleLevel(attitude.value, now);
    }
}

// --- 5. motor lesson: the ESC, then a direction puzzle -------------------------------------------

const motorPhase = ref<"esc" | "sandbox">("esc");
watch(motorPhase, scrollLessonToStart);

const escThrottle = ref(0);
const escSwapped = ref(false);
const escTried = reactive({ speed: false, swap: false });
watch(escThrottle, (throttle) => {
    if (throttle > 0.15) escTried.speed = true;
});
watch(escSwapped, () => (escTried.swap = true));
const escBaseDirection = computed<SpinDirection>(
    () => DRONOBOX_KIT.motors.find((m) => m.number === ESC_DEMO_MOTOR)?.direction ?? "ccw",
);

// The ESC's switching steps, slowed right down so each one can be followed: at full throttle six
// steps, one turn of the pull around the motor, per second. The count only goes up.
const ESC_STEPS_PER_SECOND = 6;
const escStep = ref(0);
let escPhase = 0;
let escClock = 0;
let escLast = 0;
const escRunning = computed(
    () =>
        store.step === "motors" &&
        motorPhase.value === "esc" &&
        escThrottle.value > 0 &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
);

function runEscClock(now: number): void {
    const dt = escLast ? Math.min(0.1, (now - escLast) / 1000) : 0;
    escLast = now;
    escPhase += dt * escThrottle.value * ESC_STEPS_PER_SECOND;
    const step = Math.floor(escPhase);
    if (step !== escStep.value) escStep.value = step;
    escClock = requestAnimationFrame(runEscClock);
}

watch(escRunning, (running) => {
    cancelAnimationFrame(escClock);
    escLast = 0;
    if (running) escClock = requestAnimationFrame(runEscClock);
});

// Going by hand stops the motor first, so each press is exactly one step.
function stepEsc(): void {
    escThrottle.value = 0;
    escPhase = Math.floor(escPhase) + 1;
    escStep.value = escPhase;
}

// Everything starts clockwise, so the first take-off spins: the puzzle is to fix that.
const sandboxDirs = reactive<Record<number, SpinDirection>>(
    Object.fromEntries(DRONOBOX_KIT.motors.map((m) => [m.number, "cw"])) as Record<number, SpinDirection>,
);
const sandboxFlying = ref(false);
const sandboxLanded = ref(false);
const sandboxStableFlown = ref(store.isCompleted("motors"));
const sandboxOutcomeNow = computed(() => sandboxOutcome(sandboxDirs));
const sandboxHint = computed(() => {
    const outcome = sandboxOutcomeNow.value;
    if (outcome === "stable") return null;
    if (outcome !== "unstable") return "spin";
    return DRONOBOX_KIT.motors.every((m) => sandboxDirs[m.number] !== m.direction) ? "mirrored" : "adjacent";
});

function flipSandboxMotor(number: number): void {
    if (sandboxFlying.value) return;
    sandboxDirs[number] = sandboxDirs[number] === "cw" ? "ccw" : "cw";
    sandboxLanded.value = false;
}

function toggleSandboxFlight(): void {
    sandboxFlying.value = !sandboxFlying.value;
    if (sandboxFlying.value) {
        sandboxLanded.value = false;
        if (sandboxOutcomeNow.value === "stable") {
            sandboxStableFlown.value = true;
        }
    } else {
        sandboxLanded.value = true;
    }
}

function finishMotorLesson(): void {
    sandboxFlying.value = false;
    store.completeAndAdvance("motors");
}

// --- 6. safety ------------------------------------------------------------------------------

const propsOff = ref(false);
const watcherPresent = ref(false);
// The battery plugs into the power board, not the flight controller, so Betaflight cannot tell
// whether it is in: the participant ticks it.
const batteryConnected = ref(false);
const safetyReady = computed(() => propsOff.value && watcherPresent.value && batteryConnected.value);
watch(propsOff, (off) => {
    if (!off) {
        batteryConnected.value = false;
    }
});

// --- 7. real motor test ---------------------------------------------------------------------

const selectedMotor = ref<number | null>(null);

function selectMotor(number: number): void {
    stopMotors();
    selectedMotor.value = number;
}

function nextUncheckedMotor(): number | null {
    const numbers = DRONOBOX_KIT.motors.map((m) => m.number).sort((a, b) => a - b);
    return numbers.find((n) => !store.motors[n]?.correct) ?? null;
}

// A right answer moves on to the next motor by itself.
watch(
    () => (selectedMotor.value !== null ? store.motors[selectedMotor.value]?.correct : null),
    (correct) => {
        const from = selectedMotor.value;
        if (!correct || from === null) return;
        setTimeout(() => {
            if (store.step !== "spin" || selectedMotor.value !== from) return;
            const next = nextUncheckedMotor();
            if (next !== null) selectMotor(next);
        }, 1100);
    },
);

/** The spin slider: a share of the kit's test throttle while held, 0 when let go. */
function onSpinLevel(number: number, level: number): void {
    if (level > 0) {
        spinMotor(number, level);
    } else if (spinningMotor.value !== null) {
        stopMotors();
    }
}

function answer(direction: SpinDirection): void {
    if (selectedMotor.value !== null) {
        store.recordMotor(selectedMotor.value, direction);
    }
}

function finishMotors(): void {
    stopMotors();
    motorsTestingEnabled.value = false;
    store.completeAndAdvance("spin");
}

const revealedMotors = computed(() =>
    store.instructorUnlocked
        ? DRONOBOX_KIT.motors.map((m) => m.number)
        : DRONOBOX_KIT.motors.filter((m) => store.motors[m.number]?.answer != null).map((m) => m.number),
);

// --- step changes ---------------------------------------------------------------------------

watch(
    () => store.step,
    (step, previous) => {
        axisDemo.value = null;
        scrollLessonToStart();
        if (previous === "spin") {
            stopMotors();
            motorsTestingEnabled.value = false;
        }
        if (previous === "motors") {
            sandboxFlying.value = false;
        }
        if (previous === "gyro") {
            gyro.stopGame();
        }
        if (step === "meet") {
            openFirstUnchecked();
        }
        if (step === "level" || step === "align") {
            resetStillness();
        }
        if (step === "level") {
            levelAutoTried.value = false;
        }
        if (step === "motors") {
            motorPhase.value = "esc";
            escThrottle.value = 0;
            escSwapped.value = false;
        }
        if (step === "spin") {
            selectedMotor.value ??= nextUncheckedMotor();
        }
    },
);

function onSkip(): void {
    if (store.step === "motors" && motorPhase.value === "esc") {
        motorPhase.value = "sandbox";
        return;
    }
    store.completeAndAdvance(store.step);
}

// --- 3D stage -------------------------------------------------------------------------------

const SHOT_FOR_STEP: Record<DronoBoxStep, ShotName> = {
    meet: "meet",
    gyro: "gyro",
    align: "align",
    level: "level",
    motors: "esc",
    safety: "safety",
    spin: "spin",
    done: "done",
};

const stageHighlight = computed<KitPart | null>(() => {
    if (store.step === "meet") {
        return activePart.value;
    }
    if (store.step === "motors" && motorPhase.value === "esc") {
        return "esc";
    }
    return null;
});

// The virtual drone's controls only where a lesson reads how the drone is held.
const showDock = computed(() => ["level", "align", "gyro", "done"].includes(store.step));

// Live readouts only where the lesson is about live data.
const showHud = computed(() => !axisDemo.value && ["align", "safety", "spin", "done"].includes(store.step));

const gyroPlaying = computed(() => gyro.game.state === "playing" || gyro.game.state === "countdown");

const stageInput = computed<Partial<StageInput>>(() => {
    const step = store.step;
    return {
        axisDemo: step === "gyro" ? axisDemo.value : null,
        assembly: assembly.value,
        shot:
            step === "gyro" && axisDemo.value
                ? "axes"
                : step === "motors" && motorPhase.value === "sandbox"
                  ? "sandbox"
                  : step === "gyro" && gyroPlaying.value
                    ? "gyroGame"
                    : SHOT_FOR_STEP[step],
        ghost: step === "gyro" && gyro.target.value ? { ...gyro.target.value } : null,
        ghostMatched: gyro.game.matched,
        // From the gyro lesson on, the 3D drone always follows the real one.
        liveTilt: step !== "meet",
        attitude: step !== "meet" && !axisDemo.value ? { ...shownAttitude.value } : { roll: 0, pitch: 0, heading: 0 },
        focus: step === "meet" ? pickedPart.value : null,
        dimOthers: step === "meet",
        escDemo:
            step === "motors" && motorPhase.value === "esc"
                ? { throttle: escThrottle.value, swapped: escSwapped.value, step: escStep.value }
                : null,
        spinningMotor: step === "spin" ? spinningMotor.value : null,
        spinLevel: spinLevel.value,
        virtualMotors: isVirtual.value,
        selectedMotor: step === "spin" ? selectedMotor.value : null,
        revealedMotors: revealedMotors.value,
        propsOn: step === "spin" ? false : step === "safety" ? !propsOff.value : true,
        batteryIn: step === "safety" || step === "spin" ? batteryConnected.value : true,
        sandbox: step === "motors" ? { dirs: { ...sandboxDirs }, flying: sandboxFlying.value } : null,
        alignSetting: alignChoice.value,
    };
});

// --- 9. done --------------------------------------------------------------------------------

function onDisconnect(): void {
    const wasVirtual = isVirtual.value;
    disconnect();
    // Otherwise the welcome page's Connect button would offer the virtual drone again.
    if (wasVirtual) {
        DeviceHandler.devicePicker.selectedDevice = "noselection";
        store.selectProgress("real");
    }
}

// --- instructor -----------------------------------------------------------------------------

const baselineBusy = ref(false);
const baselineMessage = ref("");

function onResetProgress(): void {
    store.resetProgress();
    gyro.resetRates();
    levelDone.value = false;
    levelAutoTried.value = false;
    escTried.speed = false;
    escTried.swap = false;
    propsOff.value = false;
    watcherPresent.value = false;
    batteryConnected.value = false;
    selectedMotor.value = null;
    sandboxStableFlown.value = false;
    if (isVirtual.value) {
        virtualDrone.reset();
        virtualDrone.attach();
    }
    openFirstUnchecked();
}

async function onApplyBaseline(): Promise<void> {
    baselineBusy.value = true;
    baselineMessage.value = "";
    try {
        const result = await applyBaseline();
        baselineMessage.value = result.ok
            ? i18n.getMessage("dronobox:instructorBaselineOk")
            : `${i18n.getMessage("dronobox:instructorBaselineFailed")} ${result.errors.join("; ")}`;
    } finally {
        baselineBusy.value = false;
    }
}

// --- lifecycle ------------------------------------------------------------------------------

function cleanup(callback?: () => void): void {
    if (spinningMotor.value !== null || motorsTestingEnabled.value) {
        stopMotors();
        motorsTestingEnabled.value = false;
    }
    callback?.();
}

defineExpose({ cleanup });

onMounted(async () => {
    mounted = true;
    if (store.step === "meet") {
        openFirstUnchecked();
    }
    const ok = await load();
    if (!mounted) {
        return;
    }
    loadFailed.value = !ok;
    if (!ok) {
        return;
    }
    startAttitudePolling();
    sampler = window.setInterval(sampleAttitude, 50);
    if (store.step === "spin") {
        selectedMotor.value ??= nextUncheckedMotor();
    }
});

onBeforeUnmount(() => {
    mounted = false;
    clearInterval(sampler);
    cancelAnimationFrame(demoTween);
    cancelAnimationFrame(escClock);
    cleanup();
});
</script>

<style lang="less">
.tab-dronobox {
    height: 100%;
}

.dbx {
    --ui-primary: var(--dronobox-accent);
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 34rem;

    &__bar {
        display: flex;
        align-items: center;
        gap: 1.5rem;
        min-height: 4rem;
        padding: 0.75rem clamp(1.25rem, 2.5vw, 2.5rem);
        border-bottom: 1px solid var(--dronobox-line);
    }
    &__brand {
        display: flex;
        align-items: center;
        gap: 1rem;
        --team-logo-height: 2.15rem;

        > :where(span:not(.droneteam-logo)) {
            font-family: var(--dronobox-font-mono);
            font-size: 0.7rem;
            color: var(--dronobox-ink-faint);
        }
    }
    &__brand &__virtual {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        color: var(--dronobox-accent);

        .iconify {
            width: 0.8rem;
            height: 0.8rem;
        }
    }
    &__where {
        margin: 0 0 0 auto;
        font-size: 0.8rem;
        font-weight: 500;
        white-space: nowrap;

        span {
            margin-right: 0.5rem;
            color: var(--dronobox-ink-faint);
        }
    }
    &__progress {
        display: flex;
        flex: 1;
        gap: 0.3rem;
        max-width: 26rem;
        margin-right: auto;
    }
    &__seg {
        position: relative;
        flex: 1;
        height: 2.5rem;
        min-width: 1.5rem;
        display: grid;
        place-items: center;
        color: var(--dronobox-ink-soft);
        padding: 0;
        border: 0;
        border-radius: 0;
        background: transparent;
        cursor: pointer;
        transition: color 0.25s var(--dronobox-ease-soft);

        &::before {
            content: "";
            position: absolute;
            inset: auto 0.2rem 0;
            height: 1px;
            background: var(--dronobox-line-strong);
        }
        &:disabled {
            cursor: default;
            color: var(--dronobox-ink-faint);
        }
        &:focus-visible {
            outline: 2px solid var(--dronobox-accent);
            outline-offset: 2px;
        }
        @media (hover: hover) and (pointer: fine) {
            &:hover:not(:disabled) {
                color: var(--dronobox-ink);
            }
        }
    }
    &__seg-fill {
        position: absolute;
        inset: auto 0.2rem 0;
        height: 2px;
        background: var(--dronobox-accent);
        transform: scaleX(0);
        transform-origin: left;
        transition:
            transform 0.7s var(--dronobox-ease-out),
            opacity 0.3s var(--dronobox-ease-soft);
    }
    &__seg-number {
        font-family: var(--dronobox-font-mono);
        font-size: 0.75rem;
        font-variant-numeric: tabular-nums;
    }
    &__seg.is-active {
        color: var(--dronobox-ink);
    }
    &__seg.is-done {
        color: var(--dronobox-accent);
    }
    &__seg.is-done &__seg-fill {
        transform: scaleX(1);
        opacity: 0.55;
    }
    &__seg.is-active &__seg-fill {
        transform: scaleX(1);
        opacity: 1;
    }
    &__bar-actions {
        display: flex;
        align-items: center;
        gap: 0.4rem;
    }

    &__main {
        display: grid;
        grid-template-columns: minmax(23rem, 32rem) minmax(0, 1fr);
        flex: 1;
        min-height: 0;
    }
    &__lesson {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        padding: clamp(1.75rem, 3.5vh, 2.75rem) clamp(1.25rem, 2.5vw, 2.5rem);
        background: var(--dronobox-bg-0);
        border-right: 1px solid var(--dronobox-line);
        overflow-y: auto;
    }
    &__lesson-inner {
        display: grid;
        gap: 1rem;
        align-content: start;

        > button {
            justify-self: start;
            min-height: 2.25rem;
        }

        h1 {
            margin: 0 0 0.15rem;
            font-size: clamp(2rem, 3vw, 2.75rem);
            line-height: 1.02;
            color: var(--dronobox-ink);
        }
        h2 {
            margin: 0 0 0.5rem;
            font-size: 1rem;
            font-weight: 600;
        }
    }
    &__lead {
        margin: 0;
        max-width: 34em;
        font-size: 1.075rem;
        line-height: 1.55;
        color: var(--dronobox-ink-soft);
    }
    &__task {
        display: flex;
        align-items: flex-start;
        gap: 0.65rem;
        margin: 0;
        font-weight: 600;
        line-height: 1.45;

        .iconify {
            flex: none;
            width: 1.2rem;
            height: 1.2rem;
            margin-top: 0.1rem;
            color: var(--dronobox-accent);
        }
    }
    &__hint {
        margin: 0;
        font-size: 0.88rem;
        line-height: 1.45;
        color: var(--dronobox-ink-faint);
    }
    &__note {
        display: flex;
        align-items: flex-start;
        gap: 0.55rem;
        margin: 0;
        padding: 0.8rem 1rem;
        border-radius: 0.5rem;
        background: var(--dronobox-panel);
        line-height: 1.45;

        .iconify {
            flex: none;
            width: 1.15rem;
            height: 1.15rem;
            margin-top: 0.12rem;
        }
        &.is-ok {
            color: var(--dronobox-ok);
        }
        &.is-warn {
            color: var(--dronobox-ink);
            background: color-mix(in srgb, var(--dronobox-warn) 10%, var(--dronobox-bg-2));

            .iconify {
                color: var(--dronobox-warn);
            }
        }
        &.is-bad {
            color: var(--dronobox-bad);
        }
    }
    &__why {
        padding: 1rem 0 0;
        border-top: 1px solid var(--dronobox-line);
        color: var(--dronobox-ink-soft);

        h2 {
            margin: 0 0 0.4rem;
            font-size: 0.95rem;
            font-weight: 620;
            color: var(--dronobox-ink);
        }
        p {
            margin: 0;
            line-height: 1.6;
        }
    }
    &__actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-start;
        gap: 0.6rem;
        margin-top: 0.5rem;

        &.is-start {
            justify-content: flex-start;
            margin-top: 0;
        }
    }
    &__count {
        margin-right: auto;
        color: var(--dronobox-ink-soft);
        font-size: 0.9rem;
    }

    // meet: the map picks a part, the card under it explains it
    &__partcard {
        display: grid;
        gap: 0.75rem;
        padding: 0.5rem 0 1rem;
    }
    &__partcard-head {
        display: flex;
        align-items: center;
        gap: 0.1rem;
        margin-bottom: -0.4rem;

        > span {
            margin-right: auto;
            font-variant-numeric: tabular-nums;
            font-size: 0.85rem;
            color: var(--dronobox-ink-soft);
        }
        button {
            min-height: 2.25rem;
            min-width: 2.25rem;
            justify-content: center;
        }
    }
    &__partcard-body {
        display: grid;
        gap: 0.65rem;

        h2 {
            display: flex;
            align-items: baseline;
            gap: 0.75rem;
            margin: 0;
            font-size: 1.45rem;
            font-weight: 640;
            font-stretch: 106%;
            letter-spacing: -0.015em;
            line-height: 1.1;
            color: var(--dronobox-ink);
        }
    }
    &__partcard-done {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        font-size: 0.8rem;
        font-weight: 560;
        letter-spacing: 0;
        color: var(--dronobox-ok);

        .iconify {
            width: 0.95rem;
            height: 0.95rem;
        }
    }
    &__partcard-what {
        margin: 0;
        font-size: 1rem;
        line-height: 1.55;
        color: var(--dronobox-ink);
    }
    &__partcard-links {
        margin: 0;
        font-size: 0.95rem;
        line-height: 1.5;
        color: var(--dronobox-ink-soft);
    }
    &__partcard-check {
        display: grid;
        gap: 0.3rem;
        padding-top: 0.65rem;
        border-top: 1px solid var(--dronobox-line);

        h3 {
            margin: 0;
            font-size: 0.95rem;
            font-weight: 620;
            color: var(--dronobox-accent);
        }
        p {
            margin: 0;
            line-height: 1.5;
            color: var(--dronobox-ink);
        }
    }
    &__partcard-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem 0.9rem;

        small {
            flex: 1 1 12rem;
            font-size: 0.78rem;
            line-height: 1.4;
            color: var(--dronobox-ink-faint);
        }
    }
    &__stage-assembly {
        position: absolute;
        left: 1.5rem;
        bottom: 1.5rem;
        display: grid;
        grid-template-columns: auto minmax(7rem, 12rem) auto;
        align-items: center;
        gap: 0.35rem 0.6rem;
        padding: 0.65rem 0.85rem;
        border-radius: 0.9rem;
        background: var(--dronobox-panel);
        box-shadow: inset 0 0 0 1px var(--dronobox-line-strong);

        label {
            grid-column: 1 / -1;
            font-size: 0.8rem;
            font-weight: 600;
            color: var(--dronobox-ink);
        }
        span {
            font-size: 0.78rem;
            color: var(--dronobox-ink-soft);
        }
        input {
            width: 100%;
            accent-color: var(--dronobox-accent);
            cursor: ew-resize;
        }
    }
    &__stage-caption {
        position: absolute;
        inset: auto 1.5rem 1.5rem;
        margin: 0;
        color: var(--dronobox-ink-soft);
        text-align: center;
        font-size: 0.85rem;
        pointer-events: none;
    }

    // level: a bubble level
    &__level {
        display: grid;
        grid-template-columns: 9.5rem minmax(0, 1fr);
        align-items: center;
        gap: 1.25rem;
        padding: 0.5rem 0;

        svg {
            width: 100%;
            height: auto;
            overflow: visible;
        }
    }
    &__level-ring {
        fill: var(--dronobox-bg-2);
        stroke: var(--dronobox-line-strong);
        stroke-width: 1;
    }
    &__level-progress {
        fill: none;
        stroke: var(--dronobox-accent);
        stroke-width: 3;
        stroke-linecap: round;
        stroke-dasharray: 100;
        transform: rotate(-90deg);
        transition:
            stroke-dashoffset 0.25s linear,
            stroke 0.3s var(--dronobox-ease-soft);

        .is-ready &,
        .is-done & {
            stroke: var(--dronobox-ok);
        }
        .is-tilted &,
        .is-moving & {
            transition-duration: 0.45s, 0.3s;
            transition-timing-function: var(--dronobox-ease-out), ease;
        }
    }
    &__level-zone {
        fill: none;
        stroke: var(--dronobox-line-strong);
        stroke-dasharray: 2 3;
    }
    &__level-cross {
        stroke: var(--dronobox-line);
    }
    &__level-bubble {
        fill: var(--dronobox-ink);
        transition:
            transform 0.15s linear,
            fill 0.3s var(--dronobox-ease-soft);

        .is-tilted & {
            fill: var(--dronobox-warn);
        }
        .is-ready &,
        .is-done & {
            fill: var(--dronobox-ok);
        }
    }
    &__level-text {
        display: grid;
        gap: 0.35rem;

        strong {
            font-size: 1.15rem;
            font-weight: 600;
        }
        span {
            color: var(--dronobox-ink-soft);
            line-height: 1.45;
        }
        .is-tilted & strong {
            color: var(--dronobox-warn);
        }
        .is-done & strong {
            color: var(--dronobox-ok);
        }
    }

    // esc
    &__control {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 0.5rem;
        padding: 0.25rem 0;

        label {
            font-weight: 600;
        }
        output {
            font-family: var(--dronobox-font-mono);
            color: var(--dronobox-ink-soft);
        }
        input {
            grid-column: 1 / -1;
            width: 100%;
            min-height: 1.75rem;
            cursor: ew-resize;
        }
    }

    // safety
    &__checks {
        display: grid;

        > * {
            padding: 0.85rem 0;
            border-bottom: 1px solid var(--dronobox-line);
        }
        > :first-child {
            border-top: 1px solid var(--dronobox-line);
        }
    }

    // done
    &__checklist {
        display: grid;
        gap: 0.55rem;
        margin: 0;
        padding: 0;
        list-style: none;

        li {
            display: flex;
            align-items: center;
            gap: 0.6rem;
            font-weight: 600;
        }
        .iconify {
            color: var(--dronobox-accent);
        }
    }

    &__instructor {
        display: grid;
        gap: 0.6rem;
        margin-top: auto;
        padding-top: 1rem;
        border-top: 1px solid var(--dronobox-line-strong);

        h2 {
            margin: 0;
            font-family: var(--dronobox-font-mono);
            font-size: 0.75rem;
            font-weight: 500;
            color: var(--dronobox-warn);
        }
    }

    // stage
    &__stage {
        position: relative;
        background: radial-gradient(ellipse at 50% 43%, var(--dronobox-studio), var(--dronobox-bg-2) 76%);
        .kit-stage__label.is-active {
            z-index: 1;
        }
    }
    &__hud {
        position: absolute;
        left: 1.5rem;
        bottom: 1.5rem;
        pointer-events: none;
        display: flex;
        margin: 0;

        div {
            display: grid;
            gap: 0.2rem;
            min-width: 4.5rem;
            padding: 0.1rem 1.1rem 0.1rem 0.75rem;
            border-left: 1px solid var(--dronobox-line-strong);
        }
        dt {
            font-size: 0.72rem;
            color: var(--dronobox-ink-faint);
        }
        dd {
            margin: 0;
            font-size: 1.15rem;
            font-weight: 500;
        }
        .is-roll {
            border-left-color: var(--dronobox-roll);
        }
        .is-pitch {
            border-left-color: var(--dronobox-pitch);
        }
        .is-yaw {
            border-left-color: var(--dronobox-yaw);
        }
    }

    @media (max-width: 960px) {
        &__bar {
            flex-wrap: wrap;
            padding: 0.65rem 1rem;
            gap: 0.5rem 1rem;
        }
        &__bar-actions {
            margin-left: auto;
        }
        &__progress {
            order: 3;
            flex-basis: 100%;
            max-width: none;
        }
        // Stacked: the stage on top, the lesson under it, and the page scrolls as a whole.
        height: auto;
        min-height: 100%;

        &__main {
            display: flex;
            flex-direction: column;
            flex: none;
        }
        &__stage {
            order: -1;
            flex: none;
            height: clamp(16rem, 34svh, 26rem);
            position: sticky;
            top: 0;
            z-index: 2;
            border-bottom: 1px solid var(--dronobox-line);

            .kit-stage__toolbar {
                inset: 0.5rem 0.75rem auto;
            }
            // Keep each interactive anchor on the model without stacking labels on a small screen.
            .kit-stage__label.is-dim.is-visible {
                font-size: 0;
                padding: 0.35rem;
                margin: -0.75rem;
                border: 0;
                background: transparent;
                opacity: 1;
                &::before {
                    content: "";
                    display: block;
                    width: 0.72rem;
                    height: 0.72rem;
                    border: 2px solid var(--dronobox-panel);
                    border-radius: 50%;
                    background: var(--dronobox-ink);
                }
            }
        }
        &__stage-assembly {
            left: 50%;
            transform: translateX(-50%);
            bottom: 0.5rem;
            padding: 0.45rem 0.75rem;
            gap: 0.12rem 0.55rem;
            width: min(94%, 23rem);
            grid-template-columns: auto minmax(0, 1fr) auto;
        }
        &__lesson {
            padding: 1.25rem 1rem 2rem;
            overflow: visible;
        }
        &__level {
            grid-template-columns: 7rem minmax(0, 1fr);
        }
    }
}

.dbx-fade-enter-active,
.dbx-fade-leave-active,
.dbx-swap-enter-active,
.dbx-swap-leave-active {
    transition: opacity 0.15s var(--dronobox-ease-soft);
}
.dbx-fade-enter-from,
.dbx-fade-leave-to,
.dbx-swap-enter-from,
.dbx-swap-leave-to {
    opacity: 0;
}
</style>
