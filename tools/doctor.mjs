#!/usr/bin/env node
/**
 * doctor.mjs — Harmony 发布全流程就绪体检诊断工具
 *
 * 用法:
 *   node doctor.mjs [--project <key>]
 *
 * 功能:
 *   依次体检 前置条件(工具链)、阶段 A(账号凭证与签名)、阶段 B(项目物料与配置)，
 *   对每个项目按 [Y] / [N] 格式输出。若有缺失，直接打印具体的工具修复命令与参考文档。
 */

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = resolve(fileURLToPath(import.meta.url), "..");
const SKILL_ROOT = resolve(__dirname, "..");

function option(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const projectKey = option("project");

console.log("==================================================");
console.log("     HarmonyOS 应用发布环境与物料全量体检诊断     ");
console.log("==================================================\n");

// ----------------------------------------------------
// 1. 前置条件 — 本地工具链
// ----------------------------------------------------
console.log("[前置条件 - 本地工具链]");

// DevEco Studio
const devecoPaths = [
  "/Applications/DevEco-Studio.app",
  join(process.env.HOME || "", "Applications/DevEco-Studio.app"),
];
const hasDevEco = devecoPaths.some((p) => existsSync(p));
if (hasDevEco) {
  console.log("DevEco Studio [Y]");
} else {
  console.log("DevEco Studio [N]");
  console.log("\t安装方式: 请前往华为开发者联盟下载安装 DevEco Studio");
  console.log("\thttps://developer.huawei.com/consumer/cn/deveco-studio/");
}

// Node.js
try {
  const nodeVer = execSync("node -v", { encoding: "utf8" }).trim();
  console.log(`Node.js (${nodeVer}) [Y]`);
} catch {
  console.log("Node.js [N]");
  console.log("\t安装方式: 请安装 Node.js 18+ (例如 brew install node 或使用 nvm)");
}

// Chrome
const chromePaths = [
  "/Applications/Google Chrome.app",
  "/Applications/Chrome.app",
  join(process.env.HOME || "", "Applications/Google Chrome.app"),
];
const hasChrome = chromePaths.some((p) => existsSync(p));
if (hasChrome) {
  console.log("Chrome 浏览器 [Y]");
} else {
  console.log("Chrome 浏览器 [N]");
  console.log("\t安装方式: 请安装 Google Chrome 浏览器供 AGC 控制台自动化使用");
}

// PlayWriter Relay
let hasRelay = false;
try {
  const curlOut = execSync("curl -s http://127.0.0.1:19988/json/version || true", { encoding: "utf8" });
  if (curlOut.includes("Browser") || curlOut.includes("protocolVersion")) {
    hasRelay = true;
  }
} catch {}
if (hasRelay) {
  console.log("PlayWriter 环境 [Y]");
} else {
  console.log("PlayWriter 环境 [N]");
  console.log("\t用户准备指引 (参考 https://github.com/remorses/playwriter):");
  console.log("\t1. 安装依赖包: cd " + join(SKILL_ROOT, "tools") + " && npm install");
  console.log("\t2. 安装 Chrome 扩展: 打开 Chrome 安装 PlayWriter 插件，并登录 developer.huawei.com");
  console.log("\t(注: Relay 服务将在执行发布时由 AI 自动在后台拉起，用户无需手动运行启动命令)");
}

console.log("");

// ----------------------------------------------------
// 2. 阶段 A — 账号级凭据与签名资产
// ----------------------------------------------------
console.log("[阶段 A - 账号级凭据与签名资产]");

// AGC API 凭据
const privateJson = join(SKILL_ROOT, "secrets/private.json");
const hasAgcSecret = existsSync(privateJson) || Boolean(process.env.HUAWEI_AGC_SERVICE_ACCOUNT);
if (hasAgcSecret) {
  console.log("AGC Service Account API 凭据 [Y]");
} else {
  console.log("AGC Service Account API 凭据 [N]");
  console.log("\t获取方式: AGC 控制台 -> 用户与权限 -> API密钥 -> 服务账号，创建并下载 private.json 放置于:");
  console.log(`\t${privateJson}`);
  console.log("\t参考文档: references/connect-api.md");
}

// 共享签名证书
const p12File = join(SKILL_ROOT, "certs/release.p12");
const cerFile = join(SKILL_ROOT, "certs/release.cer");
const materialDir = join(SKILL_ROOT, "certs/material");
const hasSigning = existsSync(p12File) && existsSync(cerFile) && existsSync(materialDir);
if (hasSigning) {
  console.log("共享 Release 签名证书 [Y]");
} else {
  console.log("共享 Release 签名证书 [N]");
  console.log("\t【推荐】一键自动生成工具（调用官方 Provisioning API）：");
  console.log("\tnode tools/rebuild-signing.mjs --project <key> --password <自定义密码>");
  console.log("\t详细文档与离线生成方式: docs/signing-guide.md");
}

// 账号配置文件 config.json
const configFile = join(SKILL_ROOT, "config.json");
if (existsSync(configFile)) {
  console.log("账号全局配置 (config.json) [Y]");
} else {
  console.log("账号全局配置 (config.json) [N]");
  console.log("\t配置方式: 首次运行将自动询问并生成，记录审核人联系方式与 Harmony 根目录。");
}

console.log("");

// ----------------------------------------------------
// 3. 阶段 B — 项目专属物料与配置
// ----------------------------------------------------
console.log(`[阶段 B - 项目专属物料与合规检查 (${projectKey || "未指定项目"})]`);

if (!projectKey) {
  console.log("提示: 传入 --project <key> 可体检特定项目的图标、截图、隐私协议与版本号。");
} else {
  const projectsJsonFile = join(SKILL_ROOT, "projects.json");
  let pData = null;
  if (existsSync(projectsJsonFile)) {
    try {
      const allProjects = JSON.parse(readFileSync(projectsJsonFile, "utf8"));
      pData = allProjects[projectKey];
    } catch {}
  }

  if (!pData) {
    console.log(`项目注册信息 (projects.json) [N]`);
    console.log(`\t修复方式: 请在 projects.json 中登记 ${projectKey} 的 bundleName、appName 与分类。`);
  } else {
    console.log(`项目注册信息 (projects.json) [Y]`);

    // 检查项目路径
    const projectRoot = pData.projectRoot?.replace("<HARMONY_ROOT>", resolve(SKILL_ROOT, ".."));
    const hasProjRoot = projectRoot && existsSync(projectRoot);
    console.log(`项目本地路径 [${hasProjRoot ? "Y" : "N"}]`);

    if (hasProjRoot) {
      // 检查应用图标
      const iconPath = join(projectRoot, pData.flutter ? "ohos/AppScope/resources/base/media/app_icon.png" : "AppScope/resources/base/media/app_icon.png");
      const hasIcon = existsSync(iconPath);
      if (hasIcon) {
        console.log(`应用图标 (1024x1024) [Y]`);
      } else {
        console.log(`应用图标 (1024x1024) [N]`);
        console.log(`\t修复方式: 必须准备 1024x1024 单层无圆角 PNG 放置于 ${iconPath}`);
      }

      // 检查托管隐私协议
      const privacyJson = join(projectRoot, "release/privacy-agreement.json");
      if (existsSync(privacyJson)) {
        console.log(`托管隐私协议 (release/privacy-agreement.json) [Y]`);
      } else {
        console.log(`托管隐私协议 (release/privacy-agreement.json) [N]`);
        console.log(`\t生成工具: node tools/privacy-agreement/generate-copy.mjs --project ${projectKey}`);
      }

      // 检查年龄分级
      const ageJson = join(projectRoot, "release/age-rating-answers.json");
      if (existsSync(ageJson)) {
        console.log(`年龄分级问卷答案 (release/age-rating-answers.json) [Y]`);
      } else {
        console.log(`年龄分级问卷答案 (release/age-rating-answers.json) [N]`);
        console.log(`\t生成方式: AI 读取代码与权限，遍历 references/age-rating-questions.json 生成 41 题答案。`);
      }

      // 检查版本号同步 (若为 Flutter)
      if (pData.flutter) {
        const localProps = join(projectRoot, "ohos/local.properties");
        const appJson5 = join(projectRoot, "ohos/AppScope/app.json5");
        let synced = false;
        if (existsSync(localProps) && existsSync(appJson5)) {
          const lp = readFileSync(localProps, "utf8");
          const aj = readFileSync(appJson5, "utf8");
          const m1 = lp.match(/flutter\.versionCode=(\d+)/);
          const m2 = aj.match(/"versionCode":\s*(\d+)/);
          if (m1 && m2 && m1[1] === m2[1]) {
            synced = true;
          }
        }
        if (synced) {
          console.log(`Flutter 版本号双向同步 [Y]`);
        } else {
          console.log(`Flutter 版本号双向同步 [N]`);
          console.log(`\t同步工具: python3 tools/version-node.py check --project ${join(projectRoot, "ohos")}`);
          console.log(`\t修复命令: python3 tools/version-node.py set --project ${join(projectRoot, "ohos")} --version-code <新Code> --version-name <新Name>`);
        }
      }
    }
  }
}

console.log("\n==================================================");
