# Matchust · 华科校园组队与找搭子

Matchust 帮你找比赛队友、自习伙伴、球友和日常搭子。用一句话说明你能做什么、想找谁，就能查看双方的需求、共同空档和推荐理由。双方确认后可以聊天、签到，组队后还能邀请成员和投票约时间。

[产品与界面](product/README.md) · [实现说明](src/README.md)

## Windows 一键启动

- **便携版**：[下载 Windows x64 便携包](https://github.com/Petrel001/Matchust/releases/download/v1.0.0/Matchust-Windows-x64.zip)，解压 到可写目录，双击 `start.bat`。已包含运行环境、网页和中文匹配模型。
- **源码版**：先安装 [Python 3.11](https://www.python.org/downloads/) 和 [Node.js 22.12+](https://nodejs.org/)，[下载源码](https://github.com/Petrel001/Matchust/archive/refs/heads/main.zip)并解压，双击 `start.bat`。首次启动会联网安装依赖、构建网页并下载模型。

浏览器会自动打开 [http://127.0.0.1:8787](http://127.0.0.1:8787)。保持窗口运行，按 `Ctrl+C` 停止。macOS 和 Linux 用户安装相同依赖后，在源码根目录运行 `python3 src/start.py`。

## Docker 部署

安装 Docker 和 Compose v2 或更高版本，在解压后的源码根目录执行以下命令。

```sh
docker compose up -d --build
```

访问 [http://127.0.0.1:8787](http://127.0.0.1:8787)。运行 `docker compose logs -f` 查看启动日志，`docker compose down` 停止服务并保留数据卷。

## 本地数据与配置

默认仅本机可访问。无需 GPU 或 API 密钥。模型下载失败时自动使用结构化匹配。可在启动前设置环境变量 `MATCHUST_SEMANTIC=0` 跳过模型下载，或用 `MATCHUST_PORT` 更换端口。

本机数据保存在 `src/backend/matchust.db`，Docker 使用 `data` 和 `models` 两个卷。分享给他人时请发原始压缩包。
