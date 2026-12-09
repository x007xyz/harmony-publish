---
name: harmony-publish
description: >
  发布 harmony 项目到 华为应用市场 (AppGallery Connect) 使用，包含 新项目发布、
  原有项目更新，支持 flutter ohos 和 harmony 原生项目。
  覆盖完整发布流程:项目注册与配置、AGC APP ID + Release Profile + 签名、带官方
  校验的 release 构建、商店截图、应用信息(分类/标签/图标)、版本草稿(国家/文案/
  截图/年龄分级/隐私托管/联系方式)以及最终提交。优先使用华为官方
  Provisioning、Upload Management 与 Publishing API；仅对未开放接口、人工验证
  和首次配置使用 AGC 控制台自动化。

  不适用于:修改应用本身、从零撰写商店文案(应从应用实际功能出发起草)、
  或非 HarmonyOS 目标。
---

# HARMONY 应用发布 (AppGallery)

将 HarmonyOS 应用(原生 `AppScope/` 布局 或 带 `ohos/` 子目录的 Flutter 项目)
端到端发布到华为 AppGallery Connect (AGC)。

## 技能目录结构(单份源码,不再逐项目复制)

```
harmony-publish/
├── SKILL.md                  # 本文档
├── projects.json             # 项目注册表模板:每个应用的全部 AGC 参数(路径用 <HARMONY_ROOT> 占位,按本机环境填写)
├── secrets/                  # AGC Service Account 凭据(不随仓库分发;用 --credential 传入)
│   └── private.json          #   自行创建:开发者级 Service Account 密钥
├── references/
│   └── category-ids.json     # 官方分类/标签 ID 全量字典(26 二级分类+269 标签,中英对照)
├── certs/                    # 共享签名证书(不随仓库分发;自行放置)
│   ├── release.p12           #   签名密钥库
│   ├── release.cer           #   发布证书
│   ├── release.csr
│   └── material/             #   密码解密密钥材料(必须与 p12 同目录,hvigor 解密依赖)
├── tools/                    # 通用工具脚本(唯一副本,参数化)
│   ├── configure-release-signing.mjs   # node ... --project <根> [--target] [--profile]
│   ├── version-node.py                 # python3 ... --project <ohos|根> check|set
│   ├── publish/                       # AGC 官方 API/本地构建发布工具(独立 node 脚本)
│   ├── app-id/                        # APP ID 创建:AI 预生成参数 + Playwriter 一次性执行
│       ├── package.json               # 依赖 playwriter/playwright-core(无浏览器二进制)
│       └── create-app-id.mjs          # 幂等创建 APP ID(填表/项目/开放能力/验证 appId)
│   └── submit-check/                   # 版本页必填三项:发布国家所有/资费其它/个人信息否
│       ├── package.json               # 依赖 playwriter/playwright-core(无浏览器二进制)
│       └── submit-check.mjs           # 一次设置+保存+必填警告校验(已提交版本自动跳过)
│   └── age-rating/                     # 年龄分级问卷:AI 生成答案 + Playwriter 一次性执行
│       ├── package.json                # 依赖 playwriter/playwright-core(无浏览器二进制)
│       └── submit-rating.mjs           # 抓题目/作答/验证/提交(必须主菜单「版本信息>准备提交」进入)
│   └── privacy-agreement/              # 托管隐私协议:AI 生成参数 + Playwriter 一次性执行
│       ├── package.json                # 依赖 playwriter/playwright-core(无浏览器二进制)
│       ├── generate-copy.mjs           # 自动生成协议文案 JSON(供 AI 审核润色)
│       └── create-agreement.mjs        # 连接运行中的 Chrome,一次性完整创建协议
└── tools/
    ├── publish/              # 独立 node 发布工具(唯一副本,多项目 --project 驱动)
```

所有 API/local 工具都是独立 node 脚本,直接执行:
`node <skill>/tools/publish/<命令>.js --project <key>`,
`--project` 接受 projects.json 的 key、项目绝对路径或 displayName。
没有 opencli 依赖,也没有浏览器回退命令。

## 前置条件（每个会话检查一次）

仅负责检查**宿主开发环境与工具链**是否安装可用，不涉及任何业务、签名或账号凭据。

### 检查项清单
1. **DevEco Studio 工具链**: `/Applications/DevEco-Studio.app`（包含 `hvigorw`、`ohpm`、`hap-sign-tool`）。
2. **Node.js 运行时**: Node.js 18+ 环境。
3. **Chrome 浏览器**: 用于自动化访问 AGC 控制台补全未开放 API。
4. **Playwriter / CDP Relay 服务**: 连接 Chrome 登录态，端口 `19988`（`playwriter-relay.mjs`）。

