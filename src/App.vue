<script setup lang="ts">
import { provide } from 'vue';
import { controllerKey, createController } from './ui/controller';
import GameStage from './ui/GameStage.vue';
import HelpBar from './ui/HelpBar.vue';
import TouchControls from './ui/TouchControls.vue';

provide(controllerKey, createController());
</script>

<template>
  <GameStage />
  <TouchControls />
  <HelpBar />
</template>
