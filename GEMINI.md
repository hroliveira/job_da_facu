# 🎓 GEMINI.md — Academic Work Manager

> Documento de contexto arquitetural, técnico e operacional do projeto **Academic Work Manager** para desenvolvedores e agentes inteligentes (Gemini / Antigravity).

---

## 📌 1. Visão Geral do Projeto

O **Academic Work Manager** é uma plataforma SaaS (Software as a Service) voltada para a gestão completa de trabalhos acadêmicos (TCCs, monografias, artigos, resenhas e dissertações), atendendo equipes de assessoria acadêmica, redatores, secretarias e estudantes.

### Principais Objetivos
- **Gestão de Alunos**: Cadastro completo com dados de contato, cursos, professores orientadores/mediadores e credenciais de acesso ao AVA (Ambiente Virtual de Aprendizagem), suportando múltiplas faculdades por aluno.
- **Quadro Kanban de Trabalhos**: Gestão visual e interativa dos trabalhos por estágios (`pending`, `in_progress`, `review`, `delivered`, `cancelled`), controle de prazos e arquivamento.
- **Controle Financeiro e Taxa de Secretaria**: Acompanhamento de pagamentos recebidos, pendências financeiras, gráficos de faturamento e auditoria da **Taxa de Secretaria (10%)** sobre os trabalhos.
- **Repositório Seguro de Arquivos**: Armazenamento e download de arquivos e anexos por meio do Supabase Storage com links assinados e proteção via Row Level Security (RLS).
- **Gestão de Equipe com RBAC**: Controle de acesso baseado em papéis (`admin`, `secretaria`, `academico`, `aluno`).

---

## 🏗️ 2. Arquitetura e Stack Tecnológica

O sistema adota uma arquitetura híbrida: **Frontend SPA nativo sem build step** + **Backend Express modular** + **Supabase como Backend-as-a-Service (BaaS)**.

```mermaid
flowchart TD
    subgraph Client ["Frontend (Navegador / SPA)"]
        SPA["app.html / index.html\n(Vanilla JS + Tailwind CSS)"]
        Modules["ES Modules Dinâmicos\n(/src/views/* & /src/services/*)"]
        SPA --> Modules
    end

    subgraph Server ["Backend (Node.js / Express)"]
        Express["server.js (Porta 3000)"]
        Middleware["authMiddleware (Validação JWT)"]
        APIRoutes["Rotas /api/*\n(works, students, payments, files, team)"]
        Express --> APIRoutes
        APIRoutes --> Middleware
    end

    subgraph Supabase ["Supabase Cloud / PostgreSQL"]
        Auth["Supabase Auth (JWT)"]
        Postgres["PostgreSQL + RLS"]
        Storage["Storage Bucket (work-files)"]
        AdminSDK["Supabase Service Role (Admin API)"]
    end

    Client -->|Requisições REST /api/*| Express
    Client -->|Auth & Queries diretas com RLS| Postgres
    Client -->|Download de arquivos via Signed URL| Storage
    Middleware -->|Verificação de Sessão| Auth
    APIRoutes -->|Operações seguras com RLS| Postgres
    APIRoutes -->|Gestão de usuários / Admin| AdminSDK
```

### Componentes Tecnológicos

