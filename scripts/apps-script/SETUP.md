# Google Apps Script 零延迟开彩直播 + 智能集齐自动归档配置指南

只需 **3 分钟**，完全免费（无需信用卡、无需懂 Cloudflare Workers），即可实现：
1. **3 秒级足球比分式 LIVE 开彩**（`doGet` + 3 秒服务器缓存，前端自动逐字揭晓 + 声音提示 + 顶部实时战报）。
2. **「集齐即归档」智能入库**（不再死板卡在 20:15！即使大马彩或某家公司开彩偏晚，也会自动等到当天所有开彩公司 23 个号码全部集齐后再触发 GitHub Actions 归档入库，并带 22:30 兜底机制）。

---

## 第一步：更新 / 部署 Apps Script（实时 LIVE 中转）

1. 打开你的 Apps Script 项目（https://script.google.com/），将最新 [Code.gs](./Code.gs) 全部代码粘贴覆盖后按 `Ctrl+S` 保存。
2. 如果你是**首次部署**：点击右上角 **「部署」→「新建部署」→ 类型选「Web 应用」**，执行身份选 **我**，访问权限选 **任何人**，点部署。
3. 如果你**已经部署过**：点击右上角 **「部署」→「管理部署」→ 点右上角铅笔图标编辑 → 版本选「新版本」→ 点击「部署」**（这样你的 `/exec` 链接不会变！）。

---

## 第二步：配置「全员集齐自动归档」触发器（无需固定时间）

1. **生成 GitHub Token**（仅允许触发 Actions，最小权限）：
   - 打开 https://github.com/settings/personal-access-tokens/new
   - Repository access 选择 `Only select repositories` → 勾选 `4dnova`
   - Repository permissions 仅给 **Actions → Read and write**
   - 点击 **Generate token** 并复制。
2. **填入脚本属性**：
   - 在 Apps Script 左侧栏点 **⚙️ 项目设置 → 脚本属性 → 添加脚本属性**：
     - `GH_REPO` = `hackerworkingacc-glitch/4dnova`
     - `GH_DISPATCH_TOKEN` = `刚才复制的 GitHub Token`
3. **一键开启智能检测**：
   - 回到代码编辑器，在顶部函数下拉菜单选择 **`installSmartArchiveTrigger`** → 点击 **▶ 运行** 并允许授权。
   - 工作原理：每 5 分钟轻量检查一次（仅在 **19:45–23:00 MYT** 生效，其余时间直接退出不耗额度）：
     - 检测到当天应开彩的所有公司（周三/六/日为 9 家，平时为豪龙+Nine Lotto，特别开彩周二自动识别）**全部出齐 23/23 个号码且 `LS != '1'`** 时，立即调用 GitHub Actions 归档入库，当天只触发一次！
     - 若遇到极少数假期或异常延迟，**22:30 MYT** 自动触发兜底归档，确保当天已开出的成绩绝不遗漏。
