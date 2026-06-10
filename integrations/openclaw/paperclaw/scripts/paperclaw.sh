#!/usr/bin/env bash
# paperclaw.sh - thin CLI over the local Paperclaw REST API.
# Requires curl and jq. Reads PAPERCLAW_API_BASE_URL (default http://localhost:8000).
set -euo pipefail

BASE="${PAPERCLAW_API_BASE_URL:-http://localhost:8000}"

usage() {
  cat <<'EOF'
Usage: paperclaw.sh <command> [args]

  strategies                            List available strategies
  generate "<desc>" [--symbols A,B]     Generate a strategy spec from plain English
  run "<desc>" --symbols A,B --start YYYY-MM-DD --end YYYY-MM-DD [--capital N]
                                        Generate a strategy and start a backtest
  status <run_id>                       Show run status (queued|running|done|error)
  result <run_id>                       Show backtest metrics and equity summary
  explain <run_id> [--symbol S]         Show each decision cycle: strategy signal,
                                        advisor opinions, aggregated decision, risk, fill
EOF
  exit 1
}

api() { # api <method> <path> [json-body]
  local method="$1" path="$2" body="${3:-}" out code
  if [ -n "$body" ]; then
    out=$(curl -sS -w $'\n%{http_code}' -X "$method" "$BASE$path" \
      -H 'Content-Type: application/json' -d "$body")
  else
    out=$(curl -sS -w $'\n%{http_code}' -X "$method" "$BASE$path")
  fi
  code="${out##*$'\n'}"
  out="${out%$'\n'*}"
  if [ "${code:0:1}" != 2 ]; then
    echo "API error $code: $(echo "$out" | jq -r '.detail // .' 2>/dev/null || echo "$out")" >&2
    exit 1
  fi
  echo "$out"
}

symbols_json() { # "aapl,msft" -> ["AAPL","MSFT"]
  echo "$1" | tr ', ' '\n\n' | jq -R 'select(length > 0) | ascii_upcase' | jq -sc .
}

cmd_strategies() {
  api GET /strategies | jq -r '.[] | "\(.type)\t\(.name) - \(.description)"'
}

cmd_generate() {
  local desc="$1"; shift
  local symbols=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --symbols) symbols="$2"; shift 2 ;;
      --start|--end) shift 2 ;; # accepted for parity with run; generate does not use dates
      *) usage ;;
    esac
  done
  local body
  if [ -n "$symbols" ]; then
    body=$(jq -nc --arg d "$desc" --argjson u "$(symbols_json "$symbols")" \
      '{description: $d, universe: $u}')
  else
    body=$(jq -nc --arg d "$desc" '{description: $d}')
  fi
  api POST /strategies/generate "$body" | jq .
}

cmd_run() {
  local desc="$1"; shift
  local symbols="" start="" end="" capital=100000
  while [ $# -gt 0 ]; do
    case "$1" in
      --symbols) symbols="$2"; shift 2 ;;
      --start)   start="$2";   shift 2 ;;
      --end)     end="$2";     shift 2 ;;
      --capital) capital="$2"; shift 2 ;;
      *) usage ;;
    esac
  done
  if [ -z "$symbols" ] || [ -z "$start" ] || [ -z "$end" ]; then
    echo "run requires --symbols, --start, and --end" >&2
    exit 1
  fi
  local universe gen name spec cfg created
  universe=$(symbols_json "$symbols")

  gen=$(api POST /strategies/generate \
    "$(jq -nc --arg d "$desc" --argjson u "$universe" '{description: $d, universe: $u}')")
  name=$(echo "$gen" | jq -r .name)
  spec=$(echo "$gen" | jq -c .spec)
  echo "strategy: $name"
  echo "spec: $spec"

  cfg=$(jq -nc --arg name "$name" --argjson u "$universe" --arg s "$start" --arg e "$end" \
    --argjson cap "$capital" --argjson spec "$spec" '{
      name: $name,
      mode: "backtest",
      universe: $u,
      start_date: $s,
      end_date: $e,
      starting_capital: $cap,
      strategy: {type: "nl_generated", params: $spec},
      advisors_enabled: ["chart", "news", "macro"],
      aggregator: {type: "weighted_vote", weights: {chart: 0.5, news: 0.3, macro: 0.2}},
      risk: {max_position_pct: 0.2, max_drawdown_pct: 0.25, long_only: true},
      cadence: "daily"
    }')
  created=$(api POST /runs "$cfg")
  echo "run_id: $(echo "$created" | jq -r .run_id)"
  echo "status: $(echo "$created" | jq -r .status)"
}

cmd_status() {
  api GET "/runs/$1" | jq -r '"\(.status)  (\(.name), \(.start_date) to \(.end_date))"'
}

cmd_result() {
  api GET "/runs/$1/result" | jq -r '
    "status: \(.status)",
    "total_return: \(.metrics.total_return)",
    "sharpe: \(.metrics.sharpe)",
    "max_drawdown: \(.metrics.max_drawdown)",
    "win_rate: \(.metrics.win_rate)",
    "num_trades: \(.metrics.num_trades)",
    if (.equity_curve | length) > 0 then
      "equity: \(.equity_curve[0].equity) -> \(.equity_curve[-1].equity)  (\(.equity_curve[0].date) to \(.equity_curve[-1].date))"
    else
      "equity: no curve yet"
    end'
}

cmd_explain() {
  local id="$1"; shift
  local qs=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --symbol) qs="?symbol=$2"; shift 2 ;;
      *) usage ;;
    esac
  done
  api GET "/runs/$id/ledger$qs" | jq -r '.[] |
    "=== \(.sim_date) \(.symbol) ===",
    (if .strategy_signal then
      "signal: \(.strategy_signal.side) target_weight=\(.strategy_signal.target_weight) (\(.strategy_signal.reason))"
    else "signal: none" end),
    (.opinions[] | "  \(.agent): \(.stance) (confidence \(.confidence)) - \(.rationale)"),
    "decision: \(.aggregated.side) size=\(.aggregated.size) confidence=\(.aggregated.confidence) - \(.aggregated.rationale)",
    "risk: \(if .risk.vetoed then "VETOED" elif .risk.approved then "approved" else "not approved" end) adjusted_size=\(.risk.adjusted_size) - \(.risk.reason)",
    (if .fill then "fill: \(.fill.side) \(.fill.qty) @ \(.fill.price)" else "fill: none" end),
    ""'
}

[ $# -ge 1 ] || usage
cmd="$1"; shift
case "$cmd" in
  strategies) cmd_strategies ;;
  generate)   [ $# -ge 1 ] || usage; cmd_generate "$@" ;;
  run)        [ $# -ge 1 ] || usage; cmd_run "$@" ;;
  status)     [ $# -eq 1 ] || usage; cmd_status "$1" ;;
  result)     [ $# -eq 1 ] || usage; cmd_result "$1" ;;
  explain)    [ $# -ge 1 ] || usage; cmd_explain "$@" ;;
  *) usage ;;
esac
