"use client";

import { memo } from "react";
import ToyBoard from "./ToyBoard";
import type { Board } from "@/lib/game";

/**
 * The Main Menu garden is a real, empty ToyBoard in menu mode: no staged
 * pieces, no invented score — just the calm orbit, fairy lights, drifting
 * pollen/petals and the two scorekeeper figurines idling at zero.
 */
const EMPTY_BOARD: Board = [0, 0, 0, 0, 0, 0, 0, 0, 0];
const NOOP = () => undefined;
const ZERO_SCORE = { x: 0, o: 0 };

function MenuGarden({ onFigurinePoke }: { onFigurinePoke?: (player: 1 | 2) => void } = {}) {
  return (
    <div className="menu-garden">
      <ToyBoard
        board={EMPTY_BOARD}
        turn={1}
        phase="place"
        selected={null}
        winningLine={null}
        winner={null}
        draw={false}
        moveCount={0}
        round={0}
        lastMove={null}
        lastMovePlayer={null}
        score={ZERO_SCORE}
        invalidSignal={0}
        invalidCell={null}
        restartSignal={0}
        canInteract={false}
        viewAngle={0}
        variant="menu"
        onCellClick={NOOP}
        onHoverCell={NOOP}
        onViewAngleChange={NOOP}
        onFigurinePoke={onFigurinePoke}
      />
    </div>
  );
}

export default memo(MenuGarden);
