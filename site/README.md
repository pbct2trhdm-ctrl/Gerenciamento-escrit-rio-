# Site do Pastana Mota Advocacia

Página única (HTML, CSS e um JS pequeno, sem build), adaptada da landing do [Rito](https://github.com/matheusmongarde/rito) (licença MIT — ver `CREDITOS.md`).

- **Dados de contato:** `config.js` (nome, OAB, WhatsApp, telefone, e-mail, endereço, horário). E-mail vazio = esconde o e-mail no site.
- **Textos e áreas:** `index.html`. **Política de privacidade:** `privacidade.html`.
- **Formulário:** não envia nada para servidor; monta a mensagem e abre o WhatsApp do escritório.
- **Foto do advogado:** salve como `fotos/retrato.webp` (vertical, ~900×1125) e troque o `src` de `quem-retrato` no `index.html`.
- **Cores:** primeiras linhas de `estilo.css`.

Ver no Mac: `cd site && python3 -m http.server 8787` e abrir http://localhost:8787.

Publicar: Cloudflare Pages ligado a este repositório, pasta de saída `site`, sem comando de build.
