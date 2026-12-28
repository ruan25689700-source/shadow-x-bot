
'use strict';

// ======================================================
// SHADOW X — PREMIUM TICKET SYSTEM
// Discord.js v14 | Node.js
// ======================================================

const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  AttachmentBuilder,
  ChannelType,
  PermissionFlagsBits: P,
  MessageFlags
} = require('discord.js');

const COR = 0x8B5CF6;
const PRETO = 0x111015;
const PREFIXO = 'SHADOWX_TICKET:';

let bot = null;

const categorias = {
  compras: {
    label: 'Compras',
    emoji: '🛒',
    descricao: 'Pagamentos, pedidos e produtos.',
    nome: 'compra'
  },
  duvidas: {
    label: 'Dúvidas',
    emoji: '❓',
    descricao: 'Dúvidas sobre nossos serviços.',
    nome: 'duvida'
  },
  scripts: {
    label: 'Scripts',
    emoji: '💻',
    descricao: 'Ajuda e informações sobre scripts.',
    nome: 'scripts'
  },
  denuncia: {
    label: 'Denúncias',
    emoji: '🚨',
    descricao: 'Denúncias e situações que precisam de atenção.',
    nome: 'denuncia'
  },
  parceria: {
    label: 'Parcerias',
    emoji: '🤝',
    descricao: 'Propostas e oportunidades de parceria.',
    nome: 'parceria'
  },
  tecnico: {
    label: 'Suporte técnico',
    emoji: '🛠️',
    descricao: 'Problemas técnicos e dificuldades.',
    nome: 'tecnico'
  }
};

const comandos = [
  new SlashCommandBuilder()
    .setName('painelsuporte')
    .setDescription('Publica o painel premium de tickets SHADOW X')
    .setDefaultMemberPermissions(P.Administrator)
    .addRoleOption(o =>
      o.setName('equipe')
        .setDescription('Cargo responsável pelos atendimentos')
        .setRequired(true)
    )
    .addAttachmentOption(o =>
      o.setName('banner')
        .setDescription('Banner personalizado do painel')
    )
    .toJSON()
];

function eh(i) {
  return (
    (i.isChatInputCommand() &&
      i.commandName === 'painelsuporte') ||
    ((i.isButton() || i.isStringSelectMenu() || i.isModalSubmit()) &&
      i.customId?.startsWith('sxt:'))
  );
}

async function responder(i, texto) {
  const dados = {
    content: texto,
    flags: MessageFlags.Ephemeral
  };

  if (i.deferred || i.replied) {
    return i.editReply(dados);
  }

  return i.reply(dados);
}

function embed(titulo, descricao) {
  return new EmbedBuilder()
    .setColor(COR)
    .setTitle(titulo)
    .setDescription(descricao)
    .setFooter({
      text: 'SHADOW X • Premium Support System',
      iconURL: bot?.user?.displayAvatarURL()
    })
    .setTimestamp();
}

function linha(...componentes) {
  return new ActionRowBuilder().addComponents(...componentes);
}

function lerMeta(canal) {
  if (!canal?.topic?.startsWith(PREFIXO)) return null;

  try {
    return JSON.parse(canal.topic.slice(PREFIXO.length));
  } catch {
    return null;
  }
}

async function salvarMeta(canal, meta) {
  await canal.setTopic(
    PREFIXO + JSON.stringify(meta)
  );
}

function staff(i, meta) {
  return (
    i.memberPermissions?.has(P.Administrator) ||
    i.memberPermissions?.has(P.ManageChannels) ||
    i.member?.roles?.cache?.has(meta.staff)
  );
}

function ticketButtons(fechado = false) {
  return [
    linha(
      new ButtonBuilder()
        .setCustomId('sxt:claim')
        .setLabel('Assumir')
        .setEmoji('🙋')
        .setStyle(ButtonStyle.Success)
        .setDisabled(fechado),

      new ButtonBuilder()
        .setCustomId('sxt:add')
        .setLabel('Adicionar membro')
        .setEmoji('👥')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(fechado),

      new ButtonBuilder()
        .setCustomId('sxt:transcript')
        .setLabel('Transcript')
        .setEmoji('📁')
        .setStyle(ButtonStyle.Secondary)
    ),

    linha(
      new ButtonBuilder()
        .setCustomId('sxt:close')
        .setLabel(fechado ? 'Ticket encerrado' : 'Fechar atendimento')
        .setEmoji('🔒')
        .setStyle(ButtonStyle.Danger)
        .setDisabled(fechado)
    )
  ];
}

