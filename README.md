# HarmonyOS 应用自动化发布 (harmony-publish)

> **极简发布指南**：本工具用于将 **HarmonyOS（ArkTS 原生）** 及 **Flutter（HarmonyOS 适配）** 应用，端到端全自动上架发布到华为应用市场（AppGallery Connect，简称 AGC）。
>
> 可实现打包构建、证书管理、传包上传、隐私协议与年龄分级合规、云端配置及版本提审的全流程自动化。

---

## 🛠️ 前置条件：宿主开发环境与工具链

在任何新机器或容器中，必须首先确保本地基础编译和浏览器环境可用。

### 1. 必备工具链与安装指引

| 工具环境 | 版本/路径要求 | 用途说明 | 安装与启动方式 |
|---|---|---|---|
| **DevEco Studio** | 4.0+ (`/Applications/DevEco-Studio.app`) | 鸿蒙官方开发套件，提供 `hvigorw`、`ohpm`、`hap-sign-tool` 编译打包工具链 | 前往 [华为开发者联盟 DevEco 官网](https://developer.huawei.com/consumer/cn/deveco-studio/) 下载安装 |
| **Node.js** | 18+ LTS | 运行发布管理脚本与 Playwriter 自动化工具 | `brew install node` 或 `nvm install 18` |
| **Google Chrome** | 稳定版浏览器 | 用于登录华为 AGC 控制台，自动化处理未开放 API 的表单 | [下载 Google Chrome](https://www.google.cn/chrome/) 并登录华为开发者账号 |
| **PlayWriter (扩展与依赖)** | Chrome 插件 + 依赖包 | 浏览器扩展与 CDP 控制包，让脚本无缝复用已登录 Chrome 状态 | 用户安装依赖与插件（服务由 AI 自动拉起） |

#### PlayWriter 环境配置指引（用户操作）
> **注意**：PlayWriter 服务由 **AI 在执行发布时自动拉起与守护**，用户**无需手动启动服务**，仅需完成以下两项一次性准备：
1. **安装依赖包**：
   ```bash
   cd tools && npm install
   ```
2. **安装 Chrome 扩展并登录**：
   - 参考官方文档 [PlayWriter GitHub](https://github.com/remorses/playwriter) 安装 **PlayWriter 浏览器插件**（Chrome 应用商店或扩展程序加载）；
   - 在该 Chrome 浏览器中登录 [华为开发者联盟 AppGallery Connect](https://developer.huawei.com/consumer/cn/)。

### 2. 全流程一键体检诊断工具
运行内置的诊断脚本，一键检查所有环境工具是否齐备：
```bash
node tools/doctor.mjs
```
若检查存在缺失项，终端将输出明确的结构化指引，格式如下：
```css
[前置条件 - 本地工具链]
DevEco Studio [Y]
Node.js (v20.18.0) [Y]
Chrome 浏览器 [Y]
PlayWriter 环境 [N]
	配置方式 (参考 https://github.com/remorses/playwriter):
	1. cd tools && npm install
	2. 打开 Chrome 安装 PlayWriter 插件并登录 developer.huawei.com
	(服务将在执行发布时由 AI 自动拉起，无需手动运行)
```

---

## 🔐 阶段 A — 账号级凭据与签名资产（新环境一次性配置）

该阶段配置当前开发者账号在当前机器上唯一的 **API 凭据、发布签名证书与全局参数**。配置跨项目共享，存入 `<skill>/config.json`（已 gitignore，不随仓库上传）。

### 1. AGC Service Account API 密钥
1. 登录 [AppGallery Connect 控制台](https://developer.huawei.com/consumer/cn/service/josp/agc/index.html)；
2. 导航至 **用户与权限** ➔ **API 密钥** ➔ **服务账号**；
3. 创建具有管理员或发布权限的服务账号，下载密钥文件，重命名并放置于：
   ```bash
   secrets/private.json
   ```

![AGC API 密钥配置](docs/images/04-api-credentials.png)
*图 1：华为 AGC 控制台服务账号与 API 密钥管理*

### 2. Release 签名证书（支持一键自动生成）
发布鸿蒙应用必须使用官方签发的 Release 证书（`.p12`、`.cer` 与解密材料 `material/`）。

#### 方式一：一键全自动生成（强烈推荐）
如果已配置 `secrets/private.json`，无需手动申请，直接运行内置工具：
```bash
node tools/rebuild-signing.mjs --project <项目Key> --password <自定义签名密码>
```
脚本将全自动通过华为 Provisioning API 生成 ECC 密钥对、导出 CSR、向 AGC 申请发布证书、生成 `material/` 解密材料并配置到工程中。

#### 方式二：手工与离线申请
若无 API 权限或线下流程，可参考专属文档：[签名证书生成与配置全指南](docs/signing-guide.md)。

---

## 🚀 业务流程：新应用首次发布 vs 已有应用版本更新

本工具严格区分 **新应用首次发布** 与 **已有应用版本更新**，避免重复配置与冗余操作。

```
                    ┌─────────────────────────┐
                    │      选择发布场景       │
                    └───────────┬─────────────┘
                                │
          ┌─────────────────────┴─────────────────────┐
          ▼                                           ▼
【 场景一：新应用首次发布 】                 【 场景二：已有应用版本更新 】
  1. 阶段 B1: 全量信息采集与生成              1. 阶段 B2: 增量变更核验与版本推进
     • 包名(禁 com.example)                      • 版本号递增(Flutter 双向同步)
     • 41 题年龄问卷答案生成                     • 编写版本 Release Notes
     • 11 章节托管隐私协议生成                   • 协议/问卷/截图复用检查
     • 1024x1024 图标与截图准备                   (若修改用户名/主体/应用名需重建协议)
  2. 阶段 C1: 全量发布流水线                  2. 阶段 C2: 精简发布流水线
     • 自动创建 AGC APP ID                       • 跳过 APP ID 创建
     • 申领 Profile + 绑定签名                   • 严格校验新版本号并构建 Release
     • Release 打包构建 + 上传包                 • 上传新版本软件包
     • 首次创建并生效托管隐私协议                • 跳过隐私协议与问卷答题
     • 首次完成 41 题年龄问卷                    • 更新版本说明与必填三项
     • 绑定应用信息与必填三项                    • 提交审核
     • 提交审核
```

---

### 场景一：新应用发布流程（从零上架）

#### Step 1. 阶段 B1 — 项目信息全量采集与落盘
新应用必须一次性采集全部信息，由 AI 读取代码与权限自动生成相关文档，经用户确认后落盘：
1. **基础信息**：项目绝对路径 `projectRoot`、应用名 `appName`（≤15字）、包名 `bundleName`（**严禁 `com.example`**，惯例 `com.jakecoder.<项目名>`）、AGC 项目名及二级分类/标签 ID；
2. **年龄分级问卷**：AI 分析代码后生成 `release/age-rating-answers.json`（覆盖 41 题树结构）；
3. **托管隐私协议**：AI 根据代码实际权限与行为生成 `release/privacy-agreement.json`（11 个章节结构化表单）；
4. **商店物料**：准备 1024×1024 单层无圆角应用图标，以及 1080×1920 手机竖屏截图（≥3张）。

![AGC 托管隐私协议配置](docs/images/03-privacy-agreement.png)
*图 2：AGC 托管隐私协议在线结构化表单*

#### Step 2. 阶段 C1 — 全量自动化发布流水线
依次运行以下命令（或由 AI 自动编排执行）：
```bash
TOOLS=tools/publish

# 1. 确保 APP ID 存在（若不存在，自动连接 Chrome 在 AGC 创建）
node $TOOLS/agc-api.js --project <key> --action resolve-app-id || \
node tools/app-id/create-app-id.mjs --project <key>

# 2. 申领 Release Profile 并绑定工程签名
node $TOOLS/agc-api.js --project <key> --action ensure-profile
node $TOOLS/agc-api.js --project <key> --action download-profile
node $TOOLS/configure-signing.js --project <key>

# 3. 构建发布产物
node $TOOLS/preflight.js --project <key>
node $TOOLS/build.js --project <key>
node $TOOLS/artifact.js --project <key>

# 4. 上传软件包
node $TOOLS/upload-package.js --project <key>

# 5. 首次创建并生效托管隐私协议
node tools/privacy-agreement/create-agreement.mjs --project <key> --force
node $TOOLS/privacy-agreement.js --project <key> --action submit --confirm-submit true

# 6. 首次完成 AGC 年龄问卷自动填报
node tools/age-rating/submit-rating.mjs --project <key> --answers release/age-rating-answers.json

# 7. 绑定应用基础信息（图标、分类、联系人、隐私协议）
node $TOOLS/prepare-app-info.js --project <key> --device-types 4
node $TOOLS/complete-screenshots.js --project <key>

# 8. 版本页必填三项（发布国家所有/资费其它/个人信息否）与最终提审
node $TOOLS/prepare-version-basic.js --project <key>
node tools/submit-check/submit-check.mjs --project <key>
node $TOOLS/submit-complete.js --project <key>
```

![AGC 版本信息与必填三项](docs/images/02-version-info.png)
*图 3：AGC 版本准备提交页与国家/资费必填三项*

---

### 场景二：已有应用更新流程（版本升级 / 驳回重新提审）

#### Step 1. 阶段 B2 — 增量变更与版本号推进
已有应用在 AGC 上已建立完整档案，无需重复配置，重点关注以下三项：

1. **版本号递增（核心必做）**：
   - 检查版本号：`python3 tools/version-node.py check --project <路径>`；
   - 递增版本号：
     ```bash
     python3 tools/version-node.py set --project <ohos目录> --version-code <递增Code> --version-name <新版本Name>
     ```
     > **注意（Flutter 项目）**：必须自动双向同步 `ohos/local.properties` 与 `ohos/AppScope/app.json5`，否则编译期将报 metadata 不匹配。
2. **编写更新说明（Release Notes，必做）**：
   - 在 `release/appgallery.metadata.json` 中更新当前版本的中文更新文案 `releaseNotes.zh-CN`。
3. **资产复用与重建规则（极重要！）**：
   - **托管隐私协议**：
     * **若用户更新了用户名、开发者主体名或应用名称**：**必须重新创建协议！** 正文主体与抬头绑定用户名与应用名，不更新会被 AMIS 拦截。
     * **若新增敏感系统权限或数据收集行为**：必须重新生成协议。
     * **若均无变动**：直接继承已有协议，**严禁重复创建**。
   - **年龄问卷与截图**：无重大变动直接继承，无需重新答题或重新上传。

#### Step 2. 阶段 C2 — 精简自动化发布流水线
跳过冗长的建档与答题步骤，极速提审：
```bash
TOOLS=tools/publish

# 1. 校验版本号并构建
node $TOOLS/preflight.js --project <key>
node $TOOLS/build.js --project <key>

# 2. 上传新版本软件包
node $TOOLS/upload-package.js --project <key>

# 3. 写入新版更新说明，并校验版本页必填项
node $TOOLS/prepare-version-basic.js --project <key>
node tools/submit-check/submit-check.mjs --project <key>

# 4. 提交审核
node $TOOLS/submit-complete.js --project <key>
```

---

## 📊 审核状态监控与结果查询

提交成功后，应用立即进入华为官方 AMIS 与人工审核队列：

```bash
node tools/publish/version-inspect.js --project <key>
```

![AGC 应用管理列表](docs/images/01-app-list.png)
*图 4：AGC 应用列表及审核状态展示*

- `reviewState: 1` ➔ **⏳ 审核中**（通常 1~2 个工作日）
- `reviewState: 2` ➔ **❌ 被驳回**（官方 API 将直接拉取 `auditInfo.auditOpinion`，精准返回驳回原因与测试日志）
- `reviewState: 3` ➔ **✅ 审核通过，已成功上架！**

---

## 💡 审核避坑常见常识（血泪经验总结）

1. **包名禁止使用 `com.example`**：必须替换为正式包名（如 `com.jakecoder.<app>`），需同步覆盖鸿蒙 `app.json5`、Android `build.gradle.kts`、Kotlin 源码目录以及 iOS `project.pbxproj` 4 处。
2. **严禁包含测试/演示数据**：首次启动绝对不能自带 Mock 假数据（如排班、历史账单），列表必须展示真实的空状态。
3. **图标单层尺寸合规**：`app_icon.png` 必须为 **1024×1024 单层无圆角 PNG**，禁止使用小图拉伸。
4. **用户数据必须持久化**：重启应用后数据丢失会被直接驳回，鸿蒙 SQLite 请使用鸿蒙化 fork 的 `sqflite_ohos`，禁止纯内存存储。
