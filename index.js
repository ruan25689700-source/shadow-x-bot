
'use strict';

// ======================================================
// SHADOW X — SISTEMA PRINCIPAL + PAINEL WEB
// Discord.js v14 | Node.js
// ======================================================

const express = require('express');

const {
  Client,
  GatewayIntentBits,
  Events,
  EmbedBuilder,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  SlashCommandBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionFlagsBits: P,
  MessageFlags
} = require('discord.js');

const extras = require('./extras');
const designer = require('./designer');
const tickets = require('./tickets');

const { TOKEN, SENHA } = process.env;

if (!TOKEN || !SENHA) {
  console.error('ERRO: configure TOKEN e SENHA nas variáveis do Render.');
  process.exit(1);
}

// ======================================================
// IDENTIDADE VISUAL
// ======================================================

const COR = 0xFFFFFF;
const PRETO = 0x111111;

const config = {
  canal: '',
  autocargo: '',
  dormindo: false,
  antiraid: true,
  antispam: true,

  titulo: '🖤 Bem-vindo(a) à SHADOW X 🖤',

  texto:
    '✨ Olá, {membro}! Que bom ter você aqui.\n\n' +
    '📜 **Leia as regras**\n' +
    '💬 **Se apresente**\n' +
    '🤝 **Respeite todos**\n' +
    '🔥 **Aproveite!**\n\n' +
    '> *Nas sombras, a gente cresce junto.* 🌑'
};

// ======================================================
// CLIENT DISCORD
// ======================================================

const bot = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

// ======================================================
// MÓDULOS
// ======================================================

if (
  !extras ||
  !designer ||
  !tickets ||
  !Array.isArray(extras.comandos) ||
  !Array.isArray(designer.comandos) ||
  !Array.isArray(tickets.comandos) ||
  typeof tickets.eh !== 'function' ||
  typeof tickets.tratar !== 'function'
) {
  console.error('ERRO: confira os exports de extras.js, designer.js e tickets.js.');
  process.exit(1);
}

// ======================================================
// ARMAZENAMENTO
// ======================================================

let memoria = null;
let guildPrincipalId = null;

async function carregar() {
  const guild = bot.guilds.cache.first();

  if (!guild) {
    console.log('O bot ainda não está em nenhum servidor.');
    return;
  }

  guildPrincipalId = guild.id;

  let canal = guild.channels.cache.find(
    c =>
      c.name === 'shadow-config' &&
      c.type === ChannelType.GuildText
  );

  if (!canal) {
    canal = await guild.channels.create({
      name: 'shadow-config',
      type: ChannelType.GuildText,

      permissionOverwrites: [
        {
          id: guild.id,
          deny: [P.ViewChannel]
        },
        {
          id: bot.user.id,
          allow: [
            P.ViewChannel,
            P.SendMessages,
            P.ReadMessageHistory,
            P.ManageMessages
          ]
        }
      ]
    });
  }

  const antigas = await canal.messages.fetch({
    limit: 50
  });

  memoria = antigas.find(
    m =>
      m.author.id === bot.user.id &&
      m.content.startsWith('{')
  );

  if (memoria) {
    try {
      const salvas = JSON.parse(memoria.content);

      Object.assign(config, salvas);
    } catch (e) {
      console.error('Configuração inválida:', e.message);
    }
  } else {
    memoria = await canal.send(
      JSON.stringify(config)
    );
  }

  console.log('Configurações carregadas.');
}

async function salvar() {
  if (!memoria) {
    throw new Error('Armazenamento ainda não carregado.');
  }

  await memoria.edit(
    JSON.stringify(config)
  );
}

// ======================================================
// STATUS
// ======================================================

function status() {
  if (!bot.user) return;

  bot.user.setPresence({
    status: config.dormindo
      ? 'invisible'
      : 'online'
  });
}

// ======================================================
// COMPONENTES VISUAIS
// ======================================================

function botao(id, rotulo, estilo = ButtonStyle.Secondary) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(id)
      .setLabel(rotulo)
      .setStyle(estilo)
  );
}

function painel(titulo, texto) {
  return new EmbedBuilder()
    .setColor(COR)
    .setTitle(titulo)
    .setDescription(texto)
    .setFooter({
      text: 'SHADOW X • Sistema oficial'
    })
    .setTimestamp();
}

function admin(nome, descricao) {
  return new SlashCommandBuilder()
    .setName(nome)
    .setDescription(descricao)
    .setDefaultMemberPermissions(P.Administrator);
}

// ======================================================
// COMANDOS PRINCIPAIS
// ======================================================

