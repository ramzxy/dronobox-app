<template>
    <div
        ref="track"
        class="spin-throttle"
        :class="{ 'is-active': dragging, 'is-disabled': disabled }"
        :style="{ '--level': level }"
        role="slider"
        :aria-label="label"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="Math.round(level * 100)"
        :aria-disabled="disabled || undefined"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
        @lostpointercapture="onUp"
        @contextmenu.prevent
    >
        <span class="spin-throttle__fill" aria-hidden="true"></span>
        <span class="spin-throttle__label">{{ label }}</span>
        <span class="spin-throttle__max" aria-hidden="true">{{ maxLabel }}</span>
        <span class="spin-throttle__thumb" aria-hidden="true">
            <UIcon name="i-lucide-fan" />
        </span>
    </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";

/**
 * A throttle you have to keep holding: drag the knob to the right to spin, let go and it springs
 * back to zero, so a motor never keeps running by itself. Mouse and touch only on purpose: any key
 * press switches Betaflight's motor test off.
 */

const props = defineProps<{
    label: string;
    /** Shown at the far end of the track, e.g. the throttle that full travel means. */
    maxLabel: string;
    disabled?: boolean;
}>();

const emit = defineEmits<{
    /** 0..1 while held; 0 again on release. */
    level: [value: number];
}>();

const track = ref<HTMLElement | null>(null);
const level = ref(0);
const dragging = ref(false);
let pointer: number | null = null;

function levelAt(event: PointerEvent): number {
    const box = track.value!.getBoundingClientRect();
    const knob = box.height;
    return Math.max(0, Math.min(1, (event.clientX - box.left - knob / 2) / (box.width - knob)));
}

function set(value: number): void {
    if (value === level.value) return;
    level.value = value;
    emit("level", value);
}

function onDown(event: PointerEvent): void {
    if (props.disabled || event.button !== 0 || pointer !== null) return;
    pointer = event.pointerId;
    track.value?.setPointerCapture(event.pointerId);
    dragging.value = true;
    set(levelAt(event));
}

function onMove(event: PointerEvent): void {
    if (event.pointerId !== pointer) return;
    set(levelAt(event));
}

function onUp(event?: PointerEvent): void {
    if (pointer === null || (event && event.pointerId !== pointer)) return;
    if (track.value?.hasPointerCapture(pointer)) track.value.releasePointerCapture(pointer);
    pointer = null;
    dragging.value = false;
    set(0);
}

onBeforeUnmount(() => onUp());
</script>

<style lang="less">
.spin-throttle {
    --level: 0;
    --knob: 3.25rem;
    position: relative;
    height: var(--knob);
    border-radius: 999px;
    background: var(--dronobox-bg-2);
    box-shadow: inset 0 0 0 1px var(--dronobox-line-strong);
    cursor: grab;
    touch-action: none;
    user-select: none;
    overflow: hidden;

    &.is-active {
        cursor: grabbing;
    }
    &.is-disabled {
        cursor: not-allowed;
        opacity: 0.45;
    }

    &__fill {
        position: absolute;
        inset: 0 auto 0 0;
        width: calc(var(--knob) + (100% - var(--knob)) * var(--level));
        border-radius: 999px;
        background: linear-gradient(
            90deg,
            color-mix(in srgb, var(--dronobox-pick) 35%, transparent),
            var(--dronobox-pick)
        );
        opacity: calc(0.25 + var(--level) * 0.75);
        transition:
            width 0.28s var(--dronobox-ease-out),
            opacity 0.28s var(--dronobox-ease-out);
    }
    &.is-active &__fill {
        transition: none;
    }
    &__label {
        position: absolute;
        inset: 0 4.5rem 0 calc(var(--knob) + 0.9rem);
        display: flex;
        align-items: center;
        font-size: 0.92rem;
        font-weight: 600;
        color: var(--dronobox-ink);
        opacity: calc(1 - var(--level) * 1.6);
        pointer-events: none;
    }
    &__max {
        position: absolute;
        inset: 0 1.1rem 0 auto;
        display: flex;
        align-items: center;
        font-family: var(--dronobox-font-mono);
        font-size: 0.72rem;
        color: var(--dronobox-ink-faint);
        pointer-events: none;
    }
    &__thumb {
        position: absolute;
        top: 0;
        left: calc((100% - var(--knob)) * var(--level));
        display: grid;
        place-items: center;
        width: var(--knob);
        height: var(--knob);
        border-radius: 999px;
        background: var(--dronobox-button);
        color: var(--dronobox-on-accent);
        box-shadow: 0 0.4rem 1rem -0.4rem rgba(0, 0, 0, 0.6);
        transition: left 0.28s var(--dronobox-ease-out);

        .iconify {
            width: 1.4rem;
            height: 1.4rem;
        }
    }
    // No spinning icon on the knob: it would hint at a direction the participant has to find out.
    &.is-active &__thumb {
        transition: none;
    }
}
</style>
