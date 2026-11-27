<script setup lang="ts">
import { computed } from 'vue';
import { fs, px } from './px';
import { useController } from './useController';

const { game, view } = useController();

const winnerNum = computed(() => (view.winner ?? 0) + 1);
const winnerColor = computed(() => (view.winner === 0 ? 'var(--p1)' : 'var(--p2)'));
const summary = computed(() =>
  view.format > 1 ? `MATCH ${view.wins0} - ${view.wins1}` : `HP ${view.hp0} - ${view.hp1}`,
);
</script>

<template>
  <div class="layer clickable" role="status" @click="game.start()">
    <!-- panel spans y = 72..276 -->
    <div class="panel" :style="{ top: px(72), height: px(204) }" />
    <div class="t c" :style="{ top: px(90), fontSize: fs(5) }">GAME OVER</div>
    <div class="t c" :style="{ top: px(134), fontSize: fs(5), color: winnerColor }">P{{ winnerNum }} WINS</div>
    <div class="t c" :style="{ top: px(184), fontSize: fs(2) }">{{ summary }}</div>
    <div class="t c blink" :style="{ top: px(212), fontSize: fs(2) }">ENTER OR TAP: REMATCH</div>
    <button type="button" class="t c menu" :style="{ top: px(244), fontSize: fs(1) }" @click.stop="game.back()">
      ESC: MENU
    </button>
  </div>
</template>

<style scoped>
.clickable {
  cursor: pointer;
}

.menu {
  all: unset;
  position: absolute;
  left: 0;
  right: 0;
  text-align: center;
  white-space: pre;
  line-height: 1;
  color: var(--hint);
  cursor: pointer;
}
</style>
