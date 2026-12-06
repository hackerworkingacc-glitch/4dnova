# 4DNova — Firestore 实时推送 + Apps Script 智能归档说明

你的 Apps Script 项目（ID：`1LE2AMQhoYYVOCmuzLa-PZ6Uia0edMK3oOsu5SPOf1x26LLZTgtSVae-Q`）已经通过 `clasp` 自动同步更新至 **v3（Firestore Live Push + 智能集齐归档）**！

---

## 只需最后 2 步授权（共 1 分钟）

### 第 1 步：授权 Firestore 写入权限并一键安装触发器
1. 打开你的 Apps Script 编辑器：
   https://script.google.com/d/1LE2AMQhoYYVOCmuzLa-PZ6Uia0edMK3oOsu5SPOf1x26LLZTgtSVae-Q/edit
2. 顶部函数下拉菜单选择 **`installAllTriggers`** → 点击 **▶ 运行**。
3. 弹窗提示授权（因为新增了写入 Firestore 的 `datastore` 权限）→ 点击「审核权限」→ 选择你的 Google 账号（与 Firebase 项目 `dresults-4f6ef` 同账号）→ 允许。
4. 看到日志 `All 4DNova triggers installed & initial Firestore live_draws synced!` 即大功告成：
   - **`syncLiveToFirestore`（每 1 分钟）**：仅在 **18:50–21:45 MYT** 激活，每 4 秒检查一次，**只有号码真的变了**才写一次 Firestore `live_draws/{west|east|sg}`，所有在线观众由 Firestore WebSocket 300ms 内实时推送！
   - **`checkAndArchiveIfComplete`（每 5 分钟）**：仅在 **19:45–23:00 MYT** 激活，等当天所有开彩公司全部出齐 **23/23**（或 22:30 兜底）自动归档入库！

---

### 第 2 步：填入 `GH_DISPATCH_TOKEN`（让 Apps Script 自动触发 GitHub 归档入库）

**什么是 `GH_DISPATCH_TOKEN`？**
它是你的 GitHub 仓库的「最小权限通行证」（Fine-grained Personal Access Token），**只允许** Apps Script 在每晚全部开彩集齐后「按一下 GitHub Actions 的归档按钮」，不能动你的其他仓库或代码。

**怎么获取（30 秒）：**
1. 登录 GitHub（`hackerworkingacc-glitch`）后打开：
   https://github.com/settings/personal-access-tokens/new
2. **Token name**：随便填，比如 `4dnova-auto-archive`
3. **Expiration**：选 `No expiration` 或 `1 year`
4. **Repository access**：选 `Only select repositories` → 勾选 **`4dnova`**
5. 展开 **Permissions → Repository permissions**：
   - 找到 **Actions** → 设为 **`Read and write`**（其余全部保持 No access）
6. 拉到最底点 **Generate token**，复制那串 `github_pat_...` 开头的字符。
7. 回到 Apps Script 左侧栏 **⚙️ 项目设置 → 脚本属性 → 添加脚本属性**：
   - 属性名：`GH_REPO` ｜ 值：`hackerworkingacc-glitch/4dnova`
   - 属性名：`GH_DISPATCH_TOKEN` ｜ 值：`粘贴刚才复制的 github_pat_...`
8. 点击保存脚本属性即永久生效！
