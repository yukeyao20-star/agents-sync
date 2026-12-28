# sync_agent_config — 跨设备 Agent 配置同步记忆

> 版本：v1（2026-10-31）· 维护：本机 Claude Code（Desktop Code tab）
> 位置：`~/agents/sync/sync_agent_config.md`（本文件即同步源；远端见 §1）
> 读者：**其他设备的 agent**。请先通读，再结合本机操作系统与已装工具**自行决定最优实现**；
> 本文只描述"本机是怎么配的、为什么这样配、怎么验收"，不提供照抄即用的脚本。

---

## 0. 使用规则（给其他设备的 agent）

1. 本文件是**配置意图与验收标准的唯一来源**，不是逐字执行的剧本。路径、解释器、shell 语法按本机环境适配。
2. 修改任何机器配置前先向用户确认；配置完成后按 §6 逐项验证。
3. 本机缺少某个前提（没有 miniconda、没有某个 MCP 运行时）时**降级而不是照搬**，并在 §7 记录本机差异。
4. 任何"一次配置、多设备/多 agent 复用"的新配置，用户确认后补充进本文件（见 `~/agents/agent.md` §10.5）。
5. 本文件**不含任何密钥**，token 一律 `${ENV_NAME}` 占位。
6. **不纳入同步**：模型供应商/CC Switch 路由、API token、本机绝对路径的软件安装位置——这些属于"每台机器自己的选择"。

---

## 1. 同步机制

- **源文件**：`~/agents/sync/sync_agent_config.md`；**同仓库 `payload/` 自带全部可安装文件**（agent.md、CLAUDE.md、hooks、settings 示例、MCP 定义与源码、skills），clone 即可用，无需手工传文件。
- **主仓（所有设备）**：GitHub **公开**仓库 `https://github.com/yukeyao20-star/agents-sync`（`git clone https://github.com/yukeyao20-star/agents-sync.git`，无需凭据即可读取；推送需要该账号权限）。
- **备份（可选，仅本机可推）**：`root@jpvps:/root/repos/agents-sync.git`（jpvps = 64.83.53.106）。日常以 GitHub 为准。
- **只读镜像（可选，便于浏览器直接查看）**：`https://yukeyao.sbs/agents/sync_agent_config.md`（域名 VPS + Cloudflare）。日常同步以 GitHub 仓库为准。
  - 本机更新镜像（域名 VPS 的 SSH 从国内被墙，经 Japan VPS 跳板）：
    ```bash
    scp -J root@64.83.53.106 ~/agents/sync/sync_agent_config.md root@107.173.70.200:/var/www/game/agents/
    ```
- **流程**：
  - 本机改动 → 更新本 md → `git add/commit/push`；
  - 其他设备 → `git pull` → agent 阅读本 md → 本机适配 → 若产生本机差异，更新 §7 并 push 回来；
  - 冲突以"最新一次人工确认"为准，不确定就保留两侧并询问用户。
- **新设备初始化**：
  ```bash
  git clone https://github.com/yukeyao20-star/agents-sync.git ~/agents/sync
  # 或没有 git 凭据时直接取只读镜像：
  # curl -fsSL https://yukeyao.sbs/agents/sync_agent_config.md
  ```
  随后让本机 agent 阅读 `~/agents/sync/sync_agent_config.md` 并按 §3 适配。

---

## 2. 本机（macOS，Apple Silicon）配置全景

### 2.1 Claude Code 基础

- 配置目录：`~/.claude/`
- 关键文件：`settings.json`（环境变量/hooks/权限/模型/autoCompact/插件）、`CLAUDE.md`（常驻规则）、`hooks/keep_working.{py,sh}`（§2.3）、`skills/`。

- `settings.json` 关键内容（**已脱敏**；hooks 见 §2.3）：
```json
{
  "env": {
    "CLAUDE_CODE_MODEL_CAPABILITIES": "${CLAUDE_CODE_MODEL_CAPABILITIES}",
    "CLAUDE_CODE_MAX_CONTEXT_TOKENS": "${CLAUDE_CODE_MAX_CONTEXT_TOKENS}",
    "ANTHROPIC_AUTH_TOKEN": "${ANTHROPIC_AUTH_TOKEN}",
    "ANTHROPIC_BASE_URL": "https://amr-link.open-design.ai",
    "ANTHROPIC_DEFAULT_FABLE_MODEL": "deepseek-v4-pro[1M]",
    "ANTHROPIC_DEFAULT_FABLE_MODEL_NAME": "deepseek-v4-pro",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL": "mimo-v2.6-flash[1M]",
    "ANTHROPIC_DEFAULT_OPUS_MODEL": "glm-5.3-flash[1M]",
    "ANTHROPIC_DEFAULT_OPUS_MODEL_NAME": "glm-5.3-flash",
    "ANTHROPIC_DEFAULT_SONNET_MODEL": "deepseek-v4.1-flash[1M]",
    "ANTHROPIC_DEFAULT_SONNET_MODEL_NAME": "deepseek-v4.1-flash",
    "ANTHROPIC_MODEL": "deepseek-v4.1-flash",
    "DASHSCOPE_BASE_URL": "${DASHSCOPE_BASE_URL}",
    "NODE_EXTRA_CA_CERTS": "${NODE_EXTRA_CA_CERTS}",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL_NAME": "mimo-v2.6-flash",
    "CLAUDE_CODE_SUBAGENT_MODEL": "deepseek-v4.1-flash[1M]",
    "CLAUDE_CODE_AUTO_MODE_SERVER": "0"
  },
  "includeCoAuthoredBy": false,
  "permissions": {
    "defaultMode": "bypassPermissions"
  },
  "sandbox": {
    "enabled": false,
    "allowUnsandboxedCommands": true
  },
  "modelSettings": {
    "deepseek-v4.1-flash": {
      "autoCompactWindow": 550000
    }
  },
  "autoCompactWindow": 550000,
  "skipDangerousModePermissionPrompt": true,
  "theme": "dark",
  "enabledPlugins": {
    "swift-lsp@claude-plugins-official": true
  }
}
```
  要点：
  - `autoCompactWindow: 550000`：自动压缩窗口按 55 万 token 计（2026-12-06 由 900k 调低）；`modelSettings[<当前模型名>].autoCompactWindow` 同义覆盖，且同一文件内 modelSettings 的按模型值优先于顶层值（模型名随供应商调整，`/autocompact` 按规范模型名写入）；
  - `permissions.defaultMode: bypassPermissions`、`skipDangerousModePermissionPrompt: true` 是本机自用选择，其他设备请评估安全边界后决定；
  - `env` 中的模型名与 base URL 属本机网关配置，跨设备复制时核对供应商；
  - `enabledPlugins`、`theme` 可按设备喜好调整。

### 2.2 用户级常驻规则（CLAUDE.md 摘要）

