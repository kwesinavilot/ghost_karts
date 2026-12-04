# AI drivers: design

ai.ts has no three imports. It produces the same input structure as the player. Line following, corner speed, overtaking, rubber band and recovery per spec section 5.

## Deviation
AI skill range narrowed to 0.92 to 0.96 to satisfy FR-10 (pack within 8 s of the leader in 9 of 10 runs). See .kiro/steering/handling.md.
