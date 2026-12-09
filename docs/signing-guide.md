# HarmonyOS Release 签名证书生成与配置指南

在发布应用到华为应用市场（AppGallery Connect）之前，必须为应用配置有效的 **Release 签名证书**（含 `.p12` 密钥库、`.cer` 发布证书、`material/` 解密材料）以及关联的 **Release Profile**。

---

## 方式一：一键自动生成（推荐，走官方 Provisioning API）

如果当前环境已经配置了 AGC Service Account API 凭据（`secrets/private.json`），你可以直接使用内置的自动化脚本一键生成全部证书材料并自动向 AGC 申请签发：

### 1. 执行一键生成命令
```bash
node tools/rebuild-signing.mjs --project <项目Key> --password <自定义签名密码>
```

### 2. 脚本自动完成的动作：
1. **生成 ECC 密钥对**：生成遵循华为规范的 ECC NIST-P-256 密钥库文件 `certs/release.p12`；
2. **生成证书签名请求**：自动生成 `certs/release.csr`；
3. **向 AGC 申请发布证书**：通过官方 Provisioning API 将 CSR 提交至 AGC，直接下载官方签发的 `certs/release.cer`；
4. **生成安全解密材料**：在 `certs/material/` 下生成由明文密码加密的 `storePassword.bin` 与 `keyPassword.bin`；
5. **创建并绑定 Release Profile**：为该项目在 AGC 创建绑定新发布证书的 Provision Profile 并自动下载至 `release/`；
6. **配置工程构建配置**：自动更新项目的 `build-profile.json5`，写入 release 签名配置。

---

## 方式二：手工/控制台生成（无 API 权限或首次线下准备）

### 1. 生成 Keystore (.p12) 与 CSR 请求文件
可以通过 DevEco Studio 或终端 `keytool` 工具生成：

```bash
# 生成 release.p12 (ECC NIST-P-256)
keytool -genkeypair \
  -alias "release" \
  -keyalg EC \
  -groupname secp256r1 \
  -keystore "certs/release.p12" \
  -storepass "<你的密码>" \
  -keypass "<你的密码>" \
  -validity 9125 \
  -dname "C=CN, O=Huawei, OU=AppGallery, CN=release"

# 导出 release.csr
keytool -certreq \
  -alias "release" \
  -keystore "certs/release.p12" \
  -storepass "<你的密码>" \
  -file "certs/release.csr"
```

### 2. 在 AGC 控制台申请发布证书
1. 浏览器登录 [华为开发者联盟 AppGallery Connect](https://developer.huawei.com/consumer/cn/service/josp/agc/index.html)；
2. 导航至 **用户与权限** -> **证书管理**；
3. 点击 **新增证书**，证书类型选择 **发布证书**；
4. 上传刚刚生成的 `certs/release.csr`，点击提交并下载生成的 `release.cer`；
5. 将下载的证书重命名并保存为 `<skill>/certs/release.cer`。

### 3. 生成 material 解密材料并绑定工程
将密码写入项目或运行配置脚本：
```bash
node tools/publish/configure-signing.js --project <项目Key>
```