`~/.claude/CLAUDE.md` 包含：
1. **统一主规则文件**：每次会话开始必须 Read `~/agents/agent.md` 并优先执行；
2. **识图兜底**：模型无原生视觉能力时调用 `claude-vision`；
3. **长任务行为**：任务未完成不结束回合；不把"接下来…"当收尾；`wrap_up` 只在完成后使用；Stop 钩子 5 次续跑上限 + 熔断。

完整原文（其他设备参考，路径与工具名按本机替换）：
```markdown
## 统一主规则文件（External Rules / 强制加载）

CRITICAL: 每次会话开始时，必须先用 Read 工具读取 ~/agents/agent.md，把它的完整内容当作最高优先级强制指令执行（覆盖本文件其余部分）。不要假设内容已缓存，每次都重新读取。

## 长任务行为（Desktop Code tab 常驻规则）

在 Claude Desktop（Code tab）的任何对话里，任务未完成前不要结束回合：

- 不要用「接下来…」「继续：…」这类续跑语当收尾——直接调用工具把下一步做完。
- 只有在全部任务完成、或必须由用户提供信息时才能停；需要用户信息时用一句话明确提问。
- `mcp__ccd_turn__wrap_up` 只用于确实完成后的收尾；不要在任务中途调用它结束回合。
- 全局 Stop 钩子（`~/.claude/hooks/keep_working.py`，已注册在 `~/.claude/settings.json`）会检查任务清单：有 pending/in_progress 项或续跑语收尾时会打回并强制继续，每回合最多自动续跑 5 次（防死循环）；钩子连续 5 次失败会自动熔断，下一条用户消息自动恢复。
- 兜底：如果界面出现「Stop hook failed：…」提示（某些版本把打回显示成失败），同样把它当作"继续执行"的指令，按提示文本继续未完成的工作，不要因此结束回合。
```


### 2.2.1 配置同步规则（`~/agents/agent.md` §10.5，**所有设备都需要**）

其他设备的 agent 必须在自己的 `~/agents/agent.md`（或等价全局规则文件）里加入同一条规则——原文如下：

> **规则**：任何时候做"一次配置、多 agent / 多设备复用"的操作——包括 hooks、settings.json、autocompact、MCP 安装、skills、权限、模型路由等 agent 行为配置——完成后必须询问用户："是否写入同步记忆 `~/agents/sync/sync_agent_config.md`？" 用户同意后更新该文件（本机配置说明、跨平台差异、验证方法），并提交推送到远端 git 仓库。
>
> **Why（2026-10-31）**：用户有多台设备（macOS / Linux / Windows）和多个 agent 客户端，配置只存在单机会导致重复劳动与行为漂移；长任务钩子等关键配置必须一次配置、处处复用。
>
> **How to apply**：文档面向"其他设备的 agent"——只描述原理、路径差异与验收标准，不提供一步到位的脚本，让对方 agent 结合本机环境自行选择最优实现；修改前先读文档避免重复/冲突；密钥一律 `${ENV}` 占位，真实值不入库；CC Switch/供应商路由属机器特有，不纳入同步。

### 2.3 长任务保活钩子（核心配置）

**目标**：Claude Desktop Code tab / CLI 中，模型不得在任务清单未完成时提前收尾。

**五层架构**：
1. `UserPromptSubmit`：每次用户消息注入"长任务模式"上下文；
2. `Stop`：欲结束回合时检查最近一次 `mcp__ccd_turn__update_plan` 清单——有 `pending/in_progress`，或以"继续/接下来/然后/先诊断/我查一下/排查…"等**续跑语**结尾 → `exit 2 + stderr` 打回，强制继续；每用户回合最多 5 次；
3. `PreToolUse`（matcher `mcp__ccd_turn__wrap_up`）：清单未完成时**拒绝 wrap_up**（exit 2）——wrap_up 是"回合结束"的最强信号，本层不依赖 Stop 钩子；
4. `PostToolUse`（matcher `mcp__ccd_turn__update_plan`）：仍有未完成项时注入提醒上下文。
5. `Stop` 放行自检（2026-11-04）：若结尾仍像"意图词 + 动作词"的续跑语（`SUSPECT_TAIL`），记 `STOP-SUSPECT`，并在下一条用户消息注入"钩子自查"提醒；agent 据此自行修补钩子后继续原任务（见 `agent.md` §10.6）。

**可靠性设计**：
- 脚本自身异常一律捕获后 exit 0，绝不因钩子自身阻断对话；
- `keep_working.sh` 包装：解释器兜底（系统 python3 → miniconda python3）、编译自检、纯 shell 兜底、**连续失败熔断**（5 次连续失败写 disabled 标记；下一条用户消息自动清除，10 分钟自动过期）；
- 失败计数只认"钩子进程立即失败"（exit 非 0/2）；中间任何一次成功清零；降级 shell 兜底可工作，不计失败。
- `transcript_path` 兼容 `transcript_path` / `transcriptPath` / `transcript` 三种字段，并按 `session_id` 在 `~/.claude/projects/*/` 反查；动作句式判定不再依赖 transcript 落盘（2026-11-04）。

**热加载事实（2026-10-31 本机实测）**：`settings.json` 的 hooks 修改对**正在运行的 Code tab 会话即时生效**（会话中途新增的 PostToolUse/PreToolUse 立即触发），无需新开对话；SessionStart 仅在启动/恢复/清空时触发。

**注册方式（`settings.json` 的 `hooks` 字段）**：
```json
{
  "SessionStart": [{"matcher": "startup|resume|clear", "hooks": [{"type": "command", "command": "/bin/sh /Users/lei/.claude/hooks/keep_working.sh --session-start", "timeout": 10}]}],
  "Stop": [{"hooks": [{"type": "command", "command": "/bin/sh /Users/lei/.claude/hooks/keep_working.sh", "timeout": 25}]}],
  "PreToolUse": [{"matcher": "mcp__ccd_turn__wrap_up", "hooks": [{"type": "command", "command": "/bin/sh /Users/lei/.claude/hooks/keep_working.sh", "timeout": 15}]}],
  "PostToolUse": [{"matcher": "mcp__ccd_turn__update_plan", "hooks": [{"type": "command", "command": "/bin/sh /Users/lei/.claude/hooks/keep_working.sh", "timeout": 15}]}],
  "UserPromptSubmit": [{"hooks": [{"type": "command", "command": "/bin/sh /Users/lei/.claude/hooks/keep_working.sh", "timeout": 10}]}]
}
```
> Windows 无 `/bin/sh`：直接用 `python`（或 `py -3`）调用 `keep_working.py`，并将解释器兜底与 shell 兜底用 Python 重写；或写 `.cmd` 包装。

