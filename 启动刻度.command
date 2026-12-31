#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:/Applications/ChatGPT.app/Contents/Resources"
if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 20 ? 0 : 1)' 2>/dev/null; then
  echo "刻度需要 Node.js 20 或更高版本。"
  exit 1
fi
echo '仅监听本机。关闭此窗口或按 Control+C 停止服务。'
exec node server.cjs
