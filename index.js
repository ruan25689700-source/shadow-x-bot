const fs = require('fs');
const express = require('express');
const { Client, GatewayIntentBits, EmbedBuilder, ChannelType } = require('discord.js');

const { TOKEN, SENHA } = process.env;
if (!TOKEN || !SENHA) { console.error('Faltou TOKEN ou SENHA'); process.exit(1); }

const ARQUIVO = 'config.json';
let config = { canal: '', titulo: 'Bem-vindo(a) à SHADOW X', texto: 'Olá {membro}! Leia as regras e aproveite.' };
if (fs.existsSync(ARQUIVO)) config = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));

const bot = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers] });

bot.on('guildMemberAdd', async (membro) => {
  const canal = membro.guild.channels.cache.get(config.canal);
  if (!canal) return;
  const embed = new EmbedBuilder()
    .setColor(0x7c5cff)
    .setTitle(config.titulo)
    .setDescription(config.texto.replaceAll('{membro}', `${membro}`))
    .setThumbnail(membro.user.displayAvatarURL());
  await canal.send({ embeds: [embed] }).catch((e) => console.error(e.message));
});

const limpar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function pagina(aviso) {
  const canais = bot.channels.cache
    .filter((c) => c.type === ChannelType.GuildText)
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
Mensagem ({membro} marca a pessoa)<textarea name="texto" rows="5" maxlength="2000" required>${limpar(config.texto)}</textarea>
<button>Salvar</button></form>`;
}

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use((req, res, next) => {
  const esperado = 'Basic ' + Buffer.from('admin:' + SENHA).toString('base64');
  if (req.headers.authorization === esperado) return next();
  res.set('WWW-Authenticate', 'Basic realm="painel"').status(401).send('Acesso negado');
});
app.get('/', (req, res) => res.send(pagina(req.query.ok ? 'Salvo.' : '')));
app.post('/salvar', (req, res) => {
  const origem = req.headers.origin;
  if (origem && new URL(origem).host !== req.headers.host) return res.status(403).send('Origem inválida');
  const { canal = '', titulo = '', texto = '' } = req.body;
  config = { canal, titulo: titulo.slice(0, 256), texto: texto.slice(0, 2000) };
  fs.writeFileSync(ARQUIVO, JSON.stringify(config, null, 2));
  res.redirect('/?ok=1');
});

bot.login(TOKEN).then(() => app.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Painel ligado')));
