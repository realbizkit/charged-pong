<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import GameOverOverlay from './GameOverOverlay.vue';
import GameHud from './GameHud.vue';
import PauseOverlay from './PauseOverlay.vue';
import RoundOverlay from './RoundOverlay.vue';
import TitleScreen from './TitleScreen.vue';
import { useController } from './useController';

const { game, view, mount } = useController();
const look = game.cfg.look;

const stage = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
let cleanup: (() => void) | null = null;

onMounted(() => {
  if (stage.value && canvas.value) cleanup = mount(stage.value, canvas.value);
});
onBeforeUnmount(() => cleanup?.());

const cssVars = computed(() => ({
  '--bg': look.bg,
  '--fg': look.fg,
  '--dim': look.dim,
  '--hint': look.hint,
  '--pos': look.posColor,
  '--neg': look.negColor,
  '--p1': look.p1Color,
  '--p2': look.p2Color,
}));
</script>

<template>
  <div class="wrap">
    <div ref="stage" class="stage" :style="cssVars">
      <canvas ref="canvas" class="screen" />
      <TitleScreen v-if="view.mode === 'title'" />
      <template v-else>
        <GameHud />
        <PauseOverlay v-if="view.mode === 'paused'" />
        <RoundOverlay v-else-if="view.mode === 'roundover'" />
        <GameOverOverlay v-else-if="view.mode === 'over'" />
      </template>
    </div>
  </div>
</template>

<style scoped>
.wrap {
  position: relative;
  /* 16:9 board that fits the viewport; the stage inside scales with this width (container units). */
  width: min(96vw, calc(94vh * 16 / 9 - 60px));
  aspect-ratio: 16 / 9;
  border: 3px solid #1b2347;
  box-shadow: 0 0 24px #1b4a6a66;
  container-type: inline-size;
}

/* Touch devices show a 56px button row below the board and hide the help line: leave room for it. */
@media (pointer: coarse) {
  .wrap {
    width: min(96vw, calc((100vh - 90px) * 16 / 9));
  }
}

.stage {
  /* One logical pixel of the 640x360 board, in container-width units. */
  --px: calc(100cqw / 640);
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: var(--bg);
  color: var(--fg);
  font-family: 'Silkscreen', monospace;
  text-transform: uppercase;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.screen {
  display: block;
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
  image-rendering: crisp-edges;
  background: var(--bg);
}

/* CRT scanlines + vignette */
.wrap::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: repeating-linear-gradient(to bottom, rgba(0, 0, 0, 0) 0, rgba(0, 0, 0, 0) 2px, rgba(0, 0, 0, 0.18) 3px);
  box-shadow: inset 0 0 60px rgba(0, 0, 0, 0.55);
}
</style>
