
// SHADOW X — BOT COMPLETO + PAINEL WEB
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

const { TOKEN, SENHA } = process.env;

if (!TOKEN || !SENHA) {
  console.error('Faltou TOKEN ou SENHA nas variáveis do Render.');
  process.exit(1);
}

const COR = 0x7c5cff;

let config = {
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

const bot = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

// ======================================================
// ARMAZENAMENTO DAS CONFIGURAÇÕES
// ======================================================

let memoria = null;

async function carregar() {
  const guild = bot.guilds.cache.first();

  if (!guild) {
    throw new Error('O bot não está em nenhum servidor.');
  }

  let canal = guild.channels.cache.find(
    c => c.name === 'shadow-config'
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
            P.ReadMessageHistory
          ]
        }
      ]
    });
  }

  const antigas = await canal.messages.fetch({ limit: 10 });

  memoria = antigas.find(
    m => m.author.id === bot.user.id
  );

  if (memoria) {
    try {
      Object.assign(config, JSON.parse(memoria.content));
    } catch (e) {
      console.error('Configuração antiga inválida:', e.message);
    }
  } else {
    memoria = await canal.send(JSON.stringify(config));
  }

  console.log('Configurações carregadas.');
}

async function salvar() {
  if (!memoria) {
    throw new Error('Memória de configurações não carregada.');
  }

  await memoria.edit(JSON.stringify(config));
}

// ======================================================
// FUNÇÕES VISUAIS
// ======================================================

const status = () => {
  if (!bot.user) return;

  bot.user.setPresence({
    status: config.dormindo ? 'invisible' : 'online'
  });
};

const botao = (id, rotulo, estilo) =>
  new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(id)
      .setLabel(rotulo)
      .setStyle(estilo)
  );

const painel = (titulo, texto) =>
  new EmbedBuilder()
    .setColor(COR)
    .setTitle(titulo)
    .setDescription(texto);

const admin = (nome, desc) =>
  new SlashCommandBuilder()
    .setName(nome)
    .setDescription(desc)
    .setDefaultMemberPermissions(P.Administrator);

// ======================================================
// COMANDOS PRINCIPAIS
// ======================================================

const comandos = [
  admin('dormir', 'Coloca o bot para dormir'),

  admin('acordar', 'Acorda o bot'),

  admin('autocargo', 'Cargo que todo novato recebe')
    .addRoleOption(o =>
      o.setName('cargo')
        .setDescription('Cargo')
        .setRequired(true)
    ),

  admin('verificacao', 'Envia o botão de verificação neste canal')
    .addRoleOption(o =>
      o.setName('cargo')
        .setDescription('Cargo de verificado')
        .setRequired(true)
    ),

  admin('loja', 'Cria o painel de compras neste canal')
    .addRoleOption(o =>
      o.setName('equipe')
        .setDescription('Cargo que atende')
        .setRequired(true)
    ),

  admin('suporte', 'Cria o painel de suporte neste canal')
    .addRoleOption(o =>
      o.setName('equipe')
        .setDescription('Cargo que atende')
        .setRequired(true)
    ),

  admin('enviar', 'O bot envia uma mensagem bonita')
    .addChannelOption(o =>
      o.setName('canal')
        .setDescription('Vazio = este canal')
        .addChannelTypes(
          ChannelType.GuildText,
          ChannelType.GuildAnnouncement
        )
    ),

  admin('lock', 'Tranca este canal'),

  admin('unlock', 'Destranca este canal'),

  admin('lento', 'Modo lento neste canal')
    .addIntegerOption(o =>
      o.setName('segundos')
        .setDescription('0 desliga')
        .setMinValue(0)
        .setMaxValue(21600)
        .setRequired(true)
    ),

  ...['antiraid', 'antispam'].map(n =>
    admin(n, `Liga ou desliga o ${n}`)
      .addBooleanOption(o =>
        o.setName('ligado')
          .setDescription('Ligado?')
          .setRequired(true)
      )
  ),

  admin('desbanir', 'Remove um banimento')
    .addStringOption(o =>
      o.setName('id')
        .setDescription('ID da pessoa')
        .setRequired(true)
    ),

  admin('ajuda', 'Lista os comandos'),

  admin('status', 'Mostra o que está ligado'),

  admin('limpar', 'Apaga mensagens recentes')
    .addIntegerOption(o =>
      o.setName('quantidade')
        .setDescription('1 a 100')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true)
    ),

  ...['expulsar', 'banir', 'castigo'].map(n =>
    admin(n, `${n} um membro`)
      .addUserOption(o =>
        o.setName('membro')
          .setDescription('Quem')
          .setRequired(true)
      )
  )
].map(c => c.toJSON());

