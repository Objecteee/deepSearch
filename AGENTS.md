# 仓库协作说明（Agent / 贡献者）

本文描述 **deepSearch / HackRadar** 在「爬取验证阶段」的目录约定、**何时抽取公共代码**，以及 **workspace 如何演进**。细则与 Cursor 规则互补：行为约束见 [`.cursor/rules/crawler-isolation.mdc`](.cursor/rules/crawler-isolation.mdc)。

---

## 1. 当前目标（阶段）

在投入 PRD 中的完整系统前，先验证 **各站点黑客松数据是否可稳定获取**；若某源不可行则尽早止损。因此 **按站点拆分爬虫、彼此不耦合** 优先于「大一统框架」。

---

## 2. 目录与隔离边界

| 路径 | 用途 |
|------|------|
| `crawler/<站点标识>/` | **唯一**允许放置该站点抓取逻辑的地方。内含自有 `package.json`、`tsconfig.json`（如用 TS）、`scripts/` 入口、`src/` 或等价源码。 |
| `crawler/<站点>/data/` | 该爬虫产出的数据（JSON 等）。**不要**写到仓库根目录的 `data/`。 |
| `crawler/<站点>/debug/` | 该爬虫的调试产物（HAR 片段、网络样例等）。**不要**写到仓库根目录的 `debug/`。 |
| `crawler/<站点>/node_modules/` | 该爬虫独立安装依赖；**不要**把站点专属依赖写进根 `package.json`。 |
| 根目录 `package.json` | **可选的薄编排**：仅用于从仓库根执行 `npm run crawler:<站点>`（内部为 `npm run … --prefix crawler/<站点> --`）。**不得**声明各站点爬虫的运行时依赖（如 `playwright`）。 |
| `readme.md`、PRD、`.cursor/` | 文档与编辑器规则，与具体爬虫无关。 |

根目录 **不应** 再出现业务爬虫源码（如根级 `src/mlh`、`scripts/fetch-*.ts`）；若发现遗留，应迁回对应 `crawler/<站点>/` 或删除。

---

## 3. 根目录 `package.json`、`package-lock.json`、`node_modules`

- **建议保留** 根级 `package.json` + `package-lock.json`：便于在仓库根执行一条命令调度子包（`npm run crawler:mlh -- --seasons=2026`），且符合 npm 对「可安装项目」的惯例。
- 根 `package.json` **无 `dependencies` / `devDependencies`** 时，根目录 `node_modules` 体积极小；若本地没有根脚本需求，**可删除根 `node_modules`**，需要时再在根执行 `npm install` 即可恢复。
- **Playwright / 浏览器二进制** 安装在各 `crawler/<站点>/` 内执行 `npx playwright install`（在该子目录下），与根目录无关。

---

## 4. 何时抽 `packages/`（公共层）

默认 **不抽**：先在各 `crawler/<站点>/` 内复制最小可运行逻辑，避免过早抽象。

在同时满足以下条件时再考虑新增 **`packages/<名称>`**（例如 `packages/crawler-shared`）：

1. **至少 2～3 个** 独立爬虫里出现 **相同且稳定** 的非站点逻辑（如：统一重试、限速、ISO 日期规范化、通用日志格式）。
2. 公共包 **只包含与具体站点无关** 的工具：不得 `import` 某个 `crawler/foo` 的业务模块；**禁止**公共包再依赖各站点（避免环与隐性耦合）。
3. 抽取后每个爬虫仍须 **可单独 `npm install` + `npm run …` 跑通**（公共包以 **workspace 依赖** 或 **固定版本 npm 包** 声明，见下节）。

**不要**放进公共包的内容：站点选择器、DOM 结构假设、某站 API 路径、与 Robots/条款相关的站点特例——这些应留在 `crawler/<站点>/`。

---

## 5. Workspace 怎么摆（演进建议）

**现状（推荐维持）**：无 `pnpm-workspace.yaml` / npm workspaces；每个 `crawler/<站点>` 为 **独立 npm 包**，在子目录内安装与运行。简单、隔离最强，最适合「分别调试、策略差异大」的阶段。

**以后若包数量增多**，可演进为 **pnpm workspace**（或 npm workspaces），例如：

```text
pnpm-workspace.yaml   # packages: ['crawler/*', 'packages/*']
packages/
  crawler-shared/     # 仅工具，无站点逻辑
crawler/
  mlh/
  <future-site>/
```

原则不变：

- **workspace 只解决安装与链接**，不替代「每站点独立目录 + 独立 data/debug」的边界。
- 新增站点仍优先 **复制最小模板** 到 `crawler/<新站点>/`，再按需引用 `packages/*`。

在引入 workspace 之前，无需在根目录添加 `workspaces` 字段；引入时应在本文档与根 `README`/`readme` 中同步说明安装命令（如 `pnpm install`）。

---

## 6. 与 Cursor 规则的关系

- [`.cursor/rules/crawler-isolation.mdc`](.cursor/rules/crawler-isolation.mdc)：面向编辑器的 **强制约定**（短、可扫描）。
- **本文件**：面向人类与 Agent 的 **背景与演进说明**（何时抽 common、workspace 策略、根目录文件含义）。

修改隔离策略时：**先改本文档与规则，再改目录结构**，避免口头约定与仓库不一致。
<!-- 已安装 skill: frontend-design -->
