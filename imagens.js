// SHADOW X IMAGENS URL (fica em /imagens, com o mesmo login do painel)
const PAGINA = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>SHADOW X IMAGENS URL</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#fff;color:#111827;font:16px system-ui,sans-serif}
header{padding:18px 20px;border-bottom:1px solid #e5e7eb;display:flex;justify-content:space-between;align-items:center}
header b{letter-spacing:.5px}header a{color:#2563eb;border:1px solid #2563eb;border-radius:99px;padding:8px 16px;text-decoration:none}
main{max-width:560px;margin:auto;padding:28px 18px;text-align:center}
h1{font-size:30px;margin:0;color:#2563eb}h2{margin:4px 0 22px}
.caixa{background:#f5f7fd;border-radius:28px;padding:30px 20px}
.zona{display:block;background:#fff;border:2px dashed #2563eb;border-radius:28px;padding:60px 16px;cursor:pointer}
.zona.sobre{background:#e8efff}input[type=file]{position:absolute;opacity:0;width:1px}
input[type=file]:focus-visible+.zona{outline:3px solid #111827}
.barra{height:12px;background:#e8edf8;border-radius:9px;overflow:hidden;margin-top:18px}
.barra i{display:block;height:100%;width:0;background:#2563eb}
button{width:100%;padding:14px;border:0;border-radius:99px;background:#2563eb;color:#fff;font:600 16px system-ui;margin-top:10px}
#link{width:100%;padding:13px;border:1px solid #2563eb;border-radius:12px;font:inherit;margin-top:18px}
img{max-width:100%;border-radius:14px;margin-top:16px}ol{text-align:left;line-height:2}
</style></head><body>
<header><b>SHADOW X IMAGENS URL</b><a href="/">Painel</a></header>
<main><h1>SHADOW X</h1><h2>Gere o link da sua imagem</h2>
<div class="caixa">
<input type="file" id="arq" accept="image/png,image/jpeg,image/gif,image/webp">
<label class="zona" id="zona" for="arq"><b>Toque para escolher a imagem</b><br><small>PNG, JPG, GIF ou WEBP, até 8 MB</small></label>
<p id="estado" role="status"></p><div class="barra" id="barra" hidden><i></i></div>
<div id="pronto" hidden><input id="link" readonly aria-label="Link da imagem"><button id="copiar">Copiar link</button><img id="previa" alt="Prévia da imagem enviada"></div>
</div>
<h3>Como funciona</h3><ol><li>Escolha a foto da galeria.</li><li>Espere o envio terminar.</li><li>Copie o link e use no Discord.</li></ol>
<small>Quem tiver o link consegue ver a imagem.</small></main>
<script>
const $ = (id) => document.getElementById(id);
function enviar(f) {
  if (!f) return;
  if (!f.type.startsWith('image/') || f.size > 8 * 1024 * 1024) { $('estado').textContent = 'Escolha uma imagem de até 8 MB.'; return; }
  const x = new XMLHttpRequest();
  $('pronto').hidden = true; $('barra').hidden = false; $('estado').textContent = 'Enviando...';
  x.upload.onprogress = (e) => { $('barra').firstChild.style.width = (e.loaded / e.total * 100) + '%'; };
  x.onload = () => {
    $('barra').hidden = true;
    if (x.status !== 200) { $('estado').textContent = x.responseText || 'Não consegui enviar.'; return; }
    $('estado').textContent = 'Pronto!'; $('pronto').hidden = false;
    $('link').value = x.responseText; $('previa').src = x.responseText;
  };
  x.onerror = () => { $('barra').hidden = true; $('estado').textContent = 'Falha na conexão. Tente de novo.'; };
  x.open('POST', '/imagens/enviar'); x.setRequestHeader('Content-Type', f.type); x.send(f);
}
$('arq').onchange = (e) => enviar(e.target.files[0]);
$('zona').ondragover = (e) => { e.preventDefault(); $('zona').classList.add('sobre'); };
$('zona').ondragleave = () => $('zona').classList.remove('sobre');
$('zona').ondrop = (e) => { e.preventDefault(); $('zona').classList.remove('sobre'); enviar(e.dataTransfer.files[0]); };
$('copiar').onclick = () => { $('link').select(); navigator.clipboard.writeText($('link').value).then(() => { $('copiar').textContent = 'Copiado!'; }); };
</script></body></html>`;

module.exports = (app, express) => {
  app.get('/imagens', (req, res) => res.send(PAGINA));
  app.post('/imagens/enviar', express.raw({ type: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'], limit: '8mb' }), async (req, res) => {
    const origem = req.headers.origin;
    if (origem && !origem.endsWith('//' + req.headers.host)) return res.status(403).send('Origem inválida.');
    if (!process.env.IMGBB_KEY) return res.status(500).send('Falta a variável IMGBB_KEY no Render.');
    if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).send('Imagem inválida.');
    try {
      const r = await fetch('https://api.imgbb.com/1/upload', {
        method: 'POST',
        body: new URLSearchParams({ key: process.env.IMGBB_KEY, image: req.body.toString('base64') }),
        signal: AbortSignal.timeout(30000),
      });
      const dados = await r.json();
      if (!r.ok || !dados.data?.url) throw new Error(dados.error?.message || r.status);
      res.send(dados.data.url);
    } catch (e) {
      console.error('Imagens:', e.message);
      res.status(502).send('O serviço de imagens recusou o envio. Confira a chave.');
    }
  });
};