// ======================================================
// INICIALIZAÇÃO
// ======================================================

bot.once(Events.ClientReady, async () => {
  try {
    console.log(`Conectado como ${bot.user.tag}`);

    await carregar();

    for (const guild of bot.guilds.cache.values()) {
      await guild.commands.set([
        ...comandos,
        ...extras.comandos
      ]);

      console.log(`Comandos registrados: ${guild.name}`);
    }

    status();

    await extras.iniciar(bot);

    console.log('================================');
    console.log('SHADOW X ONLINE');
    console.log('Painel e automações iniciados.');
    console.log('================================');

  } catch (e) {
    console.error('Erro ao iniciar:', e);
  }
});

// ======================================================
// SISTEMA DE LOGS
// ======================================================

const log = (guild, texto) =>
  guild.channels.cache
    .find(c => c.name.includes('logs') && c.isTextBased())
    ?.send({
      embeds: [
        painel('📋 Registro SHADOW X', texto)
      ]
    })
    .catch(() => {});

// ======================================================
// ANTI-SPAM
// ======================================================

let entradas = [];
let raidAte = 0;

const mensagens = new Map();

bot.on(Events.MessageCreate, async m => {
  if (
    config.dormindo ||
    !config.antispam ||
    !m.member ||
    m.author.bot
  ) return;

  if (m.member.permissions.has(P.ManageMessages)) return;

  const agora = Date.now();

  const recentes = (
    mensagens.get(m.author.id) || []
  ).filter(t => agora - t < 5000);

  recentes.push(agora);

  mensagens.set(m.author.id, recentes);

  if (recentes.length !== 6) return;

  try {
    await m.member.timeout(
      5 * 60 * 1000,
      'Spam detectado pelo SHADOW X'
    );

    log(
      m.guild,
      `${m.author} recebeu 5 minutos de castigo por spam.`
    );

  } catch (e) {
    console.error('Anti-spam:', e.message);
  }
});

// ======================================================
// RESPOSTAS AUTOMÁTICAS
// ======================================================

bot.on(Events.MessageCreate, async m => {
  if (config.dormindo) return;
  if (!m.guild || m.author.bot) return;

  try {
    await extras.mensagem(m);
  } catch (e) {
    console.error('Resposta automática:', e.message);
  }
});

// ======================================================
// ANTI-RAID E BOAS-VINDAS
// ======================================================

bot.on(Events.GuildMemberAdd, async membro => {
  if (config.dormindo) return;

  if (config.antiraid) {
    const agora = Date.now();

    entradas = [
      ...entradas.filter(t => agora - t < 20000),
      agora
    ];

    if (entradas.length >= 5) {
      raidAte = agora + 5 * 60 * 1000;
    }

    if (agora < raidAte) {
      await membro.timeout(
        10 * 60 * 1000,
        'Anti-raid SHADOW X'
      ).catch(e =>
        console.error('Anti-raid:', e.message)
      );

      log(
        membro.guild,
        `🚨 Possível raid: ${membro} entrou e recebeu castigo por 10 minutos.`
      );

      return;
    }
  }

  if (config.autocargo) {
    await membro.roles.add(config.autocargo)
      .catch(e => console.error('Autocargo:', e.message));
  }

  const canal = membro.guild.channels.cache.get(config.canal);

  if (!canal) return;

  const embed = painel(
    config.titulo,
    config.texto.replaceAll('{membro}', `${membro}`)
  ).setThumbnail(
    membro.user.displayAvatarURL()
  );

  await canal.send({ embeds: [embed] })
    .catch(e => console.error('Boas-vindas:', e.message));
});

// ======================================================
// SISTEMA DE FORMULÁRIOS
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
    '2️⃣ Diga o que você quer\n' +
    '3️⃣ Aguarde a equipe\n\n' +
    '> Atendimento privado e organizado. 🖤'
  ],

  suporte: [
    '🎧 Suporte SHADOW X',
    '🆘 **Precisa de ajuda?**\n\n' +
    'Abra um ticket e explique o seu problema.\n\n' +
    '> A equipe responde assim que puder. 🖤'
  ],

  enviar: [
    '📢 SHADOW X',
    ''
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
    max
  ) => {
    const c = new TextInputBuilder()
      .setCustomId(id)
      .setLabel(rotulo)
      .setStyle(estilo)
      .setRequired(obrigatorio)
      .setMaxLength(max);

    if (valor) c.setValue(valor);

    return new ActionRowBuilder().addComponents(c);
  };

  return new ModalBuilder()
    .setCustomId(`m:${tipo}:${alvo}`)
    .setTitle('Montar mensagem')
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
        'Link de imagem (opcional)',
        TextInputStyle.Short,
        '',
        false,
        500
      )
    );
}