### 状态输出规范
每次检查时，必须向用户输出结构化清单：
- **全部就绪**: 所有项标记 `[Y]`，并提示工具链已准备就绪。
- **存在缺失**: 缺失项标记 `[N]`，并在下方紧随缩进输出具体的安装/启动方式。

输出格式示例：
```css
DevEco Studio [Y]
Node.js [Y]
Chrome 浏览器 [Y]
PlayWriter [N]
	安装与启动方式:
	cd <skill>/tools && npm install
	nohup node playwriter-relay.mjs > /tmp/playwriter.log 2>&1 &
```

---

## 阶段 A — 账号级凭据与配置（每个新环境一次）

负责当前开发环境与华为开发者账号相关联的**身份凭据、签名资产与全局默认项**检查及持久化。跨项目共享，存入技能目录下的 `config.json`（不随仓库分发）。

### 检查项清单
1. **AGC Service Account 凭据**: `secrets/private.json` 或 `HUAWEI_AGC_SERVICE_ACCOUNT` 环境变量（详见 [Connect API 路由](references/connect-api.md)）。
2. **共享 Release 签名证书**: `<skill>/certs/release.p12` + `release.cer`（含同目录 `material/` 解密材料，不可分开移动）。
3. **签名密码来源**: 指向包含 release 签名密码的 `build-profile.json5` 文件路径（如 `AIMosaic/build-profile.json5`）。
4. **默认审核人联系方式**: 姓名、手机号（默认 `13800000000`）、邮箱（默认 `review@example.com`）。
5. **Harmony 项目根目录**: `harmonyRoot`，用于替换 `projects.json` 中的 `<HARMONY_ROOT>` 占位符。

### 状态输出规范
与前置条件一致，严格按 `[Y]` / `[N]` 格式向用户汇报就绪状态：
- **全部就绪**: 所有项标记 `[Y]`，提示账号级凭证已完备。
- **存在缺失**: 缺失项标记 `[N]`，并在下方缩进说明获取方式或在 `config.json` 中的配置指引。

输出格式示例：
```css
AGC Service Account 凭据 [Y]
共享签名证书 [Y]
签名密码来源 [N]
	配置方式: 请在 <skill>/config.json 中指定 signingPasswordSource 路径，或提供包含密码的 build-profile.json5
默认审核人联系方式 [Y]
Harmony 项目根目录 [Y]
```

**首次配置规则**:
每次新环境首次使用本技能时，检查上述项目。若有缺失，一次性向用户询问未就绪信息，并写入技能目录的 `config.json`（gitignore 排除，不随仓库分发）。已存在 `config.json` 且校验通过时直接读取，不再重复询问；用户主动要求修改时更新。

```json
{
  "reviewContact": {
    "name": "开发者",
    "phone": "13800000000",
    "email": "review@example.com"
  },
  "harmonyRoot": "/path/to/harmony",
  "signingPasswordSource": "/path/to/AIMosaic/build-profile.json5",
  "credentialPath": "/path/to/secrets/private.json"
}
```

询问清单(一次问完,不要挤牙膏):

1. **审核人联系方式**(姓名/手机/邮箱)—— 发布时写入
   `release/appgallery.metadata.json` 的 `reviewContact`,由官方 API 直接设置。
   用户不提供时用占位符,并明确告知"发布前必须替换为真实信息"。
2. **Harmony 项目根目录**(`harmonyRoot`)—— 用于替换 `projects.json` 中的
   `<HARMONY_ROOT>` 占位符。用户不提供时保留占位符,按项目逐个填写。
3. **签名证书密码来源**(`signingPasswordSource`)—— 指向包含签名密码的
   `build-profile.json5` 文件路径(configure-release-signing.mjs 读取)。
4. **AGC Service Account 凭据路径**(`credentialPath`)—— 指向用户自备的
   `secrets/private.json`;也可用 `HUAWEI_AGC_SERVICE_ACCOUNT` 环境变量替代。

**持久化规则**:
- `config.json` 写入技能目录根(`<skill>/config.json`),加入 `.gitignore`。
- 每次会话开始检查:存在则读取,缺失则询问。
- 用户提供的信息只用于本技能运行,不写入任何随仓库分发的文件。
- 审核人联系方式等敏感信息不得出现在 `projects.json`、`SKILL.md` 或任何
  提交到 git 的文件中。