| Camada | Tecnologia | Detalhes |
|---|---|---|
| **Linguagem Backend** | Node.js (>= 18) | Execução via ES Modules (`"type": "module"`) |
| **Framework HTTP** | Express.js 4.21 | Roteamento REST, middlewares de segurança e fallback SPA |
| **Segurança & HTTP** | Helmet & CORS | Proteção de cabeçalhos e controle de origens |
| **Upload de Arquivos** | Multer | Processamento de uploads em memória (buffer, máx 20MB) |
| **Banco de Dados** | PostgreSQL (Supabase) | Extensão `pgcrypto`, tabelas relacionais, views e triggers |
| **Segurança de Dados** | Row Level Security (RLS) | Isolamento a nível de linha por `auth.uid()` em todas as tabelas |
| **Autenticação** | Supabase Auth | Gerenciamento de tokens JWT e sessões persistentes |
| **Armazenamento** | Supabase Storage | Bucket privado `work-files` com acesso por URLs assinadas |
| **Frontend** | Vanilla JavaScript (ESM) | Sem bundlers (sem Vite/Webpack); dynamic `import()` por rota |
| **Estilização** | Tailwind CSS (CDN) | Plugins de forms e container-queries |
| **Ícones & Tipografia** | Material Symbols & Inter | CDN Google Fonts |
| **Containerização** | Docker & Docker Compose | Multi-stage build com imagem `node:18-slim` não-root |
| **Deploy** | Docker / Portainer / Vercel | Arquivo `vercel.json` configurado para Serverless Function |

---

## 📁 3. Estrutura de Diretórios

```
job_da_facu/
├── .env                              # Variáveis de ambiente locais (não versionar)
├── .env.example                      # Template de variáveis de ambiente
├── .dockerignore                     # Exclusões para build Docker
├── .gitignore                        # Exclusões do Git
├── Dockerfile                        # Build multi-stage para containerização
├── docker-compose.yml                # Orquestração de containers local/produção
├── docker-compose.portainer.yml      # Stack otimizada para implantação no Portainer
├── vercel.json                       # Configuração de rotas e serverless na Vercel
├── package.json                      # Metadados e scripts do Node.js
├── server.js                         # Ponto de entrada do backend Express e SPA fallback
│
├── index.html                        # Tela de Login, Cadastro e Recuperação de Senha
├── app.html                          # Shell principal da SPA (Layout, Sidebar, Modais, Router)
├── reset-password.html               # Página de redefinição de credenciais
├── env.js                            # Fallback de credenciais públicas do Supabase (ignorado)
├── env.js.example                    # Exemplo de configuração pública
│
├── api/                              # Rotas do backend Express (/api/*)
│   ├── index.js                      # Agregador principal das rotas e health check
│   ├── auth.js                       # Endpoints auxiliares de autenticação
│   ├── dashboard.js                  # Métricas consolidadas e estatísticas
│   ├── files.js                      # Upload multipart e geração de URLs assinadas
│   ├── payments.js                   # CRUD de pagamentos e faturamento
│   ├── settings.js                   # Configurações globais e percentual de secretaria
│   ├── students.js                   # CRUD de alunos e vínculos
│   ├── team.js                       # Gestão de perfis e criação de usuários (admin)
│   ├── works.js                      # CRUD de trabalhos, Kanban, prazos e taxas
│   └── middleware/
│       └── auth.js                   # Validação de JWT e injeção de req.supabase
│
├── src/                              # Código-fonte do cliente (Frontend Modular ESM)
│   ├── services/                     # Integração com API e SDK do Supabase
│   │   ├── supabaseClient.js         # Inicializador do cliente Supabase (via /api/config)
│   │   ├── authService.js            # Login, logout, perfil e sessão
│   │   ├── dashboardService.js       # Consumo de métricas
│   │   ├── fileService.js            # Upload e downloads de arquivos
│   │   ├── paymentService.js         # Operações de pagamentos
│   │   ├── settingsService.js        # Operações de configurações globais do sistema
│   │   ├── studentService.js         # Operações de alunos
│   │   ├── teamService.js            # Operações de membros da equipe
│   │   └── workService.js            # Operações de trabalhos acadêmicos
│   │
│   ├── views/                        # Páginas/Telas carregadas dinamicamente
│   │   ├── dashboard.js              # Painel de métricas e prazos iminentes
│   │   ├── finance.js                # Painel financeiro, fluxo de caixa e taxa de secretaria
│   │   ├── meus-trabalhos.js         # Visão individual para alunos e acadêmicos
│   │   ├── profile.js                # Perfil exclusivo do usuário e credenciais
│   │   ├── settings.js               # Configurações globais, taxas e parâmetros
│   │   ├── students.js               # Gestão de alunos e instituições
│   │   ├── team.js                   # Gestão de membros da equipe e papéis
│   │   └── works.js                  # Quadro Kanban de trabalhos e modais de trabalho
│   │
│   └── utils/                        # Módulos utilitários compartilhados
│       ├── dateHelpers.js            # Formatação de datas e cálculo de prazos
│       ├── statusHelpers.js          # Badges, cores e ícones por status
│       └── uiHelpers.js              # Toasts, modais, loaders e formatação monetária
│
├── sql/                              # Scripts de banco de dados PostgreSQL
│   └── schema.sql                    # Definições de DDL, RLS, triggers e índices
│
└── stitch/                           # Referências de interface e layouts de design
    ├── dashboard_main_view/
    ├── finance_files_manager/
    ├── students_list/
    ├── team_management/
    └── works_kanban_board/
```