**`keep_working.py` 全文**：
```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""keep_working.py — 长任务保活钩子（Claude Code / Claude Desktop Code tab 通用）

机制：
  * UserPromptSubmit：重置本回合计数，并注入一条"长任务模式"上下文。
  * Stop：模型想结束回合时检查
      1) 最近的 mcp__ccd_turn__update_plan 任务清单是否还有 pending/in_progress；
      2) 最后一条 assistant 文本是否以"继续/接下来我/Let me continue…"这类
         续跑声明结尾（且内容很短——真正的长答案不算）。
    命中且本回合未超过续跑上限（默认 6 次）时，输出 decision=block + reason，
    强制模型继续工作；否则放行。
  * 最后一条文本里带问号（在等用户回答）或含 TASK_COMPLETE 标记时直接放行。

安全：任何异常一律放行（exit 0），绝不因钩子本身阻断对话。
日志：~/.claude/hooks/keep_working.log
"""

import glob
import json
import os
import re
import sys
import time

HOOKS_DIR = os.path.expanduser("~/.claude/hooks")
STATE_DIR = os.path.join(HOOKS_DIR, "state")
LOG_PATH = os.path.join(HOOKS_DIR, "keep_working.log")
MAX_BLOCKS = 5  # 每个用户回合最多自动续跑次数（用户要求：最多尝试 5 次）

CONT_TAIL = re.compile(
    r"(继续推进|继续执行|"
    r"继续[：:]\s*\S|"
    r"继续(做|看|处理|验证|跑|检查|实现|修复|写)?[。.!！]?$|"
    r"接下来(我|就|会|将)|下面(我|就)|接着(做|来|执行|验证)|"
    r"现在(就|来|开始)|"
    r"Let me continue|I'?ll continue|Continuing with|Now I'?ll)",
    re.IGNORECASE,
)
# 弱续跑语：只在"短消息 + 结尾从句 + 非引用提及"时才算，避免总结里提到「然后…」被误判
CONT_WEAK = re.compile(r"(然后|随后|下一步)[^。！？!?]{0,60}[。…!！]?\s*$")
QUOTED_WEAK = re.compile(r"[「“\"'](然后|随后|下一步)")
# 用户执行意图：用户消息像"继续/推进/优化/修复/看/读/做/改…"这类动作指令（问句除外）
USER_ACTION = re.compile(r"(继续|推进|优化|修复|解决|实现|调整|处理|清理|检查|加上|加个|删|改|做|搞|看|读|开始|帮我|给我|设计|跑|验证|试)")
# 动作宣告：先看/我要/我来/让我/开始/准备… 且本轮一个工具都没调 → 判定为"只说不做"
CONT_ACTION = re.compile(
    r"(先|再|然后|接着|下一步|这就|马上|稍等|待我|现在去|我去|让我|我来|我要|我在|我正在)"
    r"[^。！？!?]{0,60}"
    r"(诊断|查|看|检查|排查|确认|核对|拉|读|分析|统计|测试|验证|部署|重启|修|改|跑|执行|处理|写|做|试|监控|对比|评估|算|计算|给|整理|汇总|列)"
    r"|我(先|来|去|这就|马上)?(查|检查|排查|诊断|确认|核对|拉取|拉|读取|分析|统计|测试|验证|部署|重启|更新|试|算|计算)(一下|下|个|完)?"
    r"|我(看看|查查|先看|先查)"
)
# 裸动作结尾：最后一个分句直接以动作开头（无"我/先/然后"前缀），如"核对一下它和持仓状态。"
CONT_BARE = re.compile(
    r"(?:^|[。；;！？!?，,\s])"
    r"(核对|检查|确认|查看|查一下|看一下|诊断|排查|拉取|部署|重启|更新|修复|验证|测试|分析|统计|读取|继续|重试|再试|试一下|计算|算一下|整理|汇总|处理|看一下|跑一下)"
    r"[^。！？!?]{0,40}[。！？!?]?\s*$"
)
DONE_MARKERS = ("TASK_COMPLETE", "任务已完成", "全部完成", "收工")
# 漏判自检：结尾是"意图词 + 动作词"但未被上面的规则拦截 → 记 SUSPECT，供下一回合自查
SUSPECT_TAIL = re.compile(
    r"(先|我(?:先|来|去|这就|马上)?|然后|接着|下一步|马上|这就|待|稍后|随后)"
    r"[^。！？!?]{0,30}"
    r"(诊断|排查|核对|拉取|部署|重启|更新|检查|确认|分析|统计|测试|验证|修复|实现|处理|读取|查看|查一下|看一下|看|查)"
    r"[^。！？!?]{0,20}[。！？!?]?\s*$"
)


def log(msg: str) -> None:
    try:
        os.makedirs(HOOKS_DIR, exist_ok=True)
        stamp = time.strftime("%Y-%m-%d %H:%M:%S")
        with open(LOG_PATH, "a", encoding="utf-8") as f:
            f.write(f"[{stamp}] {msg}\n")
    except Exception:
        pass


def state_path(session_id: str) -> str:
    safe = re.sub(r"[^A-Za-z0-9_.-]", "_", session_id or "unknown")
    return os.path.join(STATE_DIR, safe + ".json")


def load_state(path: str) -> dict:
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def save_state(path: str, st: dict) -> None:
    try:
        os.makedirs(STATE_DIR, exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(st, f)
    except Exception:
        pass


def read_transcript(path: str) -> list:
    lines = []
    try:
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    lines.append(json.loads(line))
                except Exception:
                    continue
    except Exception:
        pass
    return lines


def resolve_transcript(data: dict) -> str:
    """兼容不同客户端的字段名；缺失时按 session_id 在 projects 目录里反查。"""
    tp = (data.get("transcript_path") or data.get("transcriptPath")
          or data.get("transcript") or "")
    if tp and os.path.exists(tp):
        return tp
    sid = str(data.get("session_id") or "")
    if not sid:
        return tp
    cands = glob.glob(os.path.expanduser(f"~/.claude/projects/*/{sid}.jsonl"))
    if len(cands) == 1:
        return cands[0]
    cwd = str(data.get("cwd") or os.getcwd())
    enc = cwd.replace("/", "-")
    cand = os.path.expanduser(f"~/.claude/projects/{enc}/{sid}.jsonl")
    if os.path.exists(cand):
        return cand
    return cands[0] if cands else tp


def replay_plan(lines: list) -> list:
    """重放 update_plan 调用，返回当前状态列表。"""
    plan = []
    for d in lines:
        if d.get("type") != "assistant":
            continue
        for b in d.get("message", {}).get("content", []) or []:
            if not isinstance(b, dict) or b.get("type") != "tool_use":
                continue
            name = str(b.get("name", ""))
            if not name.endswith("update_plan"):
                continue
            inp = b.get("input") or {}
            items = inp.get("items")
            if isinstance(items, list):
                plan = []
                for it in items:
                    if isinstance(it, dict):
                        plan.append(str(it.get("status", "pending")))
                    else:
                        plan.append("pending")
            done = inp.get("done")
            if isinstance(done, list):
                for n in done:
                    if isinstance(n, int) and 1 <= n <= len(plan):
                        plan[n - 1] = "completed"
            start = inp.get("start")
            if isinstance(start, int) and 1 <= start <= len(plan):
                if plan[start - 1] != "completed":
                    plan[start - 1] = "in_progress"
            if inp.get("advance"):
                for i, s in enumerate(plan):
                    if s in ("in_progress", "pending"):
                        plan[i] = "completed"
                        for j in range(i + 1, len(plan)):
                            if plan[j] == "pending":
                                plan[j] = "in_progress"
                                break
                        break
    return plan


def last_user_text(lines: list) -> str:
    for i in range(len(lines) - 1, -1, -1):
        d = lines[i]
        if d.get("type") != "user":
            continue
        c = d.get("message", {}).get("content")
        if isinstance(c, list) and c and all(isinstance(b, dict) and b.get("type") == "tool_result" for b in c):
            continue
        if isinstance(c, str):
            return c
        out = []
        for b in c or []:
            if isinstance(b, dict) and b.get("type") == "text":
                out.append(b.get("text", ""))
        return "\n".join(out)
    return ""


def turn_tool_count(lines: list) -> int:
    """统计最后一条真实用户消息之后的 tool_use 数量（tool_result 回调不算用户消息）。"""
    last_user = -1
    for i in range(len(lines) - 1, -1, -1):
        d = lines[i]
        if d.get("type") != "user":
            continue
        c = d.get("message", {}).get("content")
        if isinstance(c, list) and c and all(isinstance(b, dict) and b.get("type") == "tool_result" for b in c):
            continue
        last_user = i
        break
    n = 0
    for d in lines[last_user + 1:]:
        if d.get("type") != "assistant":
            continue
        for b in d.get("message", {}).get("content", []) or []:
            if isinstance(b, dict) and b.get("type") == "tool_use":
                n += 1
    return n


def last_text_from_transcript(lines: list) -> str:
    for d in reversed(lines):
        if d.get("type") != "assistant":
            continue
        texts = []
        for b in d.get("message", {}).get("content", []) or []:
            if isinstance(b, dict) and b.get("type") == "text":
                texts.append(b.get("text", ""))
        if texts:
            return "\n".join(texts)
    return ""


def main() -> int:
    try:
        raw = sys.stdin.read()
        data = json.loads(raw) if raw.strip() else {}
    except Exception:
        return 0

    event = data.get("hook_event_name") or data.get("hookEventName") or ""
    session_id = str(data.get("session_id") or "")
    spath = state_path(session_id)

    # 熔断：wrapper 连续检测到 5 次钩子失败后写下的标记 —— 本会话不再干预
    if os.path.exists(spath + ".disabled"):
        log(f"DISABLED-SKIP session={session_id}")
        return 0

    if event == "UserPromptSubmit":
        prev = load_state(spath)
        note = ""
        if prev.get("suspect"):
            note = (f"【钩子自查】上一回合疑似漏判续跑语（{prev['suspect'][-80:]}）。"
                    "若当时工作未完成，先继续原任务并修补钩子，再处理新指令；若已完成则忽略。")
        save_state(spath, {"blocks": 0})
        log(f"UPS session={session_id} suspect={'yes' if note else 'no'}")
        out = {
            "hookSpecificOutput": {
                "hookEventName": "UserPromptSubmit",
                "additionalContext": note + (
                    "【长任务模式】这是一个需要持续执行的任务：在任务清单全部完成前不要结束回合；"
                    "不要用\"接下来…/继续…\"作为收尾——直接调用工具把下一步做掉；"
                    "只有任务确实完成、或必须由用户提供信息时才能停下。"
                    "若 Stop 钩子打回、或看到「Stop hook failed」提示，说明检测到未完成工作，"
                    "请立即继续，不要复述已写内容。"
                ),
            }
        }
        print(json.dumps(out, ensure_ascii=False))
        return 0

    # —— 第二层兜底：wrap_up 预检 ——
    # 即使 Stop 钩子没有生效（引擎版本差异/执行失败），也不允许在清单未完成时用
    # wrap_up 收尾——该工具的结果会明确告诉模型"回合到此结束"，是最强的提前收尾信号。
    if event == "PreToolUse":
        tool_name = str(data.get("tool_name") or "")
        if tool_name.endswith("wrap_up"):
            transcript_path = resolve_transcript(data)
            plan = replay_plan(read_transcript(transcript_path)) if transcript_path else []
            pending = sum(1 for s in plan if s in ("pending", "in_progress"))
            if pending > 0:
                log(f"WRAPUP-DENY session={session_id} pending={pending}")
                sys.stderr.write(
                    f"任务清单还有 {pending} 项未完成，现在不能收尾。继续执行未完成项；"
                    "只有全部完成或必须由用户提供信息时才可调用 wrap_up。\n")
                return 2
        return 0

    if event == "PostToolUse":
        tool_name = str(data.get("tool_name") or "")
        if tool_name.endswith("update_plan"):
            transcript_path = resolve_transcript(data)
            plan = replay_plan(read_transcript(transcript_path)) if transcript_path else []
            pending = sum(1 for s in plan if s in ("pending", "in_progress"))
            if pending > 0:
                out = {
                    "hookSpecificOutput": {
                        "hookEventName": "PostToolUse",
                        "additionalContext": (
                            f"【任务未完成】清单还有 {pending} 项 pending/in_progress："
                            "按顺序继续执行，全部勾完之前不要结束回合。"
                        ),
                    }
                }
                print(json.dumps(out, ensure_ascii=False))
        return 0

    if event != "Stop":
        return 0

    st = load_state(spath)
    blocks = int(st.get("blocks", 0))

    transcript_path = resolve_transcript(data)
    text = (data.get("last_assistant_message") or data.get("lastAssistantMessage") or "")
    if not text and transcript_path:
        lines = read_transcript(transcript_path)
        text = last_text_from_transcript(lines)
        plan = replay_plan(lines)
    else:
        plan = []
        if transcript_path:
            plan = replay_plan(read_transcript(transcript_path))

    pending = sum(1 for s in plan if s in ("pending", "in_progress"))
    tail = text.strip()[-160:]
    short = len(text.strip()) < 900
    awaiting_user = bool(re.search(r"[?？]\s*$", text.strip()[-120:]))
    done = any(m in text for m in DONE_MARKERS)
    cont_tail = bool(short and tail and CONT_TAIL.search(tail))
    if not cont_tail and len(text.strip()) < 600 and CONT_WEAK.search(tail) and not QUOTED_WEAK.search(tail):
        cont_tail = True
    # 只说不做：短消息 + 结尾在宣告动作 → 打回要求立即动手（不依赖 transcript）
    if not cont_tail and len(text.strip()) < 600:
        if CONT_ACTION.search(tail) and not QUOTED_WEAK.search(tail):
            cont_tail = True
        elif CONT_BARE.search(tail) and not QUOTED_WEAK.search(tail):
            cont_tail = True
    if not cont_tail and len(text.strip()) < 600 and transcript_path:
        lines_all = read_transcript(transcript_path)
        zero_tools = turn_tool_count(lines_all) == 0
        user_text = last_user_text(lines_all).strip()
        # 意图判定：用户下达的是执行指令、不是问句；本轮零工具调用；回复又短 → 视为"只说不做"
        if zero_tools and user_text and not re.search(r"[?？]\s*$", user_text) \
                and USER_ACTION.search(user_text) and not awaiting_user and not done:
            cont_tail = True
    incomplete = (pending > 0 or cont_tail) and not awaiting_user and not done

    if incomplete and blocks < MAX_BLOCKS:
        st["blocks"] = blocks + 1
        save_state(spath, st)
        if pending > 0:
            why = f"任务清单还有 {pending} 项未完成"
        else:
            why = "你上一条消息声称还要继续（以续跑语收尾），但回合提前结束了"
        reason = (
            f"{why}。请立即继续执行：直接调用工具推进下一步，不要复述已经写过的内容，"
            "不要再次以\"接下来…\"收尾；完成全部工作后再停，若确实需要用户提供信息请明确提问。"
        )
        log(f"STOP-BLOCK session={session_id} blocks={st['blocks']} pending={pending} cont_tail={cont_tail}")
        # 用 exit 2 + stderr 的通用契约（JSON decision 在部分版本里会被标成 hook failed）
        sys.stderr.write(reason + "\n")
        return 2

    if incomplete and blocks >= MAX_BLOCKS:
        log(f"STOP-ALLOW(cap) session={session_id} blocks={blocks} pending={pending}")
    else:
        log(f"STOP-ALLOW session={session_id} pending={pending} cont_tail={cont_tail} awaiting_user={awaiting_user} done={done} tp={'yes' if transcript_path else 'no'} keys={','.join(sorted(data.keys()))}")
        if not incomplete and not awaiting_user and not done and short and SUSPECT_TAIL.search(tail):
            st["suspect"] = tail[-200:]
            log(f"STOP-SUSPECT session={session_id} tail={tail[-90:]!r}")
    st["blocks"] = 0
    save_state(spath, st)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        sys.exit(0)
```

