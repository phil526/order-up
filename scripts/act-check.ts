// Checks the one action button: tap at a crate takes it, tap at the board puts it down, holding it chops,
// a tap picks the chopped food up; holding the stick one way breaks into a sprint.
import { Game, noInput } from '../src/sim';
import { tileX, tileZ } from '../src/level';
const g = new Game(0, 1, 1); g.started = true;
const ch = g.chefs[0];
const at = (c: number, r: number, face: number) => { ch.x = tileX(c); ch.z = tileZ(r); ch.face = face; ch.vx = ch.vz = 0; };
const step = (act: boolean, n = 1, mx = 0) => { for (let i = 0; i < n; i++) g.step(1 / 60, [{ ...noInput(), act, mx }]); };
const log: string[] = [];
// lettuce crate is at column 2, row 0; stand below it facing up (-z = PI)
at(2, 1, Math.PI); step(false, 2); log.push('label at crate: ' + g.actionLabel(ch));
step(true); step(false, 2); log.push('holding: ' + JSON.stringify(ch.hold));
// board at column 0 row 2 ('X'); stand at column 1 row 2 facing left (-x = -PI/2)
at(1, 2, -Math.PI / 2); step(false, 2); log.push('label at board: ' + g.actionLabel(ch));
step(true); step(false, 2); log.push('board item: ' + JSON.stringify(g.tile(0, 2)!.item) + ' label now: ' + g.actionLabel(ch));
step(true, 130); log.push('after holding 2.2 s: ' + JSON.stringify(g.tile(0, 2)!.item) + ' still holding nothing: ' + (ch.hold === null));
step(false, 2); step(true); step(false, 2); log.push('picked: ' + JSON.stringify(ch.hold));
at(3, 4, Math.PI / 2); for (let i = 0; i < 70; i++) { g.step(1 / 60, [{ ...noInput(), mx: 1 }]); if (i === 20) log.push('sprint at 0.35 s: ' + ch.sprint); }
log.push('sprint at 1.2 s carrying food: ' + ch.sprint);
ch.hold = null; for (let i = 0; i < 70; i++) g.step(1 / 60, [{ ...noInput(), mx: i % 2 ? 1 : 1 }]);
at(3, 5, Math.PI / 2); for (let i = 0; i < 60; i++) g.step(1 / 60, [{ ...noInput(), mx: 1 }]);
log.push('sprint empty-handed after 1 s: ' + ch.sprint);
console.log(log.join('\n'));
