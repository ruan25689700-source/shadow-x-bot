// SHADOW X: vitrine de loja e suporte com foto da galeria
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits: P, MessageFlags } = require('discord.js');

const MODELOS = {
  loja: {
    titulo: '🛒 LOJA SHADOW X',
    texto: '💎 **Produtos e serviços da SHADOW X**\n\n⚡ Atendimento rápido\n🔒 Ticket privado\n🖤 Feito para você\n\n> Toque em **Comprar** e fale com a equipe.',
    acao: 'ticket', rotulo: 'Comprar', emoji: '🛒',
  },
  suporte: {
    titulo: '🎧 CENTRAL DE SUPORTE',
    texto: '🆘 **Precisa de ajuda?**\n\n📝 Explique o problema\n🔒 Só você e a equipe veem\n⏳ Responderemos assim que possível\n\n> Toque no botão para abrir seu ticket.',
    acao: 'suporte', rotulo: 'Abrir suporte', emoji: '🎧',
  },
};

const AJUDA = {
  como: '**Como funciona**\n1️⃣ Toque no botão principal\n2️⃣ Escreva o que precisa no ticket\n3️⃣ Aguarde a equipe',
  seguro: '**Segurança**\n🔒 Nunca envie senhas ou tokens\n✅ Combine pagamentos só dentro do ticket\n🚫 Desconfie de mensagens no privado',
};

const comandos = [new SlashCommandBuilder()
  .setName('vitrine')
  .setDescription('Publica loja ou suporte com foto e botões')
  .setDefaultMemberPermissions(P.Administrator)
  .addStringOption((o) => o.setName('tipo').setDescription('Loja ou suporte').setRequired(true)
    .addChoices({ name: 'Loja', value: 'loja' }, { name: 'Suporte', value: 'suporte' }))
  .addRoleOption((o) => o.setName('equipe').setDescription('Cargo que atende').setRequired(true))
  .addAttachmentOption((o) => o.setName('imagem').setDescription('Foto da sua galeria'))
  .addStringOption((o) => o.setName('titulo').setDescription('Título (opcional)').setMaxLength(256))
  .addStringOption((o) => o.setName('mensagem').setDescription('Use \\n para pular linha').setMaxLength(3000))
  .addStringOption((o) => o.setName('site').setDescription('Link https do seu site').setMaxLength(500))
  .toJSON()];

const eh = (i) => (i.isChatInputCommand() && i.commandName === 'vitrine') || (i.isButton() && i.customId.startsWith('vt:'));

async function tratar(i) {
  try {
    if (i.isButton()) {
      return await i.reply({ content: AJUDA[i.customId.slice(3)] || 'Opção não encontrada.', flags: MessageFlags.Ephemeral });
    }
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    if (!i.memberPermissions.has(P.Administrator)) return await i.editReply('Só administradores.');
    const op = i.options;
    const m = MODELOS[op.getString('tipo')];
    const embed = new EmbedBuilder()
      .setColor(0x8b5cf6)
      .setAuthor({ name: 'SHADOW X', iconURL: i.client.user.displayAvatarURL() })
      .setTitle(op.getString('titulo') || m.titulo)
      .setDescription(op.getString('mensagem')?.replaceAll('\\n', '\n') || m.texto)
      .setFooter({ text: i.guild.name, iconURL: i.guild.iconURL() || undefined });

    const files = [];
    const foto = op.getAttachment('imagem');
    if (foto) {
      const tipo = foto.contentType?.match(/^image\/(png|jpe?g|gif|webp)/)?.[1];
      if (!tipo || foto.size > 8 * 1024 * 1024) return await i.editReply('Envie uma imagem PNG, JPG, GIF ou WEBP de até 8 MB.');
      // a foto vai junto na mensagem, para o link não expirar
      files.push({ attachment: foto.url, name: `banner.${tipo}` });
      embed.setImage(`attachment://banner.${tipo}`);
    }

    const botoes = [
      new ButtonBuilder().setCustomId(`${m.acao}:${op.getRole('equipe').id}`).setLabel(m.rotulo).setEmoji(m.emoji).setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('vt:como').setLabel('Como funciona').setEmoji('❔').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('vt:seguro').setLabel('Segurança').setEmoji('🛡️').setStyle(ButtonStyle.Secondary),
    ];
    const site = op.getString('site');
    if (site) {
      if (!URL.canParse(site) || !site.startsWith('https://')) return await i.editReply('O site precisa começar com https://');
      botoes.push(new ButtonBuilder().setURL(site).setLabel('Site').setEmoji('🌐').setStyle(ButtonStyle.Link));
    }

    await i.channel.send({ embeds: [embed], files, components: [new ActionRowBuilder().addComponents(botoes)] });
    await i.editReply('✅ Publicado!');
  } catch (e) {
    console.error('Vitrine:', e);
    if (i.deferred) await i.editReply('❌ Confira se o bot pode enviar mensagens, links e arquivos neste canal.').catch(() => {});
  }
}

module.exports = { comandos, eh, tratar };