function painel(cargoId, banner) {
  const e = embed(
    '🖤 SHADOW X | CENTRAL DE ATENDIMENTO',
    [
      'Seja bem-vindo(a) à central oficial de suporte da **SHADOW X**.',
      '',
      'Nossa equipe está preparada para ajudar você.',
      'Selecione abaixo o departamento desejado.',
      '',
      '━━━━━━━━━━━━━━━━━━━━',
      '',
      '🛒 **Compras**',
      'Pagamentos, pedidos e produtos.',
      '',
      '❓ **Dúvidas**',
      'Informações e orientações.',
      '',
      '💻 **Scripts**',
      'Ajuda relacionada aos scripts.',
      '',
      '🚨 **Denúncias**',
      'Atendimento reservado.',
      '',
      '🤝 **Parcerias**',
      'Propostas comerciais.',
      '',
      '🛠️ **Suporte técnico**',
      'Problemas e dificuldades.',
      '',
      '━━━━━━━━━━━━━━━━━━━━',
      '',
      '🔐 Atendimento privado.',
      '⚡ Organização e agilidade.',
      '🛡️ Proteja suas senhas e tokens.'
    ].join('\n')
  );

  if (banner) {
    e.setImage(`attachment://${banner}`);
  }

  e.addFields({
    name: '📌 INFORMAÇÃO',
    value: 'Abra apenas um ticket por vez. Nossa equipe responderá assim que possível.'
  });

  const menu = new StringSelectMenuBuilder()
    .setCustomId(`sxt:category:${cargoId}`)
    .setPlaceholder('🎫 Selecione uma categoria...')
    .addOptions(
      ...Object.entries(categorias).map(([value, c]) => ({
        label: c.label,
        value,
        description: c.descricao,
        emoji: c.emoji
      }))
    );

  return {
    embeds: [e],
    components: [
      linha(menu),
      linha(
        new ButtonBuilder()
          .setCustomId('sxt:mine')
          .setLabel('Meus tickets')
          .setEmoji('📂')
          .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
          .setCustomId('sxt:faq')
          .setLabel('Perguntas frequentes')
          .setEmoji('❔')
          .setStyle(ButtonStyle.Secondary)
      )
    ]
  };
}

function encontrarTicket(guild, usuarioId) {
  return guild.channels.cache.find(c => {
    const meta = lerMeta(c);

    return (
      c.type === ChannelType.GuildText &&
      meta?.owner === usuarioId &&
      meta?.status === 'open'
    );
  });
}

async function criarTicket(i, categoria, cargoId) {
  await i.deferReply({ flags: MessageFlags.Ephemeral });

  const config = categorias[categoria];
  const cargo = i.guild.roles.cache.get(cargoId);

  if (!config || !cargo) {
    return i.editReply('❌ Categoria ou cargo da equipe inválido.');
  }

  if (
    cargo.managed ||
    cargo.position >= i.guild.members.me.roles.highest.position
  ) {
    return i.editReply('❌ O cargo da equipe está acima do meu cargo.');
  }

  const existente = encontrarTicket(i.guild, i.user.id);

  if (existente) {
    return i.editReply(
      `⚠️ Você já possui um atendimento aberto: ${existente}`
    );
  }

  const permissoes = [
    P.ViewChannel,
    P.SendMessages,
    P.ReadMessageHistory,
    P.AttachFiles,
    P.EmbedLinks
  ];

  const numero = Date.now().toString().slice(-8);

  const canal = await i.guild.channels.create({
    name: `ticket-${config.nome}-${i.user.username}`
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .slice(0, 80),
    type: ChannelType.GuildText,
    parent: i.channel.parentId || undefined,
    topic: PREFIXO + JSON.stringify({
      owner: i.user.id,
      staff: cargo.id,
      category: categoria,
      number: numero,
      status: 'open',
      claimedBy: null,
      createdAt: Date.now(),
      messageId: null
    }),
    permissionOverwrites: [
      {
        id: i.guild.id,
        deny: [P.ViewChannel]
      },
      {
        id: i.user.id,
        allow: permissoes
      },
      {
        id: cargo.id,
        allow: permissoes
      },
      {
        id: bot.user.id,
        allow: [...permissoes, P.ManageChannels]
      }
    ]
  });

  const meta = lerMeta(canal);

  const boasVindas = embed(
    `🎫 ATENDIMENTO #${numero}`,
    [
      `Olá, ${i.user}! Seja bem-vindo(a) ao atendimento da **SHADOW X**.`,
      '',
      'Nossa equipe foi notificada e responderá assim que possível.',
      '',
      '━━━━━━━━━━━━━━━━━━━━',
      '',
      `👤 **Cliente:** ${i.user.tag}`,
      `🗂️ **Departamento:** ${config.label}`,
      `🛡️ **Equipe:** <@&${cargo.id}>`,
      `📅 **Abertura:** <t:${Math.floor(Date.now() / 1000)}:F>`,
      `📊 **Status:** 🟢 Aguardando atendimento`,
      '',
      '━━━━━━━━━━━━━━━━━━━━',
      '',
      '📝 **Como prosseguir?**',
      'Explique seu problema ou solicitação com o máximo de detalhes.',
      '',
      '🔐 Não compartilhe senhas, tokens ou dados confidenciais.'
    ].join('\n')
  ).setThumbnail(i.user.displayAvatarURL());

  boasVindas.addFields(
    {
      name: '📌 Protocolo',
      value: `\`${numero}\``,
      inline: true
    },
    {
      name: '⚡ Atendimento',
      value: 'Aguardando equipe',
      inline: true
    }
  );

  const mensagem = await canal.send({
    content: `${i.user} <@&${cargo.id}>`,
    embeds: [boasVindas],
    components: ticketButtons(),
    allowedMentions: {
      users: [i.user.id],
      roles: [cargo.id]
    }
  });

  meta.messageId = mensagem.id;
  await salvarMeta(canal, meta);

  await log(
    i.guild,
    `🎫 Ticket **#${numero}** aberto por ${i.user} na categoria **${config.label}**.`
  );

  return i.editReply(
    `✅ Seu atendimento foi criado com sucesso!\n\n${canal}`
  );
}

