<template>
    <AssemblyWorkshop :start-at-setup="!!resume" @instructor="instructorOpen = true">
        <div class="dronobox-welcome">
            <div class="dronobox-welcome__body">
                <h1 class="dronobox-welcome__title">{{ $t("dronobox:welcomeTitle") }}</h1>
                <p class="dronobox-welcome__lead">{{ $t("dronobox:welcomeLead") }}</p>

                <p v-if="resume" class="dronobox-welcome__resume" role="status">
                    <UIcon name="i-lucide-history" />
                    <span>{{ $t("dronobox:welcomeResume", resume) }}</span>
                </p>

                <ol class="dronobox-welcome__steps">
                    <li>
                        <span class="dronobox-welcome__num">01</span>
                        <div>
                            <strong>{{ $t("dronobox:welcomeStep1") }}</strong>
                            <span>{{ $t("dronobox:welcomeStep1Help") }}</span>
                        </div>
                    </li>
                    <li>
                        <span class="dronobox-welcome__num">02</span>
                        <div>
                            <strong>{{ $t("dronobox:welcomeStep2") }}</strong>
                            <span>{{ $t("dronobox:welcomeStep2Help") }}</span>
                        </div>
                    </li>
                </ol>

                <div class="dronobox-welcome__connect">
                    <ConnectButton />
                </div>

                <div class="dronobox-welcome__virtual">
                    <div>
                        <strong>{{ $t("dronobox:welcomeVirtualTitle") }}</strong>
                        <span>{{ $t("dronobox:welcomeVirtualHelp") }}</span>
                    </div>
                    <UButton
                        color="neutral"
                        variant="outline"
                        icon="i-lucide-monitor"
                        :label="$t('dronobox:welcomeDemo')"
                        @click="connectVirtual"
                    />
                </div>

                <details class="dronobox-welcome__trouble">
                    <summary>{{ $t("dronobox:welcomeTroubleTitle") }}</summary>
                    <ul>
                        <li>{{ $t("dronobox:welcomeTrouble1") }}</li>
                        <li>{{ $t("dronobox:welcomeTrouble2") }}</li>
                        <li>{{ $t("dronobox:welcomeTrouble3") }}</li>
                        <li>{{ $t("dronobox:welcomeTrouble4") }}</li>
                    </ul>
                </details>
            </div>

            <p class="dronobox-welcome__footer">
                {{ $t("dronobox:welcomeFooter") }}
                <a :href="DRONOBOX_KIT.sourceUrl" target="_blank" rel="noopener noreferrer">
                    {{ $t("dronobox:welcomeSource") }}
                </a>
                <button type="button" class="dronobox-welcome__instructor" @click="instructorOpen = true">
                    {{ $t("dronobox:instructorMenu") }}
                </button>
            </p>
        </div>
    </AssemblyWorkshop>
    <InstructorDialog v-model:open="instructorOpen" />
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { i18n } from "@/js/localization";
import { DRONOBOX_KIT } from "@/dronobox/kit";
import { DRONOBOX_STEPS, useDronoBoxStore } from "@/stores/dronobox";
import ConnectButton from "@/components/device-picker/ConnectButton.vue";
import DeviceHandler from "@/js/device_handler";
import { connectDisconnect } from "@/js/serial_backend";
import AssemblyWorkshop from "./AssemblyWorkshop.vue";
import InstructorDialog from "./InstructorDialog.vue";

const store = useDronoBoxStore();
const instructorOpen = ref(false);

// Every lesson also works without a kit: Betaflight's virtual flight controller, with the
// DronoBox's own virtual drone answering for the sensors (see stores/dronoboxVirtual.ts).
function connectVirtual(): void {
    store.selectProgress("virtual");
    DeviceHandler.devicePicker.selectedDevice = "virtual";
    connectDisconnect();
}

