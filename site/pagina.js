// Comportamentos da página, preenchimento por config.js e envio do formulário pelo WhatsApp.
// Adaptado da landing do Rito (github.com/matheusmongarde/rito, licença MIT).
//
// data-mover            o elemento anda com o scroll (parallax)
//   data-y="90"         quantos pixels ele desliza enquanto atravessa a tela (negativo = sobe)
//   data-giro="8"       quantos graus ele gira no mesmo trecho
//   data-escala="0.06"  quanto ele cresce (0.06 = 6%)
(function () {
  const cfg = window.RITO_LANDING || null;

  // Aplica os dados (config.js e, se houver, o que o escritório preencheu no painel) nos elementos marcados
  // com data-cfg*. O que não vier preenchido fica como está no HTML.
  function aplicar(dados) {
    if (!dados) return;
    document.querySelectorAll('[data-cfg]').forEach((el) => {
      const valor = dados[el.dataset.cfg];
      if (typeof valor === 'string' && valor.trim()) el.textContent = valor;
    });
    // título do topo: quebra de linha vira <br> e *palavra* vira o itálico cobre (sem HTML vindo de fora)
    document.querySelectorAll('[data-cfg-titulo]').forEach((el) => {
      const valor = dados[el.dataset.cfgTitulo];
      if (typeof valor !== 'string' || !valor.trim()) return;
      el.textContent = '';
      valor.split('\n').forEach((linha, i) => {
        if (i) el.appendChild(document.createElement('br'));
        linha.split(/(\*[^*]+\*)/).forEach((parte) => {
          if (/^\*[^*]+\*$/.test(parte)) { const em = document.createElement('em'); em.textContent = parte.slice(1, -1); el.appendChild(em); }
          else if (parte) el.appendChild(document.createTextNode(parte));
        });
      });
    });
    document.querySelectorAll('[data-cfg-citacao]').forEach((el) => {
      const valor = dados[el.dataset.cfgCitacao];
      if (typeof valor === 'string' && valor.trim()) el.textContent = `“${valor.replace(/^["“]+|["”]+$/g, '')}”`;
    });
    if (Array.isArray(dados.duvidas) && dados.duvidas.length) {
      document.querySelectorAll('[data-cfg-duvidas]').forEach((lista) => {
        lista.textContent = '';
        dados.duvidas.forEach((d, i) => {
          const det = document.createElement('details');
          det.className = 'revela visto';
          if (i === 0) det.open = true;
          const sum = document.createElement('summary');
          const n = document.createElement('span');
          n.textContent = String(i + 1).padStart(2, '0');
          sum.append(n, document.createTextNode(d.pergunta));
          const p = document.createElement('p');
          p.textContent = d.resposta;
          det.append(sum, p);
          lista.appendChild(det);
        });
      });
    }
    if (dados.whatsapp) {
      const numero = String(dados.whatsapp).replace(/\D/g, '');
      if (numero) {
        document.querySelectorAll('[data-cfg-wa]').forEach((el) => {
          const msg = encodeURIComponent(el.dataset.cfgWa || 'Olá, vi seu site e gostaria de conversar.');
          el.setAttribute('href', `https://wa.me/${numero}?text=${msg}`);
        });
      }
    }
    if (dados.email) {
      document.querySelectorAll('[data-cfg-mailto]').forEach((el) => {
        el.setAttribute('href', `mailto:${dados.email}`);
      });
    } else {
      // Sem e-mail configurado: some o botão e a linha de e-mail.
      document.querySelectorAll('[data-sem-email]').forEach((el) => el.remove());
    }
    if (dados.telefoneLink) {
      document.querySelectorAll('[data-cfg-tel]').forEach((el) => {
        el.setAttribute('href', `tel:${dados.telefoneLink}`);
      });
    }
  }
  aplicar(cfg);

  // Formulário "Fale conosco": monta a mensagem e abre o WhatsApp do escritório
  // (o site não guarda nem envia dados para servidor nenhum).
  const form = document.getElementById('form-contato');
  if (form) {
    const status = document.getElementById('contato-status');
    const mostrar = (tipo, texto) => {
      if (!status) return;
      status.className = `contato-status ${tipo}`;
      status.textContent = texto;
    };

    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const dados = new FormData(form);
      const nome = String(dados.get('nome') || '').trim();
      const telefone = String(dados.get('telefone') || '').trim();
      const email = String(dados.get('email') || '').trim();
      const area = String(dados.get('area') || '').trim();
      const textoLivre = String(dados.get('mensagem') || '').trim();
      const lgpd = form.querySelector('#contato-lgpd')?.checked;

      if (!nome) return mostrar('erro', 'Informe seu nome.');
      if (!textoLivre) return mostrar('erro', 'Escreva uma breve mensagem.');
      if (!lgpd) return mostrar('erro', 'Confirme o consentimento com a Política de Privacidade para enviar.');

      const numero = String(cfg?.whatsapp || '').replace(/\D/g, '');
      const linhas = [
        `Olá! Meu nome é ${nome}.`,
        area ? `Assunto: ${area}.` : null,
        textoLivre,
        telefone ? `Telefone: ${telefone}` : null,
        email ? `E-mail: ${email}` : null,
      ].filter(Boolean);
      const url = `https://wa.me/${numero}?text=${encodeURIComponent(linhas.join('\n'))}`;
      const aba = window.open(url, '_blank', 'noopener');
      if (!aba) window.location.href = url;
      mostrar('ok', 'Abrimos o WhatsApp com a sua mensagem pronta: é só tocar em enviar.');
    });
  }

  // Animações e scroll da landing (só roda quando há elementos na página)
  const raiz = document.documentElement;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const largo = matchMedia('(min-width: 821px)');

  const io = new IntersectionObserver(
    (itens) => itens.forEach((i) => { if (i.isIntersecting) { i.target.classList.add('visto'); io.unobserve(i.target); } }),
    { rootMargin: '0px 0px -8% 0px' }
  );
  document.querySelectorAll('.revela').forEach((el) => {
    const irmaos = [...el.parentElement.children].filter((c) => c.classList.contains('revela'));
    el.style.setProperty('--i', irmaos.indexOf(el));
    io.observe(el);
  });

  const nav = document.querySelector('.nav');
  const topo = document.querySelector('.topo');
  const palco = document.querySelector('.palco');
  const trilho = palco && palco.querySelector('.palco-trilho');
  const escuras = [...document.querySelectorAll('.palco, .contato-painel')];
  const moveis = calmo ? [] : [...document.querySelectorAll('[data-mover]')].map((el) => ({
    el, y: +el.dataset.y || 0, giro: +el.dataset.giro || 0, escala: +el.dataset.escala || 0,
  }));
  if (calmo && palco) palco.classList.add('estatico');

  let percurso = 0;
  function medir() {
    if (!palco || calmo || !largo.matches) { if (palco) palco.style.height = ''; percurso = 0; return; }
    const folga = parseFloat(getComputedStyle(trilho).paddingLeft) || 0;
    percurso = Math.max(0, trilho.scrollWidth + folga - innerWidth);
    palco.style.height = `${percurso + innerHeight * 1.15}px`;
  }

  let pedido = false;
  function atualizar() {
    pedido = false;
    const alto = innerHeight;
    if (nav && topo) {
      const meioNav = nav.offsetHeight / 2;
      nav.classList.toggle('rolou', scrollY > 20);
      nav.classList.toggle('no-escuro', escuras.some((s) => { const r = s.getBoundingClientRect(); return r.top <= meioNav && r.bottom >= meioNav; }));
    }
    raiz.style.setProperty('--rolagem', Math.round(scrollY));

    if (topo && !calmo) topo.style.setProperty('--h', Math.min(1, scrollY / alto).toFixed(4));

    if (palco && percurso) {
      const r = palco.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / (r.height - alto)));
      palco.style.setProperty('--p', p.toFixed(4));
      palco.style.setProperty('--desloca', (p * percurso).toFixed(1));
    }

    for (const m of moveis) {
      const r = m.el.parentElement.getBoundingClientRect();
      if (r.bottom < -alto || r.top > alto * 2) continue;
      const t = Math.max(-1.5, Math.min(1.5, (alto / 2 - (r.top + r.height / 2)) / alto));
      m.el.style.transform = `translate3d(0, ${(t * m.y).toFixed(1)}px, 0) rotate(${(t * m.giro).toFixed(2)}deg) scale(${(1 + Math.max(0, t) * m.escala).toFixed(4)})`;
    }
  }
  const pedir = () => { if (!pedido) { pedido = true; requestAnimationFrame(atualizar); } };
  addEventListener('scroll', pedir, { passive: true });
  addEventListener('resize', () => { medir(); pedir(); });
  addEventListener('load', () => { medir(); pedir(); });
  medir();
  atualizar();
})();
