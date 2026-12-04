# 发布指南

目标：用户执行 `dsh plugin --profile web add dsh-phone-link` 即可按名称安装，同时被插件市场收录。

## 当前发布状态（2026-12-04）

- npm：`dsh-phone-link@0.1.0` 已发布，latest 指向 0.1.0，公开安装验证通过。
- GitHub 仓库：`https://github.com/mostcat1992-code/dsh-phone-link`（公开，分支 main，已设 dsh-plugin 等 topics）。
- dsh-plugin.org 收录 Issue：`https://github.com/dshplugin/dsh-plugin-hub/issues/1017`（待审核刷新）。
- awesome-dsh-plugins Curated PR：`https://github.com/cccakeee/awesome-dsh-plugins/pull/88`（合并后自动进入 deepseekharnessplugins.com 的 Curated 分类）。
- deepseekharnessplugins.com：已通过 `dsh-plugin` topic 进入自动收录路径（每日刷新，约 1–2 天出现）。
- 注意：npm 账户启用了 2FA，发布用 Granular Access Token（Bypass 2FA），该令牌 2027-01 失效；长期维护请改 GitHub Trusted Publishing。

## 1. 先锁定名称

npm 上的 `dsh-phone-link` 目前未被占用。尽快发布 `0.1.0` 占住名字：

```bash
npm whoami
npm publish --access public
```

发布后验证：

```bash
npm view dsh-phone-link version
```

推荐改用 GitHub Actions + npm Trusted Publishing，避免长期 token：在 npm 包页面 Settings → Trusted publishing 选择 GitHub Actions，填 owner / repo / workflow filename `release.yml`，勾选允许 `npm publish`。推送 `v*` 标签即自动发布。

## 2. GitHub 仓库

1. 新建公开仓库 `dsh-phone-link`（默认分支 `main`）。
2. 本工作区代码填入正确的 `repository` / `homepage` / `bugs` 字段后再推送。
3. 仓库 About：
   - 描述里包含 `DeepSeek Harness` 或 `dsh`，例如：`Link a phone app to a local DeepSeek Harness session through your own relay`.
   - Topics 必须包含：`dsh-plugin`、`deepseek-harness`、`dsh`、`cordis`、`remote`、`harmonyos`。
4. README 已包含可复制安装命令、权限说明、许可证和收录声明。

## 3. 发布前检查

```bash
npm run verify
npm pack --dry-run
```

确认 tarball 只包含 `lib/`、`cordis.patch.yml`、`README.md`、`CHANGELOG.md`、`LICENSE`、`docs/`，没有本地路径与凭据。

## 4. 中文显示名「远程助手」

DSH 原生插件列表**没有**官方的中文显示名字段，只显示英文模块名。中文名由社区生态提供，本仓库已备好三处声明：

1. `package.json`：`displayName: "远程助手"`、`dsh.displayName.zh/en`、`description` 中英双语。
2. `catalog.json`：`dsh-plugin-manager` 的 v1 目录源，用户注册后显示「远程助手」。注册方法见 README。
3. `data/plugins/mostcat1992-code__dsh-phone-link.yml`：awesome-dsh-plugin 收录条目，描述以「远程助手」开头。
   - 注意：文件名 = GitHub owner + `__` + 仓库名。若你的 GitHub 用户名不是 `mostcat1992-code`，改文件名与 `name` / `url` 字段。
   - 收录后市场卡片显示中文描述，但卡片标题仍是包名 `dsh-phone-link`（这是市场规则，不能改）。

## 5. 插件市场收录（真正的上架步骤）

`dshmarket` 只是市场界面，**不是投稿入口**。目录在 `awesome-dsh-plugin`，收录后站点、dshmarket、DSH 0.2.1+ 的 Discover 标签会同步出现。

1. GitHub 建公开仓库 `dsh-phone-link`，加 topic `dsh-plugin`，推送代码。
2. 仓库需**创建满 24 小时**才能被投稿 CI 接受。
3. Fork `awesome-dsh-plugin/awesome-dsh-plugin`，新建分支。
4. 只新增一个文件 `data/plugins/mostcat1992-code__dsh-phone-link.yml`（内容已在本仓库备好，按实际 owner 改名）。不要改 README，它由数据文件生成。
5. 提交 PR，标题 `Add dsh-phone-link`。CI 会检查 `dsh.bundle.patch`、仓库年龄、`dsh-plugin` topic、双语描述与站点构建。
6. 合并后通常当天或次日生效；后续发版无需重复提交。
7. 如果要进 Curated 列表，再单独向 `cccakeee/awesome-dsh-plugins` 的 `data/verified-plugins.csv` 提 PR。

其他目录（如 dsh-plugin.org）按各自模板提交即可。

## 6. pnpm 24 小时观察期（重要）

DSH 插件安装走 profile 内的 pnpm。pnpm 11 默认 `minimumReleaseAge = 1440` 分钟：

- npm 发布后 24 小时内，`dsh plugin add dsh-phone-link`（不带版本）可能装到旧版本或解析失败。
- 精确版本 `dsh plugin add dsh-phone-link@0.1.0` 不受限制。
- 插件市场的一键安装是不带版本的，因此发布后 24 小时内验证到旧版属于预期行为，不是发布失败。

## 7. 版本号策略

- PATCH：修复、文档、内部重构。
- MINOR：新增功能、新增配置键、新增存储键。
- MAJOR：删除/重命名存储键、改变默认行为或最低 DSH 版本。

## 8. 回滚

保留 GitHub Release 与历史 tag；用户可安装指定版本。npm 发布 72 小时内可 unpublish，或直接发布修复版本。配置键只增不减，避免回滚时需要迁移。
