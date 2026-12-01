// The touch buttons are real arcade buttons rendered in Blender (tools/blender/arcade_buttons.py): an up and a pressed image per colour.
import redUp from '../../assets/ui/buttons/red_up.webp';
import redDown from '../../assets/ui/buttons/red_down.webp';
import blueUp from '../../assets/ui/buttons/blue_up.webp';
import blueDown from '../../assets/ui/buttons/blue_down.webp';
import purpleUp from '../../assets/ui/buttons/purple_up.webp';
import purpleDown from '../../assets/ui/buttons/purple_down.webp';
import orangeUp from '../../assets/ui/buttons/orange_up.webp';
import orangeDown from '../../assets/ui/buttons/orange_down.webp';
import greenUp from '../../assets/ui/buttons/green_up.webp';
import greenDown from '../../assets/ui/buttons/green_down.webp';
import darkUp from '../../assets/ui/buttons/dark_up.webp';
import darkDown from '../../assets/ui/buttons/dark_down.webp';
const IMGS: Record<string, [string, string]> = { red: [redUp, redDown], blue: [blueUp, blueDown], purple: [purpleUp, purpleDown], orange: [orangeUp, orangeDown], green: [greenUp, greenDown], dark: [darkUp, darkDown] };
export function skinButtons() {
  const st = document.documentElement.style;
  for (const [k, [u, d]] of Object.entries(IMGS)) { st.setProperty(`--bt-${k}`, `url(${u})`); st.setProperty(`--bt-${k}-on`, `url(${d})`); }
}