---

## 🗄️ 4. Modelo de Dados e Segurança (PostgreSQL)

O banco de dados utiliza o PostgreSQL gerenciado pelo Supabase com políticas rígidas de **Row Level Security (RLS)**.

```mermaid
erDiagram
    users ||--o{ profiles : "1:1 via id"
    profiles ||--o{ works : "academic_id"
    users ||--o{ students : "possui"
    students ||--o{ student_institutions : "possui múltiplas"
    students ||--o{ works : "vinculado a"
    works ||--o{ payments : "possui pagamentos"
    works ||--o{ files : "possui anexos"

    profiles {
        uuid id PK
        text full_name
        text avatar_url
        text role "admin | academico | secretaria | aluno"
        timestamptz created_at
    }

    students {
        uuid id PK
        uuid user_id FK
        text name
        text email
        text phone
        text course
        text institution
        text ava_login
        text ava_password
        text professor_regente
        text professor_mediador
        text notes
        timestamptz created_at
    }

    student_institutions {
        uuid id PK
        uuid student_id FK
        text institution_name
        text course
        text ava_login
        text ava_password
        text professor_regente
        text professor_mediador
        timestamptz created_at
    }

    works {
        uuid id PK
        uuid user_id FK
        uuid student_id FK
        uuid academic_id FK
        text title
        text subject
        text type
        text description
        date delivery_date
        text status "pending | in_progress | review | delivered | cancelled"
        numeric price
        numeric fee_percentage "padrão 10.00"
        boolean fee_10_paid
        boolean archived
        timestamptz created_at
    }

    system_settings {
        text key PK
        jsonb value
        text description
        timestamptz updated_at
        uuid updated_by FK
    }

    payments {
        uuid id PK
        uuid work_id FK
        numeric amount
        text payment_method "pix | credit_card | boleto | cash"
        text status "pending | partial | paid"
        date payment_date
        timestamptz created_at
    }

    files {
        uuid id PK
        uuid work_id FK
        text file_name
        text file_path
        timestamptz uploaded_at
    }
```

### Regras de RLS (Row Level Security)
- **`profiles`**: Leitura permitida para todos os usuários autenticados (`authenticated`). Alterações restritas ao próprio usuário ou operações administrativas.
- **`students`**: Cada usuário só pode visualizar e manipular alunos com `user_id = auth.uid()`.
- **`student_institutions`**: Acesso verificado através de join com a tabela `students` garantindo que `students.user_id = auth.uid()`.
- **`works`**: Isolamento garantido por `user_id = auth.uid()`.
- **`payments` & `files`**: Acesso controlado via verificação de propriedade do trabalho vinculado (`works.user_id = auth.uid()`).
- **Storage Bucket (`work-files`)**: Caminho do arquivo estruturado como `<user_id>/<work_id>/<file>`. As policies validam se `(storage.foldername(name))[1] = auth.uid()::text`.

---

## 👥 5. Perfis e Controle de Acesso (RBAC)

O sistema suporta quatro papéis fundamentais:

