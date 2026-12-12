#!/bin/zsh -f
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  print "请先安装 Node.js 18 或更新的版本。"
  exit 1
fi
print "She-English · GPT-Live 1.1"
print "仅限 OpenAI API 支持的地区。点击网页里的接通按钮才会开始 API 计费。"
if [[ -z "${OPENAI_API_KEY:-}" ]]; then
  print "请在下方粘贴你的 OpenAI 项目 API Key，按回车。输入不显示，也不会保存到文件。"
  read -rs "OPENAI_API_KEY?API Key > "
  print ""
  if [[ -z "$OPENAI_API_KEY" ]]; then
    print "没有输入密钥，已取消。"
    exit 1
  fi
  export OPENAI_API_KEY
fi
print "通话时请保持本窗口开启。结束后按 Control + C 关闭服务。"
exec node tools/preview.js --open