**账号级信息与项目级信息的边界**:
- `config.json` 只存跨项目共享的信息(审核人、根目录、密码来源、凭据)。
- 项目专属信息(appName、包名、分类、问卷答案、协议内容)一律写入项目
  `projects.json` 条目和 `<projectRoot>/release/` 下的 JSON,不进 `config.json`。

## 项目形态很重要

- **原生 HarmonyOS 项目**(根目录有 `AppScope/`、`build-profile.json5`):
  命令传入项目根目录。
- **Flutter 项目**(HarmonyOS 代码位于 `ohos/` 下):`--project` 传项目根目录,
  工具自动用 `<根>/ohos` 作为构建目录。版本号由 `flutter-hvigor-plugin` 从
  `ohos/local.properties` 覆盖(`flutter.versionCode` / `flutter.versionName`),
  `tools/version-node.py` 会同步两者。

## 阶段 B — 项目信息采集与核验

本阶段根据应用是**新项目（首次发布）**还是**已有项目（版本更新 / 重新提审）**进行严格区分。

---

### B1 — 新项目（首次发布：全量采集与生成）

**新项目必须一次性完成全量资产采集与分析生成，全部落盘后再进入阶段 C，严禁在执行发布过程中反复询问。**

#### 采集与生成清单：
1. **项目地址** (`projectRoot`)：用户提供路径，校验 `AppScope/` 或 Flutter `ohos/` 结构。
2. **应用基础信息**：
   - `appName`/`displayName`：须与 `EntryAbility_label` 一致，≤15 汉字。
   - `bundleName`：惯例 `com.jakecoder.<项目名>`，**严禁使用 `com.example`**。
   - `agcProjectName`：新建 APP ID 归属的项目名。
   - `category`/`tags`：查阅 `references/category-ids.json` 匹配二级分类和标签 ID。
3. **年龄分级问卷答案**（生成 `release/age-rating-answers.json`）：
   - AI 分析代码功能、权限与第三方依赖，完整遍历 41 题树结构。
   - 禁止盲目全选「否」，如实展开条件子题并由用户确认。
4. **托管隐私协议**（生成 `release/privacy-agreement.json`）：
   - AI 读取权限、存储、网络与 SDK，按真实行为生成 11 个章节的结构化表单，禁止空章节。
   - 生成后提交用户确认。
5. **商店截图与图标**：
   - 手机竖屏截图（1080x1920，至少 3 张）+ 平板截图（1280x1920，可选）。
   - 应用图标：必须 1024x1024 单层无圆角 PNG。
6. **审核人联系方式**：从阶段 A `config.json` 读取，写入 metadata 的 `reviewContact`。

#### 新项目状态输出规范：
```css
项目路径与包名规范 [Y]
应用基础信息与分类 [Y]
年龄问卷答案生成 [Y]
托管隐私协议生成 [Y]
商店截图与图标 [N]
	补充方式: 需在 release/screenshots/ 准备 1080x1920 手机截图至少 3 张
```

---

### B2 — 已有项目（版本更新 / 重新提审：增量变更与版本推进）

**已有项目大部分档案已存在于 AGC 与 projects.json，核心是推进版本号、准备更新说明，并检查物料是否发生实质变更。**

#### 检查与增量清单：
1. **版本号递增（核心必做）**：
   - 运行 `python3 tools/version-node.py check --project <path>` 检查。
   - 递增 `versionName` 与 `versionCode`。**Flutter 项目必须自动双向同步 `ohos/local.properties` 与 `app.json5`**（构建时读 local.properties，二者不一致会导致构建失败）。
2. **更新说明（Release Notes，必做）**：
   - 准备本次发布的版本更新文案（`zh-CN` 说明），写入 metadata `releaseNotes`。
3. **资产复用与变更核验（按需）**：
   - **隐私协议（变更必重新创建）**：
     * **用户名 / 开发者主体名 / 应用名变更**：若用户修改了开发者用户名/主体名称，或更新了应用名，**托管隐私协议必须重新创建**！因为协议抬头、正文经营主体与联系信息均绑定用户名与应用名，不更新会被 AMIS 审核拦截（报 `privacy app name is not same with app name` 或主体信息不符）。
     * **权限/数据收集行为变更**：若新增敏感权限或第三方 SDK，也需重新生成。
     * **若均无变更**：直接复用已生效的 `privacyAgreementId`，**禁止重复生成与提交**。
     * **重建必须走完整闭环**：切勿用 update 传精简 JSON，必须走 `create-agreement.mjs --force` 重建 -> 回写 metadata -> `submit` 生效 -> 重跑 `prepare-app-info` 绑定。
   - **年龄问卷**：检查核心内容与受众是否有重大调整。若无变更，直接复用已有评级结果。
   - **商店截图**：若无重大 UI 升级，直接沿用已有截图。

