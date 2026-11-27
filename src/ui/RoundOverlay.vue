<script setup lang="ts">
import { computed } from 'vue';
import { fs, px } from './px';
import { useController } from './useController';

const { game, view } = useController();

const isDraw = computed(() => view.winner == null || view.winner < 0);
const winnerNum = computed(() => (view.winner ?? 0) + 1);
const winnerColor = computed(() => (view.winner === 0 ? 'var(--p1)' : 'var(--p2)'));
</script>

<template>
  <div class="layer clickable" role="status" @click="game.start()">
    <!-- panel spans y = 96..246 -->
    <div class="panel" :style="{ top: px(96), height: px(150) }" />
    <template v-if="isDraw">
      <div class="t c" :style="{ top: px(118), fontSize: fs(5) }">DRAW</div>
      <div class="t c" :style="{ top: px(170), fontSize: fs(2) }">ROUND REPLAYS</div>
    </template>
    <template v-else>
      <div class="t c" :style="{ top: px(112), fontSize: fs(2) }">ROUND {{ view.round }}</div>
      <div class="t c" :style="{ top: px(136), fontSize: fs(4), color: winnerColor }">P{{ winnerNum }} SCORES</div>
      <div class="t c" :style="{ top: px(180), fontSize: fs(2) }">SCORE {{ view.wins0 }} - {{ view.wins1 }}</div>
    </template>
    <div class="t c blink" :style="{ top: px(212), fontSize: fs(1) }">ENTER OR TAP: NEXT ROUND</div>
  </div>
</template>

<style scoped>
.clickable {
  cursor: pointer;
}
</style>
