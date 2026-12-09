# harmony-publish 发布工具

多项目 HarmonyOS 应用发布到华为 AppGallery Connect 的独立 Node 工具集。
单份源码,通过 `--project <key>` 区分项目;项目参数统一存于技能目录的
`projects.json`。

## 使用

每个工具都是独立 node 脚本,无需安装任何依赖或插件:

```bash
TOOLS=<skill>/tools/publish
node $TOOLS/agc-api.js --project <key> --action ensure-profile
node $TOOLS/configure-signing.js --project <key>
node $TOOLS/preflight.js --project <key>
node $TOOLS/build.js --project <key>
node $TOOLS/prepare-app-info.js --project <key>
node $TOOLS/upload-package.js --project <key>
node $TOOLS/prepare-version-basic.js --project <key>
node $TOOLS/complete-screenshots.js --project <key>
node $TOOLS/submit-complete.js --project <key> --confirm-submit true
node $TOOLS/version-inspect.js --project <key>
node $TOOLS/reports-export.js --project <key> --start YYYYMMDD --end YYYYMMDD
node $TOOLS/reports-export.js --app-id <id> --start YYYYMMDD --end YYYYMMDD --output-dir <dir>
```

完整流程、命令清单与 UI 边界见技能主文档
`.agents/skills/harmony-publish/SKILL.md` 与
`references/connect-api.md`。

`--project` 接受 projects.json 的 key、项目绝对路径或 displayName。
默认命令使用官方 Provisioning、Upload Management 和 Publishing API。
没有官方 API 的步骤(首次创建 APP ID、首次创建托管隐私协议、
年龄问卷、版本页必填三项)使用 `tools/` 下的 Playwriter 脚本。