#### 已有项目状态输出规范：
```css
项目注册信息 (projects.json) [Y]
版本号递增 (version-node.py) [Y]
更新说明 (Release Notes) [N]
	补充方式: 请提供本版本更新说明文案 (写入 metadata.releaseNotes.zh-CN)
隐私协议复用检查 [Y]
年龄分级复用检查 [Y]
商店截图复用检查 [Y]
```

---

### 落盘物料基准（阶段 B 完成标志）
无论新旧项目，只有满足以下检查项后方可进入阶段 C：
- `projects.json` 条目完整且有效。
- `<projectRoot>/release/appgallery.metadata.json`（含版本、分类、截图路径、审核联系人）。
- 新项目具备 `age-rating-answers.json` 与 `privacy-agreement.json`。
- 本地构建环境与 Chrome 准备就绪。

## 阶段 C — 执行发布

**本阶段所有输入都来自阶段 A/B 已保存的配置；执行过程中不再向用户询问业务内容，只在不可逆操作（最终提交）和系统级错误时联系用户。**

### 发布流水线分支矩阵

| 步骤环节 | 新项目（首次发布） | 已有项目（版本更新 / 重新提审） |
|---|---|---|
| **1. APP ID 确认** | 调 `resolve-app-id`，不存在则用 Playwriter `create-app-id.mjs` 在 AGC 创建 | **跳过**（已有 appId，直接读取配置） |
| **2. Profile & 签名** | `ensure-profile` + `download-profile` + `configure-signing.js` | 验证 Profile 有效性（未过期直接复用） |
| **3. Release 构建** | `version-node.py` 校验 -> `preflight.js` -> `build.js` -> `artifact.js` | `version-node.py` 严格校验版本号递增 -> 构建 |
| **4. 软件包上传** | `upload-package.js`（大包 5 分钟超时保护） | `upload-package.js` 上传新版本包 |
| **5. 托管隐私协议** | Playwriter `create-agreement.mjs` 创建 -> 接口/脚本生效 -> 记录 ID | **通常跳过**（直接继承；但若**更新了用户名/开发者主体名/应用名/权限**，必须触发强制重建闭环） |
| **6. 年龄分级问卷** | Playwriter `submit-rating.mjs` 完整答题提交 | **完全跳过**（直接继承已有评级） |
| **7. 应用信息配置** | `prepare-app-info.js`（上传图标、绑定分类、隐私协议与联系人） | **按需更新**（若图标/分类无改动可跳过） |
| **8. 版本草稿与必填项** | `prepare-version-basic.js` + `submit-check.mjs`（确认国家/资费/个人信息） | `prepare-version-basic.js`（写入新 Release Notes）+ `submit-check.mjs` |
| **9. 最终提审** | `submit-complete.js` | `submit-complete.js` |
| **10. 状态收尾** | 更新 `项目清单.md`（标记为 `⏳ 审核中`） | 更新 `项目清单.md`（同步新版本号与状态） |

---

### 第 1 步 · Provisioning API + release 构建

```
TOOLS=<skill>/tools/publish
node $TOOLS/agc-api.js --project <key> --action status
node $TOOLS/agc-api.js --project <key> --action resolve-app-id
node $TOOLS/agc-api.js --project <key> --action ensure-profile
node $TOOLS/agc-api.js --project <key> --action download-profile
node $TOOLS/configure-signing.js --project <key>   # 绑定 certs/release.p12/.cer + profile 为 "release" 产品
node $TOOLS/preflight.js --project <key> --metadata release/appgallery.metadata.json  # 必须无拦截项
node $TOOLS/build.js --project <key>      # ohpm install + hvigor assembleApp release + 官方校验
node $TOOLS/artifact.js --project <key>   # APP 签名/bundle/版本/sha256
```

若 `resolve-app-id` 确认应用不存在，Publishing API 官方不支持创建应用；此时用
**Playwriter 脚本一次性创建 APP ID**（参数由 AI 预生成，连接运行中的 Chrome）：

```
node tools/app-id/create-app-id.mjs --project <key> [--app-name <名称>] [--bundle-name <包名>] [--project-name <项目名>] [--capabilities <能力,能力>]
```

