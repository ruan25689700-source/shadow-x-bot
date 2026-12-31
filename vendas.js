// SHADOW X: venda automática com Pix (Mercado Pago)
const { randomUUID } = require('crypto');
const { Client, Events, GuildApplicationCommandManager: Gerente, SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, PermissionFlagsBits: P, MessageFlags } = require('discord.js');

const privado = { flags: MessageFlags.Ephemeral };
const ocupados = new Set();
const cartao = (t, d) => new EmbedBuilder().setColor(0x8b5cf6).setTitle(t).setDescription(d);
const linha = (c) => new ActionRowBuilder().addComponents(c);
const reais = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const admin = (n, d) => new SlashCommandBuilder().setName(n).setDescription(d).setDefaultMemberPermissions(P.Administrator);
const comandos = [
  admin('produto', 'Cadastra um produto da loja Pix')
    .addStringOption((o) => o.setName('nome').setDescription('Nome').setRequired(true).setMaxLength(80))
    .addNumberOption((o) => o.setName('preco').setDescription('Preço em reais').setRequired(true).setMinValue(0.01).setMaxValue(10000))
    .addRoleOption((o) => o.setName('cargo').setDescription('Cargo entregue'))
    .addStringOption((o) => o.setName('entrega').setDescription('Link ou texto entregue').setMaxLength(1000)),
  admin('removerproduto', 'Remove um produto')
    .addStringOption((o) => o.setName('nome').setDescription('Nome exato').setRequired(true)),
  admin('lojapix', 'Publica a loja com Pix neste canal'),
].map((c) => c.toJSON());

