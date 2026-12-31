// SHADOW X: venda automática com Pix (Mercado Pago)
const { randomUUID } = require('crypto');
const { Client, Events, GuildApplicationCommandManager: Gerente, SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, RoleSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, PermissionFlagsBits: P, MessageFlags } = require('discord.js');

const privado = { flags: MessageFlags.Ephemeral };
const ocupados = new Set();
const cartao = (t, d) => new EmbedBuilder().setColor(0x8b5cf6).setTitle(t).setDescription(d);
const linha = (c) => new ActionRowBuilder().addComponents(c);
const reais = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const admin = (n, d) => new SlashCommandBuilder().setName(n).setDescription(d).setDefaultMemberPermissions(P.Administrator);
const comandos = [admin('painelloja', 'Abre o painel de controle da loja').toJSON()];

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

const botao = (id, texto, estilo = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(id).setLabel(texto).setStyle(estilo);

function formulario(id, titulo, campos) {
  return new ModalBuilder().setCustomId(id).setTitle(titulo).addComponents(campos.map(([nome, rotulo, valor, max, obrigatorio, longo]) => {
    const c = new TextInputBuilder().setCustomId(nome).setLabel(rotulo).setMaxLength(max).setRequired(obrigatorio)
      .setStyle(longo ? TextInputStyle.Paragraph : TextInputStyle.Short);
    if (valor) c.setValue(String(valor));
    return linha(c);
  }));
}
const formProduto = (id, d = {}) => formulario(`vd:a:salvar:${id}`, 'Produto', [
  ['nome', 'Nome do produto', d.nome, 80, true],
  ['preco', 'Preço em reais (ex: 9,90)', d.preco?.toFixed(2).replace('.', ','), 10, true],
  ['entrega', 'Link ou texto entregue (opcional)', d.entrega, 1000, false, true],
]);
const menuProdutos = (id, produtos) => linha(new StringSelectMenuBuilder().setCustomId(id).setPlaceholder('Escolha o produto')
  .addOptions(produtos.map((p) => ({ label: p.d.nome, description: reais(p.d.preco), value: p.m.id }))));
const prontos = (produtos) => produtos.filter((p) => p.d.cargo || p.d.entrega);

const abrirPainel = () => ({
  embeds: [cartao('⚙️ PAINEL DA LOJA', 'Escolha o que deseja fazer.')],
  components: [
    new ActionRowBuilder().addComponents(botao('vd:a:novo', '➕ Novo produto', ButtonStyle.Success), botao('vd:a:editar', '✏️ Editar', ButtonStyle.Primary), botao('vd:a:remover', '🗑️ Remover', ButtonStyle.Danger)),
    new ActionRowBuilder().addComponents(botao('vd:a:cargo', '🎭 Cargo entregue'), botao('vd:a:publicar', '📢 Publicar loja', ButtonStyle.Success), botao('vd:a:pedidos', '🧾 Pix em aberto')),
  ],
});

async function gerenciar(i) {
  const g = i.guild;
  if (!i.memberPermissions.has(P.Administrator)) return i.reply({ content: 'Só administradores.', ...privado });
  if (i.isChatInputCommand()) return i.reply({ ...abrirPainel(), ...privado });
  const [, , acao, id] = i.customId.split(':');

  // formulários precisam ser a primeira resposta
  if (acao === 'novo') return i.showModal(formProduto('novo'));
  if (acao === 'publicar') {
    return i.showModal(formulario('vd:a:loja', 'Publicar neste canal', [
      ['titulo', 'Título', '💎 LOJA SHADOW X', 256, true],
      ['texto', 'Mensagem', 'Escolha o item, pague por Pix e receba na hora.', 1500, true, true],
      ['imagem', 'Link do banner (opcional)', '', 500, false],
    ]));
  }
  if (acao === 'sel' && id === 'editar') {
    const p = (await ler(g, 'shadow-produtos')).find((x) => x.m.id === i.values[0]);
    return p ? i.showModal(formProduto(p.m.id, p.d)) : i.reply({ content: 'Produto não encontrado.', ...privado });
  }

  await i.deferReply(privado);
  const produtos = await ler(g, 'shadow-produtos');
  const achar = (pid) => produtos.find((p) => p.m.id === pid);

  if (['editar', 'remover', 'cargo'].includes(acao)) {
    if (!produtos.length) return i.editReply('Nenhum produto cadastrado.');
    return i.editReply({ content: 'Qual produto?', components: [menuProdutos(`vd:a:sel:${acao}`, produtos)] });
  }
  if (acao === 'sel') {
    const p = achar(i.values[0]);
    if (!p) return i.editReply('Produto não encontrado.');
    if (id === 'remover') {
      return i.editReply({ content: `Remover **${p.d.nome}**?`, components: [linha(botao(`vd:a:apagar:${p.m.id}`, 'Sim, remover', ButtonStyle.Danger))] });
    }
    return i.editReply({ content: `Qual cargo **${p.d.nome}** entrega?`, components: [linha(new RoleSelectMenuBuilder().setCustomId(`vd:a:pcargo:${p.m.id}`))] });
  }
  if (acao === 'apagar') {
    await achar(id)?.m.delete();
    return i.editReply('🗑️ Removido. Publique a loja de novo.');
  }
  if (acao === 'pcargo') {
    const p = achar(id);
    const cargo = g.roles.cache.get(i.values[0]);
    if (!p || !cargo) return i.editReply('Não encontrei.');
    if (cargo.id === g.id || cargo.managed || cargo.position >= g.members.me.roles.highest.position || cargo.permissions.any([P.Administrator, P.ManageGuild, P.ManageRoles, P.ManageChannels, P.BanMembers, P.KickMembers])) {
      return i.editReply('Não posso vender esse cargo: ele é alto demais ou tem permissão de equipe.');
    }
    await p.m.edit(JSON.stringify({ ...p.d, cargo: cargo.id }));
    return i.editReply(`✅ **${p.d.nome}** agora entrega ${cargo}.`);
  }
  if (acao === 'salvar') {
    const nome = i.fields.getTextInputValue('nome').trim();
    const preco = Math.round(Number(i.fields.getTextInputValue('preco').replace(',', '.')) * 100) / 100;
    const entrega = i.fields.getTextInputValue('entrega').trim() || undefined;
    if (!nome || !(preco >= 0.01 && preco <= 10000)) return i.editReply('Confira o nome e o preço.');
    const atual = achar(id);
    if (!atual && produtos.length >= 25) return i.editReply('Limite de 25 produtos.');
    const dados = JSON.stringify({ ...atual?.d, nome, preco, entrega });
    if (atual) await atual.m.edit(dados);
    else await (await banco(g, 'shadow-produtos')).send({ content: dados, allowedMentions: { parse: [] } });
    return i.editReply('✅ Salvo. Se ele entrega um cargo, toque em **Cargo entregue**.');
  }
  if (acao === 'loja') {
    const lista = prontos(produtos);
    if (!lista.length) return i.editReply('Cadastre um produto com cargo ou texto de entrega.');
    const embed = cartao(i.fields.getTextInputValue('titulo'),
      `${i.fields.getTextInputValue('texto')}\n\n${lista.map((p) => `⚡ **${p.d.nome}**: ${reais(p.d.preco)}`).join('\n')}`.slice(0, 4096));
    const imagem = i.fields.getTextInputValue('imagem').trim();
    if (imagem.startsWith('https://') && URL.canParse(imagem)) embed.setImage(imagem);
    await i.channel.send({ embeds: [embed], components: [menuProdutos('vd:escolher', lista)], allowedMentions: { parse: [] } });
    return i.editReply('✅ Loja publicada.');
  }
  if (acao === 'pedidos') {
    const pedidos = await ler(g, 'shadow-pedidos');
    return i.editReply({ content: pedidos.map((p) => `<@${p.d.usuario}>: ${p.d.nome}, ${reais(p.d.preco)}`).join('\n').slice(0, 1900) || 'Nenhum Pix em aberto.', allowedMentions: { parse: [] } });
  }
}

async function agir(i) {
  const g = i.guild;
  if (i.isChatInputCommand() || i.customId.startsWith('vd:a:')) return gerenciar(i);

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
  if (!produto || !(produto.d.cargo || produto.d.entrega)) return i.editReply('Esse produto não existe mais.');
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