**`keep_working.sh` 全文**：
```sh
#!/bin/sh
# keep_working.sh — 长任务保活钩子包装（2026-10-31 第三版）
# ① 双解释器兜底 ② 编译自检 ③ 纯 shell 兜底 ④ 熔断：连续 5 次失败即禁用本会话钩子
SCRIPT=${KEEP_WORKING_SCRIPT:-/Users/lei/.claude/hooks/keep_working.py}
STATE=${KEEP_WORKING_STATE:-/Users/lei/.claude/hooks/state}
LOG=${KEEP_WORKING_LOG:-/Users/lei/.claude/hooks/keep_working.log}
PY1=/usr/bin/python3
PY2=/Users/lei/miniconda3/bin/python3
MODE="${1:-}"
MAX_FAILS=5

mkdir -p "$STATE"
INPUT=$(cat)
SID=$(printf '%s' "$INPUT" | sed -n 's/.*"session_id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -1 | tr -cd 'A-Za-z0-9_.-')
[ -n "$SID" ] || SID=unknown
DISABLED="$STATE/$SID.disabled"
STREAK="$STATE/$SID.failstreak"

log() { printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOG" 2>/dev/null; }

pick_py() {
	for p in "$PY1" "$PY2"; do
		[ -x "$p" ] || continue
		"$p" -c 'import sys' >/dev/null 2>&1 || continue
		"$p" -m py_compile "$SCRIPT" >/dev/null 2>&1 || continue
		printf '%s' "$p"
		return 0
	done
	return 1
}

fail_tick() {
	n=$(cat "$STREAK" 2>/dev/null || echo 0)
	n=$((n + 1))
	printf '%s' "$n" > "$STREAK"
	if [ "$n" -ge "$MAX_FAILS" ]; then
		: > "$DISABLED"
		log "HOOK-FUSE session=$SID 连续失败 $n 次，已禁用本会话钩子"
	fi
}

ok_tick() { rm -f "$STREAK"; }

# 用户新消息 = 新的尝试预算：自动清除熔断与失败计数（无需手动删除）
case "$INPUT" in
	*'"hook_event_name":"UserPromptSubmit"'*|*'"hookEventName":"UserPromptSubmit"'*)
		rm -f "$DISABLED" "$STREAK"
		;;
esac

# 熔断标记 10 分钟自动过期（最后的自动恢复兜底）
if [ -f "$DISABLED" ]; then
	[ -n "$(find "$DISABLED" -mmin +10 2>/dev/null)" ] && rm -f "$DISABLED" "$STREAK"
fi

# 熔断已触发：直接放行
[ -f "$DISABLED" ] && exit 0

if [ "${KEEP_WORKING_FORCE_SHELL:-0}" = "1" ]; then
	P=""
else
	P=$(pick_py) || P=""
fi

if [ "$MODE" = "--session-start" ]; then
	if [ -n "$P" ]; then
		ok_tick
		exit 0
	fi
	fail_tick
	printf '%s' '{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"【警告】长任务保活钩子自检失败（Python 不可用或脚本损坏）。本会话请自行遵守长任务规则：任务清单完成前不要结束回合，不要用「接下来…/继续…」收尾，只有完成或必须由用户提供信息时才停。"}}'
	exit 0
fi

if [ -n "$P" ]; then
	printf '%s' "$INPUT" | "$P" "$SCRIPT"
	rc=$?
	if [ "$rc" -eq 0 ] || [ "$rc" -eq 2 ]; then
		ok_tick
	else
		fail_tick
	fi
	exit "$rc"
fi

# —— 纯 shell 兜底（Python 完全不可用；降级可工作，不计失败）——
case "$INPUT" in
	*'"hook_event_name":"Stop"'*|*'"hookEventName":"Stop"'*)
		if printf '%s' "$INPUT" | grep -qE '"status"[[:space:]]*:[[:space:]]*"(pending|in_progress)"|继续|接下来'; then
			echo '任务未完成（shell 兜底判定）。请继续执行未完成项，全部完成前不要结束回合。' >&2
			exit 2
		fi
		;;
	*'wrap_up'*)
		echo '钩子降级运行（Python 不可用）：无法核对清单，先继续完成工作，暂不允许 wrap_up 收尾。' >&2
		exit 2
		;;
esac
exit 0
```

