import { inject } from 'vue';
import { controllerKey, type GameController } from './controller';

export function useController(): GameController {
  const c = inject(controllerKey);
  if (!c) throw new Error('GameController was not provided');
  return c;
}