| Papel | Descrição | Permissões Principais |
|---|---|---|
| **`admin`** | Administrador Geral | Acesso irrestrito a todas as páginas, relatórios financeiros, alteração das configurações globais do sistema e taxa de secretaria, criação de membros na equipe via Service Role e gestão global. |
| **`secretaria`** | Gestão Operacional e Atendimento | Cadastro e manutenção de alunos, criação e acompanhamento de trabalhos, controle de pagamentos, ajuste da taxa de secretaria e liquidação das comissões. |
| **`academico`** | Redator / Especialista | Visualização dos trabalhos atribuídos a si (`academic_id`), atualização do status de produção, upload de arquivos e consulta de comissões próprias. |
| **`aluno`** | Estudante / Cliente | Acesso focado na tela *Meus Trabalhos*, acompanhamento do status do trabalho, download de arquivos finais e consulta de pagamentos. |

---

## 🔄 6. Ciclos de Vida e Fluxos Chave

### 6.1. Ciclo de Vida do Trabalho Acadêmico
```
[pending] ──────> [in_progress] ──────> [review] ──────> [delivered]
   │                    │                   │
   └────────────────────┴───────────────────┴───────────> [cancelled]
```
- **Pendente (`pending`)**: Trabalho cadastrado, aguardando início ou definição de dados.
- **Em Andamento (`in_progress`)**: Acadêmico responsável redigindo o conteúdo.
- **Em Revisão (`review`)**: Trabalho entregue para conferência metodológica e ortográfica.
- **Entregue (`delivered`)**: Concluído e disponibilizado ao aluno.
- **Cancelado (`cancelled`)**: Interrompido ou cancelado pelo cliente/administração.
- **Arquivamento (`archived`)**: Trabalhos finalizados podem ser arquivados para manter o Kanban limpo sem perder o histórico.

### 6.2. Taxa de Secretaria e Comissão Configurável
- **Parâmetro Global**: A porcentagem padrão da secretaria é mantida na tabela `system_settings` (`key = 'secretary_fee_percentage'`), com valor inicial de **10%**.
- **Histórico Preservado**: Cada trabalho armazena a coluna `fee_percentage`. Ao criar um novo trabalho, ele herda a porcentagem ativa naquele momento. Alterações subsequentes na taxa global configurada são aplicadas exclusivamente aos novos trabalhos, garantindo que o histórico e os cálculos prévios de repasses nunca sejam modificados retroativamente.
- **Liquidação**: O campo booleano `fee_10_paid` controla se a comissão foi repassada. A tela de Finanças permite auditar pendências e dar baixa com um clique.

---

## ⚙️ 7. Configuração do Ambiente e Execução

### 7.1. Variáveis de Ambiente (`.env`)

Crie o arquivo `.env` na raiz do projeto com base no modelo abaixo:

```env
# Configurações do Supabase
SUPABASE_URL=https://seu-projeto.supabase.co
SUPABASE_ANON_KEY=sua_chave_anonima_publica
SUPABASE_SERVICE_ROLE_KEY=sua_chave_service_role_privada

# Servidor Express
PORT=3000
NODE_ENV=development
CORS_ORIGIN=*
```

> [!WARNING]
> A chave `SUPABASE_SERVICE_ROLE_KEY` possui privilégios administrativos e **nunca** deve ser enviada para o frontend. Ela é utilizada exclusivamente no backend (`api/team.js`) para gerenciar contas de usuários.

### 7.2. Execução Local

```bash
# 1. Instalar dependências
npm install

# 2. Executar em modo desenvolvimento (recarregamento automático via Node --watch)
npm run dev

# 3. Executar em modo produção
npm start
```
Acesse a aplicação em `http://localhost:3000`.

### 7.3. Execução com Docker

```bash
# Subir container em segundo plano
docker-compose up -d --build

# Acompanhar logs
docker-compose logs -f app

# Encerrar containers
docker-compose down
```

---

## 🚀 8. Práticas e Convenções para Desenvolvimento