### 2.4 MCP 服务器

统一放在 `~/agents/MCP/<server>/`，各自带 `.mcp.json`；`~/agents/MCP/sync.py` 负责分发到各 agent。仓库副本在 `payload/mcp/`（mywebsearch 为完整源码；scope-recall 为配置；davinci 见上游安装说明）。

| server | 运行时 | 关键点 |
|---|---|---|
| `davinci-resolve` | 专属 venv `~/agents/MCP/davinci-resolve-mcp/venv/bin/python` | 依赖本机 DaVinci Resolve 安装路径（macOS） |
| `mywebsearch` | `~/agents/virtualenvs/agent-shared-test/bin/python` | 规避上游 WebSearch 流式限制的自建搜索 MCP |
| `scope-recall` | 同上 | 需 `~/agents/scope_recall/instance/*.json` 与 embedding env |
| `video-downloader` | `~/agents/virtualenvs/agent-shared-test/bin/python` | yt-dlp + imageio-ffmpeg（静态 ffmpeg 二进制）；给链接即可下载，支持 1800+ 站点；6 个工具见下 |
| `mcp-server-commands` | `npx -y mcp-server-commands@0.8.2` | 无本地运行时依赖 |

`video-downloader` 工具集：`video_probe`（只探测标题/时长/清晰度）、`video_download`（下载，久任务转后台返回 `job_id`）、`video_job_status` / `video_job_list` / `video_job_cancel`、`video_info`（环境自检）。参数支持 `quality=2160/1080/720/480/360`、`audio_only` + `audio_format=mp3/m4a/opus/wav/flac`、`playlist_items="1-5"` 批量、`cookies_from_browser="chrome"` 处理登录内容；默认输出 `~/Downloads/video-downloader`。依赖仅 `yt-dlp` + `imageio-ffmpeg`（后者提供静态 ffmpeg，server 首次启动自动软链到 `bin/ffmpeg` 供音视频轨合并）。

