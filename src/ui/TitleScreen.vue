<script setup lang="ts">
import { computed } from 'vue';
import type { ModeKey } from '../core/config';
import OptionRow from './OptionRow.vue';
import { fs, px } from './px';
import { useController } from './useController';

const { game, view } = useController();
const cfg = game.cfg;

const modeItems = cfg.modes.list.map((k) => ({ label: cfg.modes.defs[k].label, value: k }));
const formatItems = cfg.match.formats.map((f) => ({ label: f === 1 ? 'SINGLE' : 'BEST ' + f, value: f }));

const modeDesc = computed(() => cfg.modes.defs[view.matchMode].desc);
const formatDesc = computed(() =>
  view.format === 1 ? 'ONE ROUND DECIDES' : 'FIRST TO ' + Math.ceil(view.format / 2) + ' ROUND WINS',
);

const flip = computed(() => (view.locked ? [] : ['A: FLIP CHARGE +/- (COSTS ' + cfg.shot.flipCost + ')']));
const flip2 = computed(() => (view.locked ? [] : ['RIGHT: FLIP CHARGE +/- (COSTS ' + cfg.shot.flipCost + ')']));
const p1Lines = computed(() => ['P1   W S: MOVE', ...flip.value, 'D: HOLD TO CHARGE,', '   RELEASE TO FIRE']);
const p2Lines = computed(() => [
  'P2   UP DOWN: MOVE',
  ...flip2.value,
  'LEFT: HOLD TO CHARGE,',
  '      RELEASE TO FIRE',
]);

function chooseMode(m: ModeKey) {
  game.focusMenuRow(0);
  game.selectMode(m);
}
function chooseFormat(f: number) {
  game.focusMenuRow(1);
  game.selectFormat(f);
}
</script>

<template>
  <div class="layer title" @click="game.start()">
    <div class="rule top" />
    <div class="rule bottom" />

    <div class="t c logo" :style="{ top: px(16), fontSize: fs(6) }">
      <span class="pos">CHARGED</span> <span class="neg">PONG</span>
    </div>

    <div class="t c hint" :style="{ top: px(70), fontSize: fs(1) }">
      {{ 'UP DOWN: SELECT ROW    LEFT RIGHT: CHOOSE' }}
    </div>

    <div class="t c" :class="view.menuRow === 0 ? 'on' : 'hint'" :style="{ top: px(90), fontSize: fs(1) }">
      GAME MODE
    </div>
    <OptionRow
      :items="modeItems"
      :selected="view.matchMode"
      :focused="view.menuRow === 0"
      :y="102"
      label="Game mode"
      @choose="chooseMode"
    />
    <div class="t c" :style="{ top: px(130), fontSize: fs(1) }">{{ modeDesc }}</div>

    <div class="t c" :class="view.menuRow === 1 ? 'on' : 'hint'" :style="{ top: px(156), fontSize: fs(1) }">
      MATCH FORMAT
    </div>
    <OptionRow
      :items="formatItems"
      :selected="view.format"
      :focused="view.menuRow === 1"
      :y="168"
      label="Match format"
      @choose="chooseFormat"
    />
    <div class="t c" :style="{ top: px(196), fontSize: fs(1) }">{{ formatDesc }}</div>

    <div class="t p1" :style="{ top: px(226), left: px(110), fontSize: fs(1), lineHeight: px(12) }">
      {{ p1Lines.join('\n') }}
    </div>
    <div class="t p2" :style="{ top: px(226), left: px(340), fontSize: fs(1), lineHeight: px(12) }">
      {{ p2Lines.join('\n') }}
    </div>

    <div class="t c start blink" :style="{ top: px(316), fontSize: fs(2) }">ENTER OR TAP TO START</div>
  </div>
</template>

<style scoped>
.title {
  background: var(--bg);
  cursor: pointer;
}

.rule {
  position: absolute;
  left: 0;
  right: 0;
  height: calc(var(--px) * 2);
  background: var(--dim);
}
.rule.top {
  top: 0;
}
.rule.bottom {
  bottom: 0;
}

.pos {
  color: var(--pos);
}
.neg {
  color: var(--neg);
}
.hint {
  color: var(--hint);
}
.on {
  color: var(--fg);
}
.p1 {
  color: var(--p1);
}
.p2 {
  color: var(--p2);
}
</style>
