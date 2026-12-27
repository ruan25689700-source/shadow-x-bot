// SHADOW X: bot completo + painel
const express = require('express');
const {
  Client, GatewayIntentBits, Events, EmbedBuilder, ChannelType, ActionRowBuilder,
  ButtonBuilder, ButtonStyle, SlashCommandBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, PermissionFlagsBits: P, MessageFlags,
} = require('discord.js');

const extras = require('./extras');

const { TOKEN, SENHA } = process.env;
if (!TOKEN || !SENHA) { console.error('Faltou TOKEN ou SENHA'); process.exit(1); }

const COR = 0x7c5cff;
let config = {
  canal: '', autocargo: '', dormindo: false, antiraid: true, antispam: true,
  titulo: '🖤 Bem-vindo(a) à SHADOW X 🖤',
  texto: '✨ Olá, {membro}! Que bom ter você aqui.\n\n📜 **Leia as regras**\n💬 **Se apresente**\n🤝 **Respeite todos**\n🔥 **Aproveite!**\n\n> *Nas sombras, a gente cresce junto.* 🌑',
};

const bot = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages] });

// As configurações ficam salvas num canal privado, assim não somem quando o Render reinicia
let memoria;
async function carregar() {
  const guild = bot.guilds.cache.first();
  let canal = guild.channels.cache.find((c) => c.name === 'shadow-config');
  if (!canal) {
    canal = await guild.channels.create({
      name: 'shadow-config',
      permissionOverwrites: [
        { id: guild.id, deny: [P.ViewChannel] },
        { id: bot.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
      ],
    });
  }
  const antigas = await canal.messages.fetch({ limit: 10 });
  memoria = antigas.find((m) => m.author.id === bot.user.id);
  if (memoria) Object.assign(config, JSON.parse(memoria.content));
  else memoria = await canal.send(JSON.stringify(config));
}
const salvar = () => memoria.edit(JSON.stringify(config));

const status = () => bot.user.setPresence({ status: config.dormindo ? 'invisible' : 'online' });
const botao = (id, rotulo, estilo) =>
  new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(id).setLabel(rotulo).setStyle(estilo));
const painel = (titulo, texto) => new EmbedBuilder().setColor(COR).setTitle(titulo).setDescription(texto);

const admin = (nome, desc) => new SlashCommandBuilder()
  .setName(nome).setDescription(desc).setDefaultMemberPermissions(P.Administrator);
const comandos = [
  admin('dormir', 'Coloca o bot para dormir'),
  admin('acordar', 'Acorda o bot'),
  admin('autocargo', 'Cargo que todo novato recebe')
    .addRoleOption((o) => o.setName('cargo').setDescription('Cargo').setRequired(true)),
  admin('verificacao', 'Envia o botão de verificação neste canal')
    .addRoleOption((o) => o.setName('cargo').setDescription('Cargo de verificado').setRequired(true)),
  admin('loja', 'Cria o painel de compras neste canal')
    .addRoleOption((o) => o.setName('equipe').setDescription('Cargo que atende').setRequired(true)),
  admin('suporte', 'Cria o painel de suporte neste canal')
    .addRoleOption((o) => o.setName('equipe').setDescription('Cargo que atende').setRequired(true)),
  admin('enviar', 'O bot envia uma mensagem bonita')
    .addChannelOption((o) => o.setName('canal').setDescription('Vazio = este canal').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),
  admin('lock', 'Tranca este canal'),
  admin('unlock', 'Destranca este canal'),
  admin('lento', 'Modo lento neste canal')
    .addIntegerOption((o) => o.setName('segundos').setDescription('0 desliga').setMinValue(0).setMaxValue(21600).setRequired(true)),
  ...['antiraid', 'antispam'].map((n) => admin(n, `Liga ou desliga o ${n}`)
    .addBooleanOption((o) => o.setName('ligado').setDescription('Ligado?').setRequired(true))),
  admin('desbanir', 'Remove um banimento')
    .addStringOption((o) => o.setName('id').setDescription('ID da pessoa').setRequired(true)),
  admin('ajuda', 'Lista os comandos'),
  admin('status', 'Mostra o que está ligado'),
  admin('limpar', 'Apaga mensagens recentes')
    .addIntegerOption((o) => o.setName('quantidade').setDescription('1 a 100').setMinValue(1).setMaxValue(100).setRequired(true)),
  ...['expulsar', 'banir', 'castigo'].map((n) => admin(n, `${n} um membro`)
    .addUserOption((o) => o.setName('membro').setDescription('Quem').setRequired(true))),
].map((c) => c.toJSON());

