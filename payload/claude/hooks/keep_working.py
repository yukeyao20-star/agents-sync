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
