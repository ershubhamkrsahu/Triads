"use client";

import { memo } from "react";
import ToyBoard from "./ToyBoard";
import type { Board } from "@/lib/game";

const DEMO_BOARD: Board = [1, 0, 0, 0, 2, 0, 0, 0, 1];
const NOOP = () => undefined;
const EMPTY_SCORE = { x: 0, o: 0 };

/**
 * Decorative live 3D garden for the Main Menu. Reuses the real isometric
 * ToyBoard scene so the menu and the playfield share one toy world.
 */
function MenuGarden() {
  return (
    <div className="menu-garden" aria-label="Triad garden board preview">
      <div className="menu-garden__glow" aria-hidden="true" />
      <div className="menu-garden__canvas">
        <ToyBoard
          board={DEMO_BOARD}
          turn={2}
          phase="place"
          selected={null}
          winningLine={null}
          winner={null}
          draw={false}
          moveCount={4}
          round={0}
          lastMove={null}
          lastMovePlayer={null}
          score={EMPTY_SCORE}
          invalidSignal={0}
          invalidCell={null}
          restartSignal={0}
          canInteract={false}
          viewAngle={0}
          onCellClick={NOOP}
          onHoverCell={NOOP}
          onViewAngleChange={NOOP}
        />
      </div>
      <span className="menu-float-chip menu-float-chip--one site-glass-soft">
        <i className="menu-chip-dot menu-chip-dot--blue" aria-hidden="true">+</i> 3 pieces each
      </span>
      <span className="menu-float-chip menu-float-chip--two site-glass-soft">
        <i className="menu-chip-dot menu-chip-dot--pink" aria-hidden="true">O</i> Hop to line up 3
      </span>
      <span className="menu-float-chip menu-float-chip--three site-glass-soft">
        <span className="live-dot" aria-hidden="true" /> Live garden board
      </span>
    </div>
  );
}

export default memo(MenuGarden);