const comandos = [

  admin('dormir', 'Coloca o bot em modo de descanso'),

  admin('acordar', 'Acorda o bot'),

  admin('autocargo', 'Define o cargo automático')
    .addRoleOption(o =>
      o.setName('cargo')
        .setDescription('Cargo para novos membros')
        .setRequired(true)
    ),

  admin('verificacao', 'Cria um painel de verificação')
    .addRoleOption(o =>
      o.setName('cargo')
        .setDescription('Cargo de membro verificado')
        .setRequired(true)
    ),

  admin('loja', 'Cria um painel de compras')
    .addRoleOption(o =>
      o.setName('equipe')
        .setDescription('Cargo da equipe de atendimento')
        .setRequired(true)
    ),

  admin('suporte', 'Cria um painel de suporte')
    .addRoleOption(o =>
      o.setName('equipe')
        .setDescription('Cargo da equipe de suporte')
        .setRequired(true)
    ),

  admin('enviar', 'Cria uma mensagem personalizada')
    .addChannelOption(o =>
      o.setName('canal')
        .setDescription('Canal de destino')
        .addChannelTypes(
          ChannelType.GuildText,
          ChannelType.GuildAnnouncement
        )
    ),

  admin('lock', 'Tranca o canal atual'),

  admin('unlock', 'Libera o canal atual'),

  admin('lento', 'Configura o modo lento')
    .addIntegerOption(o =>
      o.setName('segundos')
        .setDescription('0 para desativar')
        .setMinValue(0)
        .setMaxValue(21600)
        .setRequired(true)
    ),

  ...['antiraid', 'antispam'].map(nome =>
    admin(nome, `Ativa ou desativa o ${nome}`)
      .addBooleanOption(o =>
        o.setName('ligado')
          .setDescription('Ativar?')
          .setRequired(true)
      )
  ),

  admin('desbanir', 'Remove um banimento')
    .addStringOption(o =>
      o.setName('id')
        .setDescription('ID da pessoa')
        .setRequired(true)
    ),

  admin('ajuda', 'Mostra todos os comandos'),

  admin('status', 'Mostra o estado do sistema'),

  admin('limpar', 'Apaga mensagens recentes')
    .addIntegerOption(o =>
      o.setName('quantidade')
        .setDescription('Quantidade de mensagens')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true)
    ),

  ...['expulsar', 'banir', 'castigo'].map(nome =>
    admin(nome, `Aplica a ação: ${nome}`)
      .addUserOption(o =>
        o.setName('membro')
          .setDescription('Membro')
          .setRequired(true)
      )
  )

].map(c => c.toJSON());

// ======================================================
// TODOS OS COMANDOS
// ======================================================

const todosComandos = [
  ...comandos,
  ...extras.comandos,
  ...designer.comandos,
  ...tickets.comandos
];

// ======================================================
// REGISTRO DE COMANDOS
// ======================================================

async function registrarComandos(guild) {
  await guild.commands.set(todosComandos);

  console.log(
    `Comandos registrados em ${guild.name}.`
  );
}

// ======================================================
// INICIALIZAÇÃO
// ======================================================

bot.once(Events.ClientReady, async () => {

  console.log(
    `SHADOW X conectado como ${bot.user.tag}`
  );

  try {

    await carregar();

    for (const guild of bot.guilds.cache.values()) {
      await registrarComandos(guild);
    }

    status();

    await extras.iniciar(bot);

    await tickets.iniciar(bot);

    console.log('Todos os módulos foram inicializados.');

    console.log('Sistema SHADOW X iniciado.');

  } catch (e) {
    console.error('Erro na inicialização:', e);
  }

});

// ======================================================
// NOVOS SERVIDORES
// ======================================================

bot.on(Events.GuildCreate, async guild => {

  try {

    await registrarComandos(guild);

    console.log(
      `SHADOW X adicionado em ${guild.name}.`
    );

  } catch (e) {

    console.error(
      'Erro ao registrar comandos:',
      e.message
    );

  }

});

// ======================================================
// LOGS
// ======================================================

async function log(guild, texto) {

  const canal = guild.channels.cache.find(
    c =>
      c.name.toLowerCase().includes('logs') &&
      c.isTextBased()
  );

  if (!canal) return;

  await canal.send({

    embeds: [
      painel(
        '📋 Registro do servidor',
        texto
      )
    ],

    allowedMentions: {
      parse: []
    }

  }).catch(() => {});

}

// ======================================================
// ANTI-SPAM
// ======================================================

const mensagens = new Map();
const punicoesSpam = new Map();

bot.on(Events.MessageCreate, async m => {

  if (
    !m.guild ||
    !m.member ||
    m.author.bot ||
    config.dormindo ||
    !config.antispam
  ) return;

  if (
    m.member.permissions.has(P.Administrator) ||
    m.member.permissions.has(P.ManageMessages)
  ) return;

  const agora = Date.now();

  const chave = `${m.guild.id}:${m.author.id}`;

  if (
    (punicoesSpam.get(chave) || 0) > agora
  ) return;

  const recentes = (
    mensagens.get(chave) || []
  ).filter(t => agora - t < 5000);

  recentes.push(agora);

  mensagens.set(chave, recentes);

  if (recentes.length < 6) return;

  mensagens.delete(chave);

  punicoesSpam.set(
    chave,
    agora + 5 * 60 * 1000
  );

  try {

    await m.member.timeout(
      5 * 60 * 1000,
      'Anti-spam SHADOW X'
    );

    await log(
      m.guild,
      `🚫 ${m.author} recebeu 5 minutos de timeout por spam.`
    );

  } catch (e) {

    console.error(
      'Erro no anti-spam:',
      e.message
    );

  }

});

// ======================================================
// LIMPEZA DO ANTI-SPAM
// ======================================================

