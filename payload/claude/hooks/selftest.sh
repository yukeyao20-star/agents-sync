#!/bin/sh
# 长任务钩子回归自测：构造四类事件，验证判定符合预期
# 用法：sh ~/.claude/hooks/selftest.sh   （全部通过输出 ALL PASS）
H=/Users/lei/.claude/hooks
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
mk() { printf '%s\n' "$2" > "$T/$1.jsonl"; }
mk notools '{"type":"user","message":{"content":"继续推进游戏"}}
{"type":"assistant","message":{"content":[{"type":"text","text":"先读相关代码结构。"}]}}'
mk question '{"type":"user","message":{"content":"这是做什么的？"}}
{"type":"assistant","message":{"content":[{"type":"text","text":"一个湖畔沙盒小品。"}]}}'
mk tools '{"type":"user","message":{"content":"继续推进游戏"}}
{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Bash","input":{}}]}}
{"type":"user","message":{"content":[{"type":"tool_result","content":"ok"}]}}
{"type":"assistant","message":{"content":[{"type":"text","text":"已完成并通过验证。"}]}}'
mk pending '{"type":"assistant","message":{"content":[{"type":"tool_use","name":"mcp__ccd_turn__update_plan","input":{"items":[{"content":"a","status":"in_progress"}]}}]}}'
run() { echo "{\"hook_event_name\":\"$1\",\"session_id\":\"selftest-$2\",\"tool_name\":\"$3\",\"transcript_path\":\"$T/$4.jsonl\"}" | /bin/sh "$H/keep_working.sh" >/dev/null 2>&1; echo $?; }
runmsg() { echo "{\"hook_event_name\":\"Stop\",\"session_id\":\"selftest-$1\",\"last_assistant_message\":\"$2\"}" | /bin/sh "$H/keep_working.sh" >/dev/null 2>&1; echo $?; }
fail=0
[ "$(run Stop a '' notools)" = "2" ] || { echo "FAIL notools"; fail=1; }
[ "$(run Stop b '' question)" = "0" ] || { echo "FAIL question"; fail=1; }
[ "$(run Stop c '' tools)" = "0" ] || { echo "FAIL tools"; fail=1; }
[ "$(run Stop d '' pending)" = "2" ] || { echo "FAIL pending"; fail=1; }
[ "$(run PreToolUse e mcp__ccd_turn__wrap_up pending)" = "2" ] || { echo "FAIL wrapup"; fail=1; }
[ "$(runmsg f '价格跌到 1058。先诊断 VPS 时钟。')" = "2" ] || { echo "FAIL cont-action-first"; fail=1; }
[ "$(runmsg g '我查一下成交明细和状态文件，确认不是逻辑 bug。')" = "2" ] || { echo "FAIL cont-action-check"; fail=1; }
[ "$(runmsg h '现价 1064，网格累计 +1.40U，空腿五档在挂，多腿关闭。')" = "0" ] || { echo "FAIL complete-answer"; fail=1; }
[ "$(runmsg i '止损单已挂上，核对一下它和持仓状态。')" = "2" ] || { echo "FAIL bare-action"; fail=1; }
[ "$(runmsg j '我在试正确参数。')" = "2" ] || { echo "FAIL wo-zai-shi"; fail=1; }
[ "$(runmsg k '账户权益 32.9U，风险已核对。')" = "0" ] || { echo "FAIL checked-done"; fail=1; }
rm -f "$H"/state/selftest-*.json
if [ "$fail" = "0" ]; then echo "ALL PASS"; else echo "FAILED"; exit 1; fi