流程：检测包名已存在则跳过（幂等）→ 新建 → 填应用名称/包名/应用分类 → 下一步 →
应用所属项目（输入新项目名 → 确认）→ 开放能力页（默认全部不勾选；`--capabilities`
按名勾选）→ 保存 → 回列表验证输出 `appId`。注意：确认后后端即异步创建 APP ID，
保存按钮可能延迟启用，脚本以**列表出现为准**。前置条件：Chrome 已装 Playwriter
扩展并连接、已登录 developer.huawei.com。

不得优先调用控制台私有接口或模拟点击来替代已开放的 Provisioning API。

`ensure-profile` 默认不写入“受限 ACL 权限”。仅当应用已经申请并获批对应权限且
明确提供 ACL 名称时才扩展 API 请求；不得猜测或把 ACL 当作普通 release 签名的
前置条件。

### 开放能力(create-app-id 时确认,默认全部不勾选)

**APP ID 创建后必须回写配置**:把 `create-app-id.mjs` 输出的 `appId` 写回
`projects.json` 对应条目。后续 API/UI 命令全部从配置读取,不依赖浏览器会话状态。

创建 APP ID 后 AGC 会进入"开放能力"页。**必须与用户确认是否开通,默认全部不
勾选直接保存**。若用户需要某能力,用 `--capabilities <名称,名称>` 重跑
create-app-id(命令会按名称勾选后保存)。当前 AGC 开放能力清单(名称可能随
控制台更新):

- 待机屏保卡片、优先通知、背板透明卡片、锁屏卡片
- 认证服务、云存储、云托管
- 运动健康服务、WearEngine、接续服务

命令输出能力勾选状态(`capabilities` 数组);页面无确认按钮或能力无法读取时
会报错列出当前列表,交由用户决策。

继续前需修复的 preflight 拦截项:1024x1024 正方形
`AppScope/resources/base/media/app_icon.png`、商店截图(见第 4 步)、release 签名。

**图标来源优先级**:
1. `design/icon/export/`(或 `concepts/`)已有图标概念稿 → 从
   `design/icon/concepts/` 中挑选,询问用户选择哪个方案。
2. 无任何图标概念稿(即 `design/icon/` 下为空或不存在) → 加载 **image-gen
   skill** 先生成**多种风格**的图标概念稿(存 `design/icon/concepts/<风格>/`),
   展示给用户选择,确认后再导出 1024x1024 到 `AppScope/resources/base/media/app_icon.png`。

**图标生成铁律(2026-08-14,banzhuren 教训)**:
- **禁止白色边框/白色边缘**:AI 生成图标常自带白框白边,手机系统会按圆角/圆形
  遮罩裁切,白边在桌面上表现为难看的白框。生成描述必须显式要求「背景铺满到四边,
  无边框」;生成后用 `look_at`/`vision_chat` 验证边缘无白;仍带白边则用
  `--reference` 重生成无边框版,或用 PIL 裁剪白边后放大。
- **主体置于中心安全区**:粉笔手绘等细节型图标,内容应控制在画面中央约 70% 区域内,
  四边留出背景色留白,避免被系统圆角裁到主体。
- **导出全平台**:确认方案后除鸿蒙 `AppScope/resources/base/media/app_icon.png` 外,
  必须同步导出 Android `mipmap-*/ic_launcher.png`(48/72/96/144/192)、iOS
  `AppIcon.appiconset`(20/29/40/60/76/83.5/1024 各 @1x-3x)、macOS
  `app_icon_{16..1024}.png`、Web `icons/Icon-{192,512,256}.png` +
  `favicon.png`(Flutter 模板全平台图标默认是 Flutter Logo,漏换必被驳回)。

### 第 2 步 · Upload/Publishing API 优先

通过 Upload Management API 上传 APP、图标、截图，再用 Publishing API
关联文件、更新应用信息与多语言文案：

```
node $TOOLS/prepare-app-info.js --project <key>     # 官方 API:应用信息/语言/图标
node $TOOLS/app-info-status.js --project <key>      # 官方 API:读取状态
node $TOOLS/upload-package.js --project <key>       # 官方 API:上传并关联 APP
node $TOOLS/prepare-version-basic.js --project <key> # 官方 API:国家/文案/审核信息
```

分类/标签 ID 一律从官方附录字典获取，**不需要 UI 登记**：
`references/category-ids.json`（26 个二级分类 + 269 个标签的中英文对照，抓自官方
「应用游戏分类」附录页，用已发布项目的 ID 验证过）。注册项目时 AI 直接读字典，
按 `category`/`tag` 中文名匹配 `byZh` 映射，将数字 ID 填入 projects.json 的
`harmonyChildType`/`kindMainTag`。中文名在字典中不存在时（如「效率」「班级管理」），
AI 选官方最贴切的标签并同步更新 projects.json 文本。只有 API 明确拒绝当前字段时
才人工在控制台排查，并记录原因。应用名取自包 label，
必须与 `EntryAbility_label` 一致。