setInterval(() => {

  const agora = Date.now();

  for (const [chave, tempo] of punicoesSpam) {

    if (tempo <= agora) {
      punicoesSpam.delete(chave);
    }

  }

  for (const [chave, lista] of mensagens) {

    const recentes = lista.filter(
      t => agora - t < 5000
    );

    if (recentes.length) {
      mensagens.set(chave, recentes);
    } else {
      mensagens.delete(chave);
    }

  }

}, 60000);

// ======================================================
// ANTI-RAID
// ======================================================

const entradas = new Map();
const raidAte = new Map();

bot.on(Events.GuildMemberAdd, async membro => {

  if (config.dormindo) return;

  const guildId = membro.guild.id;

  if (config.antiraid) {

    const agora = Date.now();

    const recentes = (
      entradas.get(guildId) || []
    ).filter(t => agora - t < 20000);

    recentes.push(agora);

    entradas.set(guildId, recentes);

    if (recentes.length >= 5) {

      raidAte.set(
        guildId,
        agora + 5 * 60 * 1000
      );

    }

    if ((raidAte.get(guildId) || 0) > agora) {

      await membro.timeout(
        10 * 60 * 1000,
        'Proteção anti-raid SHADOW X'
      ).catch(e => {
        console.error('Anti-raid:', e.message);
      });

      await log(
        membro.guild,
        `🚨 Possível raid: ${membro} recebeu timeout preventivo.`
      );

      return;

    }

  }

  // AUTOCARGO

  if (config.autocargo) {

    const cargo = membro.guild.roles.cache.get(
      config.autocargo
    );

    if (cargo && !cargo.managed) {

      await membro.roles.add(cargo).catch(e => {
        console.error('Erro no autocargo:', e.message);
      });

    }

  }

  // BOAS-VINDAS

  const canal = membro.guild.channels.cache.get(
    config.canal
  );

  if (!canal || !canal.isTextBased()) return;

  const embed = painel(
    config.titulo,
    config.texto.replaceAll(
      '{membro}',
      `${membro}`
    )
  ).setThumbnail(
    membro.user.displayAvatarURL()
  );

  await canal.send({

    embeds: [embed],

    allowedMentions: {
      users: [membro.id]
    }

  }).catch(e => {
    console.error('Boas-vindas:', e.message);
  });

});

// ======================================================
// MODAIS
// ======================================================

const FORMULARIOS = [
  'loja',
  'suporte',
  'enviar'
];

const PADRAO = {

  loja: [
    '🛒 Loja SHADOW X',

    '💎 **Quer comprar algo?**\n\n' +
    '1️⃣ Toque no botão abaixo\n' +
    '2️⃣ Diga o que você procura\n' +
    '3️⃣ Aguarde nossa equipe\n\n' +
    '> Atendimento privado e organizado. 🖤'
  ],

  suporte: [
    '🎧 Suporte SHADOW X',

    '🆘 **Precisa de ajuda?**\n\n' +
    'Abra um ticket e explique seu problema.\n\n' +
    '> Nossa equipe responderá assim que possível. 🖤'
  ],

  enviar: [
    '📢 SHADOW X',
    'Escreva sua mensagem.'
  ]

};

function formulario(tipo, alvo) {

  const [titulo, texto] = PADRAO[tipo];

  const campo = (
    id,
    rotulo,
    estilo,
    valor,
    obrigatorio,
    maximo
  ) => {

    const input = new TextInputBuilder()
      .setCustomId(id)
      .setLabel(rotulo)
      .setStyle(estilo)
      .setRequired(obrigatorio)
      .setMaxLength(maximo);

    if (valor) {
      input.setValue(valor);
    }

    return new ActionRowBuilder().addComponents(
      input
    );

  };

  return new ModalBuilder()

    .setCustomId(`m:${tipo}:${alvo}`)

    .setTitle(
      'SHADOW X • Editor de mensagens'
    )

    .addComponents(

      campo(
        'titulo',
        'Título',
        TextInputStyle.Short,
        titulo,
        true,
        256
      ),

      campo(
        'texto',
        'Mensagem',
        TextInputStyle.Paragraph,
        texto,
        true,
        4000
      ),

      campo(
        'imagem',
        'URL da imagem (opcional)',
        TextInputStyle.Short,
        '',
        false,
        500
      )

    );

}

// ======================================================
// RESPOSTAS
// ======================================================

async function responder(i, content) {

  if (i.deferred || i.replied) {

    return i.editReply({
      content
    });

  }

  return i.reply({

    content,

    flags: MessageFlags.Ephemeral

  });

}

// ======================================================
// TRATAMENTO PRINCIPAL
// ======================================================

