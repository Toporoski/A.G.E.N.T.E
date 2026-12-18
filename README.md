# A.G.E.N.T.E.

**Arquivo Geral de Expedições, Notificações e Táticas Especiais** — Terminal operacional da Ordo Realitas.

## Publicação

1. Envie o conteúdo desta pasta para a branch `main` do repositório.
2. Em **Settings → Pages → Build and deployment**, selecione **GitHub Actions**.
3. O workflow `.github/workflows/deploy.yml` valida automaticamente os arquivos em `/compendium`, compila a aplicação e publica o terminal.

## Configuração do Servidor (Firebase Spark)

1. Em **Authentication → Sign-in method**, mantenha apenas **Google** ativo.
2. Em **Authentication → Settings → Authorized domains**, cadastre o domínio utilizado.
3. Em **Firestore Database**, crie o banco padrão `(default)` em modo Produção.
4. No arquivo `firestore.rules`, substitua `'your.admin.email@gmail.com'` pelo seu e-mail principal de administrador (em minúsculas) e publique em **Firestore Database → Rules**.

## Primeiro Acesso

1. Abra o terminal e carregue o arquivo `.json` com as credenciais do seu servidor Firebase.
2. Clique em **Iniciar Sessão no A.G.E.N.T.E.** usando sua conta Google principal de administrador.
3. Pressione `Ctrl + Shift + D` (ou clique em **Diretoria**) para cadastrar novas credenciais (`admin`, `master`, `player`) e emitir o arquivo de enlace encriptado para os demais participantes.

## Estrutura do `/compendium`

Adicione arquivos `.json` (objeto único ou array) nas pastas correspondentes:
- `compendium/abilities/{combatant|specialist|occultist|survivor|origins|paranormal|rituals|general}/`
- `compendium/items/{weapons|armor|ammo|equipment|modifications|curses}/`
- `compendium/monsters/{blood|death|knowledge|energy|fear|reality}/`
- `compendium/conditions/conditions.json`