async function log(guild, texto, arquivo = null) {
  const canal = guild.channels.cache.find(c =>
    c.type === ChannelType.GuildText &&
    c.name.toLowerCase().includes('logs')
  );

  if (!canal) return;

  await canal.send({
    embeds: [
      embed('📋 SHADOW X | REGISTRO DE ATENDIMENTO', texto)
    ],
    files: arquivo ? [arquivo] : [],
    allowedMentions: { parse: [] }
  }).catch(e => console.error('Log de ticket:', e.message));
}

function escapar(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);
}

async function gerarTranscript(canal) {
  const mensagens = [];
  let antes;

  for (let pagina = 0; pagina < 5; pagina++) {
    const lote = await canal.messages.fetch({
      limit: 100,
      ...(antes ? { before: antes } : {})
    });

    if (!lote.size) break;

    mensagens.push(...lote.values());
    antes = lote.last().id;

    if (lote.size < 100) break;
  }

  mensagens.sort((a, b) => a.createdTimestamp - b.createdTimestamp);

  const conteudo = mensagens.map(m => {
    const data = new Date(m.createdTimestamp).toLocaleString('pt-BR');
    const texto = escapar(m.cleanContent || '[Mensagem sem texto]');
    const anexos = [...m.attachments.values()]
      .map(a => `<p>Anexo: <a href="${escapar(a.url)}">${escapar(a.name || 'arquivo')}</a></p>`)
      .join('');

    return `
      <article>
        <div class="autor">${escapar(m.author.tag)}</div>
        <div class="data">${escapar(data)}</div>
        <p>${texto.replace(/\n/g, '<br>')}</p>
        ${anexos}
      </article>
    `;
  }).join('');

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SHADOW X | Transcript</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#0b0b10;color:#eee;font:15px Arial;padding:25px}
main{max-width:900px;margin:auto}
header{padding:25px;background:#17141e;border:1px solid #45305f;border-radius:15px;margin-bottom:20px}
h1{color:#b794ff}
article{padding:17px;margin:12px 0;background:#17171e;border:1px solid #30303b;border-radius:12px;overflow-wrap:anywhere}
.autor{font-weight:bold;color:#c5a4ff}
.data{font-size:12px;color:#888;margin-top:5px}
a{color:#b794ff}
</style>
</head>
<body>
<main>
<header>
<h1>SHADOW X — TRANSCRIPT</h1>
<p>Canal: ${escapar(canal.name)}</p>
<p>Servidor: ${escapar(canal.guild.name)}</p>
<p>Gerado em: ${escapar(new Date().toLocaleString('pt-BR'))}</p>
</header>
${conteudo}
</main>
</body>
</html>`;

  return new AttachmentBuilder(
    Buffer.from(html, 'utf8'),
    { name: `transcript-${canal.id}.html` }
  );
}

async function fecharTicket(i, meta) {
  if (meta.status !== 'open') {
    return responder(i, 'Este ticket já está encerrado.');
  }

  meta.status = 'closed';
  meta.closedBy = i.user.id;
  meta.closedAt = Date.now();

  await salvarMeta(i.channel, meta);

  await i.channel.permissionOverwrites.edit(meta.owner, {
    ViewChannel: false,
    SendMessages: false
  });

  const nome = `fechado-${i.channel.name}`.slice(0, 100);
  await i.channel.setName(nome);

  const msg = await i.channel.messages.fetch(meta.messageId).catch(() => null);

  if (msg) {
    await msg.edit({
      components: ticketButtons(true)
    }).catch(() => {});
  }

  await i.channel.send({
    embeds: [
      embed(
        '🔒 ATENDIMENTO ENCERRADO',
        [
          `O atendimento foi encerrado por ${i.user}.`,
          '',
          'O histórico pode ser consultado pela equipe.',
          '',
          'Obrigado por utilizar o suporte SHADOW X. 🖤'
        ].join('\n')
      )
    ]
  });

  await log(
    i.guild,
    `🔒 Ticket **#${meta.number}** encerrado por ${i.user}.`
  );

  return responder(i, '✅ Ticket encerrado e arquivado.');
}

async function tratar(i) {
  try {
    // PUBLICAR PAINEL
    if (i.isChatInputCommand()) {
      const cargo = i.options.getRole('equipe');
      const foto = i.options.getAttachment('banner');

      let arquivo = null;
      let nome = null;

      if (foto) {
        if (
          !foto.contentType?.startsWith('image/') ||
          foto.size > 8 * 1024 * 1024
        ) {
          return responder(i, '❌ O banner precisa ser uma imagem de até 8 MB.');
        }

        nome = 'shadow-x-banner.png';
        arquivo = {
          attachment: foto.url,
          name: nome
        };
      }

      const mensagem = painel(cargo.id, nome);

      await i.channel.send({
        ...mensagem,
        files: arquivo ? [arquivo] : []
      });

      return responder(i, '✅ Painel premium SHADOW X publicado!');
    }

    // MENU DE CATEGORIAS
    if (i.isStringSelectMenu()) {
      if (!i.customId.startsWith('sxt:category:')) return;

      const cargoId = i.customId.split(':')[2];

      return criarTicket(i, i.values[0], cargoId);
    }

    // BOTÕES
    if (i.isButton()) {
      const meta = lerMeta(i.channel);

      if (i.customId === 'sxt:faq') {
        return responder(
          i,
          '**❔ PERGUNTAS FREQUENTES**\n\n' +
          '💳 Pagamentos: tratados no atendimento privado.\n' +
          '⏳ Prazo: nossa equipe responderá assim que possível.\n' +
          '🔐 Segurança: nunca compartilhe senhas ou tokens.\n' +
          '🎫 Tickets: mantenha apenas um atendimento aberto.'
        );
      }

      if (i.customId === 'sxt:mine') {
        const meus = i.guild.channels.cache.filter(c => {
          const m = lerMeta(c);
          return m?.owner === i.user.id && m?.status === 'open';
        });

        return responder(
          i,
          meus.size
            ? `📂 **Seus atendimentos:**\n${[...meus.values()].map(c => `${c}`).join('\n')}`
            : 'Você não possui tickets abertos.'
        );
      }

      if (!meta) {
        return responder(i, '❌ Este canal não é um ticket SHADOW X.');
      }

      if (i.customId === 'sxt:claim') {
        if (!staff(i, meta)) {
          return responder(i, '❌ Apenas a equipe pode assumir atendimentos.');
        }

        if (meta.status !== 'open') {
          return responder(i, 'Este atendimento já foi encerrado.');
        }

        if (meta.claimedBy) {
          return responder(
            i,
            `⚠️ Este ticket já foi assumido por <@${meta.claimedBy}>.`
          );
        }

        meta.claimedBy = i.user.id;
        await salvarMeta(i.channel, meta);

        await i.channel.send({
          embeds: [
            embed(
              '🙋 ATENDIMENTO ASSUMIDO',
              `O membro ${i.user} assumiu este atendimento.\n\nA equipe responsável agora está acompanhando sua solicitação.`
            )
          ],
          allowedMentions: { users: [i.user.id] }
        });

        return responder(i, '✅ Você assumiu este atendimento.');
      }

      if (i.customId === 'sxt:add') {
        if (!staff(i, meta) && i.user.id !== meta.owner) {
          return responder(i, '❌ Você não tem permissão para adicionar membros.');
        }

        const modal = new ModalBuilder()
          .setCustomId('sxt:add-modal')
          .setTitle('Adicionar membro ao ticket')
          .addComponents(
            linha(
              new TextInputBuilder()
                .setCustomId('membro')
                .setLabel('ID ou menção do membro')
                .setPlaceholder('Ex.: 123456789012345678')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
                .setMaxLength(30)
            )
          );

        return i.showModal(modal);
      }

      if (i.customId === 'sxt:transcript') {
        if (!staff(i, meta)) {
          return responder(i, '❌ Apenas a equipe pode gerar transcripts.');
        }

        await i.deferReply({ flags: MessageFlags.Ephemeral });

        const arquivo = await gerarTranscript(i.channel);

        const logs = i.guild.channels.cache.find(c =>
          c.type === ChannelType.GuildText &&
          c.name.toLowerCase().includes('logs')
        );

        if (logs) {
          await logs.send({
            embeds: [
              embed(
                '📁 TRANSCRIPT GERADO',
                `Ticket: **#${meta.number}**\nCanal: ${i.channel}\nResponsável: ${i.user}`
              )
            ],
            files: [arquivo],
            allowedMentions: { parse: [] }
          });
        } else {
          await i.channel.send({
            content: '📁 Transcript gerado pela equipe:',
            files: [arquivo]
          });
        }

        return i.editReply('✅ Transcript gerado com sucesso.');
      }

      if (i.customId === 'sxt:close') {
        if (
          i.user.id !== meta.owner &&
          !staff(i, meta)
        ) {
          return responder(i, '❌ Você não pode encerrar este ticket.');
        }

        return i.reply({
          content: '⚠️ **Deseja realmente encerrar este atendimento?**',
          flags: MessageFlags.Ephemeral,
          components: [
            linha(
              new ButtonBuilder()
                .setCustomId('sxt:confirm-close')
                .setLabel('Confirmar encerramento')
                .setStyle(ButtonStyle.Danger),

              new ButtonBuilder()
                .setCustomId('sxt:cancel-close')
                .setLabel('Cancelar')
                .setStyle(ButtonStyle.Secondary)
            )
          ]
        });
      }

      if (i.customId === 'sxt:confirm-close') {
        if (!meta || (
          i.user.id !== meta.owner &&
          !staff(i, meta)
        )) {
          return responder(i, '❌ Você não tem permissão.');
        }

        return fecharTicket(i, meta);
      }

      if (i.customId === 'sxt:cancel-close') {
        return responder(i, '✅ Encerramento cancelado.');
      }
    }

    // MODAL DE ADICIONAR MEMBRO
    if (i.isModalSubmit() && i.customId === 'sxt:add-modal') {
      const meta = lerMeta(i.channel);

      if (!meta || meta.status !== 'open') {
        return responder(i, '❌ Este ticket não está aberto.');
      }

      if (!staff(i, meta) && i.user.id !== meta.owner) {
        return responder(i, '❌ Você não tem permissão.');
      }

      const entrada = i.fields.getTextInputValue('membro').trim();
      const id = entrada.replace(/[<@!>]/g, '');

      if (!/^\d{17,20}$/.test(id)) {
        return responder(i, '❌ ID ou menção inválida.');
      }

      const membro = await i.guild.members.fetch(id).catch(() => null);

      if (!membro) {
        return responder(i, '❌ Membro não encontrado neste servidor.');
      }

      await i.channel.permissionOverwrites.edit(membro.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
        AttachFiles: true
      });

      await i.channel.send({
        embeds: [
          embed(
            '👥 MEMBRO ADICIONADO',
            `${membro} foi adicionado ao atendimento por ${i.user}.`
          )
        ],
        allowedMentions: { users: [membro.id] }
      });

      return responder(i, `✅ ${membro.user.tag} foi adicionado.`);
    }
  } catch (e) {
    console.error('SHADOW X Tickets:', e);

    if (i.deferred || i.replied) {
      return i.editReply('❌ Ocorreu um erro ao processar o ticket.').catch(() => {});
    }

    return responder(i, '❌ Não consegui executar essa ação.').catch(() => {});
  }
}

function iniciar(cliente) {
  bot = cliente;
  console.log('SHADOW X Premium Ticket System carregado.');
}

module.exports = {
  comandos,
  eh,
  tratar,
  iniciar
};