### 第 3 步 · 商店截图

截图在阶段 B 已由用户提供路径或由 AI 查找确认;执行本步时只按 metadata 里
已保存的 `screenshots`/`screenshotsTablet` 绝对路径上传,不再临时搜索目录。
阶段 B 需要生成截图时,来源按以下优先级,满足任一即停:

1. **已有截图直接使用**: `design/screenshots/final/` 下已有 `NN-<功能>.png`
   (1080x1920)时直接用,把绝对路径写入 `release/appgallery.metadata.json` 的
   `screenshots`。
2. **测试截图兜底**: 没有商店截图时,优先使用 **Golden 测试截图**
   (`test/goldens/` 或 `design/screenshots/` 根层级)或 **e2e 真机截图**
   (`qa_shots/e2e/`)。尺寸不是 1080x1920 的,先转换尺寸
   (居中+模糊背景填充)到 `design/screenshots/final/`。
3. **AI 生成(以 App 截图为参考)**: 测试截图没有或不够精美时,加载 **image-gen
   skill**,以 App 截图(Golden/e2e 测试截图,或 `design/screenshots/source/`
   素材)为**参考图**(`gemini-image-gen "描述" -o 路径 --reference <App截图>`),
   生成符合商店要求的介绍图(9:16 1080x1920、内容填满画面、突出核心功能),
   存 `design/screenshots/generated/`,被采用的版本复制到
   `design/screenshots/final/`。

人工精修(可选,用于替代/补充 AI 生成、保证内容填满画面):
1. `flutter build web --release`(Flutter 项目)+ 本地服务 `build/web`
   (`python3 -m http.server 8899`),或运行 macOS 构建。
2. 用浏览器自动化驱动:设置视口 `540x960`、DPR 2
   (= 1080x1920,AGC 推荐的 9:16 尺寸),点击 Flutter web 语义占位中的
   "Enable accessibility",再通过 a11y 树点击底部导航 tab;填写计算器
   份数输入框;逐个 tab 截图。
3. 客观校验:OCR(macOS Vision + Swift 脚本)+ 像素分析
   (底部留白 < 画面高度 3%;内容贯穿全高;无内部零内容段 > 20%)。
   若画面大面积空白则用更窄的视口重截。内容稀疏页面(列表项较少)可接受,
   但需向用户说明。
4. 更新 `release/appgallery.metadata.json` 中的 `screenshots` 为绝对路径(阶段 B 已完成)。

**设备素材（手机+平板，全部走官方 Upload API）**：
- 手机(deviceType=4)：竖屏 `1080x1920`(9:16),showType=0
- 平板(deviceType=5)：竖屏 `1280x1920`(2:3),showType=0 —— **处理方式不变**:
  用与手机**同一套内容图**转换尺寸(居中+模糊背景填充),存 `design/screenshots/tablet/`
- 图标:同一张 `app_icon.png`(1024x1024)同时关联 deviceType=4 和 5
- 上传:`complete-screenshots` 手机用 `metadata.screenshots`,平板用
  `metadata.screenshotsTablet`(--device-type 5 时读取);`prepare-app-info`
  负责图标双设备关联

**发布国家或地区**:默认**所有国家或地区**(页面勾选「所有国家或地区」;
API `publishCountry` 用 `OTHER` 表示自动分发到全部及未来新增国家)。
`metadata.releaseCountries` 写 `["OTHER"]`。

### 第 4 步 · 版本草稿(API 优先)

```
node $TOOLS/complete-screenshots.js --project <key> # 官方上传/文件 API
node $TOOLS/screenshot-status.js --project <key>    # 官方查询 API
node $TOOLS/set-app-info-phone-only.js --project <key> # 官方应用信息 API
# 年龄分级: 见下方 Playwriter 脚本流程（不配置 API Client, 全部走 UI）
```

年龄分级问卷：**Playwriter 脚本一次性完整执行**（全部 UI 路径，不做 API Client）。
问卷作答必须在 AGC 网页完成（华为明确不做问卷 API）。阶段 B 已确认并保存
`release/age-rating-answers.json`，本步直接使用，不再生成或询问：

```
node tools/age-rating/submit-rating.mjs --project <key> --stage submit --answers release/age-rating-answers.json
```

`--answers` 必传。`questions` 阶段仅在阶段 B 需要抓官方题目核对答案时使用。