// A cable knocked loose or a save that did not reconnect lands here mid-flow; say where the
// group was so they know pressing Connect carries on rather than starting over.
const resume = computed(() => {
    if (!store.completed.length) {
        return null;
    }
    const name = store.step;
    return {
        n: DRONOBOX_STEPS.indexOf(name) + 1,
        step: i18n.getMessage(`dronobox:step${name.charAt(0).toUpperCase()}${name.slice(1)}`),
    };
});
</script>
<style lang="less">
.dronobox-welcome {
    &__body {
        display: grid;
        gap: 1.2rem;
        min-width: 0;
        .dronobox-welcome__title {
            margin: 0;
        }
    }
    &__resume {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        margin: 0;
        font-weight: 560;

        .iconify {
            flex: none;
            width: 1.25rem;
            height: 1.25rem;
            color: var(--dronobox-accent);
        }
    }
    &__steps {
        display: grid;
        margin: 0.25rem 0 0;
        gap: 1rem;
        padding: 0;
        list-style: none;

        li {
            display: flex;
            gap: 0.5rem;
            align-items: baseline;
        }
        div {
            display: grid;
            gap: 0.15rem;
        }
        strong {
            font-size: 1.02rem;
            color: var(--dronobox-ink);
        }
        div span {
            color: var(--dronobox-ink-soft);
            line-height: 1.45;
            text-wrap: pretty;
        }
    }
    &__num {
        flex: none;
        width: 1.5rem;
        font-family: var(--dronobox-font-mono);
        font-size: 0.8rem;
        font-variant-numeric: tabular-nums;
        color: var(--dronobox-accent);
    }
    &__connect {
        display: grid;
        gap: 0.5rem;
        justify-items: start;
        margin: 0.25rem 0 0.5rem;

        .sidebar-connect {
            width: 100%;

            .sidebar-connect__label {
                display: inline;
            }
            .sidebar-connect__group {
                width: 100% !important;
            }
        }

        .sidebar-connect__group {
            gap: 0.5rem;
        }
        .sidebar-connect__group > button {
            height: 3rem;
            margin: 0;
            border-radius: 1rem;
            transition:
                background-color 0.2s var(--dronobox-ease-soft),
                box-shadow 0.2s var(--dronobox-ease-soft);
        }
        .sidebar-connect__main {
            background: var(--dronobox-accent);
            color: var(--dronobox-on-accent);
            font-size: 1rem;
            font-weight: 600;
        }
        .sidebar-connect__group > button:last-child:not(.sidebar-connect__main) {
            flex: none;
            justify-content: center;
            width: 3rem;
            padding: 0;
            background: transparent;
            color: var(--dronobox-ink);
            box-shadow: inset 0 0 0 1px var(--dronobox-line-strong);
        }
        @media (hover: hover) and (pointer: fine) {
            .sidebar-connect__main:hover:not(:disabled) {
                background: var(--dronobox-button-hover);
            }
            .sidebar-connect__group > button:last-child:not(.sidebar-connect__main):hover {
                box-shadow: inset 0 0 0 1px var(--dronobox-ink);
            }
        }
    }
    &__virtual {
        display: grid;
        gap: 0.85rem;
        padding: 1.25rem 0 0.25rem;
        border-top: 1px solid var(--dronobox-line);
        justify-items: start;

        div {
            display: grid;
            gap: 0.15rem;
        }
        strong {
            font-size: 0.95rem;
            color: var(--dronobox-ink);
        }
        div span {
            font-size: 0.94rem;
            line-height: 1.5;
            color: var(--dronobox-ink-soft);
        }
        button {
            min-height: 2.5rem;
            padding: 0 0.95rem;
        }
    }
    &__trouble {
        color: var(--dronobox-ink-soft);

        summary {
            cursor: pointer;
            font-weight: 600;
            color: var(--dronobox-ink);
        }
        ul {
            display: grid;
            gap: 0.35rem;
            margin: 0.6rem 0 0;
            padding-left: 1.25rem;
            line-height: 1.45;
        }
    }
    p.dronobox-welcome__footer {
        margin: 1.5rem 0 0;
        font-size: 0.8rem;
        color: var(--dronobox-ink-faint);

        a,
        button {
            color: var(--dronobox-ink-soft);
            text-decoration: underline;
            text-underline-offset: 2px;
        }
        button {
            margin-left: 0.75rem;
            padding: 0;
            border: 0;
            background: none;
            font: inherit;
            cursor: pointer;
        }
    }
    @media (max-width: 850px) {
        &__body {
            gap: 0.8rem;
        }
        &__steps {
            gap: 0.75rem;
            font-size: 0.94rem;
        }
    }
}
</style>
