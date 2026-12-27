import type { PluginScreenProps } from "@getpaseo/plugin/client";
type Colors = PluginScreenProps["theme"]["colors"];
/** Keep the host's semantic contrast in dark/custom themes; derive plugin chrome from the active theme. */
export function palette(c: Colors) {
  const hex = /^#([0-9a-f]{6})$/i.exec(c.surface0);
  const short = /^#([0-9a-f]{3})$/i.exec(c.surface0);
  const rgb = hex?.[1] ?? short?.[1].split("").map(x=>x+x).join("");
  const channels=/^rgba?\(\s*(\d+)\D+(\d+)\D+(\d+)/.exec(c.surface0);
  const light = rgb ? (parseInt(rgb.slice(0,2),16)*.2126+parseInt(rgb.slice(2,4),16)*.7152+parseInt(rgb.slice(4,6),16)*.0722)>155 : !!channels&&(+channels[1]*.2126 + +channels[2]*.7152 + +channels[3]*.0722)>155;
  return {
    light, accent:c.foreground,onAccent:c.surface0,soft:c.surface2,emphasis:c.foreground,
    radius:10, panel:{backgroundColor:c.surface0,borderRadius:10,borderWidth:1,borderColor:c.border},
    muted:c.foregroundMuted,canvas:c.surface0,line:c.border,ink:c.foreground,
    tint: c.surface2,
    solid: c.foreground, onSolid: c.surface0,
  };
}

type FontTheme = Pick<PluginScreenProps["theme"],"fontSize">;
// Match Paseo's type scale, including sizes below the desktop default.
export function uiSize(theme:FontTheme,design:number){
  const scale=theme.fontSize;
  const base=scale?.base??14;
  if(design<=13)return scale?.sm??base-2;
  if(design<=15)return base;
  if(design<=17)return scale?.lg??base+2;
  if(design<=19)return scale?.xl??base+4;
  if(design<=21)return scale?.["2xl"]??base+6;
  if(design<=24)return scale?.["3xl"]??base+8;
  return scale?.["4xl"]??base+12;
}
export function leading(theme:FontTheme,design:number){
  return Math.round(design*(theme.fontSize?.base??14)/14);
}