前置条件：Chrome 已装 Playwriter 扩展并连接、已登录 developer.huawei.com；**应用分类
/标签已通过 `prepare-app-info` 写入**（否则问卷会弹「请先完善应用分类信息」）。
**必须通过主菜单「版本信息 > 准备提交」进入**（手动改 iframe src 会导致验证接口
`srvSerialNo` 为空报错；已提交审核的版本菜单为「等待审核」，脚本自动识别跳过）。

**版本页必填三项**（发布国家「所有国家或地区」、应用内资费「其它」、是否涉及
个人信息收集「否」）—— 资费已 API 化（metadata `appTariffType: "6"`）；发布国家
与个人信息收集为版本草稿级字段（app-info API 无等价），用 `submit-check.mjs`
一次性设置+保存+校验：

```
node tools/submit-check.mjs --project <key>
# 输出 { ok, countries, fee, privacy, changed, saved, warningCleared }
# 已提交审核的版本自动识别跳过;幂等:三项已设则无改动不保存
```

首次创建托管隐私协议：**Playwriter 脚本一次性完整执行**（阶段 B 已确认的
`release/privacy-agreement.json` → 脚本自动完成全流程）。脚本通过 Playwriter 扩展连接**正在运行的 Chrome**
（保留 developer.huawei.com 登录态），不启动新浏览器：

```
# 一次性完整执行（新建协议→切「隐私政策」类型→填全部字段→生成→验证）
node tools/privacy-agreement/create-agreement.mjs --project <key> --copy release/privacy-agreement.json [--force]
```

前置条件：Chrome 已装 Playwriter 扩展并点击图标连接（tab 图标变绿）、已登录
developer.huawei.com。同名协议已存在时默认跳过并输出已有信息；`--force` 先删除
重建。**脚本输出 `agreementId`/托管链接后必须回写配置**:
- `privacy-agreement-result.json` 由脚本自动写入 `<projectRoot>/release/`
- 把 `agreementId` 写入 `release/appgallery.metadata.json` 的 `privacyAgreementId`
- 把 `agreementId` 写入 `projects.json` 对应条目的 `privacyAgreementId`
若应用 module.json5 声明了敏感权限，脚本会警告（需在控制台手动补充权限声明）。

创建后更新/提交走官方接口：

```
node $TOOLS/privacy-agreement.js --project <key> --action update --agreement-id <id> --body-file <agreement.json>
node $TOOLS/privacy-agreement.js --project <key> --action submit --agreement-id <id> --confirm-submit true
node $TOOLS/user-agreement.js --project <key> --action create --body-file <agreement.json>
```

官方 API 的 PUT 成功后草稿已持久化，不再需要保存草稿的 UI 命令。

### 版本表单决策 —— 预生成默认值,不在页面确认

以下所有决策都是默认值,必须自动应用。完整表格及分类/标签映射见
`references/presets.md`:

- 备案/APP类型: **单机APP**(免除备案身份证字段;点击 radio 的 label 选中,
  等待 Vue flush 后再校验——早期尝试的过期错误会残留)。
- 内容分级:根据应用真实内容填写官方问卷；不得用“默认全部否”替代事实判断。
- 上架时间: **审核通过立即上架**——除非用户要求,绝不碰日期选择器。
  "上架时间不能小于当前时间"报错通常是过期的(来自之前"此刻"选择器交互,
  会填入一个已过去的时间);重新加载并重新校验即可。
- 联系方式:手机/邮箱/姓名来自 presets(默认值见上,除非用户另行指定)。
- 文案(name/shortDescription/description/releaseNotes/remarks):根据应用的
  真实功能按 presets 模板撰写,写入 metadata——不在页面确认。
- 分类/标签:按 presets 分类映射选择(例如 图像类 → 拍摄美化+图像美化,
  美食类 → 美食+食谱),写入 projects.json 的 `category`/`tag`。

### 第 5 步 · 审核 + 提交

审核人联系方式（姓名/手机/邮箱）通过官方 API 写入 —— `prepare-app-info` 从
`release/appgallery.metadata.json` 的 `reviewContact` 字段读取
（默认值：手机 `13800000000`、邮箱 `review@example.com`、姓名 `开发者`）。
**API 提交不触发短信验证码**（华为官方确认：验证码仅用于 AGC 网页端人工操作）；
仅当 AGC 明确要求人工验证时才在控制台人工处理短信验证码：