bot.once(Events.ClientReady, async () => {
  try {
    await carregar();
    for (const guild of bot.guilds.cache.values()) await guild.commands.set([...comandos, ...extras.comandos]);
    status();
    extras.iniciar(bot);
    console.log('Bot pronto');
  } catch (e) { console.error('Erro ao iniciar:', e.message); }
});

const log = (guild, texto) => guild.channels.cache.find((c) => c.name.includes('logs') && c.isTextBased())
  ?.send({ embeds: [painel('📋 Registro', texto)] }).catch(() => {});

let entradas = [];
let raidAte = 0;
const mensagens = new Map();

bot.on(Events.MessageCreate, async (m) => {
  if (config.dormindo || !config.antispam || !m.member || m.author.bot) return;
  if (m.member.permissions.has(P.ManageMessages)) return;
  const agora = Date.now();
  const recentes = (mensagens.get(m.author.id) || []).filter((t) => agora - t < 5000);
  recentes.push(agora);
  mensagens.set(m.author.id, recentes);
  if (recentes.length !== 6) return;
  try {
    await m.member.timeout(5 * 60 * 1000, 'Spam');
    log(m.guild, `${m.author} levou 5 minutos de castigo por spam.`);
  } catch (e) { console.error('Antispam:', e.message); }
});

bot.on(Events.GuildMemberAdd, async (membro) => {
  if (config.dormindo) return;
  if (config.antiraid) {
    const agora = Date.now();
    entradas = [...entradas.filter((t) => agora - t < 20000), agora];
    if (entradas.length >= 5) raidAte = agora + 5 * 60 * 1000;
    if (agora < raidAte) {
      await membro.timeout(10 * 60 * 1000, 'Anti-raid').catch((e) => console.error('Antiraid:', e.message));
      log(membro.guild, `🚨 Possível raid: ${membro} entrou e ficou em castigo por 10 minutos.`);
      return;
    }
  }
  if (config.autocargo) await membro.roles.add(config.autocargo).catch((e) => console.error('Autocargo:', e.message));
  const canal = membro.guild.channels.cache.get(config.canal);
  if (!canal) return;
  const embed = painel(config.titulo, config.texto.replaceAll('{membro}', `${membro}`))
    .setThumbnail(membro.user.displayAvatarURL());
  await canal.send({ embeds: [embed] }).catch((e) => console.error('Boas-vindas:', e.message));
});

const FORMULARIOS = ['loja', 'suporte', 'enviar'];
const PADRAO = {
  loja: ['🛒 Loja SHADOW X', '💎 **Quer comprar algo?**\n\n1️⃣ Toque no botão abaixo\n2️⃣ Diga o que você quer\n3️⃣ Aguarde a equipe\n\n> Atendimento privado e organizado. 🖤'],
  suporte: ['🎧 Suporte SHADOW X', '🆘 **Precisa de ajuda?**\n\nAbra um ticket e explique o seu problema.\n\n> A equipe responde assim que puder. 🖤'],
  enviar: ['📢 SHADOW X', ''],
};

function formulario(tipo, alvo) {
  const [titulo, texto] = PADRAO[tipo];
  const campo = (id, rotulo, estilo, valor, obrigatorio, max) => {
    const c = new TextInputBuilder().setCustomId(id).setLabel(rotulo).setStyle(estilo).setRequired(obrigatorio).setMaxLength(max);
    if (valor) c.setValue(valor);
    return new ActionRowBuilder().addComponents(c);
  };
  return new ModalBuilder().setCustomId(`m:${tipo}:${alvo}`).setTitle('Montar mensagem').addComponents(
    campo('titulo', 'Título', TextInputStyle.Short, titulo, true, 256),
    campo('texto', 'Mensagem', TextInputStyle.Paragraph, texto, true, 4000),
    campo('imagem', 'Link de imagem (opcional)', TextInputStyle.Short, '', false, 500),
  );
}

