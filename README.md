# cerva

Contador de cervejas pra mesa do bar: um botão de **+** por pessoa, a conta já calculada (com ou sem os 10% do garçom) e um histórico das noites.

**App:** https://albertoneto.github.io/cerva/

- Funciona offline depois do primeiro acesso. O botão **Instalar** no topo põe o app na tela inicial; quando o navegador não abre a instalação sozinho (iPhone, link aberto dentro de outro app), ele mostra o passo a passo.
- Os dados ficam só no aparelho (`localStorage`), sem login e sem servidor.
- **Compartilhar** monta o resumo da conta pra mandar no grupo.
- Lembrete de água a cada 3 cervejas (dá pra desligar).

## Como funciona

Site estático, sem build: `index.html`, `style.css`, `app.js`, `sw.js` (cache offline) e `manifest.webmanifest`.
Ao mudar qualquer arquivo, suba a versão de `CACHE` no `sw.js` pra quem já instalou pegar a atualização.

Pra rodar local: `python3 -m http.server` na pasta e abrir http://localhost:8000.
