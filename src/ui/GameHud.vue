<script setup lang="ts">
import { computed } from 'vue';
import { fs, px } from './px';
import { useController } from './useController';

const { game, view } = useController();
const cfg = game.cfg;

// Same layout numbers as the original canvas HUD (logical pixels).
const W = cfg.field.w;
const BAR_W = Math.floor(W * 0.33);
const BAR_X = 26;
const NUM_X = BAR_X + BAR_W + 6;

const frac0 = computed(() => Math.max(0, Math.min(1, view.hp0 / cfg.match.health)));
const frac1 = computed(() => Math.max(0, Math.min(1, view.hp1 / cfg.match.health)));
const showScore = computed(() => view.format > 1);

const banner = computed(() => ({
  text: 'THIS ROUND: ALL BALLS ' + (view.roundSign > 0 ? '+' : '-'),
  color: view.roundSign > 0 ? 'var(--pos)' : 'var(--neg)',
}));
</script>

<template>
  <div class="layer hud" aria-live="off">
    <!-- P1 -->
    <div class="t p1" :style="{ top: px(6), left: px(8), fontSize: fs(1) }">P1</div>
    <div class="bar" :style="{ top: px(5), left: px(BAR_X), width: px(BAR_W), height: px(9) }">
      <div class="fill p1bg" :style="{ width: frac0 * 100 + '%', left: 0 }" />
    </div>
    <div class="t" :style="{ top: px(6), left: px(NUM_X), fontSize: fs(1) }">{{ view.hp0 }}</div>

    <!-- P2 -->
    <div class="t p2" :style="{ top: px(6), right: px(8), fontSize: fs(1) }">P2</div>
    <div class="bar" :style="{ top: px(5), right: px(BAR_X), width: px(BAR_W), height: px(9) }">
      <div class="fill p2bg" :style="{ width: frac1 * 100 + '%', right: 0 }" />
    </div>
    <div class="t" :style="{ top: px(6), right: px(NUM_X), fontSize: fs(1) }">{{ view.hp1 }}</div>

    <!-- Round score (best-of-N only) -->
    <template v-if="showScore">
      <div class="t p1" :style="{ top: px(5), right: px(W / 2 + 8), fontSize: fs(2) }">{{ view.wins0 }}</div>
      <div class="t c" :style="{ top: px(5), fontSize: fs(2) }">-</div>
      <div class="t p2" :style="{ top: px(5), left: px(W / 2 + 8), fontSize: fs(2) }">{{ view.wins1 }}</div>
    </template>

    <!-- Repel mode: announce the shared sign at the start of the round -->
    <div
      v-if="view.bannerAlpha > 0"
      class="t c"
      :style="{ top: px(cfg.field.top + 18), fontSize: fs(2), color: banner.color, opacity: view.bannerAlpha }"
    >
      {{ banner.text }}
    </div>
  </div>
</template>

<style scoped>
.hud {
  pointer-events: none;
}

.bar {
  position: absolute;
  background: var(--dim);
}

.fill {
  position: absolute;
  top: 0;
  bottom: 0;
}

.p1,
.p1bg {
  color: var(--p1);
}
.p2,
.p2bg {
  color: var(--p2);
}
.p1bg {
  background: var(--p1);
}
.p2bg {
  background: var(--p2);
}
</style>