Ao colaborar ou solicitar alterações no código, siga rigorosamente estas diretrizes:

1. **Frontend Vanilla ESM Nativo**:
   - Todo módulo no frontend utiliza a sintaxe de ES Modules (`import`/`export`).
   - Importações relativas locais devem sempre conter a extensão `.js` (ex.: `import { getUser } from '../services/authService.js';`).
   - Não adicione bibliotecas externas que exijam ferramentas de build (Vite/Webpack) sem aprovação explícita.
2. **Backend e RLS Integrity**:
   - Todo endpoint no backend que necessita de autenticação deve aplicar o middleware `authMiddleware`.
   - Utilize sempre a instância `req.supabase` injetada pelo middleware nas consultas, pois ela propaga o token JWT do usuário e aciona o RLS do Postgres.
3. **Padrão de Resposta da API REST**:
   - Respostas de listagem devem retornar: `{ data: [...], count: number, page: number, limit: number }`.
   - Respostas de erro devem retornar HTTP status semântico (400, 401, 403, 404, 500) com corpo `{ error: 'Mensagem explicativa' }`.
4. **Manipulação de UI e Componentes Globais**:
   - Use `window.showToast(mensagem, tipo)` para feedbacks visuais (`'success'`, `'error'`, `'warning'`, `'info'`).
   - Use `window.openModal(titulo, htmlCorpo, htmlRodape)` e `window.closeModal()` para exibição de janelas de diálogo e formulários.
   - Utilize as funções auxiliares em `src/utils/` (`formatMoney`, `formatDate`, `getStatusBadgeHTML`, etc.) para garantir consistência visual.
5. **Idioma**:
   - Mantenha a interface do usuário, mensagens de erro e comentários de código em **Português do Brasil (pt-BR)**.

---

## 📝 9. Registro de Sessões e Estado Atual (Handover)

### Sessão Atual (03/11/2026):
- **Criação da Documentação Oficial**: Criado o arquivo `GEMINI.md` na raiz mapeando arquitetura, banco, diretórios e padrões.
- **Página Dedicada de Configurações**:
  - Criada view `src/views/settings.js` exclusiva para parâmetros globais da plataforma e taxa da secretaria.
  - Criada rota `/api/settings` no backend com validação de papéis (`admin`/`secretaria`) e persistência no Supabase.
  - Criado serviço frontend `src/services/settingsService.js` com cache e fallback seguro.
- **Página Exclusiva de Perfil**:
  - Criada view `src/views/profile.js` separada de configurações, mantendo exclusivamente dados pessoais, alteração de senha e credenciais.
- **Taxa de Secretaria Configurável & Histórico Preservado**:
  - Criada a tabela `system_settings` no PostgreSQL para salvar a taxa global (iniciando em 10%).
  - Adicionada a coluna `fee_percentage numeric(5,2)` na tabela `works`.
  - Eliminado todo cálculo hardcoded `0.1` ou `10%` em `finance.js`, `works.js`, `meus-trabalhos.js` e `api/works.js`.
  - A alteração da taxa global aplica-se automaticamente apenas aos novos trabalhos cadastrados, preservando rigorosamente o histórico e cálculos dos trabalhos anteriores.
- **Navegação e Permissões (RBAC)**:
  - Adicionados itens de navegação separados no menu lateral em `app.html` (`Perfil` e `Configurações`).
  - Ocultado o menu de configurações para `academico` e `aluno`.
- **Esquema de Banco de Dados**:
  - `sql/schema.sql` consolidado e 100% idempotente com RLS e `NOTIFY pgrst, 'reload schema'`.

### Próximos Passos Sugeridos para Sessões Futuras:
1. Validar a execução da migração no ambiente de Produção usando o script não-destrutivo.
2. Criar testes automatizados para as rotas da API em `api/settings.js` e `api/works.js`.
3. Expandir a página de configurações para novos parâmetros globais caso necessário (ex: formas de pagamento aceitas, notificações por e-mail).

