# Google Apps Script 实时开彩中转 & 每日准点入库配置指南

只需 3 分钟，完全免费（无需绑卡、无需开电脑、彻底告别 GitHub 定时任务 4–5 小时延迟）。

---

## 第一步：部署 Apps Script 实时开彩 Web App（3 秒级实时同步）

1. 打开 [script.google.com](https://script.google.com/)，点击 **新建项目（New Project）**，命名为 `4DNova-Live`。
2. 删除默认代码，将本目录的 `Code.gs` 全部复制粘贴进去并保存（`Ctrl+S`）。
3. 点击右上角 **部署（Deploy） → 新建部署（New deployment）**：
   - 类型选择：**Web 应用（Web app）**
   - 执行身份（Execute as）：**我（Me）**
   - 谁可以访问（Who has access）：**所有人（Anyone）**
4. 点击 **部署**，授权后复制生成的 Web 应用网址（形如 `https://script.google.com/macros/s/AKfycb.../exec`）。
5. 把这个网址配置到 `c:\Users\User\4D\.env`：
   ```env
   VITE_APPS_SCRIPT_LIVE_URL=https://script.google.com/macros/s/你的ID/exec
   ```
   然后运行 `npm run build && npx firebase-tools deploy --only hosting --project dresults-4f6ef`（或者先在网址后直接加 `?liveUrl=你的网址` 测试！）。

---

## 第二步：开启每日 20:15 准点自动归档（绕过 GitHub 定时延迟）

1. 在 GitHub 生成一个 Fine-Grained Personal Access Token：
   - 进入 GitHub Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token
   - 仅勾选仓库 `hackerworkingacc-glitch/4dnova`，权限选择 **Actions: Read and write**。
2. 回到 Apps Script 项目 → 左侧 **项目设置（Project Settings） → 脚本属性（Script Properties）**，添加两条属性：
   - `GH_REPO` = `hackerworkingacc-glitch/4dnova`
   - `GH_DISPATCH_TOKEN` = 刚才复制的 GitHub Token
3. 回到代码编辑器，在顶部函数下拉菜单选择 **`installDailyTrigger`**，点击 **运行（Run）** 一次即可自动创建每天晚上 **20:15（马来西亚时间）** 的精准触发器！
   - 每天 20:15 Apps Script 会秒级调用 GitHub `workflow_dispatch`，自动把当天 9 家最新开彩结果追加写入 1985–2026 历史数据库并部署到 Firebase Hosting。
