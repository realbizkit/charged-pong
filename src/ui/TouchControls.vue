<script setup lang="ts">
import { useController } from './useController';

const { input, view } = useController();

function down(side: 0 | 1, action: 'sign' | 'fire') {
  if (action === 'sign') input.pressSign(side);
  else input.setTouchFire(side, true);
}
function up(side: 0 | 1, action: 'sign' | 'fire') {
  if (action === 'fire') input.setTouchFire(side, false);
}
</script>

<template>
  <div class="touch">
    <div v-for="side in [0, 1] as const" :key="side" class="pair" :class="side === 0 ? 'p1' : 'p2'">
      <button v-if="!view.locked" type="button" @pointerdown.prevent="down(side, 'sign')">+/-</button>
      <button
        type="button"
        @pointerdown.prevent="down(side, 'fire')"
        @pointerup.prevent="up(side, 'fire')"
        @pointercancel.prevent="up(side, 'fire')"
        @pointerleave.prevent="up(side, 'fire')"
      >
        FIRE
      </button>
    </div>
  </div>
</template>

<style scoped>
.touch {
  display: none;
  width: min(96vw, 900px);
  justify-content: space-between;
}

.pair {
  display: flex;
  gap: 8px;
}

button {
  width: 84px;
  height: 56px;
  font: bold 16px monospace;
  color: #05060f;
  border: 2px solid #fff3;
  border-radius: 6px;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.p1 button {
  background: #ffd23d;
}
.p2 button {
  background: #7dff5a;
}

@media (pointer: coarse) {
  .touch {
    display: flex;
  }
}
</style>