async function tratar(i) {

  const comando = i.isChatInputCommand()
    ? i.commandName
    : null;

  const modal = i.isModalSubmit();

  const botaoInteracao = i.isButton();

  const semPermissao =
    (comando || modal) &&
    !i.memberPermissions?.has(P.Administrator);

  if (semPermissao) {

    return responder(
      i,
      '❌ Apenas administradores podem usar essa função.'
    );

  }

  // FORMULÁRIOS

  if (
    FORMULARIOS.includes(comando) &&
    !config.dormindo
  ) {

    const canalDestino = comando === 'enviar'
      ? (
          i.options.getChannel('canal') ||
          i.channel
        )
      : null;

    const equipe = comando !== 'enviar'
      ? i.options.getRole('equipe')
      : null;

    const alvo = canalDestino?.id || equipe?.id;

    if (!alvo) {

      return responder(
        i,
        '❌ Não consegui identificar o destino.'
      );

    }

    return i.showModal(
      formulario(comando, alvo)
    );

  }

  if (!modal && !botaoInteracao) {

    await i.deferReply({
      flags: MessageFlags.Ephemeral
    });

  }

  if (
    config.dormindo &&
    comando !== 'acordar'
  ) {

    return responder(
      i,
      '😴 O SHADOW X está em modo de descanso.'
    );

  }

  // ====================================================
  // DORMIR / ACORDAR
  // ====================================================

  if (
    comando === 'dormir' ||
    comando === 'acordar'
  ) {

    config.dormindo = comando === 'dormir';

    await salvar();

    status();

    return responder(
      i,
      config.dormindo
        ? '😴 SHADOW X entrou em modo de descanso.'
        : '☀️ SHADOW X voltou a funcionar.'
    );

  }

  // ====================================================
  // AUTOCARGO
  // ====================================================

  if (comando === 'autocargo') {

    const cargo = i.options.getRole('cargo');

    if (
      cargo.managed ||
      cargo.position >=
      i.guild.members.me.roles.highest.position
    ) {

      return responder(
        i,
        '❌ Não consigo gerenciar esse cargo. Verifique a hierarquia.'
      );

    }

    config.autocargo = cargo.id;

    await salvar();

    return responder(
      i,
      `✅ Cargo automático definido: ${cargo}.`
    );

  }

  // ====================================================
  // VERIFICAÇÃO
  // ====================================================

  if (comando === 'verificacao') {

    const cargo = i.options.getRole('cargo');

    if (
      cargo.managed ||
      cargo.position >=
      i.guild.members.me.roles.highest.position
    ) {

      return responder(
        i,
        '❌ O cargo está acima do meu cargo ou é gerenciado.'
      );

    }

    await i.channel.send({

      embeds: [
        painel(
          '🛡️ VERIFICAÇÃO SHADOW X',
          'Clique no botão abaixo para receber acesso ao servidor.'
        )
      ],

      components: [
        botao(
          `verificar:${cargo.id}`,
          'Verificar',
          ButtonStyle.Success
        )
      ]

    });

    return responder(
      i,
      '✅ Painel de verificação enviado.'
    );

  }

  // ====================================================
  // PUBLICAÇÃO DE MODAIS
  // ====================================================

  if (
    modal &&
    i.customId.startsWith('m:')
  ) {

    const [, tipo, alvo] = i.customId.split(':');

    if (!FORMULARIOS.includes(tipo)) {

      return responder(
        i,
        '❌ Formulário inválido.'
      );

    }

    const titulo = i.fields
      .getTextInputValue('titulo')
      .trim();

    const texto = i.fields
      .getTextInputValue('texto')
      .trim();

    const imagem = i.fields
      .getTextInputValue('imagem')
      .trim();

    if (!titulo || !texto) {

      return responder(
        i,
        '❌ Título e mensagem são obrigatórios.'
      );

    }

    const embed = painel(
      titulo,
      texto
    ).setFooter({

      text: i.guild.name,

      iconURL:
        i.guild.iconURL() || undefined

    });

    if (imagem) {

      try {

        const url = new URL(imagem);

        if (url.protocol !== 'https:') {

          return responder(
            i,
            '❌ A imagem precisa usar HTTPS.'
          );

        }

        embed.setImage(
          url.toString()
        );

      } catch {

        return responder(
          i,
          '❌ URL da imagem inválida.'
        );

      }

    }

    // PUBLICAÇÃO PERSONALIZADA

    if (tipo === 'enviar') {

      const canal = i.guild.channels.cache.get(
        alvo
      );

      if (
        !canal ||
        !canal.isTextBased()
      ) {

        return responder(
          i,
          '❌ Canal de destino não encontrado.'
        );

      }

      await canal.send({

        embeds: [embed],

        allowedMentions: {
          parse: []
        }

      });

      return responder(
        i,
        `✅ Mensagem enviada em ${canal}.`
      );

    }

    // PAINÉIS ANTIGOS

    const cargo = i.guild.roles.cache.get(
      alvo
    );

    if (!cargo) {

      return responder(
        i,
        '❌ O cargo da equipe não existe mais.'
      );

    }

    const loja = tipo === 'loja';

    await i.channel.send({

      embeds: [embed],

      components: [

        botao(
          `${loja ? 'ticket' : 'suporte'}:${cargo.id}`,

          loja
            ? '🛒 Comprar'
            : '🎧 Abrir suporte',

          ButtonStyle.Secondary
        )

      ]

    });

    return responder(
      i,
      '✅ Painel publicado.'
    );

  }

  // ====================================================
  // LOCK / UNLOCK
  // ====================================================

  if (
    comando === 'lock' ||
    comando === 'unlock'
  ) {

    const trancar = comando === 'lock';

    await i.channel.permissionOverwrites.edit(
      i.guild.id,
      {
        SendMessages: trancar
          ? false
          : null
      }
    );

    if (trancar) {

      await i.channel.permissionOverwrites.edit(
        bot.user.id,
        {
          ViewChannel: true,
          SendMessages: true,
          ReadMessageHistory: true
        }
      );

    }

    await i.channel.send({

      embeds: [
        painel(
          trancar
            ? '🔒 CANAL BLOQUEADO'
            : '🔓 CANAL LIBERADO',

          trancar
            ? 'O canal foi temporariamente bloqueado pela equipe.'
            : 'O canal está liberado novamente.'
        )
      ]

    });

    return responder(
      i,
      trancar
        ? '🔒 Canal trancado.'
        : '🔓 Canal liberado.'
    );

  }

  // ====================================================
  // MODO LENTO
  // ====================================================

  if (comando === 'lento') {

    const segundos = i.options.getInteger(
      'segundos'
    );

    await i.channel.setRateLimitPerUser(
      segundos
    );

    return responder(
      i,
      `🐢 Modo lento atualizado para ${segundos} segundos.`
    );

  }

  // ====================================================
  // ANTI-RAID / ANTI-SPAM
  // ====================================================

  if (
    comando === 'antiraid' ||
    comando === 'antispam'
  ) {

    config[comando] = i.options.getBoolean(
      'ligado'
    );

    if (comando === 'antiraid') {

      raidAte.delete(i.guild.id);

      entradas.delete(i.guild.id);

    }

    await salvar();

    return responder(
      i,
      `${comando}: ${
        config[comando]
          ? '✅ ligado'
          : '❌ desligado'
      }`
    );

  }

  // ====================================================
  // DESBANIR
  // ====================================================

  if (comando === 'desbanir') {

    const id = i.options
      .getString('id')
      .trim();

    if (!/^\d{17,20}$/.test(id)) {

      return responder(
        i,
        '❌ ID inválido.'
      );

    }

    await i.guild.members.unban(id);

    return responder(
      i,
      '✅ Banimento removido.'
    );

  }

  // ====================================================
  // AJUDA
  // ====================================================

  if (comando === 'ajuda') {

    const lista = todosComandos
      .map(c =>
        `\`/${c.name}\` — ${c.description}`
      )
      .join('\n');

    const embed = painel(
      '📚 CENTRAL DE COMANDOS',
      lista.slice(0, 4000)
    );

    return i.editReply({
      embeds: [embed]
    });

  }

  // ====================================================
  // STATUS
  // ====================================================

  if (comando === 'status') {

    const sim = v =>
      v
        ? '🟢 Ligado'
        : '🔴 Desligado';

    return responder(
      i,

      `**SHADOW X — STATUS**\n\n` +

      `Anti-raid: ${sim(config.antiraid)}\n` +

      `Anti-spam: ${sim(config.antispam)}\n` +

      `Modo descanso: ${sim(config.dormindo)}\n` +

      `Cargo automático: ${
        config.autocargo
          ? `<@&${config.autocargo}>`
          : 'Não configurado'
      }`
    );

  }

  // ====================================================
  // LIMPAR
  // ====================================================

  if (comando === 'limpar') {

    const quantidade = i.options.getInteger(
      'quantidade'
    );

    const apagadas = await i.channel.bulkDelete(
      quantidade,
      true
    );

    return responder(
      i,
      `🧹 ${apagadas.size} mensagens apagadas. Mensagens antigas podem não ser removidas.`
    );

  }

  // ====================================================
  // MODERAÇÃO
  // ====================================================

  if (
    [
      'expulsar',
      'banir',
      'castigo'
    ].includes(comando)
  ) {

    const alvo = await i.guild.members.fetch(
      i.options.getUser('membro').id
    ).catch(() => null);

    if (!alvo) {

      return responder(
        i,
        '❌ Esse membro não está mais no servidor.'
      );

    }

    if (
      alvo.id === i.user.id ||
      alvo.id === bot.user.id ||
      !alvo.manageable
    ) {

      return responder(
        i,
        '❌ Não posso moderar esse membro. Confira a hierarquia.'
      );

    }

    if (comando === 'expulsar') {

      await alvo.kick(
        `Expulso por ${i.user.tag}`
      );

    } else if (comando === 'banir') {

      await alvo.ban({
        reason: `Banido por ${i.user.tag}`
      });

    } else {

      await alvo.timeout(
        10 * 60 * 1000,
        `Castigo aplicado por ${i.user.tag}`
      );

    }

    await log(
      i.guild,
      `${i.user} executou /${comando} em ${alvo.user.tag}.`
    );

    return responder(
      i,
      comando === 'castigo'
        ? '⏳ Timeout de 10 minutos aplicado.'
        : '✅ Ação executada.'
    );

  }

  // ====================================================
  // BOTÕES PRINCIPAIS
  // ====================================================

  if (!botaoInteracao) return;

  const [acao, cargoId, donoId] =
    i.customId.split(':');

  // VERIFICAR

  if (acao === 'verificar') {

    const cargo = i.guild.roles.cache.get(
      cargoId
    );

    if (!cargo) {

      return responder(
        i,
        '❌ Cargo não encontrado.'
      );

    }

    if (
      cargo.managed ||
      cargo.position >=
      i.guild.members.me.roles.highest.position
    ) {

      return responder(
        i,
        '❌ O bot não consegue entregar esse cargo.'
      );

    }

    if (i.member.roles.cache.has(cargoId)) {

      return responder(
        i,
        '✅ Você já está verificado.'
      );

    }

    await i.member.roles.add(cargoId);

    return responder(
      i,
      '✅ Você foi verificado!'
    );

  }

  // ====================================================
  // TICKETS ANTIGOS
  // ====================================================

  if (
    acao === 'ticket' ||
    acao === 'suporte'
  ) {

    const tipo = acao === 'ticket'
      ? 'compra'
      : 'suporte';

    const nome = `${tipo}-${i.user.id}`;

    const aberto = i.guild.channels.cache.find(
      c => c.name === nome
    );

    if (aberto) {

      return responder(
        i,
        `Você já possui um ticket aberto: ${aberto}`
      );

    }

    const cargo = i.guild.roles.cache.get(
      cargoId
    );

    if (!cargo) {

      return responder(
        i,
        '❌ O cargo da equipe não existe mais.'
      );

    }

    const permissoes = [

      P.ViewChannel,
      P.SendMessages,
      P.ReadMessageHistory,
      P.AttachFiles

    ];

    const canal = await i.guild.channels.create({

      name: nome,

      type: ChannelType.GuildText,

      parent: i.channel.parentId || undefined,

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
          allow: permissoes.concat([
            P.ManageChannels
          ])
        }

      ]

    });

    await canal.send({

      content:
        `${i.user} <@&${cargo.id}>`,

      embeds: [

        painel(
          tipo === 'compra'
            ? '🛒 TICKET DE COMPRA'
            : '🎧 TICKET DE SUPORTE',

          tipo === 'compra'
            ? 'Descreva o produto ou serviço desejado. Nunca envie senhas.'
            : 'Explique seu problema para a equipe. Nunca envie senhas.'
        )

      ],

      components: [

        botao(
          `fechar:${cargo.id}:${i.user.id}`,
          'Fechar ticket',
          ButtonStyle.Danger
        )

      ],

      allowedMentions: {

        users: [i.user.id],

        roles: [cargo.id]

      }

    });

    return responder(
      i,
      `✅ Ticket criado: ${canal}`
    );

  }

  // ====================================================
  // FECHAR TICKET ANTIGO
  // ====================================================

  if (acao === 'fechar') {

    const pode =

      i.user.id === donoId ||

      i.member.roles.cache.has(cargoId) ||

      i.memberPermissions.has(P.Administrator);

    if (!pode) {

      return responder(
        i,
        '❌ Você não pode fechar este ticket.'
      );

    }

    await responder(
      i,
      '🔒 Fechando ticket...'
    );

    await log(
      i.guild,
      `${i.user} fechou o ticket ${i.channel.name}.`
    );

    await i.channel.delete(
      'Ticket fechado pelo SHADOW X'
    );

  }

}

