/**
 * Convert logical pixels of the 640x360 stage to a CSS length. `--px` (set on `.stage`) is one
 * logical pixel expressed in container-width units, so the whole UI scales with the board.
 */
export const px = (n: number): string => `calc(var(--px) * ${n})`;

/**
 * Text scale as used by the original 5x7 bitmap font (scale 1 = 9 logical px of font size).
 * Silkscreen has a shorter cap height than the old 5x7 font, so this keeps text about as big while
 * all strings still fit the same columns.
 */
export const fs = (scale: number): string => px(9 * scale);
