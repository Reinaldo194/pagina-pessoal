// Células de Python que rodam no navegador, com o Pyodide (https://pyodide.org).
// Cada célula roda num espaço de nomes próprio; o Python é carregado só no primeiro "Executar".
// Com ?conferir na URL, a página roda todas as células e escreve o resultado em <pre id="conferencia">.

const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';
let pythonPronto = null;

function carregarScript(src) {
  return new Promise((ok, falha) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => falha(new Error('não foi possível baixar ' + src));
    document.head.appendChild(s);
  });
}

function carregarPython() {
  if (!pythonPronto) {
    pythonPronto = (async () => {
      await carregarScript(PYODIDE_URL + 'pyodide.js');
      return await loadPyodide({ indexURL: PYODIDE_URL });
    })();
    pythonPronto.catch(() => { pythonPronto = null; });   // permite tentar de novo
  }
  return pythonPronto;
}

// Mostra só a parte do erro que interessa ao aluno (a partir da linha do programa dele).
function limparErro(msg) {
  const linhas = msg.trim().split('\n');
  const i = linhas.findIndex(l => l.includes('File "<exec>"'));
  return (i >= 0 ? ['Traceback (most recent call last):', ...linhas.slice(i)] : linhas)
    .join('\n').replace(/File "<exec>"/g, 'Programa');
}

async function executar(cel) {
  const area = cel.querySelector('textarea');
  const saida = cel.querySelector('.saida');
  const botao = cel.querySelector('.executar');
  botao.disabled = true;
  saida.className = 'saida aviso';
  saida.textContent = pythonPronto ? 'Executando…' :
    'Carregando o Python no navegador (só na primeira vez; pode levar alguns segundos)…';
  let texto = '', erro = false;
  try {
    const py = await carregarPython();
    py.setStdout({ batched: s => { texto += s + '\n'; } });
    py.setStderr({ batched: s => { texto += s + '\n'; } });
    await py.loadPackagesFromImports(area.value, { messageCallback: () => {} });
    const ns = py.globals.get('dict')();
    try {
      const r = await py.runPythonAsync(area.value, { globals: ns });
      if (r !== undefined && r !== null) {
        texto += (typeof r === 'object' && r.toString ? r.toString() : String(r)) + '\n';
        if (r.destroy) r.destroy();
      }
    } finally { ns.destroy(); }
  } catch (e) {
    erro = true;
    texto += limparErro(String(e.message || e));
  }
  saida.className = 'saida' + (erro ? ' erro' : '');
  saida.textContent = texto.replace(/\n$/, '') || '(o programa não mostrou nada; use print para ver os resultados)';
  botao.disabled = false;
  return { erro, texto };
}

function ajustarAltura(area) {
  area.rows = Math.max(3, area.value.split('\n').length + 1);
}

document.addEventListener('DOMContentLoaded', async () => {
  const celulas = [...document.querySelectorAll('.celula')];
  for (const cel of celulas) {
    const area = cel.querySelector('textarea');
    const original = area.value;
    ajustarAltura(area);
    area.addEventListener('input', () => ajustarAltura(area));
    area.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); executar(cel); }
      else if (ev.key === 'Tab' && !ev.shiftKey) {
        ev.preventDefault();
        const i = area.selectionStart, f = area.selectionEnd;
        area.setRangeText('    ', i, f, 'end');
        ajustarAltura(area);
      }
    });
    cel.querySelector('.executar').addEventListener('click', () => executar(cel));
    cel.querySelector('.restaurar').addEventListener('click', () => {
      area.value = original; ajustarAltura(area);
      const s = cel.querySelector('.saida'); s.textContent = ''; s.className = 'saida';
    });
  }

  if (new URLSearchParams(location.search).has('conferir')) {
    const res = [];
    for (const cel of celulas) {
      if (!cel.querySelector('textarea').value.trim()) continue;
      res.push(await executar(cel));
    }
    const pre = document.createElement('pre');
    pre.id = 'conferencia';
    pre.textContent = JSON.stringify(res);
    document.body.appendChild(pre);
  }
});