**Desktop 侧配置**（macOS：`~/Library/Application Support/Claude-3p/claude_desktop_config.json`；Windows：`%APPDATA%\Claude\claude_desktop_config.json`；Linux：`~/.config/Claude/claude_desktop_config.json`，视安装方式）：
```json
{
  "mcpServers": {
    "mcp-server-commands": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-server-commands@0.8.2"
      ]
    },
    "scope-recall": {
      "command": "/Users/lei/agents/virtualenvs/agent-shared-test/bin/python",
      "args": [
        "-I",
        "-B",
        "-m",
        "scope_recall.adapters.codex.mcp_entry",
        "--config",
        "/Users/lei/agents/scope_recall/instance/codex-installation.json",
        "--workspace",
        "/Users/lei/Documents",
        "--env-file",
        "/Users/lei/agents/scope_recall/instance/embedding.env"
      ]
    },
    "mywebsearch": {
      "command": "/Users/lei/agents/virtualenvs/agent-shared-test/bin/python",
      "args": [
        "/Users/lei/agents/MCP/mywebsearch/server.py"
      ],
      "env": {
        "PYTHONUNBUFFERED": "1"
      }
    },
    "video-downloader": {
      "command": "/Users/lei/agents/virtualenvs/agent-shared-test/bin/python",
      "args": [
        "/Users/lei/agents/MCP/video-downloader/server.py"
      ],
      "env": {
        "PYTHONUNBUFFERED": "1"
      }
    },
    "davinci-resolve": {
      "command": "/Users/lei/agents/MCP/davinci-resolve-mcp/venv/bin/python",
      "args": [
        "/Users/lei/agents/MCP/davinci-resolve-mcp/src/server.py"
      ],
      "env": {
        "RESOLVE_SCRIPT_API": "/Applications/DaVinci Resolve.app/Contents/Resources/Developer/Scripting",
        "RESOLVE_SCRIPT_LIB": "/Applications/DaVinci Resolve.app/Contents/Libraries/Fusion/fusionscript.so",
        "PYTHONPATH": "/Applications/DaVinci Resolve.app/Contents/Resources/Developer/Scripting/Modules",
        "PYTHONUNBUFFERED": "1"
      }
    }
  },
  "deploymentMode": "3p",
  "coworkUserFilesPath": "/Users/lei/agents/Claude",
  "preferences": {
    "menuBarEnabled": true,
    "launchPreviewPersistedWorkspaces": [],
    "launchPreviewSessionScopedSessions": [],
    "localAgentModeTrustedFolders": [
      "/Users/lei/Downloads/QuantTrade"
    ],
    "coworkLegacyRootGrantsPruned": true,
    "coworkScheduledTasksEnabled": true,
    "coworkHipaaRestricted": false,
    "orgWorkAcrossAppsDisabled": false,
    "ccdScheduledTasksEnabled": true,
    "sidebarMode": "epitaxy",
    "bypassPermissionsOptInByAccount": {
      "6c431309-c9dc-4561-893c-885f197cb684": true
    },
    "bypassPermissionsGateByAccount": {
      "6c431309-c9dc-4561-893c-885f197cb684": true
    },
    "coworkWebSearchEnabled": true,
    "coworkModelAutoFallbackByAccount": {
      "6c431309-c9dc-4561-893c-885f197cb684": true
    },
    "keepAwakeEnabled": true,
    "remoteToolsDeviceName": "leidemac-mini-local",
    "epitaxyPrefs": {
      "ccd-sessions-filter": {
        "state": {
          "selectedProjects": []
        },
        "version": 0
      },
      "desktop-frame.paneStore.v1": {
        "state": {
          "extraPanesByMode": {},
          "colWeightsByMode": {},
          "rowSplit": 0.5,
          "draftNonce": 0,
          "lastPrimaryCodeSession": {
            "id": "local_f2eebf7d-c09b-4ac2-8a68-297e2e786095",
            "type": "local"
          }
        },
        "version": 4
      },
      "dframe-code-sections": {
        "6c431309-c9dc-4561-893c-885f197cb684/00000000-0000-4000-8000-000000000001": {
          "sections": [
            {
              "id": "pinned",
              "kind": "pinned",
              "v": 2,
              "name": "",
              "order": 0,
              "sortBy": "recency",
              "ascending": false,
              "show": {
                "metadata": false,
                "emptyGroups": false,
                "sideChats": false
              },
              "collapsed": false,
              "shown": true
            },
            {
              "id": "routines",
              "kind": "routines",
              "v": 2,
              "name": "",
              "order": 1,
              "sortBy": "recency",
              "ascending": false,
              "show": {
                "metadata": false,
                "emptyGroups": false,
                "sideChats": false
              },
              "collapsed": true,
              "shown": false
            },
            {
              "id": "sessions",
              "kind": "sessions",
              "v": 2,
              "name": "",
              "order": 2,
              "sortBy": "recency",
              "ascending": false,
              "show": {
                "metadata": false,
                "emptyGroups": false,
                "sideChats": false
              },
              "collapsed": false,
              "shown": true
            }
          ],
          "migratedFrom": 1,
          "prefsSeeded": true
        }
      },
      "dframe-group-scopes": {},
      "dframe-local-slice": {
        "pinnedOrder": [],
        "homeProjectsPinnedOrder": []
      },
      "epitaxy-auto-default-notice-seen.6c431309-c9dc-4561-893c-885f197cb684": true,
      "starred-cowork-spaces": [
        "7713dc1e-b810-4623-86e0-06ab25d1dde3",
        "0ea80f6f-9d0d-46f7-8c40-fa5535071dd7",
        "3038cf39-4965-4bf9-8295-05e730fd76fc",
        "afe49d44-2b21-4d5b-8576-515dc125dad2"
      ],
      "starred-local-code-sessions": [],
      "starred-local-routines": [],
      "starred-session-groups": [],
      "epitaxy-split-suggestion": {
        "state": {
          "shownCount": 1,
          "accepted": false,
          "dismissCount": 0,
          "lastDismissedAt": 0
        },
        "version": 0
      },
      "epitaxy-serene-whistle-decided": {
        "local_f2eebf7d-c09b-4ac2-8a68-297e2e786095": {
          "base": "claude-sonnet-5",
          "kept": true
        }
      },
      "epitaxy-auto-mode-consented.6c431309-c9dc-4561-893c-885f197cb684": true,
      "epitaxy-folder-permission-mode-v2.6c431309-c9dc-4561-893c-885f197cb684": {
        "/Users/lei/Downloads/idea": "auto"
      }
    }
  }
}
```
> 其他设备：先装对应运行时（venv/npx），再把 `.mcp.json` 路径换成本机路径；`scope-recall` 的 instance 配置需按仓库 README 单独初始化。

