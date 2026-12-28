// SHADOW X: painel de suporte em caixa, com banner, menu e botões
const { SlashCommandBuilder, ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits: P, MessageFlags } = require('discord.js');

const TEXTO = `## SHADOW X - CENTRAL DE SUPORTE
**Precisa de ajuda? Abra um ticket e fale com a nossa equipe!** 🎧
**Atendimento privado, rápido e organizado.** 🖤

🛒 • COMPRAS: **pagamentos e pedidos**
💻 • PROBLEMA TÉCNICO: **curso, app e site**
🤝 • PARCERIA: **envie sua proposta**
🚨 • DENÚNCIA: **atendimento sigiloso**

-# Nunca envie senhas ou tokens.`;

const comandos = [new SlashCommandBuilder()
  .setName('painelsuporte')
  .setDescription('Publica o painel de suporte bonito neste canal')
  .setDefaultMemberPermissions(P.Administrator)
  .addRoleOption((o) => o.setName('equipe').setDescription('Cargo que atende').setRequired(true))
  .addAttachmentOption((o) => o.setName('banner').setDescription('Foto larga da sua galeria'))
  .toJSON()];

const eh = (i) => (i.isChatInputCommand() && i.commandName === 'painelsuporte') || Boolean(i.customId?.startsWith('ps:'));
const privado = { flags: MessageFlags.Ephemeral };
const linha = (...c) => new ActionRowBuilder().addComponents(...c);

function montar(cargoId, banner) {
  const caixa = new ContainerBuilder().setAccentColor(0x8b5cf6)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(TEXTO))
    .addSeparatorComponents(new SeparatorBuilder());
  if (banner) {
    caixa.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${banner}`)))
      .addSeparatorComponents(new SeparatorBuilder());
  }
  // o menu usa o mesmo fluxo de ticket do suporte.js
  const menu = new StringSelectMenuBuilder().setCustomId(`sp:menu:${cargoId}`).setPlaceholder('Selecione o motivo do atendimento').addOptions(
    { label: 'Compra', value: 'compra', emoji: '🛒' },
    { label: 'Problema técnico', value: 'tecnico', emoji: '💻' },
    { label: 'Parceria', value: 'parceria', emoji: '🤝' },
    { label: 'Denúncia', value: 'denuncia', emoji: '🚨' },
  );
  return caixa.addActionRowComponents(
    linha(menu),
    linha(
      new ButtonBuilder().setCustomId('ps:meus').setLabel('Meus tickets').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('ps:faq').setLabel('Perguntas frequentes').setStyle(ButtonStyle.Secondary),
    ),
  );
}

async function tratar(i) {
  try {
    if (i.customId === 'ps:faq') {
      return await i.reply({ content: '**Perguntas frequentes**\n💳 O pagamento é informado dentro do ticket.\n⏳ Respondemos assim que possível.\n🔒 Nunca pedimos sua senha.', ...privado });
    }
    if (i.customId === 'ps:meus') {
      const meus = i.guild.channels.cache.filter((c) => c.type === ChannelType.GuildText && [`suporte-${i.user.id}`, `compra-${i.user.id}`].includes(c.name));
      return await i.reply({ content: meus.size ? `Seus tickets: ${[...meus.values()].join(' ')}` : 'Você não tem ticket aberto.', ...privado });
    }
    await i.deferReply(privado);
    if (!i.memberPermissions.has(P.Administrator)) return await i.editReply('Só administradores.');
    const foto = i.options.getAttachment('banner');
    const files = [];
    if (foto) {
      const tipo = foto.contentType?.match(/^image\/(png|jpe?g|gif|webp)/)?.[1];
      if (!tipo || foto.size > 8 * 1024 * 1024) return await i.editReply('Envie uma imagem de até 8 MB.');
      files.push({ attachment: foto.url, name: `banner.${tipo}` });
    }
    await i.channel.send({ components: [montar(i.options.getRole('equipe').id, files[0]?.name)], files, flags: MessageFlags.IsComponentsV2 });
    await i.editReply('✅ Painel publicado!');
  } catch (e) {
    console.error('Painel:', e);
    if (i.deferred) await i.editReply('❌ Confira se o bot pode enviar mensagens e arquivos neste canal.').catch(() => {});
  }
}

module.exports = { comandos, eh, tratar, montar };
