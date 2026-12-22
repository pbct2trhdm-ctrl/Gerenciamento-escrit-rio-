# Acesso ao sistema fora do escritório

O sistema continua rodando **no Mac do escritório**. Para abri-lo pelo celular ou de
outro lugar, usamos o **Cloudflare Tunnel** (gratuito). Ele cria um endereço `https://`
que leva até o Mac, sem abrir portas no roteador e sem expor o IP do escritório.

- No próprio Mac e no Wi-Fi do escritório, o sistema abre direto, como sempre.
- Pela internet, ele pede a **senha do sistema**. Sem senha definida, o acesso de fora fica bloqueado.

> O Mac precisa estar ligado, sem dormir e com o sistema rodando. Em **Ajustes do Sistema → Bateria
> (ou Energia) → Opções**, ative “Evitar repouso automático quando a tela estiver desligada”.

---

## 1. Defina a senha (no Mac do escritório)

1. Abra o sistema e vá em **Configurações → Acesso de fora do escritório**.
2. Digite uma senha com **pelo menos 10 caracteres** (por exemplo, três palavras e um número), repita e clique em **Definir a senha e liberar o acesso**.

Nessa mesma tela você pode trocar a senha, **desconectar todos os aparelhos** (se perder o celular, por exemplo) ou **desligar o acesso de fora**.

## 2. Instale o `cloudflared` no Mac

No Terminal:

```bash
brew install cloudflared
```

Se aparecer “brew: command not found”, instale antes o Homebrew (https://brew.sh) seguindo as instruções da página e repita o comando.

## 3. Teste rápido (endereço provisório)

Com o sistema rodando, no Terminal:

```bash
cloudflared tunnel --url http://localhost:3000
```

Depois de alguns segundos aparece um endereço como `https://palavras-aleatorias.trycloudflare.com`.
Abra-o no celular (no 4G, fora do Wi-Fi do escritório): deve aparecer a tela **Entrar**, que pede a senha.

Esse endereço muda toda vez e para de funcionar quando você fecha o Terminal (Ctrl+C). Serve só para testar.

## 4. Endereço fixo (com o domínio do escritório)

Para um endereço permanente, como `https://sistema.seudominio.adv.br`, o domínio precisa estar
no Cloudflare (o mesmo passo usado para publicar o site do escritório).

1. Entre em https://dash.cloudflare.com → **Zero Trust** → **Networks** → **Tunnels** (em algumas contas aparece como **Connectors**).
2. **Create a tunnel** → tipo **Cloudflared** → nome: `escritorio` → **Save**.
3. Na tela seguinte, escolha **macOS**. O Cloudflare mostra um comando que começa com
   `sudo cloudflared service install` seguido de um código longo. Copie, cole no Terminal do Mac e digite a senha do Mac.
   Isso deixa o túnel ligado sozinho, inclusive depois de reiniciar o Mac.
4. Em **Public hostnames** (ou **Published application routes**), adicione:
   - Subdomain: `sistema`
   - Domain: o domínio do escritório
   - Service: **HTTP** → `localhost:3000`
5. Salve. Em um ou dois minutos, `https://sistema.seudominio.adv.br` abre a tela **Entrar**.

### Camada extra recomendada: só o seu e-mail chega à tela de senha

Ainda no **Zero Trust** → **Access** → **Applications** → **Add an application** → **Self-hosted**:

- Application domain: `sistema.seudominio.adv.br`
- Policy: **Allow** → **Include** → **Emails** → o seu e-mail
- Método de login: **One-time PIN**

Assim, antes da senha do sistema, o Cloudflare manda um código para o seu e-mail. Quem não tem acesso
ao seu e-mail nem vê a tela de login.

Se for ligar o Claude Duet ou o MUSE (`ASSISTENTES-IA.md`), libere o caminho `api/mcp` com uma política
**Bypass** — senão o assistente também esbarra no código por e-mail.

---

## Se algo der errado

| O que aparece | O que fazer |
| --- | --- |
| “O acesso pela internet ainda não foi liberado” | Defina a senha no Mac (passo 1). |
| “Muitas tentativas erradas” | Espere 15 minutos. Se não foi você, troque a senha. |
| Página do Cloudflare com erro 502/1033 | O sistema ou o túnel está parado no Mac. Confira se o Mac está ligado e se o sistema abre em `http://localhost:3000`. |
| Perdeu o celular | No Mac, **Configurações → Acesso de fora do escritório → Desconectar todos os aparelhos**. |

Para desligar tudo de vez: desligue o acesso nas Configurações e, no Terminal, `sudo cloudflared service uninstall`.
