<script setup lang="ts" generic="T extends string | number">
import { fs, px } from './px';

defineProps<{
  items: { label: string; value: T }[];
  selected: T;
  focused: boolean;
  /** Top of the row in logical pixels. */
  y: number;
  label: string;
}>();
defineEmits<{ choose: [value: T] }>();
</script>

<template>
  <div class="row" role="radiogroup" :aria-label="label" :style="{ top: px(y) }">
    <div class="inner">
      <span v-if="focused" class="arrow left" :style="{ fontSize: fs(2) }" aria-hidden="true">&lt;</span>
      <button
        v-for="it in items"
        :key="it.value"
        type="button"
        role="radio"
        :aria-checked="it.value === selected"
        class="opt"
        :class="{ sel: it.value === selected, focused }"
        :style="{ fontSize: fs(2) }"
        @click.stop="$emit('choose', it.value)"
      >
        {{ it.label }}
      </button>
      <span v-if="focused" class="arrow right" :style="{ fontSize: fs(2) }" aria-hidden="true">&gt;</span>
    </div>
  </div>
</template>

<style scoped>
.row {
  position: absolute;
  left: 0;
  right: 0;
  display: flex;
  justify-content: center;
}

.inner {
  position: relative;
  display: flex;
  gap: calc(var(--px) * 16);
}

.opt {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  height: calc(var(--px) * 20);
  padding: 0 calc(var(--px) * 12);
  display: flex;
  align-items: center;
  line-height: 1;
  white-space: pre;
  color: var(--hint);
  border-top: calc(var(--px) * 2) solid var(--dim);
  border-bottom: calc(var(--px) * 2) solid var(--dim);
}

.opt.sel {
  background: var(--hint);
  color: var(--bg);
  border-color: var(--hint);
}

.opt.sel.focused {
  background: var(--fg);
  border-color: var(--fg);
}

.opt:focus-visible {
  outline: calc(var(--px) * 1) dashed var(--fg);
  outline-offset: calc(var(--px) * 2);
}

.arrow {
  position: absolute;
  top: 0;
  height: calc(var(--px) * 20);
  display: flex;
  align-items: center;
  line-height: 1;
  color: var(--fg);
}

.arrow.left {
  right: 100%;
  margin-right: calc(var(--px) * 12);
}

.arrow.right {
  left: 100%;
  margin-left: calc(var(--px) * 12);
}
</style>
