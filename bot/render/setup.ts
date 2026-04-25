/**
 * 開局設定 ephemeral 訊息：可選身份卡 + 可選擴充規則 + 開始按鈕
 */

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
} from 'discord.js';
import { Extension, LADY_OF_THE_LAKE_MIN_PLAYERS, RoleId } from '../../src';
import { buildCustomId } from '../customIds';

/** 可選特殊身份卡清單 */
export const OPTIONAL_ROLE_CHOICES: ReadonlyArray<{
  value: RoleId;
  label: string;
  description: string;
}> = [
  {
    value: RoleId.PERCIVAL,
    label: '派西維爾（正義方）',
    description: '能看到「可能是梅林」的人；若有莫甘娜會被混淆',
  },
  {
    value: RoleId.MORGANA,
    label: '莫甘娜（邪惡方）',
    description: '在派西維爾眼中假扮梅林；沒派西維爾時她只是一般邪惡方',
  },
  {
    value: RoleId.MORDRED,
    label: '莫德雷德（邪惡方）',
    description: '梅林看不到他，讓邪惡方更難被揪出',
  },
  {
    value: RoleId.OBERON,
    label: '奧伯倫（邪惡方）',
    description: '不認識其他邪惡方；其他邪惡方也看不到他',
  },
];

/** 可選擴充規則清單 */
export const EXTENSION_CHOICES: ReadonlyArray<{
  value: Extension;
  label: string;
  description: string;
  minPlayers: number;
}> = [
  {
    value: Extension.LADY_OF_THE_LAKE,
    label: '湖中女神',
    description: `${LADY_OF_THE_LAKE_MIN_PLAYERS}+ 人局；第 2/3/4 任務後可檢視他人陣營`,
    minPlayers: LADY_OF_THE_LAKE_MIN_PLAYERS,
  },
];

export function buildSetupMessage(
  selectedRoles: ReadonlyArray<RoleId>,
  selectedExtensions: ReadonlyArray<Extension>,
  currentPlayerCount: number,
): {
  content: string;
  components: Array<
    | ActionRowBuilder<StringSelectMenuBuilder>
    | ActionRowBuilder<ButtonBuilder>
  >;
} {
  const roleLines = OPTIONAL_ROLE_CHOICES.map((c) => {
    const on = selectedRoles.includes(c.value) ? '✅' : '⬜';
    return `${on} **${c.label}** — ${c.description}`;
  });

  const extLines = EXTENSION_CHOICES.map((c) => {
    const on = selectedExtensions.includes(c.value) ? '✅' : '⬜';
    const disabled = currentPlayerCount < c.minPlayers;
    const note = disabled ? `（目前 ${currentPlayerCount} 人不足）` : '';
    return `${on} **${c.label}** — ${c.description}${note}`;
  });

  const content =
    '本局固定會有 **梅林（正義方）** 與 **刺客（邪惡方）**，其他空位會以忠臣 / 爪牙補滿。\n\n' +
    '__特殊身份卡__（可複選、可不勾）\n' +
    roleLines.join('\n') +
    '\n\n__擴充規則__（可複選、可不勾）\n' +
    extLines.join('\n') +
    '\n\n勾完後點「開始遊戲」正式開局。';

  const roleSelect = new StringSelectMenuBuilder()
    .setCustomId(buildCustomId('role_select'))
    .setMinValues(0)
    .setMaxValues(OPTIONAL_ROLE_CHOICES.length)
    .setPlaceholder('可選特殊身份卡（可不勾）')
    .addOptions(
      OPTIONAL_ROLE_CHOICES.map((c) => ({
        label: c.label,
        value: c.value,
        description: c.description,
        default: selectedRoles.includes(c.value),
      })),
    );

  const extSelect = new StringSelectMenuBuilder()
    .setCustomId(buildCustomId('extension_select'))
    .setMinValues(0)
    .setMaxValues(EXTENSION_CHOICES.length)
    .setPlaceholder('可選擴充規則（可不勾）')
    .addOptions(
      EXTENSION_CHOICES.map((c) => ({
        label: c.label,
        value: c.value,
        description: c.description,
        default: selectedExtensions.includes(c.value),
      })),
    );

  const confirm = new ButtonBuilder()
    .setCustomId(buildCustomId('start_confirm'))
    .setStyle(ButtonStyle.Success)
    .setLabel('開始遊戲');

  return {
    content,
    components: [
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(roleSelect),
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(extSelect),
      new ActionRowBuilder<ButtonBuilder>().addComponents(confirm),
    ],
  };
}
