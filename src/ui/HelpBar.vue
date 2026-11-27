<script setup lang="ts">
import { useController } from './useController';

const { game, view } = useController();
</script>

<template>
  <div class="help">
    P1: W/S move, A flip charge (Advanced mode only), D hold+release to fire &nbsp;|&nbsp; P2: Up/Down move, Right flip
    charge, Left hold+release to fire &nbsp;|&nbsp; P pause &nbsp;|&nbsp;
    <button type="button" class="mute" :aria-pressed="view.muted" @click="game.toggleMute()">
      {{ view.muted ? 'SOUND OFF (M)' : 'SOUND ON (M)' }}
    </button>
  </div>
</template>

<style scoped>
.help {
  font-size: 12px;
  opacity: 0.7;
  text-align: center;
  font-family: monospace;
}

.mute {
  all: unset;
  cursor: pointer;
  text-decoration: underline dotted;
}

.mute:focus-visible {
  outline: 1px dashed currentColor;
}

@media (pointer: coarse) {
  .help {
    display: none;
  }
}
</style>
