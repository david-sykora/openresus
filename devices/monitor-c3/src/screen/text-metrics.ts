import { TEXT_STYLES } from "./typography.js";

/**
 * The advance widths of Noto Sans Regular (C3-SCR-094) for U+0020 to U+017F in thousandths of the
 * em, read from the bundled face `assets/fonts/NotoSans-Regular.ttf` (units per em 1000). The
 * menus need the width of their texts to fit a row (C3-SCR-050, C3-SCR-057), and the
 * layout must not depend on what a browser measures. Entries are `<hex code point>:<advance>`.
 */
const REGULAR_ADVANCES =
  "20:260,21:269,22:408,23:646,24:572,25:831,26:732,27:225,28:300,29:300,2a:551,2b:572," +
  "2c:268,2d:322,2e:268,2f:372,30:572,31:572,32:572,33:572,34:572,35:572,36:572,37:572," +
  "38:572,39:572,3a:268,3b:268,3c:572,3d:572,3e:572,3f:434,40:899,41:639,42:650,43:632," +
  "44:730,45:556,46:519,47:728,48:741,49:339,4a:273,4b:619,4c:524,4d:907,4e:760,4f:781," +
  "50:605,51:781,52:622,53:549,54:556,55:731,56:600,57:930,58:586,59:566,5a:572,5b:329," +
  "5c:372,5d:329,5e:572,5f:444,60:281,61:561,62:615,63:480,64:615,65:564,66:344,67:615," +
  "68:618,69:258,6a:258,6b:534,6c:258,6d:935,6e:618,6f:605,70:615,71:615,72:413,73:479," +
  "74:361,75:618,76:508,77:786,78:529,79:510,7a:470,7b:380,7c:551,7d:380,7e:572,a0:260," +
  "a1:269,a2:572,a3:572,a4:572,a5:572,a6:551,a7:513,a8:580,a9:832,aa:357,ab:509,ac:572," +
  "ad:322,ae:832,af:500,b0:428,b1:572,b2:350,b3:350,b4:281,b5:623,b6:655,b7:268,b8:225," +
  "b9:350,ba:376,bb:509,bc:745,bd:771,be:781,bf:434,c0:639,c1:639,c2:639,c3:639,c4:639," +
  "c5:639,c6:881,c7:632,c8:556,c9:556,ca:556,cb:556,cc:339,cd:339,ce:339,cf:339,d0:730," +
  "d1:760,d2:781,d3:781,d4:781,d5:781,d6:781,d7:572,d8:781,d9:731,da:731,db:731,dc:731," +
  "dd:566,de:605,df:631,e0:561,e1:561,e2:561,e3:561,e4:561,e5:561,e6:864,e7:480,e8:564," +
  "e9:564,ea:564,eb:564,ec:258,ed:258,ee:258,ef:258,f0:605,f1:618,f2:605,f3:605,f4:605," +
  "f5:605,f6:605,f7:572,f8:605,f9:618,fa:618,fb:618,fc:618,fd:510,fe:615,ff:510,100:639," +
  "101:561,102:639,103:561,104:639,105:561,106:632,107:480,108:632,109:480,10a:632,10b:480," +
  "10c:632,10d:480,10e:730,10f:615,110:730,111:617,112:556,113:564,114:556,115:564,116:556," +
  "117:564,118:556,119:564,11a:556,11b:564,11c:728,11d:615,11e:728,11f:615,120:728,121:615," +
  "122:728,123:615,124:741,125:618,126:741,127:618,128:339,129:258,12a:339,12b:258,12c:339," +
  "12d:258,12e:339,12f:258,130:339,131:258,132:612,133:516,134:273,135:258,136:619,137:534," +
  "138:534,139:524,13a:258,13b:524,13c:258,13d:524,13e:258,13f:524,140:268,141:524,142:258," +
  "143:760,144:618,145:760,146:618,147:760,148:618,149:688,14a:760,14b:618,14c:781,14d:605," +
  "14e:781,14f:605,150:781,151:605,152:928,153:946,154:622,155:413,156:622,157:413,158:622," +
  "159:413,15a:549,15b:479,15c:549,15d:479,15e:549,15f:479,160:549,161:479,162:556,163:361," +
  "164:556,165:361,166:556,167:361,168:731,169:618,16a:731,16b:618,16c:731,16d:618,16e:731," +
  "16f:618,170:731,171:618,172:731,173:618,174:930,175:786,176:566,177:510,178:566,179:572," +
  "17a:470,17b:572,17c:470,17d:572,17e:470,17f:326";

/** The advance of a character that the table does not hold: the width of a digit. */
const FALLBACK_ADVANCE = 572;

const ADVANCE_OF: ReadonlyMap<string, number> = new Map(
  REGULAR_ADVANCES.split(",").map((entry): readonly [string, number] => {
    const [code = "", advance = ""] = entry.split(":");
    return [String.fromCodePoint(Number.parseInt(code, 16)), Number(advance)];
  }),
);

/**
 * The width of a text in the regular face of the text class, in px (the sum of the advances; no
 * kerning, which the browser may add: the fit of a menu keeps a margin for it).
 *
 * @param text - The text.
 * @param sizePx - The em size in px, for example 15 for the menu rows (C3-SCR-086).
 * @returns The width in px.
 */
export function textWidthPx(text: string, sizePx: number = TEXT_STYLES.text.sizePx): number {
  let thousandths = 0;
  for (const character of text) {
    thousandths += ADVANCE_OF.get(character) ?? FALLBACK_ADVANCE;
  }
  return (thousandths * sizePx) / 1000;
}