// ======================================================
// ROTEADOR DE INTERAÇÕES
// ======================================================

bot.on(Events.InteractionCreate, async i => {

  if (!i.inGuild()) return;

  const suportada =

    i.isChatInputCommand() ||

    i.isButton() ||

    i.isModalSubmit() ||

    i.isStringSelectMenu();

  if (!suportada) return;

  try {

    // NOVO SISTEMA DE TICKETS

    if (tickets.eh(i)) {

      await tickets.tratar(i);

      return;

    }

    // SHADOW DESIGNER

    const designerInteracao =

      (
        i.isChatInputCommand() &&
        designer.nomes.has(i.commandName)
      ) ||

      (
        i.isButton() &&
        i.customId.startsWith('sd:')
      ) ||

      (
        i.isStringSelectMenu() &&
        i.customId.startsWith('sd:')
      ) ||

      (
        i.isModalSubmit() &&
        i.customId.startsWith('sd:')
      );

    if (designerInteracao) {

      await designer.tratar(i);

      return;

    }

    // EXTRAS

    if (
      i.isChatInputCommand() &&
      extras.nomes.has(i.commandName)
    ) {

      if (config.dormindo) {

        return responder(
          i,
          '😴 O SHADOW X está dormindo.'
        );

      }

      await extras.tratar(i);

      return;

    }

    // COMANDOS PRINCIPAIS

    await tratar(i);

  } catch (e) {

    console.error(
      'Erro na interação:',
      e
    );

    const aviso =
      '❌ Não consegui executar. Verifique as permissões, os cargos e tente novamente.';

    await responder(
      i,
      aviso
    ).catch(() => {});

  }

});

