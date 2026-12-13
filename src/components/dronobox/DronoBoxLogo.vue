<template>
    <span class="droneteam-logo" role="img" :aria-label="$t('dronobox:logoByline')"></span>
</template>

<style lang="less">
.droneteam-logo {
    display: block;
    flex: none;
    height: var(--team-logo-height, 2.5rem);
    aspect-ratio: 261.64 / 62.25;
    background-color: var(--dronobox-brand);
    mask: url("../../images/droneteam-twente.svg") left center / auto 100% no-repeat;

    .dark & {
        background-color: var(--dronobox-ink);
    }
    // The emblem occupies the first 84 units of the original wordmark.
    @media (max-width: 620px) {
        aspect-ratio: 89 / 62.25;
        height: 1.85rem;
    }
}
</style>
