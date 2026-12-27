import type { ButtonHTMLAttributes } from 'react';
import { useGame } from './GameContext';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { sound?: 'ui_confirm' | 'ui_back' };

/** A line of a menu: only text, with the light on the one that is chosen. */
export function MenuButton({ sound = 'ui_confirm', onClick, className = '', ...rest }: Props) {
  const game = useGame();
  return (
    <button
      type="button"
      className={`menu-item ${className}`}
      onPointerEnter={() => game.uiSound('ui_hover')}
      onClick={(e) => {
        game.uiSound(sound);
        onClick?.(e);
      }}
      {...rest}
    />
  );
}