// ======================================================
// TRATAMENTO DE INTERAÇÕES
// ======================================================

async function tratar(i) {
  const comando = i.isChatInputCommand()
    ? i.commandName
    : null;

  const semPermissao =
    (comando || i.isModalSubmit()) &&
    !i.memberPermissions?.has(P.Administrator);

  // Abrir formulários
  if (
    FORMULARIOS.includes(comando) &&
    !semPermissao &&
    !config.dormindo
  ) {
    const alvo = comando === 'enviar'
      ? (i.options.getChannel('canal') || i.channel).id
      : i.options.getRole('equipe').id;

    return i.showModal(
      formulario(comando, alvo)
    );
  }

  await i.deferReply({
    flags: MessageFlags.Ephemeral
  });

  const responder = content =>
    i.editReply({ content });

  if (semPermissao) {
    return responder('❌ Só administradores.');
  }

  if (
    config.dormindo &&
    comando !== 'acordar'
  ) {
    return responder('😴 Estou dormindo.');
  }

  // Dormir e acordar
  if (
    comando === 'dormir' ||
    comando === 'acordar'
  ) {
    config.dormindo = comando === 'dormir';

    await salvar();
    status();

    return responder(
      config.dormindo
        ? '😴 Indo dormir.'
        : '☀️ Acordei!'
    );
  }

  // Cargo automático
  if (comando === 'autocargo') {
    config.autocargo = i.options.getRole('cargo').id;

    await salvar();

    return responder('✅ Cargo automático salvo.');
  }

  // Verificação
  if (comando === 'verificacao') {
    const cargo = i.options.getRole('cargo');

    await i.channel.send({
      embeds: [
        painel(
          '✅ Verificação',
          'Toque no botão para liberar o servidor.'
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

    return responder('Botão enviado.');
  }

  // Modal enviado
  if (i.isModalSubmit()) {
    const [, tipo, alvo] = i.customId.split(':');

    const embed = painel(
      i.fields.getTextInputValue('titulo'),
      i.fields.getTextInputValue('texto')
    )
      .setFooter({
        text: i.guild.name,
        iconURL: i.guild.iconURL() || undefined
      })
      .setTimestamp();

    const imagem = i.fields
      .getTextInputValue('imagem')
      .trim();

    if (imagem.startsWith('https://')) {
      embed.setImage(imagem);
    }

    if (tipo === 'enviar') {
      const destino = i.guild.channels.cache.get(alvo);

      if (!destino || !destino.isTextBased()) {
        return responder('Canal não encontrado.');
      }

      await destino.send({ embeds: [embed] });

    } else {
      const loja = tipo === 'loja';

      await i.channel.send({
        embeds: [embed],

        components: [
          botao(
            `${loja ? 'ticket' : 'suporte'}:${alvo}`,
            loja ? '🛒 Comprar' : '🎧 Abrir suporte',
            ButtonStyle.Primary
          )
        ]
      });
    }

    return responder('✅ Enviado!');
  }

  // Lock e unlock
  if (
    comando === 'lock' ||
    comando === 'unlock'
  ) {
    const trancar = comando === 'lock';

    await i.channel.permissionOverwrites.edit(
      i.guild.id,
      {
        SendMessages: trancar ? false : null
      }
    );

    await i.channel.send({
      embeds: [
        painel(
          trancar ? '🔒 Canal trancado' : '🔓 Canal liberado',
          trancar
            ? 'Aguarde a equipe liberar.'
            : 'Podem conversar.'
        )
      ]
    });

    return responder('Feito.');
  }

  // Modo lento
  if (comando === 'lento') {
    await i.channel.setRateLimitPerUser(
      i.options.getInteger('segundos')
    );

    return responder('🐢 Modo lento atualizado.');
  }

  // Anti-raid e anti-spam
  if (
    comando === 'antiraid' ||
    comando === 'antispam'
  ) {
    config[comando] = i.options.getBoolean('ligado');

    if (comando === 'antiraid') {
      raidAte = 0;
    }

    await salvar();

    return responder(
      `${comando}: ${config[comando] ? '✅ ligado' : '❌ desligado'}`
    );
  }

  // Desbanir
  if (comando === 'desbanir') {
    await i.guild.members.unban(
      i.options.getString('id')
    );

    return responder('Banimento removido.');
  }

  // Ajuda
  if (comando === 'ajuda') {
    return responder(
      [...comandos, ...extras.comandos]
        .map(c => `\`/${c.name}\` — ${c.description}`)
        .join('\n')
    );
  }

  // Status
  if (comando === 'status') {
    const sim = v => v ? '✅' : '❌';

    return responder(
      `Anti-raid: ${sim(config.antiraid)}\n` +
      `Anti-spam: ${sim(config.antispam)}\n` +
      `Cargo automático: ${config.autocargo ? `<@&${config.autocargo}>` : '❌'}`
    );
  }

  // Limpar mensagens
  if (comando === 'limpar') {
    const apagadas = await i.channel.bulkDelete(
      i.options.getInteger('quantidade'),
      true
    );

    return responder(`🧹 ${apagadas.size} mensagens apagadas.`);
  }

  // Moderação
  if (
    ['expulsar', 'banir', 'castigo'].includes(comando)
  ) {
    const alvo = i.options.getMember('membro');

    if (!alvo) {
      return responder('Essa pessoa não está no servidor.');
    }

    if (alvo.id === i.user.id) {
      return responder('Você não pode aplicar essa ação em si mesmo.');
    }

    if (alvo.id === bot.user.id) {
      return responder('Não posso aplicar essa ação em mim mesmo.');
    }

    if (comando === 'expulsar') {
      await alvo.kick();

    } else if (comando === 'banir') {
      await alvo.ban();

    } else {
      await alvo.timeout(
        10 * 60 * 1000,
        'Castigo aplicado pela equipe'
      );
    }

    await log(
      i.guild,
      `${i.user} executou ${comando} em ${alvo.user.tag}.`
    );

    return responder(
      comando === 'castigo'
        ? 'Castigo de 10 minutos aplicado.'
        : 'Feito.'
    );
  }

  // Botões
  if (!i.isButton()) return;

  const [acao, cargoId, donoId] =
    i.customId.split(':');

  // Verificação
  if (acao === 'verificar') {
    await i.member.roles.add(cargoId);

    return responder('✅ Verificado!');
  }

  // Criar ticket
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
      return responder(`Você já tem um ticket: ${aberto}`);
    }

    const ver = [
      P.ViewChannel,
      P.SendMessages,
      P.ReadMessageHistory,
      P.AttachFiles
    ];

    const canal = await i.guild.channels.create({
      name: nome,
      type: ChannelType.GuildText,
      parent: i.channel.parentId,

      permissionOverwrites: [
        {
          id: i.guild.id,
          deny: [P.ViewChannel]
        },
        {
          id: i.user.id,
          allow: ver
        },
        {
          id: cargoId,
          allow: ver
        },
        {
          id: bot.user.id,
          allow: ver
        }
      ]
    });

    await canal.send({
      content: `${i.user} <@&${cargoId}>`,

      embeds: [
        painel(
          tipo === 'compra'
            ? '🛒 Ticket de compra'
            : '🎧 Ticket de suporte',

          tipo === 'compra'
            ? 'Diga o que você quer comprar. Nunca envie senhas aqui.'
            : 'Explique o seu problema. Nunca envie senhas aqui.'
        )
      ],

      components: [
        botao(
          `fechar:${cargoId}:${i.user.id}`,
          'Fechar ticket',
          ButtonStyle.Danger
        )
      ]
    });

    return responder(`Ticket criado: ${canal}`);
  }

  // Fechar ticket
  if (acao === 'fechar') {
    const pode =
      i.user.id === donoId ||
      i.member.roles.cache.has(cargoId) ||
      i.memberPermissions.has(P.Administrator);

    if (!pode) {
      return responder('Você não pode fechar este ticket.');
    }

    await responder('Fechando...');

    await log(
      i.guild,
      `${i.user} fechou o ticket ${i.channel.name}.`
    );

    await i.channel.delete();
  }
}

// ======================================================
// ROTEADOR DE INTERAÇÕES
// ======================================================

bot.on(Events.InteractionCreate, async i => {
  if (
    !i.inGuild() ||
    !(
      i.isChatInputCommand() ||
      i.isButton() ||
      i.isModalSubmit()
    )
  ) return;

  try {
    const extra =
      i.isChatInputCommand() &&
      extras.nomes.has(i.commandName);

    if (extra) {
      await extras.tratar(i);
    } else {
      await tratar(i);
    }

  } catch (e) {
    console.error('Erro na interação:', e);

    const aviso =
      '❌ Não consegui executar. Confira as permissões, a hierarquia dos cargos e as configurações do bot.';

    if (i.deferred || i.replied) {
      await i.editReply({
        content: aviso
      }).catch(() => {});
    } else {
      await i.reply({
        content: aviso,
        flags: MessageFlags.Ephemeral
      }).catch(() => {});
    }
  }
});

// ======================================================
// PAINEL WEB
// ======================================================

const limpar = s =>
  String(s).replace(/[&<>"]/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;'
  }[c]));

function pagina(aviso) {
  const canais = bot.channels.cache
    .filter(c =>
      c.type === ChannelType.GuildText &&
      c.name !== 'shadow-config' &&
      c.name !== 'shadow-automacoes'
    )
    .map(c =>
      `<option value="${c.id}" ${c.id === config.canal ? 'selected' : ''}># ${limpar(c.name)}</option>`
    )
    .join('');

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Painel SHADOW X</title>
<style>
*{box-sizing:border-box}
body{
  background:#17141f;
  color:#eee;
  font:16px system-ui;
  max-width:480px;
  margin:auto;
  padding:24px
}
h1{color:#a994ff}
select,input,textarea,button{
  width:100%;
  font:inherit;
  padding:12px;
  margin:6px 0 16px;
  border-radius:8px;
  border:1px solid #453d5c;
  background:#221e2e;
  color:inherit
}
button{
  background:#7c5cff;
  border:0;
  font-weight:bold;
  cursor:pointer
}
button:hover{background:#6848e8}
</style>
</head>
<body>
<h1>🌑 SHADOW X</h1>
<h2>Configurações de boas-vindas</h2>
<p>${aviso}</p>

<form method="post" action="/salvar">

<label>Canal de boas-vindas</label>
<select name="canal">${canais}</select>

<label>Título</label>
<input
  name="titulo"
  maxlength="256"
  required
  value="${limpar(config.titulo)}"
>

<label>Mensagem ({membro} marca a pessoa)</label>
<textarea
  name="texto"
  rows="10"
  maxlength="1500"
  required
>${limpar(config.texto)}</textarea>

<button type="submit">Salvar configurações</button>
</form>

<p>SHADOW X — Sistema de gerenciamento.</p>
</body>
</html>`;
}

// ======================================================
// SERVIDOR EXPRESS
// ======================================================

const app = express();

app.get('/ping', (req, res) => {
  res.send('ok');
});

app.use(express.urlencoded({
  extended: false,
  limit: '20kb'
}));

app.use((req, res, next) => {
  const esperado =
    'Basic ' +
    Buffer.from('admin:' + SENHA).toString('base64');

  if (req.headers.authorization === esperado) {
    return next();
  }

  res.set(
    'WWW-Authenticate',
    'Basic realm="painel"'
  );

  return res.status(401).send('Acesso negado');
});

app.get('/', (req, res) => {
  res.send(
    pagina(req.query.ok ? 'Configurações salvas.' : '')
  );
});

app.post('/salvar', async (req, res) => {
  const origem = req.headers.origin;

  if (
    origem &&
    new URL(origem).host !== req.headers.host
  ) {
    return res.status(403).send('Origem inválida');
  }

  if (!memoria) {
    return res.status(503).send('O bot ainda está iniciando.');
  }

  const {
    canal = '',
    titulo = '',
    texto = ''
  } = req.body;

  const destino = bot.channels.cache.get(canal);

  if (
    canal &&
    (!destino || destino.type !== ChannelType.GuildText)
  ) {
    return res.status(400).send('Canal inválido.');
  }

  Object.assign(config, {
    canal,
    titulo: titulo.slice(0, 256),
    texto: texto.replaceAll('\r', '').slice(0, 1500)
  });

  try {
    await salvar();

    return res.redirect('/?ok=1');

  } catch (e) {
    console.error('Erro ao salvar painel:', e.message);

    return res.status(500).send('Não consegui salvar as configurações.');
  }
});

app.listen(
  process.env.PORT || 3000,
  '0.0.0.0',
  () => console.log('Painel SHADOW X ligado.')
);

// ======================================================
// LOGIN
// ======================================================

bot.login(TOKEN).catch(e => {
  console.error('Erro no login:', e.message);
});