async function tratar(i) {
  const responder = (content) => i.editReply({ content });
  const comando = i.isChatInputCommand() ? i.commandName : null;
  const semPermissao = (comando || i.isModalSubmit()) && !i.memberPermissions.has(P.Administrator);
  if (FORMULARIOS.includes(comando) && !semPermissao && !config.dormindo) {
    const alvo = comando === 'enviar'
      ? (i.options.getChannel('canal') || i.channel).id
      : i.options.getRole('equipe').id;
    return i.showModal(formulario(comando, alvo));
  }
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  if (semPermissao) return responder('Só administradores.');
  if (config.dormindo && comando !== 'acordar') return responder('😴 Estou dormindo.');

  if (comando === 'dormir' || comando === 'acordar') {
    config.dormindo = comando === 'dormir';
    await salvar(); status();
    return responder(config.dormindo ? '😴 Indo dormir.' : '☀️ Acordei!');
  }
  if (comando === 'autocargo') {
    config.autocargo = i.options.getRole('cargo').id;
    await salvar();
    return responder('✅ Cargo automático salvo.');
  }
  if (comando === 'verificacao') {
    const cargo = i.options.getRole('cargo');
    await i.channel.send({
      embeds: [painel('✅ Verificação', 'Toque no botão para liberar o servidor.')],
      components: [botao(`verificar:${cargo.id}`, 'Verificar', ButtonStyle.Success)],
    });
    return responder('Botão enviado.');
  }
  if (i.isModalSubmit()) {
    const [, tipo, alvo] = i.customId.split(':');
    const embed = painel(i.fields.getTextInputValue('titulo'), i.fields.getTextInputValue('texto'))
      .setFooter({ text: i.guild.name, iconURL: i.guild.iconURL() || undefined })
      .setTimestamp();
    const imagem = i.fields.getTextInputValue('imagem').trim();
    if (imagem.startsWith('https://')) embed.setImage(imagem);
    if (tipo === 'enviar') {
      await i.guild.channels.cache.get(alvo).send({ embeds: [embed] });
    } else {
      const loja = tipo === 'loja';
      await i.channel.send({
        embeds: [embed],
        components: [botao(`${loja ? 'ticket' : 'suporte'}:${alvo}`, loja ? '🛒 Comprar' : '🎧 Abrir suporte', ButtonStyle.Primary)],
      });
    }
    return responder('✅ Enviado!');
  }
  if (comando === 'lock' || comando === 'unlock') {
    const trancar = comando === 'lock';
    if (trancar) await i.channel.permissionOverwrites.edit(bot.user.id, { SendMessages: true });
    await i.channel.permissionOverwrites.edit(i.guild.id, { SendMessages: trancar ? false : null });
    await i.channel.send({ embeds: [painel(trancar ? '🔒 Canal trancado' : '🔓 Canal liberado', trancar ? 'Aguarde a equipe liberar.' : 'Podem conversar.')] });
    return responder('Feito.');
  }
  if (comando === 'lento') {
    await i.channel.setRateLimitPerUser(i.options.getInteger('segundos'));
    return responder('🐢 Modo lento atualizado.');
  }
  if (comando === 'antiraid' || comando === 'antispam') {
    config[comando] = i.options.getBoolean('ligado');
    if (comando === 'antiraid') raidAte = 0;
    await salvar();
    return responder(`${comando}: ${config[comando] ? '✅ ligado' : '❌ desligado'}`);
  }
  if (comando === 'desbanir') {
    await i.guild.members.unban(i.options.getString('id'));
    return responder('Banimento removido.');
  }
  if (comando === 'ajuda') {
    return responder([...comandos, ...extras.comandos].map((c) => `\`/${c.name}\` ${c.description}`).join('\n'));
  }
  if (comando === 'status') {
    const sim = (v) => (v ? '✅' : '❌');
    return responder(`Anti-raid ${sim(config.antiraid)}\nAnti-spam ${sim(config.antispam)}\nCargo automático ${config.autocargo ? `<@&${config.autocargo}>` : '❌'}`);
  }
  if (comando === 'limpar') {
    const apagadas = await i.channel.bulkDelete(i.options.getInteger('quantidade'), true);
    return responder(`🧹 ${apagadas.size} apagadas.`);
  }
  if (['expulsar', 'banir', 'castigo'].includes(comando)) {
    const alvo = i.options.getMember('membro');
    if (!alvo) return responder('Essa pessoa não está no servidor.');
    if (comando === 'expulsar') await alvo.kick();
    else if (comando === 'banir') await alvo.ban();
    else await alvo.timeout(10 * 60 * 1000);
    return responder(comando === 'castigo' ? 'Castigo de 10 minutos aplicado.' : 'Feito.');
  }

  if (!i.isButton()) return;
  const [acao, cargoId, donoId] = i.customId.split(':');
  if (acao === 'verificar') {
    await i.member.roles.add(cargoId);
    return responder('✅ Verificado!');
  }
  if (acao === 'ticket' || acao === 'suporte') {
    const tipo = acao === 'ticket' ? 'compra' : 'suporte';
    const nome = `${tipo}-${i.user.id}`;
    const aberto = i.guild.channels.cache.find((c) => c.name === nome);
    if (aberto) return responder(`Você já tem um ticket: ${aberto}`);
    const ver = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles];
    const canal = await i.guild.channels.create({
      name: nome,
      parent: i.channel.parentId,
      permissionOverwrites: [
        { id: i.guild.id, deny: [P.ViewChannel] },
        { id: i.user.id, allow: ver },
        { id: cargoId, allow: ver },
        { id: bot.user.id, allow: ver },
      ],
    });
    await canal.send({
      content: `${i.user} <@&${cargoId}>`,
      embeds: [painel(tipo === 'compra' ? '🛒 Ticket de compra' : '🎧 Ticket de suporte', tipo === 'compra' ? 'Diga o que você quer comprar. Nunca envie senhas aqui.' : 'Explique o seu problema. Nunca envie senhas aqui.')],
      components: [botao(`fechar:${cargoId}:${i.user.id}`, 'Fechar ticket', ButtonStyle.Danger)],
    });
    return responder(`Ticket criado: ${canal}`);
  }
  if (acao === 'fechar') {
    const pode = i.user.id === donoId || i.member.roles.cache.has(cargoId) || i.memberPermissions.has(P.Administrator);
    if (!pode) return responder('Você não pode fechar este ticket.');
    await responder('Fechando...');
    await log(i.guild, `${i.user} fechou o ticket ${i.channel.name}.`);
    await i.channel.delete();
  }
}