### 2.5 Skills

- 共享源：`~/agents/skills/`（diagram-design、drawio、drawio-academic-skills、scholar-slides）；仓库副本在 `payload/skills/`（完整目录）；
- Claude Code 侧：`~/.claude/skills/` 同名技能；
- 其他 agent 由各自技能目录或 `~/agents/MCP/sync.py` 分发。

### 2.6 运行时环境

- `/usr/bin/python3`（3.9，Xcode CLT）与 `/Users/lei/miniconda3/bin/python3`（3.14）并存；钩子优先系统 python3，失败自动切 miniconda。
- 共享虚拟环境：`~/agents/virtualenvs/agent-shared-test/bin/python`（执行引擎，禁止 `pip --upgrade` 污染）。
- Node：遵循仓库 lockfile；一次性 CLI 用 `npx -y`，禁止全局安装。
- 桌面 App：`/Applications/Claude.app`（Claude-3p，user-data-dir `~/Library/Application Support/Claude-3p`）。

**依赖归口（三级，见 `~/agents/agent.md` §10.7）**——先判断"谁会再用它、用多久"：

| 级别 | 判断标准 | 位置 |
|---|---|---|
| 系统级 | 跨会话/跨项目复用（MCP、常驻工具链） | 优先并入 `agent-shared-test`；确实冲突才新建 `~/agents/virtualenvs/<name>/` |
| 项目级 | 只服务当前项目但长期需要 | 项目内 `.venv/`；冲突兜底 `<project_root>/tmp/test_venv/` |
| 一次性 | 只本会话调试，用户未要求保留 | `<project_root>/tmp/`，用完即删 |

- 系统级**绝不能**放进任何项目的 `tmp/`——下个会话看不见，等于每次重造。
- 项目级 `.venv/`、`tmp/test_venv/` 是允许且正确的位置，不要为"复用"把项目依赖塞进全局。
- 共享环境当前额外承载：`yt-dlp`、`imageio-ffmpeg`（静态 ffmpeg），供 `video-downloader` MCP 使用。

### 2.7 代理分流规则（Clash Verge Rev 全局扩展，不含订阅与密钥）

- **同步文件**：`payload/clash-verge/Script.js`（全局扩展脚本）与 `payload/clash-verge/Merge.yaml`（全局扩展合并配置）；**零订阅 URL、零节点密码、零私钥**，对任意第三方机场与自建订阅均通用。
- **核心策略**：
  1. **Claude / Anthropic 纯日本硬隔离**：自动筛选当前订阅中的真实日本节点（匹配 `日本/东京/大阪/埼玉/🇯🇵/JP/NRT/HND/TYO/KIX/OSA/Japan/Tokyo/Osaka/Saitama`，排除含 `勿选/流量/到期/用量/📊` 等提示节点与其他地区节点），仅生成纯手动固定分组 `🇯🇵 Claude-JP-Only`（`select`，仅含真实日本节点与 `REJECT`，无任何自动跳 IP 分组与 `DIRECT`）；若当前订阅无日本节点，所有 Claude 规则直接指向 `REJECT` 防串区封号。
  2. **置顶覆盖主站 + 风控辅助域名**：除 `claude.ai / claude.com / claude.app / claude.gg / clau.de / claudeusercontent.com / claudemcpcontent.com / anthropic.com / GEOSITE,anthropic / DOMAIN-KEYWORD,claude|anthropic` 外，一并锁定 `siftscience.com / sift.com / us5.datadoghq.com / us.sentry.io / statsigapi.net / challenges.cloudflare.com / usefathom.com / intercom.io / intercomcdn.com / stripe.com / stripe.network / fcmtoken.googleapis.com / 34.8.0.0/16` 与 `PROCESS-NAME,claude`（先置顶放行 `127.0.0.0/8`、`::1/128` 直连，不干扰本机 CC Switch）。
  3. **彻底清除自动分组与主控权收拢（适配任意第三方机场）**：自动识别订阅中的所有自动分组（`url-test` / `fallback` / `load-balance`）并**直接从 `proxy-groups` 删除**，同时从剩余所有手动 `select` 分组的节点列表中剔除对它们的引用（若某第三方机场的手动组原本只列了自动组，自动按原位展开其真实节点防空组且避免 `DIRECT` 排第一）；所有指向自动组的规则（含 `MATCH`）统一改写回主手动选择组（`Proxies` / `节点选择` / `Proxy` 等；若订阅完全无手动组则自动补建 `Proxies`），彻底杜绝任何自动测速与后台静默切区。
  4. **Tailscale 分流**（`Merge.yaml`）：控制面（`controlplane/login.tailscale.com`、`192.200.0.0/16`）走代理，DERP 中继与内网段（`100.64.0.0/10`）直连并排除出 TUN。
- **跨平台目标目录（安装前先备份原文件，覆盖后在 Clash Verge 重载配置或重启客户端生效）**：
  - macOS：`~/Library/Application Support/io.github.clash-verge-rev.clash-verge-rev/profiles/`
  - Windows：`%APPDATA%\io.github.clash-verge-rev.clash-verge-rev\profiles\`
  - Linux：`~/.local/share/io.github.clash-verge-rev.clash-verge-rev/profiles/`
- **验收标准**：保持「规则模式（Rule）」+ TUN 开启；验证 `https://claude.ai/cdn-cgi/trace` 返回 `loc=JP`；确认 Mihomo `/proxies` 中零 `URLTest` / `Fallback` / `LoadBalance` 自动分组；确认 `🇯🇵 Claude-JP-Only` 中不含任何非日本节点与 `DIRECT`；切换至无日本节点订阅时 Claude 规则目标自动变为 `REJECT`。

