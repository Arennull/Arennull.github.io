import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Game, View } from '../app/game';

export const GameContext = createContext<Game | null>(null);

export function useGame(): Game {
  const game = useContext(GameContext);
  if (!game) throw new Error('useGame must be used inside GameContext');
  return game;
}

/** What the game shows now. The component is drawn again only when it changes. */
export function useView(): View {
  const game = useGame();
  return useSyncExternalStore(game.subscribe, game.look);
}
export function useSettings() {
  const game = useGame();
  return useSyncExternalStore(game.subscribe, () => game.settings);
}