// ======================================================
// PAINEL WEB — SEGURANÇA
// ======================================================

function limpar(valor) {

  return String(valor ?? '').replace(
    /[&<>"']/g,
    c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[c]
  );

}

// ======================================================
// CANAIS HTML
// ======================================================

function canaisHTML() {

  return bot.channels.cache

    .filter(c =>
      c.type === ChannelType.GuildText &&
      c.name !== 'shadow-config' &&
      c.name !== 'shadow-automacoes'
    )

    .map(c =>

      `<option value="${c.id}" ${
        c.id === config.canal
          ? 'selected'
          : ''
      }># ${limpar(c.name)}</option>`

    )

    .join('');

}

// ======================================================
// PÁGINA PRINCIPAL
// ======================================================

function pagina(aviso = '') {

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">

<title>SHADOW X | Painel</title>

<style>

*{
box-sizing:border-box
}

body{
margin:0;
padding:24px;
background:#090909;
color:#f5f5f5;
font:15px Arial,sans-serif
}

main{
max-width:680px;
margin:30px auto
}

header{
padding:25px;
border:1px solid #333;
border-radius:18px;
background:#111
}

.logo{
font-size:12px;
letter-spacing:5px;
color:#aaa
}

h1{
font-size:30px;
margin:12px 0
}

p{
color:#aaa;
line-height:1.6
}

section{
margin-top:18px;
padding:22px;
background:#111;
border:1px solid #303030;
border-radius:16px
}

label{
display:block;
margin:15px 0 7px;
color:#ddd
}

input,select,textarea{
display:block;
width:100%;
padding:13px;
background:#080808;
color:white;
border:1px solid #393939;
border-radius:9px;
font:inherit
}

textarea{
resize:vertical
}

button,.link{
display:block;
width:100%;
padding:14px;
margin-top:18px;
border:0;
border-radius:9px;
background:#fff;
color:#000;
text-align:center;
font-weight:bold;
text-decoration:none;
cursor:pointer
}

.link{
background:#222;
color:white;
border:1px solid #444
}

.aviso{
color:#fff;
background:#202020;
padding:12px;
border-radius:8px
}

small{
color:#888
}

</style>
</head>

<body>

<main>

<header>

<div class="logo">
SHADOW X • CONTROL CENTER
</div>

<h1>Painel de controle</h1>

<p>
Gerencie as boas-vindas e publique mensagens personalizadas.
</p>

</header>

<section>

<h2>Boas-vindas</h2>

${aviso ? `<p class="aviso">${limpar(aviso)}</p>` : ''}

<form method="post" action="/salvar">

<label>Canal de boas-vindas</label>

<select name="canal">

<option value="">Desativado</option>

${canaisHTML()}

</select>

<label>Título</label>

<input
name="titulo"
maxlength="256"
required
value="${limpar(config.titulo)}"
>

<label>Mensagem</label>

<textarea
name="texto"
rows="8"
maxlength="1500"
required
>${limpar(config.texto)}</textarea>

<small>
Use {membro} para mencionar o novo integrante.
</small>

<button type="submit">
Salvar configurações
</button>

</form>

</section>

<section>

<h2>SHADOW DESIGNER</h2>

<p>
Crie uma mensagem personalizada e publique diretamente no Discord.
</p>

<a class="link" href="/designer">
Abrir editor de mensagens
</a>

</section>

<section>

<h2>Estado do bot</h2>

<p>
Modo descanso:
<strong>
${config.dormindo ? 'Ativado' : 'Desativado'}
</strong>
</p>

<p>
Anti-raid:
<strong>
${config.antiraid ? 'Ativado' : 'Desativado'}
</strong>
</p>

<p>
Anti-spam:
<strong>
${config.antispam ? 'Ativado' : 'Desativado'}
</strong>
</p>

</section>

</main>

</body>
</html>`;

}

// ======================================================
// SHADOW DESIGNER WEB
// ======================================================

function paginaDesigner(aviso = '') {

  return `<!doctype html>
<html lang="pt-BR">

<head>

<meta charset="utf-8">

<meta name="viewport" content="width=device-width,initial-scale=1">

<title>SHADOW DESIGNER</title>

<style>

*{
box-sizing:border-box
}

body{
background:#090909;
color:#eee;
font:15px Arial;
padding:24px
}

main{
max-width:650px;
margin:25px auto
}

section{
background:#111;
border:1px solid #333;
border-radius:16px;
padding:22px
}

label{
display:block;
margin:14px 0 7px
}

input,select,textarea{
width:100%;
padding:13px;
background:#080808;
color:white;
border:1px solid #444;
border-radius:8px;
font:inherit
}

textarea{
resize:vertical
}

button,a{
display:block;
width:100%;
padding:14px;
margin-top:18px;
border:0;
border-radius:8px;
background:#fff;
color:#000;
text-align:center;
text-decoration:none;
font-weight:bold
}

a{
background:#222;
color:#fff;
border:1px solid #444
}

p{
color:#aaa;
line-height:1.6
}

</style>

</head>

<body>

<main>

<section>

<h1>◼ SHADOW DESIGNER</h1>

<p>
Editor de mensagens do SHADOW X.
</p>

${aviso ? `<p>${limpar(aviso)}</p>` : ''}

<form method="post" action="/designer/publicar">

<label>Canal</label>

<select name="canal" required>

${canaisHTML()}

</select>

<label>Modelo</label>

<select name="modelo">

<option value="anuncio">Anúncio</option>

<option value="vendas">Vendas</option>

<option value="suporte">Suporte</option>

<option value="regras">Regras</option>

<option value="parceria">Parceria</option>

<option value="evento">Evento</option>

<option value="atualizacao">Atualização</option>

<option value="personalizado">Personalizado</option>

</select>

<label>Título</label>

<input
name="titulo"
maxlength="256"
required
>

<label>Mensagem</label>

<textarea
name="texto"
maxlength="4000"
rows="8"
required
></textarea>

<label>Imagem HTTPS (opcional)</label>

<input
name="imagem"
maxlength="500"
placeholder="https://..."
>

<button type="submit">
Publicar mensagem
</button>

</form>

<a href="/">
Voltar ao painel
</a>

</section>

</main>

</body>

</html>`;

}

// ======================================================
// SERVIDOR EXPRESS
// ======================================================

const app = express();

app.disable('x-powered-by');

app.get('/ping', (req, res) => {

  res.status(200).send(
    'SHADOW X online'
  );

});

app.use(express.urlencoded({

  extended: false,

  limit: '30kb'

}));

// ======================================================
// AUTENTICAÇÃO
// ======================================================

app.use((req, res, next) => {

  const esperado =
    'Basic ' +
    Buffer.from(
      `admin:${SENHA}`
    ).toString('base64');

  if (
    req.headers.authorization === esperado
  ) {

    return next();

  }

  res.set(
    'WWW-Authenticate',
    'Basic realm="SHADOW X"'
  );

  return res.status(401).send(
    'Acesso negado.'
  );

});

// ======================================================
// VERIFICAÇÃO DE ORIGEM
// ======================================================

function origemValida(req, res) {

  const origem = req.headers.origin;

  if (!origem) return true;

  try {

    return (
      new URL(origem).host ===
      req.headers.host
    );

  } catch {

    res.status(403).send(
      'Origem inválida.'
    );

    return false;

  }

}

// ======================================================
// ROTA PRINCIPAL
// ======================================================

app.get('/', (req, res) => {

  res.send(
    pagina(
      req.query.ok
        ? 'Configurações salvas.'
        : ''
    )
  );

});

// ======================================================
// SALVAR CONFIGURAÇÕES
// ======================================================

app.post('/salvar', async (req, res) => {

  if (!origemValida(req, res)) return;

  if (!memoria) {

    return res.status(503).send(
      'O bot ainda está iniciando.'
    );

  }

  const canal = String(
    req.body.canal || ''
  );

  const titulo = String(
    req.body.titulo || ''
  ).trim();

  const texto = String(
    req.body.texto || ''
  ).replace(/\r/g, '').trim();

  if (!titulo || !texto) {

    return res.status(400).send(
      'Título e mensagem são obrigatórios.'
    );

  }

  if (canal) {

    const destino = bot.channels.cache.get(
      canal
    );

    if (
      !destino ||
      !destino.isTextBased() ||
      destino.guild.id !== guildPrincipalId
    ) {

      return res.status(400).send(
        'Canal inválido.'
      );

    }

  }

  config.canal = canal;

  config.titulo = titulo.slice(0, 256);

  config.texto = texto.slice(0, 1500);

  try {

    await salvar();

    return res.redirect('/?ok=1');

  } catch (e) {

    console.error(
      'Erro ao salvar painel:',
      e.message
    );

    return res.status(500).send(
      'Não consegui salvar as configurações.'
    );

  }

});

// ======================================================
// EDITOR WEB
// ======================================================

app.get('/designer', (req, res) => {

  res.send(
    paginaDesigner()
  );

});

// ======================================================
// PUBLICAR PELO DESIGNER
// ======================================================

app.post('/designer/publicar', async (req, res) => {

  if (!origemValida(req, res)) return;

  const canal = bot.channels.cache.get(
    String(req.body.canal || '')
  );

  if (
    !canal ||
    !canal.isTextBased() ||
    canal.guild.id !== guildPrincipalId
  ) {

    return res.status(400).send(
      'Canal inválido.'
    );

  }

  const titulo = String(
    req.body.titulo || ''
  ).trim().slice(0, 256);

  const texto = String(
    req.body.texto || ''
  ).trim().slice(0, 4000);

  const imagem = String(
    req.body.imagem || ''
  ).trim();

  if (!titulo || !texto) {

    return res.status(400).send(
      'Preencha o título e a mensagem.'
    );

  }

  const embed = painel(
    titulo,
    texto
  );

  if (imagem) {

    try {

      const url = new URL(imagem);

      if (url.protocol !== 'https:') {

        return res.status(400).send(
          'A imagem precisa usar HTTPS.'
        );

      }

      embed.setImage(
        url.toString()
      );

    } catch {

      return res.status(400).send(
        'URL da imagem inválida.'
      );

    }

  }

  try {

    await canal.send({

      embeds: [embed],

      allowedMentions: {
        parse: []
      }

    });

    return res.send(
      paginaDesigner(
        'Mensagem publicada com sucesso.'
      )
    );

  } catch (e) {

    console.error(
      'Erro no Designer web:',
      e.message
    );

    return res.status(500).send(
      'Não consegui publicar a mensagem.'
    );

  }

});

// ======================================================
// INICIAR SERVIDOR
// ======================================================

const PORT = process.env.PORT || 3000;

app.listen(
  PORT,
  '0.0.0.0',
  () => {

    console.log(
      `Painel web SHADOW X iniciado na porta ${PORT}.`
    );

  }
);

// ======================================================
// ERROS
// ======================================================

process.on('unhandledRejection', erro => {

  console.error(
    'Promise não tratada:',
    erro
  );

});

process.on('uncaughtException', erro => {

  console.error(
    'Erro inesperado:',
    erro
  );

});

// ======================================================
// LOGIN
// ======================================================

bot.login(TOKEN).catch(e => {

  console.error(
    'Falha no login do Discord:',
    e.message
  );

});
