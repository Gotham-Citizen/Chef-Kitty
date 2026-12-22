[English](README.md) | [中文](README.zh.md)

# Chef Kitty

一个由 AI 驱动的食谱推荐应用。输入你手头的食材，即可获得由 Groq LLM API 生成的定制食谱。支持英文、中文和西班牙文。

[![Demo](./media/demo-video.gif)](./media/demo.mp4)

## ▶️ 在线演示

<a href="https://chef-kitty.pages.dev/">
  <img src="./media/demo.png" alt="Chef Kitty 截图" width="600">
</a>

点击上方图片或[此处](https://chef-kitty.pages.dev/)体验！

## 快速开始

### 前置条件

- Node.js (v24+)
- Groq API 密钥（[在此申请](https://console.groq.com/keys)）

### 安装

```bash
npm install
```

在项目根目录创建 `.env` 文件：

```
VITE_API_URL=https://chef-kitty-proxy.myenglishnameisbennie.workers.dev
```

### 本地 Worker 配置

Groq API 密钥保存在 [Cloudflare Worker](https://dash.cloudflare.com/login) 中，不会暴露给客户端。

1. 进入 `worker/` 目录，创建 `.dev.vars` 文件：

```
GROQ_API_KEY=your_groq_api_key_here
```

2. 在本地启动 Worker：

```bash
cd worker
npx wrangler dev
```

3. 在项目根目录的 `.env` 中将 `VITE_API_URL` 设为 `http://localhost:8787`。

### 部署 Worker

```bash
cd worker
npx wrangler deploy
```

如果还没设置密钥，再执行：

```bash
cd worker
npx wrangler secret put GROQ_API_KEY
```

部署用的是你自己的 Cloudflare 账号，也就是托管 Pages 的那个账号。`npx wrangler login` 只需运行一次，它会打开浏览器。不需要其他账号，也不需要付费服务。Worker 使用 Durable Object（`RateLimiter`）实现限流。`worker/wrangler.toml` 已声明绑定和迁移，运行 `npx wrangler deploy` 会自动创建，无需额外步骤。

`worker/worker.ts` 里是 CORS 允许名单。调用 API 的每个来源都必须写在里面。当前列表是 `http://localhost:5173` 和 `https://chef-kitty.pages.dev`。站点来源变化时加一行，然后重新部署。开发服务器固定使用 5173 端口（`vite.config.ts` 中的 `server.strictPort`），5173 被占用时不会自动换到 Worker 不接受的端口；请先停掉占用 5173 的进程再启动。

### 部署应用

应用是部署在 Cloudflare Pages 上的静态 Vite 构建，地址为 <https://chef-kitty.pages.dev/>。Pages 项目名是 `chef-kitty`，已连接本 GitHub 仓库，所以每次推送到 `master` 时 Cloudflare 会自动构建并部署。不需要部署密钥。

Pages 项目中的设置（**Settings** → **Build**）：

- **Build command**：`npm run build`
- **Build output directory**：`dist`
- **Root directory**：留空
- **Node.js 版本**：24。如果项目使用较旧的构建镜像，在环境变量中加 `NODE_VERSION` = `24`。
- **环境变量**：`VITE_API_URL`，Production 和 Preview 都要设。

构建需要 `VITE_API_URL`，因为 `vite.config.ts` 缺少它会构建失败。构建会把 `VITE_API_URL` 的来源和两个菜品照片查询主机（`https://www.themealdb.com` 和 `https://commons.wikimedia.org`）写入 CSP 的 `connect-src`：

```
VITE_API_URL=https://chef-kitty-proxy.myenglishnameisbennie.workers.dev
```

`public/_headers` 会随构建进入 `dist/`，因此线上站点会发送安全响应头。

站点来源变化时，要把它加到 `worker/worker.ts` 的允许名单里，然后重新部署 Worker。否则响应里没有 `Access-Control-Allow-Origin`，浏览器会拦截请求。

连接到 Git 的 Pages 项目不接受 Wrangler 直传，所以本仓库没有 `npm run deploy` 脚本，CI 也没有部署步骤。CI 只做检查，部署由 Cloudflare 完成。

如果 `chef-kitty` 这个名字还被旧的直传项目占着，先删掉那个项目，再用同样的名字从 Git 新建一次，这样地址不会变。

### 本地运行

```bash
npm run dev
```

地址是 `http://localhost:5173`。如果 5173 已被占用，开发服务器会报错退出，而不会改用下一个端口，因为 Worker 允许名单只接受 5173 端口。生成食谱需要 Worker：用本地 Worker（`cd worker && npx wrangler dev`）或已部署的 Worker，并在 `.env` 中设为 `VITE_API_URL`。

### 构建生产版本

```bash
npm run typecheck
npm run build
npm run preview
```

## 脚本

| 命令                    | 作用                                        |
| ----------------------- | ------------------------------------------- |
| `npm run dev`           | 启动 Vite 应用                              |
| `npm run build`         | 生产构建                                                         |
| `npm run preview`       | 本地预览生产构建                            |
| `npm run typecheck`     | TypeScript 类型检查（不输出文件）           |
| `npm run lint`          | 对应用与组件运行 ESLint                     |
| `npm test`              | Vitest：应用、组件、无障碍与对比度测试      |
| `npm run test:coverage` | 运行同样的测试并生成 V8 覆盖率报告          |

## 测试

- 应用与组件测试使用 Vitest、Testing Library 和 jsdom，位于 `src/**/*.test.*` 与 `components/**/*.test.tsx`。
- `src/a11y.test.tsx` 用 axe-core 检查英文、中文和西班牙文界面：初始页面、建议列表、所有弹窗（历史、带标签的收藏、重复标签、食谱查看、收藏上限的提示与选择列表）、加载与错误状态、重复食材提示，以及跳转链接。jsdom 没有布局，所以该运行关闭了颜色对比度规则。
- `src/theme-contrast.test.ts` 直接读取 `styles/index.css` 中 `:root` 的令牌，文本低于 4.5:1 或图标低于 3:1 时测试失败。
- `src/dialog-layout.test.ts` 读取 `styles/index.css`，检查每个弹窗标题都为悬浮关闭按钮预留了内边距：食谱查看标题行的 `padding-right`，以及居中提示弹窗与收藏上限弹窗标题的 `padding: 0 calc(var(--touch-target-min) + var(--space-2))`。jsdom 没有布局引擎，因此该测试守卫的是让标题在窄宽度下避开关闭按钮的 CSS 规则。
- `src/csp.test.ts` 检查 `index.html` 中的 CSP meta 标签：脚本严格限制、插件禁止，图片只允许应用自身和菜品照片来源。
- `src/worker.test.ts` 测试 Cloudflare Worker：允许与不允许来源的 CORS 响应头、请求限制（最多 50 种食材、每种食材最多 100 个字符、请求体最多 16 KB）、限流（单个 IP 每分钟超过 10 次请求返回 429 并带 `Retry-After`），以及 Groq 错误响应不包含上游状态码。

## 持续集成

`.github/workflows/ci.yml` 在每次推送到 `master` 或发起 PR 时运行：安装依赖、类型检查、ESLint、应用测试、打印 API 地址、构建。该工作流不负责部署；部署由 Cloudflare Pages 项目完成。

构建步骤有 `VITE_API_URL` secret 时用它，没有时回退到线上 Worker 地址，所以没有 secret 也能通过 CI。

## 功能特性

- **食材自动补全** — 输入时从精选的三语食材列表（`src/ingredients.ts`）中显示建议，支持键盘导航；界面为中文时建议还会按拼音及首字母匹配（如输入 `qie` 或 `qr` 可匹配 `茄子`/`茄`）；无完全匹配时通过 Levenshtein 距离做模糊匹配，可容错拼写错误（如输入 `chiken` 会提示 `chicken`）
- **相似食材检测** — 使用 Levenshtein 距离计算相似度，添加新食材时若与已添加食材相似度 ≥ 0.8 会提示重复（如 `tomatos` 会被判定为与 `tomatoes` 重复）
- **AI 生成食谱** — 至少添加 4 种食材后，点击 **生成食谱**
- **食谱即时呈现、配图后台加载** — 食谱一经生成立即渲染，菜品照片在后台从 TheMealDB / Wikimedia Commons 异步查找，就绪后自动显示
- **食谱导出与分享（Markdown）** — 可将任意食谱导出为 `.md` 文件，或通过系统原生分享面板分享：平台支持时直接附加文件；在 Windows 上则会优雅降级为以文本+链接分享，或将 Markdown 复制到剪贴板
- **食谱历史** — 最近生成的 5 条食谱自动保存到 `localStorage`
- **收藏食谱** — 最多收藏 50 条食谱；收藏时会触发彩带与猫咪表情包庆祝动画 🎉
- **食谱标签与筛选** — 可为收藏的食谱添加、编辑、重命名和删除自定义标签（如 `快速`、`辣`），并通过标签进行筛选
- **重复检测** — 如果同一组食材已生成过食谱，可查看已有食谱或生成一份不同的
- **弹窗无障碍** — 所有弹窗共享一个 `<Modal>` 组件，具备 `role="dialog"`、Escape 关闭、焦点圈禁与焦点还原，并将背景页面标记为 `inert`；多层嵌套时仅最上层响应键盘
- **窄宽度下标题不遮挡** — 居中的提示弹窗与收藏上限弹窗标题为悬浮关闭按钮预留内边距，食谱查看标题行预留右内边距，标题不会与关闭按钮重叠。`src/dialog-layout.test.ts` 守卫这些 CSS 规则
- **默认无障碍** — 跳转链接、可见焦点环、44×44 触控目标、`aria-live` 状态与错误区域，以及三种语言的 axe-core 测试
- **三语界面与 AI 回复** — 界面跟随浏览器语言，AI 会使用你输入食材的语言回复

## 工作原理

1. 在表单中输入食材并添加到列表中（带自动补全建议）。
2. 当食材达到 4 种后，点击 **生成食谱**。
3. 应用将食材发送到 Cloudflare Worker（`worker/worker.ts`），该 Worker 将请求代理至 Groq API（`openai/gpt-oss-20b`），并使用严格模式（Structured Outputs）保证响应符合 JSON Schema。
4. AI 返回 Markdown 格式的食谱，立即渲染在页面上；匹配的菜品照片通过 `src/utils/dishImage.ts` 异步查找，就绪后显示。
5. 食谱会立即保存到历史记录——照片查找到后会补写进该条目；你可以收藏喜欢的食谱并随时查看。

## 技术栈

### 前端

- **TypeScript** — 应用、组件与 Worker 全程使用严格类型（`npm run typecheck`）
- **React 19** — UI 组件与 Hooks
- **Vite** — 开发服务器与构建工具
- **react-markdown** — 将 AI 返回的 Markdown 渲染为 HTML
- **pinyin-pro** — 中文食材自动补全的拼音与首字母匹配（如输入 `qie` 或 `qr` 可匹配 `茄子`/`茄` 条目）；词典 chunk 仅在界面语言为中文时按需加载
- **i18next + react-i18next** — 完整的国际化框架，支持浏览器语言检测；翻译文件位于 `src/utils/locales/{en,zh,es}/translation.ts`
- **Vitest + Testing Library + jsdom** — 单元与组件测试，包括弹窗焦点与 `inert` 行为
- **axe-core** — 英文、中文和西班牙文界面的无障碍检查，另有一个不依赖布局的颜色令牌对比度测试

### 后端 / 基础设施

- **Groq REST API** — AI 食谱生成，通过 `fetch` 直接调用 `openai/gpt-oss-20b`（`strict: true` JSON Schema，无需 SDK）
- **Cloudflare Workers** — 无服务器代理（Groq API 密钥不下发到客户端）
- **Wrangler** — Worker 的本地开发与部署
- **Cloudflare Pages** — 应用静态托管；`public/_headers` 设置响应头
- **GitHub Actions** — CI 检查：类型检查、ESLint、测试、构建

## 项目结构

```
├── index.html                  # HTML 入口
├── vite.config.ts              # Vite 配置
├── eslint.config.ts            # ESLint 扁平配置
├── tsconfig.json               # TypeScript 项目配置
├── styles/
│   └── index.css               # 全局样式
├── src/
│   ├── index.tsx               # React 挂载点
│   ├── App.tsx                 # 根组件（历史/收藏弹窗状态）
│   ├── types.ts                # 共享领域类型
│   ├── ai.ts                   # API 客户端（向 Worker 发起 fetch）
│   ├── ingredients.ts          # 三语自动补全食材列表
│   ├── a11y.test.tsx           # axe-core 检查（英、中、西）
│   ├── theme-contrast.test.ts  # 颜色令牌的 WCAG 对比度测试
│   ├── dialog-layout.test.ts   # CSS 检查：弹窗标题避开关闭按钮
│   ├── csp.test.ts             # CSP meta 标签检查
│   ├── worker.test.ts          # Worker 测试：CORS、请求限制、限流
│   └── utils/
│       ├── dishImage.ts         # 菜品照片查找（TheMealDB → Wikimedia Commons）
│       ├── i18n.ts             # i18next 初始化 + detectInputLanguage()
│       ├── levenshtein.ts      # Levenshtein 距离、相似度计算
│       ├── pinyin.ts           # 中文自动补全的拼音/首字母转换
│       ├── useLocalStorage.ts  # 基于 localStorage 的状态 Hook
│       ├── markdown.ts         # 规范化 AI Markdown 中的转义换行
│       ├── recipeShare.ts      # 下载与系统分享辅助函数
│       ├── reducedMotion.ts    # prefers-reduced-motion 辅助函数
│       └── locales/
│           ├── en/translation.ts   # 英文翻译
│           ├── zh/translation.ts   # 中文翻译
│           └── es/translation.ts   # 西班牙文翻译
├── components/
│   ├── Header.tsx              # Logo、标题、历史/收藏按钮
│   ├── Main.tsx                # 食材表单、状态与食谱逻辑
│   ├── IngredientsList.tsx     # 食材列表与"生成食谱"按钮
│   ├── KittyRecipe.tsx         # 食谱渲染组件
│   ├── Modal.tsx               # 共享无障碍弹窗组件（Escape、焦点圈禁、焦点还原）
│   ├── DialogCloseButton.tsx   # 弹窗共享悬浮关闭按钮
│   ├── PromptDialog.tsx        # 共享居中提示弹窗（重复检测）
│   ├── RecipesModal.tsx         # 历史/收藏食谱弹窗
│   ├── SavedLimitModal.tsx     # 收藏数量已满时的替换弹窗
│   ├── RecipeViewer.tsx        # 全屏食谱查看弹窗
│   ├── CelebrationEffect.tsx   # 彩带 + 猫咪表情包动画
│   ├── Icons.tsx               # 共享 SVG 图标
│   └── *.test.tsx              # 组件测试（Testing Library）
├── worker/                     # Cloudflare Worker API 代理
│   ├── worker.ts               # CORS 白名单、请求限制、限流、Groq 调用
│   ├── prompts.ts              # 系统/用户提示词模板（英中西文）
│   └── wrangler.toml           # Worker 名称、配置与 Durable Object 绑定
├── .github/workflows/
│   └── ci.yml                  # CI 检查（部署由 Cloudflare Pages 完成）
└── media/
    ├── chef_kitten.png         # Logo
    ├── demo.png
    ├── demo.mp4
    ├── demo-video.gif
    └── cat-meme/               # 庆祝动画使用的猫咪表情包（动画 WebP）
```

## 语言支持

应用会自动检测浏览器语言设置，在英文、中文和西班牙文之间切换。自动补全建议始终跟随浏览器/界面语言；AI 会根据你输入食材的语言回复（通过 `detectInputLanguage()` 检测）。

| 语言   | 界面检测                        | AI 回复检测                             |
| ------ | ------------------------------- | --------------------------------------- |
| 英语   | `navigator.language` 以 `en` 开头 | 食材匹配 `INGREDIENTS.en`；否则回退     |
| 中文   | `navigator.language` 以 `zh` 开头 | 食材中包含 CJK 字符                     |
| 西班牙文 | `navigator.language` 以 `es` 开头 | 食材含 `ñáéíóúü` 或匹配 `INGREDIENTS.es`；否则回退 |

AI 回复语言会优先根据食材文本判断：先看是否含 CJK 字符，再看是否含西班牙语专属字符，最后在西班牙语与英语食材词库之间投票。若食材无法识别或票数打平，则回退到界面语言。

如需添加新语言，请在 `src/utils/locales/` 下添加翻译文件，在 `src/utils/i18n.ts` 中注册，在 `src/ingredients.ts` 中补充对应语言的食材列表，并更新 `worker/prompts.ts` 中的提示词模板。

## 安全说明

Groq API 密钥保存在 Cloudflare Worker 中，作为 secret（`npx wrangler secret put GROQ_API_KEY`），本地则在 `worker/.dev.vars`。客户端只知道 Worker 的地址。`worker/worker.ts` 里是 CORS 允许名单：`http://localhost:5173` 和 `https://chef-kitty.pages.dev`。来自其他来源的请求拿不到 `Access-Control-Allow-Origin`，浏览器会拦截。

Worker 只接受 `POST` 和 `OPTIONS`，其他方法返回 `405`。请求体必须包含非空的 `ingredients` 数组，否则返回 `400`。请求最多包含 50 种食材，每种食材最多 100 个字符，请求体最多 16 KB；超出限制时返回 `400`（食材）或 `413`（请求体）。

Worker 还限制每个 IP 地址每分钟最多 10 次 `POST` 请求。每个 IP 的计数器保存在 Durable Object（`worker/worker.ts` 中的 `RateLimiter`，在 `worker/wrangler.toml` 中绑定）的存储中，因此所有 Worker 实例共享同一个计数，重启后计数也不会丢失。超出限制的请求返回 `429`、响应体为 `{"error":"Too many requests"}`，并带有 `Retry-After` 响应头。

## 安全响应头

应用托管在 Cloudflare Pages 上，它会将 `public/_headers` 中的内容作为 HTTP 响应头发送。构建时 Vite 会把该文件复制到 `dist/_headers`。线上站点会收到：

- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `X-Content-Type-Options: nosniff`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Content-Security-Policy: frame-ancestors 'none'`

`index.html` 仍用 `<meta>` 标签承载主要的 Content-Security-Policy（`default-src`、`script-src`、`img-src`、`connect-src` 等）。`vite.config.ts` 会在构建时把其中的 `connect-src` 改写为 `'self'`、`VITE_API_URL` 的来源和两个菜品照片查询主机（`https://www.themealdb.com` 和 `https://commons.wikimedia.org`），静态的 `_headers` 文件做不到这一点。在开发模式下，开发服务器只额外加上 `ws:` 和 `wss:` 用于热更新。meta 标签无法设置 `frame-ancestors`，所以该指令放在 `_headers` 中。浏览器会同时应用两条策略，任一策略拦截即拦截。

可随时检查线上响应：

```bash
curl -sI https://chef-kitty.pages.dev/ | grep -iE 'content-security-policy|strict-transport|x-content-type|permissions-policy|referrer-policy'
```

### 点击劫持防护与剩余风险

`frame-ancestors 'none'` 会阻止其他网站把页面放进框架。`src/index.tsx` 还会检查 `window.top !== window.self`，在框架内不渲染应用。这是第二道防护，用于托管平台丢弃该响应头的情况。应用是用 JavaScript 渲染的单页应用，所以这种框架是空白的，没有可点击的内容。

响应头才是安全边界，客户端检查只是备份：

- 关闭 JavaScript 的浏览器只会显示空白页，没有点击劫持目标。该防护依赖这一点。
- 该防护是客户端代码，不保护非 HTML 文件；以后新增不依赖 JavaScript 的页面时，也必须加上同样的检查。
- 应用没有登录、支付或账号删除功能。现实中的滥用主要是诱导用户在隐形框架中点击「生成食谱」（消耗 API 配额）或「分享」/「下载」。风险低，但不是零。
- HSTS 的 `includeSubDomains` 只覆盖发送该头的域名下的子域名。在 `chef-kitty.pages.dev` 上它只覆盖该域名。若要覆盖自己的子域名，请为 Pages 项目绑定自定义域名。
