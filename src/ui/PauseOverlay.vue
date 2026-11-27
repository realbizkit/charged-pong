<script setup lang="ts">
import { fs, px } from './px';
import { useController } from './useController';

const { game } = useController();
</script>

<template>
  <div class="dim" :style="{ top: px(game.cfg.field.top) }" role="status" @click="game.togglePause()">
    <div class="t c" :style="{ top: px(156 - game.cfg.field.top), fontSize: fs(5) }">PAUSED</div>
  </div>
</template>

<style scoped>
.dim {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(5, 6, 15, 0.6);
  color: var(--fg);
  cursor: pointer;
}
</style>
