# Matchust · 华科校园组队与找搭子

2026 冰岩作坊黑客松 · 校园产品赛道

「我会做前端，想找人一起写接口，周四下午有空。」Matchust 从同学发布的需求中寻找分工互补、时间合适的人，解释推荐理由，让双方自己决定是否发起约定。

[产品需求与用户流程](product/README.md) · [代码与实现说明](src/README.md) · [手机端界面](product/mobile.webp) · [English](#english)

## 如何部署

推荐 Python 3.11、Node.js 22.12+ 和 npm。准备两个终端。首次安装依赖需要网络。基础演示使用内置校园样例，无需 GPU、冰岩账号或第三方模型密钥。

```sh
git clone https://github.com/Petrel001/Matchust.git
cd Matchust
```

### 1. 启动后端

在仓库根目录执行。Windows 可将 `python` 换成 `py -3.11`，Linux 和 macOS 可用 `python3.11`。

```sh
cd src/backend
python -m venv .venv
```

在当前终端激活虚拟环境。PowerShell 使用 `.\.venv\Scripts\Activate.ps1`，bash 或 zsh 使用 `source .venv/bin/activate`。若 PowerShell 禁止运行脚本，直接将后续的 `python` 换成 `.\.venv\Scripts\python.exe`。

```sh
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

首次启动会创建 `src/backend/matchust.db`。打开 [健康检查](http://127.0.0.1:8000/api/health)，确认 `status` 为 `ok`。如需自定义设置，在同目录复制 [配置模板](src/backend/.env.example) 为 `.env`，修改后重启。

### 2. 启动前端

在第二个终端从仓库根目录执行。

```sh
cd src/frontend
npm ci
npm run dev -- --host localhost --strictPort
```

访问 [http://localhost:5173/](http://localhost:5173/)。Vite 将 `/api` 请求转发到本机 8000 端口。如果页面能打开却没有推荐，先访问 [代理健康检查](http://localhost:5173/api/health)，确认两个进程均在运行。

### 3. 启用本地语义匹配（可选）

在后端终端按 Ctrl+C 停止服务，保留激活的虚拟环境，在 `src/backend` 执行下列命令。也可以在首次启动前完成安装。

```sh
python install_models.py
python index_posts.py
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

健康检查的 `model` 应显示 `bge-small-zh-v1.5`。下载失败时可跳过安装和预索引，按第 1 步启动结构化匹配。低算力环境默认用一个推理线程，关闭精排。[模型与缓存说明](src/docs/SEMANTIC.md)

### 4. 部署到服务器

在服务器完成步骤 1，按需安装模型。保持 API 监听回环地址，用进程管理器运行上述单进程启动命令，工作目录设为 `src/backend`。保留可写的 SQLite 数据库和 `models/` 目录，更新前备份业务数据。

在 `src/frontend` 执行 `npm ci` 和 `npm run build`。将 `dist/` 内的文件发布到站点根目录。以下配置放入已启用 HTTPS 的 Nginx `server` 块，按实际位置修改 `root`。保留 `/api/` 前缀并关闭响应缓冲，便于站内消息实时送达。

```nginx
root /var/www/matchust;
location / {
    try_files $uri $uri/ /index.html;
}
location /api/ {
    proxy_pass http://127.0.0.1:8000;
    proxy_http_version 1.1;
    proxy_buffering off;
    proxy_read_timeout 3600s;
}
```

部署后在站点访问 `/api/health`，再用两个独立浏览器配置注册不同名片，按 [PRD 验收步骤](product/README.md#验收步骤) 验证邀请和消息。

## English

Matchust connects HUST students for projects, sports, study sessions and casual meetups. See the [implementation guide](src/README.md) and [product requirements](product/README.md).

From `src/backend`, activate a Python 3.11 virtual environment and run `python -m pip install -r requirements.txt`. Optionally run `python install_models.py` and `python index_posts.py` for local semantic matching. Start the API with `python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`. In `src/frontend`, run `npm ci` and `npm run dev -- --host localhost --strictPort`. Open [localhost:5173](http://localhost:5173/). For production, serve the output of `npm run build` and forward `/api/` to the backend.

广场横幅 / Plaza banner: [VM 4690 Wuhan Huazhong Keji Daxue campus](https://commons.wikimedia.org/wiki/File:VM_4690_Wuhan_Huazhong_Keji_Daxue_campus.jpg) by Vmenkov, cropped and converted to WebP, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