```
node $TOOLS/submit-complete.js --project <key> --confirm-submit true  # 官方 Publishing API；不可撤销——必须先经用户确认
node $TOOLS/version-inspect.js --project <key>                        # 校验审核状态
node $TOOLS/reports-export.js --project <key> --start YYYYMMDD --end YYYYMMDD # 已上架应用只读分析报表
node $TOOLS/release-time.js --project <key> --mode immediate --confirm true # 可选:提交后调整上架时间
```

批量导出后可用 `tools/analyze-reports.py` 汇总前后两个周期，生成
`summary.csv`、`summary.json` 和 `analysis.md`。Reports API 的用户报表提供新增、
活跃与流失指标，但不提供留存率；不得把活跃率写成留存率。Crash/AppFreeze 接口
当前仅支持 API Client 鉴权，不能使用 Service Account JWT。

**提交后必须回写项目配置**（下一步所有状态查询都从这里读）:
- `submit-complete` 成功后:把提交日期写入 `projects.json` 的 `submittedAt`。
- `version-inspect` 返回的 `versionName`/`versionCode`/`reviewState` 写回
  `projects.json` 的 `packageVersion` 与新增 `reviewState` 字段。
- 审核驳回时:把 `app-info` 响应的 `auditInfo.auditOpinion` 全文保存到
  `<projectRoot>/release/audit-opinion.json`，下次提审前逐条修复。
- 后续查询审核状态优先读 `projects.json` 的 `reviewState`/`submittedAt`；
  需要刷新时才重新调 `version-inspect` 并再次回写。

API 提交不会触发短信验证码；若控制台强制人工验证，由用户在 AGC 控制台完成。

### 第 6 步 · 发布后收尾：更新项目状态（强制）

**提交审核成功后，必须同步更新仓库根 `项目清单.md` 中的项目状态，缺少状态更新视为发布流程未完成。**

1. **状态列更新**：`submit-complete` 返回 `status: submitted` 后，将该项目在
   `项目清单.md` 对应分类表（HarmonyOS 项目 / Flutter 项目）中的状态列改为
   `✅ 已提交审核`。
2. **信息对齐**：应用名、简介以 `release/appgallery.metadata.json`（appName、
   description）与 `projects.json`（displayName）为准；清单中若为旧名/旧简介，
   同步修正。
3. **备注列补充**：追加提交日期与发布范围，格式参考：
   - `2026-08-12 提交审核（仅中国大陆）`
   - `2026-08-12 已提交审核（全量发布/手机+平板）`
4. **「已上架 / 待发布状态提示」同步**：若该项目有签名发布包
   （`release/signing/*.p7b`），将其加入"存在已签名发布包的项目"列表；
   并检查"当日提交审核"汇总行是否需要补充。
5. **审核通过后**：用户确认审核通过/已上架（`version-inspect` 状态变化或用户
   告知）后，将状态列改为 `✅ 已发布`，并在备注保留提交日期。

注意：仅"已提交审核"不代表已上架；未确认审核结果前不得提前标记为 `✅ 已发布`。

## UI 操作边界与陷阱

只允许 UI 处理：首次创建应用/APP ID、首次创建托管隐私协议、年龄问卷、
版本页必填三项、短信/验证码/身份或资质确认。这些步骤全部通过 `tools/` 下的
Playwriter 脚本连接已登录 Chrome 完成，没有 opencli 回退命令。
**UI 阶段不做任何决策**——APP ID 参数、问卷答案、协议内容、版本页三项
全部来自阶段 B 已确认的配置文件,脚本只负责按内容填写并提交。

- 真实应用位于 `#mainIframeView` iframe 内(amp SPA)。必须在 **iframe 窗口内部**
  运行 JS(`contentWindow.eval(...)`),这样 `new Event(...)` 和 `document`
  才属于 iframe;会话 tab 经常重置——每个批次前重新打开 shell URL 并重新
  驱动 iframe。
- Element Plus radio:点击隐藏的 `input` 无效(label 上有 `@click.prevent`);
  应点击 `label` 元素,然后等待 Vue flush 再读取状态。
- 日期选择器单元格忽略普通合成 `click`;需在 iframe 内派发完整事件序列
  `pointerdown → mousedown → mouseup → click`。优先使用默认选项而非日期选择器。
- Vue 状态异步更新:任何点击后都要轮询 DOM(checked class、错误列表、
  输入值),直到出现预期状态。
- AGC 表单数据会持久化在草稿中:页面刷新后字段会重新出现;始终从头校验,
  不要信任先前的状态。
- 多项目共享一个浏览器会话:每个脚本必须带 `--project`,命令内部按
  `appId` 导航到对应应用,不要依赖会话内残留的页面状态。