async function banco(guild, nome) {
  return guild.channels.cache.find((c) => c.name === nome) || guild.channels.create({
    name: nome,
    permissionOverwrites: [
      { id: guild.id, deny: [P.ViewChannel] },
      { id: guild.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
    ],
  });
}
async function ler(guild, nome) {
  const msgs = await (await banco(guild, nome)).messages.fetch({ limit: 100 });
  return [...msgs.values()].filter((m) => m.author.id === guild.client.user.id)
    .map((m) => ({ m, d: JSON.parse(m.content) }));
}
const guardar = async (guild, nome, d) => (await banco(guild, nome)).send({ content: JSON.stringify(d), allowedMentions: { parse: [] } });

async function mp(caminho, corpo) {
  const r = await fetch('https://api.mercadopago.com/v1/payments' + caminho, {
    method: corpo ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${process.env.MP_TOKEN}`,
      'Content-Type': 'application/json',
      ...(corpo && { 'X-Idempotency-Key': randomUUID() }),
    },
    body: corpo && JSON.stringify(corpo),
    signal: AbortSignal.timeout(15000),
  });
  const dados = await r.json();
  if (!r.ok) throw new Error(`Mercado Pago ${r.status}: ${dados.message}`);
  return dados;
}

// confere o pagamento no Mercado Pago e entrega uma única vez
async function conferir(guild, registro) {
  const { m, d } = registro;
  if (ocupados.has(m.id)) return 'Estou processando, aguarde.';
  ocupados.add(m.id);
  try {
    const pago = await mp('/' + d.pagamento);
    if (pago.status !== 'approved' || pago.transaction_amount < d.preco) {
      if (Date.now() > d.expira + 60 * 60000) await m.delete();
      return '⏳ O pagamento ainda não foi confirmado.';
    }
    const membro = await guild.members.fetch(d.usuario);
    if (d.cargo) await membro.roles.add(d.cargo);
    const texto = `✅ Pagamento de **${d.nome}** confirmado!${d.entrega ? `\n\n📦 ${d.entrega}` : ''}`;
    const enviado = await membro.send(texto).then(() => true, () => false);
    await m.delete();
    const logs = guild.channels.cache.find((c) => c.name.toLowerCase().includes('logs') && c.isTextBased());
    await logs?.send({ embeds: [cartao('💰 Venda', `<@${d.usuario}> comprou **${d.nome}** por ${reais(d.preco)}\nPagamento: ${d.pagamento}${enviado ? '' : '\n⚠️ Privado fechado.'}`)], allowedMentions: { parse: [] } }).catch(() => {});
    return texto;
  } finally { ocupados.delete(m.id); }
}

async function agir(i) {
  const g = i.guild;
  if (i.isChatInputCommand()) {
    await i.deferReply(privado);
    if (!i.memberPermissions.has(P.Administrator)) return i.editReply('Só administradores.');
    const produtos = await ler(g, 'shadow-produtos');
    const nome = i.options.getString('nome')?.trim();
    const antigo = produtos.find((p) => p.d.nome === nome);

    if (i.commandName === 'removerproduto') {
      if (!antigo) return i.editReply('Não achei esse produto.');
      await antigo.m.delete();
      return i.editReply('🗑️ Removido. Publique a loja de novo.');
    }
    if (i.commandName === 'produto') {
      const cargo = i.options.getRole('cargo');
      const entrega = i.options.getString('entrega');
      if (!cargo && !entrega) return i.editReply('Informe um cargo ou um texto de entrega.');
      if (cargo && (cargo.managed || cargo.position >= g.members.me.roles.highest.position || cargo.permissions.has(P.Administrator))) {
        return i.editReply('Não posso vender esse cargo. Confira a hierarquia e as permissões dele.');
      }
      if (!antigo && produtos.length >= 25) return i.editReply('Limite de 25 produtos.');
      await antigo?.m.delete();
      await guardar(g, 'shadow-produtos', { nome, preco: Math.round(i.options.getNumber('preco') * 100) / 100, cargo: cargo?.id, entrega });
      return i.editReply('✅ Produto salvo. Use /lojapix no canal da loja.');
    }
    if (!produtos.length) return i.editReply('Cadastre um produto com /produto.');
    const menu = new StringSelectMenuBuilder().setCustomId('vd:escolher').setPlaceholder('Selecione o item que deseja comprar')
      .addOptions(produtos.map((p) => ({ label: p.d.nome, description: reais(p.d.preco), value: p.m.id })));
    const lista = produtos.map((p) => `⚡ **${p.d.nome}**: ${reais(p.d.preco)}`).join('\n');
    await i.channel.send({ embeds: [cartao('💎 LOJA SHADOW X', `Pagamento por **Pix** com entrega automática.\n\n${lista}`)], components: [linha(menu)] });
    return i.editReply('✅ Loja publicada.');
  }

  const [, acao, id] = i.customId.split(':');
  if (acao === 'escolher') {
    const campo = new TextInputBuilder().setCustomId('email').setLabel('Seu e-mail (exigido pelo Mercado Pago)')
      .setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100);
    return i.showModal(new ModalBuilder().setCustomId(`vd:email:${i.values[0]}`).setTitle('Pagamento Pix').addComponents(linha(campo)));
  }
  await i.deferReply(privado);
  if (acao === 'conferir') {
    const pedido = (await ler(g, 'shadow-pedidos')).find((p) => p.d.pagamento === id && p.d.usuario === i.user.id);
    return i.editReply(pedido ? await conferir(g, pedido) : 'Esse pedido já foi entregue ou expirou. Veja seu privado ou fale com a equipe.');
  }
  if (!process.env.MP_TOKEN) return i.editReply('A loja ainda não foi configurada.');
  const produto = (await ler(g, 'shadow-produtos')).find((p) => p.m.id === id);
  if (!produto) return i.editReply('Esse produto não existe mais.');
  const email = i.fields.getTextInputValue('email').trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return i.editReply('E-mail inválido.');
  if ((await ler(g, 'shadow-pedidos')).some((p) => p.d.usuario === i.user.id && p.d.expira > Date.now())) {
    return i.editReply('Você já tem um Pix em aberto. Pague ou espere 35 minutos.');
  }
  const expira = Date.now() + 35 * 60000;
  const pix = await mp('', {
    transaction_amount: produto.d.preco,
    description: produto.d.nome,
    payment_method_id: 'pix',
    date_of_expiration: new Date(expira - 3 * 3600000).toISOString().replace('Z', '-03:00'),
    payer: { email },
  });
  const { qr_code: codigo, qr_code_base64: qr } = pix.point_of_interaction.transaction_data;
  await guardar(g, 'shadow-pedidos', { ...produto.d, usuario: i.user.id, pagamento: String(pix.id), expira });
  return i.editReply({
    content: `**${produto.d.nome}**: ${reais(produto.d.preco)}\nPix copia e cola:\n\`\`\`\n${codigo}\n\`\`\``,
    files: [{ attachment: Buffer.from(qr, 'base64'), name: 'pix.png' }],
    components: [linha(new ButtonBuilder().setCustomId(`vd:conferir:${pix.id}`).setLabel('Já paguei').setStyle(ButtonStyle.Success))],
  });
}

const meu = (i) => (i.isChatInputCommand() && comandos.some((c) => c.name === i.commandName)) || Boolean(i.customId?.startsWith('vd:'));

const registrar = Gerente.prototype.set;
Gerente.prototype.set = function (lista, ...resto) {
  return registrar.call(this, [...lista, ...comandos], ...resto);
};

const emitir = Client.prototype.emit;
Client.prototype.emit = function (evento, ...args) {
  if (evento === Events.ClientReady) {
    let rodando = false;
    setInterval(async () => {
      if (rodando || !process.env.MP_TOKEN) return;
      rodando = true;
      for (const guild of this.guilds.cache.values()) {
        if (!guild.channels.cache.some((c) => c.name === 'shadow-pedidos')) continue;
        try {
          for (const p of await ler(guild, 'shadow-pedidos')) await conferir(guild, p).catch((e) => console.error('Vendas:', e.message));
        } catch (e) { console.error('Vendas:', e.message); }
      }
      rodando = false;
    }, 20000);
  }
  const i = args[0];
  // as interações da loja não passam para o resto do bot
  if (evento === Events.InteractionCreate && i.inGuild() && meu(i)) {
    agir(i).catch(async (e) => {
      console.error('Vendas:', e.message);
      const aviso = '❌ Não consegui concluir. Fale com a equipe.';
      await (i.deferred ? i.editReply(aviso) : i.reply({ content: aviso, ...privado })).catch(() => {});
    });
    return true;
  }
  return emitir.call(this, evento, ...args);
};