bot.on(Events.InteractionCreate, (i) => {
  if (!i.inGuild() || !(i.isChatInputCommand() || i.isButton() || i.isModalSubmit())) return;
  const extra = i.isChatInputCommand() && extras.nomes.has(i.commandName) && !config.dormindo;
  (extra ? extras.tratar(i) : tratar(i)).catch((e) => {
    console.error(e.message);
    const aviso = '❌ Não consegui. Confira as permissões e a posição do cargo do bot.';
    (i.deferred ? i.editReply(aviso) : i.reply({ content: aviso, flags: MessageFlags.Ephemeral })).catch(() => {});
  });
});

const limpar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function pagina(aviso) {
  const canais = bot.channels.cache
    .filter((c) => c.type === ChannelType.GuildText && c.name !== 'shadow-config')
    .map((c) => `<option value="${c.id}" ${c.id === config.canal ? 'selected' : ''}># ${limpar(c.name)}</option>`)
    .join('');
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Painel SHADOW X</title>
<style>
body{background:#17141f;color:#eee;font:16px system-ui;max-width:480px;margin:auto;padding:24px}
select,input,textarea,button{box-sizing:border-box;width:100%;font:inherit;padding:12px;margin:6px 0 16px;border-radius:8px;border:1px solid #453d5c;background:#221e2e;color:inherit}
button{background:#7c5cff;border:0}
</style>
<h1>Boas-vindas</h1><p>${aviso}</p>
<form method="post" action="/salvar">
Canal<select name="canal">${canais}</select>
Título<input name="titulo" maxlength="256" required value="${limpar(config.titulo)}">
Mensagem ({membro} marca a pessoa)<textarea name="texto" rows="10" maxlength="1500" required>${limpar(config.texto)}</textarea>
<button>Salvar</button></form>`;
}

const app = express();
app.get('/ping', (req, res) => res.send('ok')); // usado pelo monitor para o site não dormir
app.use(express.urlencoded({ extended: false }));
app.use((req, res, next) => {
  const esperado = 'Basic ' + Buffer.from('admin:' + SENHA).toString('base64');
  if (req.headers.authorization === esperado) return next();
  res.set('WWW-Authenticate', 'Basic realm="painel"').status(401).send('Acesso negado');
});
app.get('/', (req, res) => res.send(pagina(req.query.ok ? 'Salvo.' : '')));
app.post('/salvar', async (req, res) => {
  const origem = req.headers.origin;
  if (origem && new URL(origem).host !== req.headers.host) return res.status(403).send('Origem inválida');
  if (!memoria) return res.status(503).send('O bot ainda está iniciando');
  const { canal = '', titulo = '', texto = '' } = req.body;
  Object.assign(config, { canal, titulo: titulo.slice(0, 256), texto: texto.replaceAll('\r', '').slice(0, 1500) });
  try { await salvar(); res.redirect('/?ok=1'); }
  catch (e) { console.error(e.message); res.status(500).send('Não consegui salvar'); }
});

app.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Painel ligado'));
bot.login(TOKEN).catch((e) => console.error('Login:', e.message));