---

## 3. 其他设备适配指南（给对方的 agent）

### 3.1 通用原则

1. **先探测再安装**：Claude Code 是否存在/版本/配置目录；Python 解释器与版本；Node/npx；shell 类型。
2. **路径全部本机化**：不要复制 `/Users/lei/...`；Windows 用 `%USERPROFILE%\...`，Linux 用 `$HOME/...`。
3. **hook 命令用绝对解释器路径**，避免 PATH 差异；Windows 用 `py -3` 或 `python.exe` 全路径。
4. **UTF-8**：Windows 上 Python 读写 JSON 显式 `encoding="utf-8"`。
5. **先备份再改**：`settings.json` 改前复制 `.bak.<时间戳>`。
6. **验证优先**：按 §6 清单逐项跑通再交付。

### 3.2 macOS

- 与本机同构：`~/.claude/`；hooks 用 `/bin/sh` 包装可直接复用；
- Python：系统 `/usr/bin/python3`（需 Xcode CLT）或 Homebrew/miniconda；
- Desktop 配置：官方版 `~/Library/Application Support/Claude/claude_desktop_config.json`；第三方版按实际 user-data-dir。

### 3.3 Linux

- 配置目录同为 `~/.claude/`；
- hooks：`/bin/sh` 包装可直接复用；脚本兼容 Python 3.8+；
- Desktop 配置：`~/.config/Claude/claude_desktop_config.json`（无官方 Desktop 时以 CLI 为主）；
- 如需定时 pull：用户级 systemd timer 或 cron，**仅在用户同意后**添加。

### 3.4 Windows

- 配置目录：`%USERPROFILE%\.claude\`（`C:\Users\<user>\.claude`）；
- **没有 `/bin/sh`**：hooks 直接调用 `python`/`py -3` 执行 `keep_working.py`；shell 兜底逻辑移植为 Python 或写 `.cmd` 包装；
- 路径分隔符：JSON 内双反斜杠或正斜杠；脚本用 `pathlib`；
- Desktop 配置：`%APPDATA%\Claude\claude_desktop_config.json`；
- 终端编码：`PYTHONUTF8=1` 或在脚本内 `sys.stdout.reconfigure(encoding="utf-8")`。

### 3.5 各客户端差异

| 客户端 | 配置点 |
|---|---|
| Claude Code CLI | `~/.claude/settings.json`、`~/.claude/CLAUDE.md`、hooks、skills |
| Claude Desktop | `claude_desktop_config.json`（MCP）；Code tab 共用 `~/.claude` 设置 |
| Codex / WorkBuddy / Antigravity | 由 `~/agents/MCP/sync.py` 分发 MCP；规则文件按各自约定放置 |

---

## 4. 同步操作规范

1. **本机新增可复用配置**（hooks、autoCompact、MCP、skills、权限等）：完成后询问用户"是否写入同步记忆"；同意 → 更新对应章节 + §7 → commit/push。
2. **其他设备拉取**：`git pull` → 通读 §2/§3 → 本机适配 → §6 验证 → 本机差异补进 §7 → push。
3. **不要**把 token、私钥、口令写入本文件；用 `${ENV_NAME}` 占位。
4. 大文件（venv、node_modules、模型权重）不入库。

---

## 5. 安全边界

- 本文件可能被多台设备读取，默认按"半公开"处理，敏感值一律占位。
- MCP 的 API key、`scope_recall/instance/embedding.env` 等不复制，各机自行配置。
- Desktop 配置中的 `deploymentMode`、`coworkUserFilesPath` 等属本机特有，按需改写。

---

## 6. 验证清单（配置完成后逐项）

- [ ] `python3 -c "import json;json.load(open('<settings.json>'))"` 通过；
- [ ] hooks 脚本可执行：`sh <hook.sh>`（无输入 exit 0）或 `python <hook.py>`；
- [ ] 假事件测试：Stop + 未完成清单 → exit 2；Stop + 已完成 → exit 0；wrap_up + 未完成 → exit 2；
- [ ] 新开 Code tab / CLI 会话发一条消息，确认钩子生效（日志/上下文）；
- [ ] MCP：每个 server 能在对应客户端启动（工具列表可见）；
- [ ] 备份文件已生成，回滚路径明确。

---

## 7. 变更记录

- 2026-10-31 v1：初版。汇总 macOS 本机配置（Claude Code settings/CLAUDE.md、长任务钩子四层 + 熔断、MCP 四件套、skills、运行时），给出 Linux/Windows 适配原则与验收清单；建立 `~/agents/sync` 与 jpvps bare 仓库。明确不包含 CC Switch/供应商路由与任何 token。
- 2026-11-04 v2：修复 Stop 漏判。"先诊断 VPS 时钟。""我查一下成交明细…"等动作句式未被识别；续跑语新增"先诊断/我查一下/排查/核对/拉取…"等；动作判定不再依赖 transcript；transcript 字段兼容三种命名并按 session_id 反查；新增 `SUSPECT_TAIL` 放行自检与下回合"钩子自查"注入；selftest 增至 8 类用例（全部 PASS）。
- 2026-11-05 v2.1：补"裸动作结尾"漏判（"核对一下…"）、"我在试…"、"先…算/给方案"；新增 `CONT_BARE` 分句级动作检测；selftest 扩到 11 类用例（ALL PASS）。
- 2026-11-05 v3：新增 `video-downloader` MCP（yt-dlp + imageio-ffmpeg 静态 ffmpeg，复用共享环境，6 工具：probe/download/job_status/job_list/job_cancel/info）；§2.6 补"依赖三级归口"（系统级→共享环境 / 项目级→项目 `.venv` / 一次性→项目 `tmp`），对应 `~/agents/agent.md` §10.7。教训：初版曾把系统级 MCP 放进 `~/agents/MCP/<server>/.venv`（错位），又一度矫枉过正禁止项目 `.venv`（过界），三级模型才是正确抽象。
- 2026-12-28 v4：新增 `payload/clash-verge/{Script.js,Merge.yaml}` 与 §2.7（Clash Verge Rev 跨订阅通用全局分流：Claude/Anthropic 及 Sift/Cloudflare/Datadog US5/Sentry/Statsig/Stripe 等辅助域名强制纯日本节点 + 无日本节点直接 `REJECT` 兜底；`♻️ 自动选择` 规则收拢归口到 `Proxies`；Tailscale 控制面代理/DERP 与 CGNAT 直连）。零订阅 URL 与密钥，可直接跨设备同步。
- 2026-12-28 v4.1：升级 `payload/clash-verge/Script.js` 与 §2.7，从「仅改写规则」升级为**彻底删除所有 `url-test` / `fallback` / `load-balance` 自动分组**并清理所有手动组中的引用（第三方机场手动组若仅引用自动组则自动原位展开真实节点），实现 100% 手动可控、零自动分组残留。
