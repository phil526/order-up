// The page's look: cream and lime panels with soft shadows, rounded Fredoka lettering, and the
// touch buttons (the Blender arcade buttons shared with the other games).
import fredoka from '../../assets/fonts/fredoka-latin.woff2';
// hand-painted UI kit (ChatGPT sheet, cut up into src/assets/ui)
import uiPanel from '../assets/ui/panel.webp';
import uiBtnLime from '../assets/ui/btn_lime.webp';
import uiBtnCream from '../assets/ui/btn_cream.webp';
import uiBtnOrange from '../assets/ui/btn_orange.webp';
import uiTicket from '../assets/ui/ticket.webp';
import uiClock from '../assets/ui/clock.webp';
import uiCard from '../assets/ui/card.webp';
import uiPill from '../assets/ui/pill.webp';

export const CSS = `
@font-face { font-family: 'Fredoka'; src: url(${fredoka}) format('woff2'); font-weight: 300 700; font-display: block; }
:root { --ink: #2b3a2f; --cream: #fff9e6; --lime: #8cd12e; --lime-d: #5e9a17; --orange: #ff8a1e; --red: #ff5a4a; --gold: #ffd23a; --sky: #cdebfb; --safe: 0px; }
html, body { margin: 0; height: 100%; overflow: hidden; background: #1d2b22; overscroll-behavior: none; }
body { font-family: 'Fredoka', 'Arial Rounded MT Bold', 'Trebuchet MS', system-ui, sans-serif; color: var(--ink); -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; touch-action: none; }
#app { position: fixed; inset: 0; overflow: hidden; }
#app.xbox { --safe: 4.5vh; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
#hud, #screens, #touch { position: absolute; inset: 0; pointer-events: none; }
#screens > * { pointer-events: auto; }

/* ---------------------------------------------------------------- HUD */
#hud { opacity: 0; transition: opacity .3s; }
#hud.on { opacity: 1; }
.tickets { position: absolute; left: calc(10px + var(--safe)); top: calc(8px + var(--safe)); right: 170px; display: flex; gap: 8px; align-items: flex-start; }
.ticket { position: relative; width: 112px; background: var(--cream); border-radius: 14px; box-shadow: 0 4px 0 #d8c99a, 0 6px 14px rgba(0,0,0,.25); padding: 6px 6px 8px; box-sizing: border-box; transform-origin: 50% 0; animation: tin .45s cubic-bezier(.2,1.6,.4,1); }
@keyframes tin { from { transform: translateY(-120px) rotate(-6deg); } }
.ticket .pic { width: 100%; height: 56px; background: center / contain no-repeat; }
.ticket .ings { display: flex; justify-content: center; gap: 2px; margin-top: 2px; }
.ticket .ings i { width: 20px; height: 20px; background: center / contain no-repeat; }
.ticket .bar { position: absolute; left: 8px; right: 8px; bottom: -6px; height: 7px; border-radius: 4px; background: rgba(43,58,47,.25); overflow: hidden; }
.ticket .bar b { display: block; height: 100%; border-radius: 4px; background: var(--lime); }
.ticket .num { position: absolute; left: -4px; top: -4px; width: 22px; height: 22px; border-radius: 50%; background: var(--orange); color: #fff; font-weight: 700; font-size: 13px; display: grid; place-items: center; box-shadow: 0 2px 0 #b85a0a; }
.ticket.hurry { animation: hurry .5s ease-in-out infinite alternate; }
@keyframes hurry { to { transform: rotate(2.5deg) scale(1.03); } }
.ticket.served { animation: served .7s ease-in forwards; }
@keyframes served { 30% { transform: scale(1.12); background: #dcf7b4; } to { transform: translateY(-140px) scale(.7); opacity: 0; } }
.ticket.missed { animation: missed .9s ease-in forwards; background: #ffd9d2; }
@keyframes missed { 20% { transform: rotate(-6deg); } 40% { transform: rotate(6deg); } 60% { transform: rotate(-3deg); } to { transform: translateY(40px); opacity: 0; } }
.clock { position: absolute; right: calc(12px + var(--safe)); top: calc(10px + var(--safe)); width: 96px; height: 96px; border-radius: 50%; background: var(--cream); box-shadow: 0 4px 0 #d8c99a, 0 6px 14px rgba(0,0,0,.25); display: grid; place-items: center; }
.clock svg { position: absolute; inset: 6px; transform: rotate(-90deg); }
.clock span { font-size: 26px; font-weight: 700; position: relative; }
.clock { pointer-events: auto; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.clock em { position: absolute; bottom: 14px; font-style: normal; font-size: 11px; font-weight: 700; color: #8a9a86; letter-spacing: .1em; }
.clock:active { transform: scale(.94); }
.clock.late span { color: var(--red); animation: beat 1s infinite; }
@keyframes beat { 15% { transform: scale(1.18); } }
.coins { position: absolute; left: calc(12px + var(--safe)); bottom: calc(12px + var(--safe)); display: flex; align-items: center; gap: 6px; background: var(--cream); border-radius: 30px; padding: 4px 18px 4px 6px; box-shadow: 0 4px 0 #d8c99a, 0 6px 14px rgba(0,0,0,.25); font-size: 30px; font-weight: 700; }
.coins i { width: 44px; height: 44px; background: center / contain no-repeat; }
.coins.pop { animation: pop .3s; }
.flycoin { position: absolute; left: 0; top: 0; width: 30px; height: 30px; margin: -15px 0 0 -15px; background: center / contain no-repeat; pointer-events: none; z-index: 5; filter: drop-shadow(0 2px 2px rgba(0,0,0,.3)); }
@keyframes pop { 40% { transform: scale(1.15); } }
.combo { position: absolute; left: calc(14px + var(--safe)); bottom: calc(76px + var(--safe)); background: var(--lime); color: #fff; font-weight: 700; padding: 3px 12px; border-radius: 14px; font-size: 18px; box-shadow: 0 3px 0 var(--lime-d); opacity: 0; transition: opacity .3s; }
.combo.on { opacity: 1; }
.hint { position: absolute; left: 50%; bottom: calc(14px + var(--safe)); transform: translateX(-50%); background: rgba(43,58,47,.82); color: var(--cream); padding: 6px 16px; border-radius: 16px; font-size: 15px; white-space: nowrap; transition: opacity .6s; max-width: 70vw; overflow: hidden; text-overflow: ellipsis; }
.hint.off { opacity: 0; }
/* first-shift tutorial: a card at the bottom saying what to do next, and a bouncing arrow over the station */
.tut { position: absolute; left: 50%; bottom: calc(14px + var(--safe)); transform: translateX(-50%); width: min(560px, 62vw); transition: opacity .3s; pointer-events: none; }
.tut.off, .tutarrow.off { opacity: 0; } .tut.off button { pointer-events: none !important; }
.tutcard { background: var(--cream); color: var(--ink); border-radius: 18px; padding: 10px 16px 10px; box-shadow: 0 4px 0 #d8c99a, 0 8px 24px rgba(0,0,0,.35); border: 3px solid var(--gold); }
.tutcard b { display: block; font-size: 13px; letter-spacing: .08em; color: var(--orange); }
.tutcard p { margin: 2px 0 6px; font-size: 18px; line-height: 1.25; font-weight: 600; }
.tutcard button { pointer-events: auto; font: inherit; font-size: 13px; border: 0; border-radius: 10px; padding: 4px 10px; background: #e8dfc2; color: var(--ink); cursor: pointer; }
.tutarrow { position: absolute; transform: translate(-50%, -100%); font-size: 46px; line-height: 1; color: var(--gold); text-shadow: 0 3px 0 #e8791e, 0 6px 10px rgba(0,0,0,.4); pointer-events: none; animation: tutBob .7s ease-in-out infinite alternate; transition: opacity .3s; }
@keyframes tutBob { from { margin-top: -10px; } to { margin-top: 4px; } }
#app.touchui .tut { left: 47%; bottom: calc(var(--safe) + 8px); width: min(440px, 40vw); }
@media (max-height: 560px) { .tutcard p { font-size: 14px; margin: 1px 0 4px; } .tutcard { padding: 6px 12px; } .tutarrow { font-size: 34px; } .tutcard b { font-size: 11px; } .tutcard button { font-size: 11px; padding: 2px 8px; } }
.banner { position: absolute; left: 0; right: 0; top: 38%; text-align: center; font-size: clamp(48px, 11vw, 130px); font-weight: 700; color: var(--gold); text-shadow: 0 .05em 0 #e8791e, 0 .1em 0 var(--ink), 0 .16em 20px rgba(0,0,0,.35); pointer-events: none; opacity: 0; }
.banner.show { animation: bannerIn 1s cubic-bezier(.2,1.5,.4,1) forwards; }
@keyframes bannerIn { 0% { opacity: 0; transform: scale(2.2); } 30% { opacity: 1; transform: scale(1); } 80% { opacity: 1; } 100% { opacity: 0; transform: scale(.9); } }
.banner.stay { animation: bannerStay .5s cubic-bezier(.2,1.5,.4,1) forwards; }
@keyframes bannerStay { 0% { opacity: 0; transform: scale(2.2); } 100% { opacity: 1; transform: scale(1); } }

/* ---------------------------------------------------------------- screens */
.screen { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: calc(16px + var(--safe)); box-sizing: border-box; }
.screen.results { background: linear-gradient(90deg, rgba(29,43,34,0) 35%, rgba(29,43,34,.45)); }
@media (min-aspect-ratio: 5/4) { .screen.results { align-items: flex-end; padding-right: calc(5vw + var(--safe)); } .screen.results .panel { max-width: min(54vw, 560px); } }
@media (max-aspect-ratio: 5/4) { .screen.results { justify-content: flex-end; } }
.screen.title { background: radial-gradient(ellipse at 50% 45%, rgba(29,43,34,0) 45%, rgba(29,43,34,.5)); justify-content: flex-start; }
.screen.title .logo { margin-top: 1vh; width: min(64vw, 470px); }
.screen.title .tag { margin-top: auto; }
@media (max-height: 560px) { .screen.title .logo { width: min(36vw, 250px); margin-top: 0; } }
.screen.dim { background: radial-gradient(ellipse at 50% 40%, rgba(29,43,34,.35), rgba(29,43,34,.78)); }
.panel { background: var(--cream); border-radius: 26px; box-shadow: 0 6px 0 #d8c99a, 0 14px 40px rgba(0,0,0,.35); padding: 22px 28px; box-sizing: border-box; max-width: min(92vw, 720px); text-align: center; }
.panel h2 { margin: 0 0 6px; font-size: 34px; color: var(--lime-d); }
.panel p { margin: 6px 0; font-size: 18px; line-height: 1.35; }
.logo { width: min(78vw, 560px); filter: drop-shadow(0 10px 18px rgba(0,0,0,.35)); animation: bob 3s ease-in-out infinite; }
@keyframes bob { 50% { transform: translateY(-8px) rotate(-1deg); } }
.tag { color: var(--cream); font-size: clamp(16px, 2.4vw, 24px); text-shadow: 0 2px 0 var(--ink), 0 0 12px rgba(0,0,0,.5); text-align: center; }
.press { color: var(--gold); font-size: clamp(20px, 3vw, 30px); font-weight: 700; text-shadow: 0 3px 0 var(--ink); animation: blink 1.3s steps(2) infinite; cursor: pointer; }
@keyframes blink { 50% { opacity: .35; } }
.note { color: var(--cream); font-size: 14px; opacity: .85; text-align: center; max-width: 80vw; }
.menu { display: flex; flex-direction: column; gap: 10px; align-items: stretch; min-width: min(80vw, 360px); }
.btn { position: relative; background: #fff; border: 0; border-radius: 18px; padding: 10px 22px; font: inherit; font-size: 22px; font-weight: 600; color: var(--ink); box-shadow: 0 4px 0 #cfc29a; cursor: pointer; transition: transform .12s, background .12s; display: flex; align-items: center; justify-content: center; gap: 10px; }
.btn.sel { background: var(--lime); color: #fff; box-shadow: 0 4px 0 var(--lime-d), 0 0 0 4px rgba(255,210,58,.9); transform: scale(1.04); }
.btn.locked { opacity: .5; }
.btn small { font-size: 15px; opacity: .8; font-weight: 500; }
.row { display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; }
.slots { display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; }
.slot { width: 150px; height: 170px; border-radius: 20px; background: rgba(255,249,230,.25); border: 3px dashed rgba(255,249,230,.6); color: var(--cream); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; font-size: 16px; text-align: center; padding: 8px; box-sizing: border-box; }
.slot.in { background: var(--cream); border: 4px solid var(--pc); color: var(--ink); animation: pop .3s; }
.slot b { font-size: 24px; color: var(--pc); }
.slot .face { width: 64px; height: 64px; border-radius: 50%; background: var(--pc); display: grid; place-items: center; color: #fff; font-size: 30px; font-weight: 700; box-shadow: inset 0 -5px 0 rgba(0,0,0,.18); }
.cards { display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; max-width: 96vw; }
.card { width: 200px; background: var(--cream); border-radius: 20px; padding: 12px; box-sizing: border-box; box-shadow: 0 5px 0 #d8c99a, 0 10px 24px rgba(0,0,0,.3); cursor: pointer; transition: transform .15s; text-align: center; }
.card.sel { transform: translateY(-6px) scale(1.04); box-shadow: 0 5px 0 #d8c99a, 0 0 0 5px var(--gold), 0 14px 28px rgba(0,0,0,.35); }
.card.locked { filter: grayscale(.8) brightness(.8); }
.card h3 { margin: 2px 0; font-size: 20px; color: var(--lime-d); }
.card .n { font-size: 13px; color: var(--orange); font-weight: 700; letter-spacing: .06em; }
.card p { font-size: 13px; margin: 4px 0; min-height: 52px; }
.card .pics { display: flex; justify-content: center; gap: 2px; }
.card .pics i { width: 38px; height: 30px; background: center / contain no-repeat; }
.stars { display: flex; justify-content: center; gap: 4px; }
.stars i { width: 30px; height: 30px; background: center / contain no-repeat; filter: grayscale(1) brightness(1.4) opacity(.45); }
.stars i.on { filter: none; }
.stars.big i { width: 74px; height: 74px; transform: scale(0); }
.stars.big i.show { animation: starIn .5s cubic-bezier(.2,1.8,.4,1) forwards; }
@keyframes starIn { from { transform: scale(0) rotate(-90deg); } to { transform: scale(1) rotate(0); } }
.stats { display: grid; grid-template-columns: auto auto; gap: 2px 18px; font-size: 18px; margin: 10px auto; width: max-content; text-align: left; }
.stats b { text-align: right; }
.big-coins { font-size: 48px; font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 8px; }
.big-coins i { width: 56px; height: 56px; background: center / contain no-repeat; }
.quote { font-style: italic; color: #5b6a5f; }
.keys { display: grid; grid-template-columns: auto auto; gap: 4px 16px; text-align: left; font-size: 16px; margin: 8px auto; width: max-content; }
.keys b { color: var(--orange); }
.recipes { display: flex; flex-direction: column; gap: 6px; margin: 8px 0; }
.recipe { display: flex; align-items: center; gap: 6px; font-size: 16px; justify-content: center; }
.recipe i { width: 30px; height: 30px; background: center / contain no-repeat; }
.recipe .sub { width: 64px; height: 44px; }
.recipe span { min-width: 120px; text-align: left; font-weight: 600; }
.count { font-size: clamp(90px, 22vw, 220px); font-weight: 700; color: var(--gold); text-shadow: 0 .05em 0 #e8791e, 0 .1em 0 var(--ink); animation: countIn .9s ease-out; }
@keyframes countIn { 0% { transform: scale(2.5); opacity: 0; } 30% { transform: scale(1); opacity: 1; } 100% { opacity: .9; } }
@media (max-height: 560px) {
  .panel { padding: 12px 18px; } .panel h2 { font-size: 26px; } .panel p { font-size: 15px; }
  .btn { font-size: 18px; padding: 7px 18px; } .menu { gap: 7px; }
  .logo { width: min(60vw, 420px); } .card { width: 170px; } .card p { min-height: 40px; }
  .ticket { width: 94px; } .ticket .pic { height: 44px; } .clock { width: 78px; height: 78px; } .clock span { font-size: 21px; }
  .slot { width: 128px; height: 140px; } .stars.big i { width: 56px; height: 56px; } .big-coins { font-size: 36px; }
}
@media (max-width: 620px) { .clock em { bottom: 8px; } .tickets { right: 100px; gap: 5px; } .ticket { width: 84px; } .ticket .pic { height: 40px; } .ticket .ings i { width: 16px; height: 16px; } .clock { width: 74px; height: 74px; } }

/* ---------------------------------------------------------------- touch */
#touch { display: none; }
#app.alone #touch [data-btn="help"] { display: none !important; }
#app.touchui #touch.play { display: block; }
#touch > * { pointer-events: auto; position: absolute; }
#touch .zone { left: 0; top: 110px; bottom: 0; width: 50%; background: transparent; }
#touch .stick { pointer-events: none !important; transition: opacity .2s; opacity: .55; left: max(22px, env(safe-area-inset-left)); bottom: max(22px, env(safe-area-inset-bottom)); width: 140px; height: 140px; border-radius: 50%; background: rgba(255,255,255,.08); border: 3px solid rgba(255,255,255,.4); display: grid; place-items: center; }
#touch .stick.on { opacity: .9; }
/* the see-through D-pad (Touch controls: D-pad) */
#touch .dpad { display: none; pointer-events: none !important; left: max(26px, env(safe-area-inset-left)); bottom: max(26px, env(safe-area-inset-bottom)); width: 168px; height: 168px; opacity: .85; filter: drop-shadow(0 0 2px rgba(0,0,0,.55)) drop-shadow(0 3px 3px rgba(0,0,0,.3)); }
#touch.usepad .dpad { display: block; }
#touch.usepad .stick { display: none; }
#touch.usetap .stick, #touch.usetap .dpad { display: none; }
#touch .dpad i, #touch .dpad b { position: absolute; box-sizing: border-box; background: rgba(20,30,40,.22); border: 3px solid rgba(255,255,255,.7); transition: background .08s; }
#touch .dpad i.u, #touch .dpad i.d { left: 56px; width: 56px; height: 56px; }
#touch .dpad i.l, #touch .dpad i.r { top: 56px; height: 56px; width: 56px; }
#touch .dpad i.u { top: 0; border-bottom: 0; border-radius: 12px 12px 0 0; }
#touch .dpad i.d { bottom: 0; border-top: 0; border-radius: 0 0 12px 12px; }
#touch .dpad i.l { left: 0; border-right: 0; border-radius: 12px 0 0 12px; }
#touch .dpad i.r { right: 0; border-left: 0; border-radius: 0 12px 12px 0; }
#touch .dpad b { left: 56px; top: 56px; width: 56px; height: 56px; border: 0; }
#touch .dpad i::after { content: ''; position: absolute; left: 50%; top: 50%; width: 0; height: 0; border: 9px solid transparent; transform: translate(-50%, -50%); }
#touch .dpad i.u::after { border-bottom-color: rgba(255,255,255,.9); margin-top: -5px; }
#touch .dpad i.d::after { border-top-color: rgba(255,255,255,.9); margin-top: 5px; }
#touch .dpad i.l::after { border-right-color: rgba(255,255,255,.9); margin-left: -5px; }
#touch .dpad i.r::after { border-left-color: rgba(255,255,255,.9); margin-left: 5px; }
#touch .dpad i.on { background: rgba(255,255,255,.62); }
#touch .knob { width: 58px; height: 58px; border-radius: 50%; background: rgba(255,255,255,.3); border: 3px solid rgba(255,255,255,.75); }
#touch [data-btn] { border-radius: 50%; color: #fff; display: grid; place-items: center; box-sizing: border-box; padding-bottom: 8px; font-size: 13px; font-weight: 700; letter-spacing: .04em; background: var(--bt) center / 100% 100% no-repeat; text-shadow: 0 0 3px #000, 0 2px 0 rgba(0,0,0,.6); filter: drop-shadow(0 5px 4px rgba(0,0,0,.45)); -webkit-tap-highlight-color: transparent; }
#touch [data-btn].on { background-image: var(--bt-on); padding-bottom: 0; padding-top: 3px; filter: drop-shadow(0 2px 2px rgba(0,0,0,.45)); }
#touch [data-btn="act"] { --bt: var(--bt-green); --bt-on: var(--bt-green-on); right: max(22px, env(safe-area-inset-right)); bottom: max(30px, env(safe-area-inset-bottom)); width: 138px; height: 138px; font-size: 17px; }
#touch [data-btn="act"] span { max-width: 100px; text-align: center; line-height: 1.05; transition: transform .12s; }
#touch [data-btn="act"].idle span { opacity: .6; }
#touch [data-btn="dash"] { --bt: var(--bt-orange); --bt-on: var(--bt-orange-on); right: calc(max(22px, env(safe-area-inset-right)) + 146px); bottom: max(22px, env(safe-area-inset-bottom)); width: 96px; height: 96px; font-size: 14px; }
#touch [data-btn="help"] { --bt: var(--bt-blue); --bt-on: var(--bt-blue-on); right: calc(max(22px, env(safe-area-inset-right)) + 22px); bottom: calc(max(30px, env(safe-area-inset-bottom)) + 150px); width: 84px; height: 84px; font-size: 13px; }
#touch.coop [data-btn="help"] { display: none; }
@media (max-height: 560px) { #touch [data-btn="help"] { width: 70px; height: 70px; bottom: calc(max(30px, env(safe-area-inset-bottom)) + 128px); right: calc(max(22px, env(safe-area-inset-right)) + 30px); } }
@media (max-height: 560px) { #touch [data-btn="dash"] { width: 84px; height: 84px; right: calc(max(22px, env(safe-area-inset-right)) + 140px); } }
#app.touchui .hint { display: none; }
#app.touchui .coins { left: auto; bottom: auto; right: calc(12px + var(--safe)); top: 116px; font-size: 24px; }
#app.touchui .coins i { width: 34px; height: 34px; }
#app.touchui .combo { left: auto; bottom: auto; right: calc(14px + var(--safe)); top: 166px; }
@media (max-height: 560px) { #app.touchui .coins { top: 92px; } #app.touchui .combo { top: 136px; } }
/* Lyle's challenges: badge chips */
.badges { display: flex; justify-content: center; gap: 6px; margin-top: 4px; }
.badges b { width: 16px; height: 16px; border-radius: 50%; background: #e3dcc4; box-shadow: inset 0 -2px 0 rgba(0,0,0,.12); }
.badges b.on { background: radial-gradient(circle at 35% 35%, #fff2a8, #ffc93a 55%, #e8971e); box-shadow: 0 0 0 2px #fff, 0 0 8px rgba(255,201,58,.8); }
.chall { display: flex; flex-direction: column; gap: 3px; margin: 8px auto; width: max-content; max-width: 100%; text-align: left; font-size: 16px; }
.chall b { font-size: 13px; letter-spacing: .08em; color: var(--orange); text-transform: uppercase; }
.chall span { display: flex; align-items: center; gap: 8px; }
.chall span i { flex: none; width: 18px; height: 18px; border-radius: 50%; background: #e3dcc4; }
.chall span.won i { background: radial-gradient(circle at 35% 35%, #fff2a8, #ffc93a 55%, #e8971e); box-shadow: 0 0 0 2px #fff, 0 0 8px rgba(255,201,58,.8); }
.chall span.won { font-weight: 600; }
.chall span.lost { opacity: .5; }
.chall small { color: var(--lime-d); font-weight: 700; }
.chall em { color: var(--orange); font-style: normal; font-weight: 700; font-size: 13px; }
.chall.res { flex-direction: row; flex-wrap: wrap; justify-content: center; gap: 4px 14px; width: auto; font-size: 14px; margin: 4px auto; }
.jarline { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 12px; font-size: 14px; font-weight: 600; margin: 2px 0 4px; }
.jarline i { display: inline-block; width: 18px; height: 18px; vertical-align: -3px; background: center / contain no-repeat; margin-right: 3px; }
.jarline .up { color: #e0457a; } .jarline .down { color: #8a7a80; }
/* the shop */
.panel.shop { max-width: min(96vw, 760px); }
.jar { font-size: 18px; margin: 4px 0 8px; }
.jar i { display: inline-block; width: 24px; height: 24px; vertical-align: -5px; background: center / contain no-repeat; }
.jar em { color: var(--orange); font-style: normal; font-weight: 700; margin-left: 8px; }
.shopgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.btn.shopitem { display: grid; grid-template-columns: 1fr auto; grid-template-rows: auto auto; text-align: left; gap: 0 10px; padding: 8px 14px; font-size: 18px; }
.btn.shopitem b { grid-column: 1; }
.btn.shopitem small { grid-column: 1; grid-row: 2; font-size: 13px; line-height: 1.2; }
.btn.shopitem span { grid-column: 2; grid-row: 1 / 3; align-self: center; font-weight: 700; color: var(--orange); white-space: nowrap; display: flex; align-items: center; gap: 4px; }
.btn.shopitem span i { width: 22px; height: 22px; background: center / contain no-repeat; }
.btn.shopitem.owned:not(.sel) { background: #eaf6d6; } .btn.shopitem.owned:not(.sel) span { color: var(--lime-d); } .btn.shopitem.sel span { color: #fff; }
@media (max-width: 560px) { .shopgrid { grid-template-columns: 1fr; } }
@media (max-height: 560px) { .btn.shopitem { padding: 5px 12px; font-size: 16px; } .btn.shopitem small { font-size: 12px; } .chall { font-size: 14px; margin: 4px auto; } .jar { margin: 0 0 4px; } }
/* a card that slides up for a badge or a delivery */
.toast { position: absolute; left: 50%; bottom: calc(18px + var(--safe)); transform: translate(-50%, 160%); background: var(--cream); color: var(--ink); border-radius: 16px; padding: 8px 18px; font-size: 18px; font-weight: 600; box-shadow: 0 4px 0 #d8c99a, 0 8px 20px rgba(0,0,0,.3); pointer-events: none; white-space: nowrap; display: flex; align-items: center; gap: 8px; transition: transform .35s cubic-bezier(.2,1.4,.4,1); }
.toast.show { transform: translate(-50%, 0); }
.toast b { color: var(--orange); }
.toast i { display: inline-block; width: 28px; height: 28px; background: center / contain no-repeat; }
#app.touchui .toast { bottom: auto; top: calc(8px + var(--safe)); left: 50%; transform: translate(-50%, -180%); font-size: 15px; }
#app.touchui .toast.show { transform: translate(-50%, 110px); }
@media (max-height: 560px) {
  .screen.results .stats { grid-template-columns: repeat(4, auto); font-size: 14px; gap: 0 10px; margin: 4px auto; }
  .screen.results .quote { display: none; }
  .screen.results .stars.big i { width: 44px; height: 44px; }
  .screen.results .big-coins { font-size: 30px; }
  .screen.results .panel h2 { margin: 0; }
}
.screen .panel { max-height: calc(100vh - 12px); overflow-y: auto; box-sizing: border-box; }

/* ---------------------------------------------------------------- hand-painted UI kit */
.panel { background: transparent; border-radius: 0; box-shadow: none; border: 0 solid transparent; border-image: url(${uiPanel}) 70 fill / 34px stretch; padding: 30px 36px; filter: drop-shadow(0 10px 18px rgba(0,0,0,.35)); }
.btn, .btn.shopitem.owned:not(.sel) { background: transparent; box-shadow: none; border-radius: 999px; border: 0 solid transparent; border-image: url(${uiBtnCream}) 60 76 80 76 fill / 18px 23px 24px 23px stretch; padding: 10px 26px 13px; }
.btn.sel { background: transparent; color: #fff; text-shadow: 0 2px 0 rgba(60,100,10,.55); border-image-source: url(${uiBtnLime}); box-shadow: 0 0 0 4px rgba(255,210,58,.9); }
.btn.shopitem.owned:not(.sel) { filter: saturate(.7); }
.btn.go { border-image-source: url(${uiBtnOrange}); color: #fff; }
.card { background: transparent; border-radius: 22px; box-shadow: none; border: 0 solid transparent; border-image: url(${uiCard}) 80 40 40 40 fill / 44px 24px 24px 24px stretch; padding: 10px 14px 14px; filter: drop-shadow(0 8px 12px rgba(0,0,0,.3)); }
.card.sel { box-shadow: 0 0 0 5px var(--gold); filter: drop-shadow(0 12px 16px rgba(0,0,0,.35)); }
.card.locked { filter: grayscale(.8) brightness(.8); }
.card .n { color: #fff; text-shadow: 0 1px 0 rgba(60,100,10,.6); line-height: 18px; }
.card h3 { margin-top: 12px; }
.ticket { background: url(${uiTicket}) center / 100% 100% no-repeat; border-radius: 0; box-shadow: none; padding: 16px 8px 12px; filter: drop-shadow(0 5px 6px rgba(0,0,0,.3)); }
.ticket.missed { background: url(${uiTicket}) center / 100% 100% no-repeat; filter: sepia(.6) hue-rotate(-35deg) saturate(2.2) drop-shadow(0 5px 6px rgba(0,0,0,.3)); }
.ticket .bar { bottom: -4px; }
.clock { background: transparent; box-shadow: none; overflow: visible; }
.clock::before { content: ''; position: absolute; left: -3%; right: -3%; bottom: -3%; height: 126%; background: url(${uiClock}) center bottom / 100% 100% no-repeat; filter: drop-shadow(0 5px 6px rgba(0,0,0,.3)); }
.clock svg { inset: 14%; }
.coins, .toast { background: transparent; box-shadow: none; border-radius: 0; border: 0 solid transparent; border-image: url(${uiPill}) 70 78 80 78 fill / 23px 26px 26px 26px stretch; filter: drop-shadow(0 5px 8px rgba(0,0,0,.3)); }
.coins { padding: 6px 24px 8px 12px; }
.toast { padding: 10px 26px 12px; }
@media (max-height: 560px) {
  .panel { padding: 20px 24px; border-image-width: 26px; }
  .btn { padding: 7px 22px 10px; }
}

/* ---------------------------------------------------------------- main menu pairs, solo/co-op, developer mode */
.menu .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.logo.mlogo { width: min(44vw, 290px); }
/* level select: one row per restaurant, its five shifts beside it */
.panel.levels { padding: 16px 22px; }
.panel.levels h2 { margin: 0 0 8px; }
.lvgrid { display: flex; flex-direction: column; gap: 8px; }
.lvrow { display: grid; grid-template-columns: 116px repeat(5, minmax(0, 1fr)); gap: 8px; align-items: stretch; }
.lvjob { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; font-weight: 700; font-size: 14px; color: var(--accent); text-align: center; }
.lvjob img { height: 44px; max-width: 110px; object-fit: contain; }
.btn.lv { flex-direction: column; gap: 1px; padding: 7px 6px; font-size: 15px; line-height: 1.15; border-left: 5px solid var(--accent); min-width: 0; }
.btn.lv small { font-size: 11px; letter-spacing: .06em; opacity: .7; }
.btn.lv b { font-weight: 700; }
.lvst { color: #f5b301; font-size: 14px; letter-spacing: 1px; } .lvst em { font-style: normal; color: #c9c2a8; }
@media (max-height: 560px) {
  .panel.levels { padding: 8px 12px; } .panel.levels h2 { font-size: 20px; margin-bottom: 4px; }
  .lvgrid { gap: 5px; } .lvrow { grid-template-columns: 78px repeat(5, minmax(0, 1fr)); gap: 5px; }
  .lvjob { font-size: 11px; } .lvjob img { height: 28px; max-width: 74px; }
  .btn.lv { font-size: 12px; padding: 4px 4px 6px; } .btn.lv small { font-size: 9px; } .lvst { font-size: 11px; }
}
/* phones on their side: the main menu goes into two columns under a smaller logo so it all fits */
@media (max-height: 760px) {
  .menu.main { display: grid; grid-template-columns: 1fr 1fr; min-width: min(94vw, 660px); }
  .menu.main > :first-child { grid-column: 1 / -1; }
}
@media (max-height: 560px) {
  .logo.mlogo { width: min(22vw, 165px); }
  .menu.main { gap: 6px; }
}
.btn.small { font-size: 16px; padding: 6px 18px 9px; opacity: .9; }
.minimap { display: grid; gap: 1px; justify-content: center; margin: 6px auto; padding: 3px; background: #7a8a7e; border-radius: 6px; width: max-content; }
.minimap i { width: var(--px); height: var(--px); border-radius: 2px; font-style: normal; font-size: calc(var(--px) * .6); font-weight: 700; color: #2b3a2f; display: grid; place-items: center; line-height: 1; }
.card.dev { width: 214px; }
.card.dev p { font-size: 12px; min-height: 0; }
.screen.devside { align-items: flex-end; justify-content: flex-end; }
.devpanel { max-width: min(92vw, 440px); }
.devwatch { position: absolute; left: 50%; bottom: calc(14px + var(--safe)); transform: translateX(-50%); display: flex; align-items: center; gap: 12px; color: var(--cream); font-size: 20px; text-shadow: 0 2px 0 var(--ink); }
@media (max-height: 560px) { .card.dev { width: 180px; } .card.dev p { display: none; } .devpanel .minimap { --px: 15px !important; } }

/* ---------------------------------------------------------------- jobs: the shifts header and the job offers */
.jobhead { display: flex; align-items: center; gap: 16px; text-align: left; }
.joblogo { height: 54px; width: auto; filter: drop-shadow(0 3px 4px rgba(0,0,0,.25)); }
.joblogo.big { height: auto; width: 100%; max-width: 260px; display: block; margin: 0 auto 6px; }
.card.job { width: 300px; border-top: 8px solid var(--accent); }
.card.job h3 { color: var(--dark); }
.card.job .n { color: var(--accent); }
.card.job p { min-height: 0; }
.card.job .boss { font-size: 13px; color: var(--dark); }
.card.job .pics i { width: 46px; height: 46px; }
.btn.offer { background-image: none; background: linear-gradient(#ffe25a, #ffb43a); color: #6a3a00; box-shadow: 0 0 0 3px #fff6c8, 0 6px 16px rgba(255,180,40,.6); animation: offerPulse 1.2s ease-in-out infinite; border-image: none; border-radius: 22px; }
@keyframes offerPulse { 50% { transform: scale(1.05); } }
.ticket.car { filter: drop-shadow(0 0 5px #2fb5b0) drop-shadow(0 5px 6px rgba(0,0,0,.3)); }
.ticket.rider { filter: drop-shadow(0 0 6px #b06cff) drop-shadow(0 5px 6px rgba(0,0,0,.3)); }
.ticket .ridertag { position: absolute; left: 22px; top: -9px; padding: 1px 7px; border-radius: 9px; background: #8a4ee0; color: #fff; font: 700 11px/16px Fredoka, Arial Rounded MT Bold, sans-serif; font-style: normal; letter-spacing: .05em; box-shadow: 0 2px 0 rgba(0,0,0,.25); }
.ticket .carbadge { position: absolute; left: -10px; top: -10px; width: 34px; height: 34px; background-size: contain; background-repeat: no-repeat; }
@media (max-height: 560px) { .card.job { width: 240px; } .card.job > p:not(.boss) { display: none; } .joblogo { height: 40px; } .joblogo.big { max-width: 180px; } }
`;
