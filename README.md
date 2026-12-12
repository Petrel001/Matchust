<div align="center">

# Matchust

**Zero-Burden Campus Team Formation & Activity Buddy Matching Platform (HUST · Bingyan Hackathon 2026)**
<br/>
**华科零负担校园组队与找搭子双向推荐平台（2026 冰岩作坊黑客松作品）**

[简体中文](#简体中文) · [English](#english) · [Architecture Docs](docs/ARCHITECTURE.md)

</div>

---

<a id="简体中文"></a>

## 简体中文

**Matchust** 借鉴了现代社交匹配产品的卡片精读体验与双向确认机制，专注于解决高校校园内四类高频且纯粹的同伴连接需求：

- **比赛组队**：黑客松、大创、数学建模与课程项目（强调异质技能互补与投入节奏对齐）
- **运动打球**：羽毛球、夜跑等轻运动（强调水平对等 / 老带新，直连冰岩校园羽球场次）
- **期末自习**：同科图书馆互助监督（强调 I/E 社交边界对齐，联动 `1037wiki` 历年真题资料）
- **日常轻搭**：拼饭 AA、周末徒步、校园同好交流（强调一事一约、事完即散）

### 快速体验多人协作

1. 在「我的名片」注册。换设备时，在原设备的「跨设备登录与管理」生成一次性登录码，新设备从「已有名片？登录旧账号」输入。登录码有效期为 5 分钟。保留至少一台已登录设备。
2. 在「多人组队」建立 2 至 12 人的队伍，填写目标和分工。用另一张名片申请加入，队长同意后即可群聊。暂停招募期间保留已有成员和申请。
3. 点击顶栏铃铛查看入队申请、审核结果、群消息、约定和私聊。点击通知进入对应队伍或约定。队内讨论显示最近 100 条，通知中心显示最近 40 条。

### 核心亮点

1. **克制、无社交包袱的全链路体验**
   - **今日推荐**：一次精读一位同学的单卡排版（对方原话、能提供 / 想找 / 约定、共同空档与建议地点、平实的推荐理由），匹配分数收在「匹配详情」里。
   - **搭子广场**支持按场景、校区和共同空档筛选。发布需求后，系统会推荐最多三位供需互补的搭子。
   - **我的名片**支持用昵称注册。可以选用六套剪纸头像，在预制基础上调整发型、衣领、眼镜和配色，也可以上传照片。头像存入后端，当前浏览器保留编辑凭据。改头像后，已发布的需求和相关行程卡也会更新。
   - **我的约定**支持两张注册名片互发邀请、接受、婉拒、撤回及成局后聊天。访客帖与示例名片用于模拟体验。

2. **双向互惠配对小模型（`Matchust-SLM`）+ 纳什公平分配（`NSW`）**
   - **打破对称向量检索局限**：传统双塔余弦相似度 $\cos(e_A, e_B)$ 往往会误推“两个纯后端互撞”，而漏召回“后端寻 UI 设计 vs UI 设计寻后端”的互补搭档。Matchust 显式构建非对称槽位 `[OFFER]` / `[SEEK]` / `[BOUNDARY]`，解耦评估 $P(A \to B)$、$P(B \to A)$ 与相处边界融洽度。
   - **缓解组队广场“单邀锁死”拥堵**：引入容量约束的纳什社会福利（Nash Social Welfare）全局图匹配思想，抑制稀缺角色被扎堆锁死带来的长尾落单现象（内置「算法评测」页面提供单对盲测与百人组队仿真对比）。

3. **冰岩开放平台（`open.bingyan.net`）深度融合与零隐私课表**
   - **零知识空闲掩码**：调用 `GET /v1/schedule/days` 后仅在内存中即时提取 `7 × 3` 二进制空闲时段掩码，**原始课程名称、教师与上课教室即刻丢弃，绝不落盘或对外展示**。
   - **校园服务**支持本人资料、课表、个人羽球报名、1037wiki 和 Hustoday 提醒。详见[冰岩开放平台接入调研](docs/BINGYAN.md)。

### 目录结构

```text
Matchust/
├── backend/
│   ├── app/
│   │   ├── main.py                      # FastAPI 服务入口与全链路 REST API 路由
│   │   ├── db.py                        # SQLite 持久化层（候选人、轻约定与临时消息）
│   │   ├── llm_client.py                # 临时沟通搭子回复引擎（支持外部 LLM 与场景规则兜底）
│   │   ├── schemas.py                   # Pydantic 请求与响应数据模型
│   │   ├── data/hust_sandbox.py         # 华科四场景沙盒池与跨校区折中地点规则
│   │   ├── integrations/bingyan_client.py # 冰岩开放平台异步客户端与零知识课表转换
│   │   └── matcher/slm_engine.py        # 双向互惠评分引擎、NSW 公平分配与广场仿真
│   ├── training/
│   │   ├── generate_synthetic_data.py   # Teacher Multi-Agent 预期对齐数据蒸馏脚本
│   │   └── train_match_slm.py           # 基于 BAAI/bge-reranker-v2-m3 的多头双向微调脚本
│   ├── .env.example                     # 环境变量配置模板
│   └── requirements.txt                 # Python 后端依赖
├── frontend/
│   ├── public/                           # 站点图标
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.tsx               # 顶部导航（桌面）与底部 Tab（移动端）
│   │   │   ├── GeneratedAvatar.tsx      # 代码生成的统一风格人物头像（纯 SVG）
│   │   │   ├── RecommendationCard.tsx   # 「今日推荐」单卡：事实、理由与匹配详情
│   │   │   ├── CuratedMatchView.tsx     # 「今日推荐」单卡精读视图
│   │   │   ├── PlazaGridView.tsx        # 「搭子广场」双列卡片与详情弹窗
│   │   │   ├── ContractsView.tsx        # 「我的约定」全生命周期票券（沟通/签到/评价/归档）
│   │   │   ├── ProfileDrawer.tsx        # 「我的名片」偏好与冰岩账号同步抽屉
│   │   │   ├── PublishModal.tsx         # 发布搭子需求并即刻展示 Top-3 推荐弹窗
│   │   │   ├── InviteDialog.tsx        # 发起约定的确认弹窗
│   │   │   ├── SceneTabs.tsx            # 场景切换
│   │   │   ├── ui/                      # Button、Modal 基础组件
│   │   │   └── AlgorithmLabView.tsx     # 「算法评测」对比实验与全局匹配仿真
│   │   ├── constants/scenes.ts           # 场景名称与配色
│   │   ├── lib/                          # 头像生成器（avatar.ts）与文案格式化
│   │   ├── preview/                      # 设计样板页（?preview=avatar | card）
│   │   ├── api.ts                       # 前端接口请求封装
│   │   ├── types.ts                     # TypeScript 类型定义
│   │   ├── App.tsx                      # 应用根组件
│   │   └── index.css                    # 设计 token（Tailwind v4 @theme）
│   ├── package.json
│   └── vite.config.ts
└── docs/
    └── ARCHITECTURE.md                  # 架构设计与算法演进说明
```

### 本地快速启动

**环境要求**：Python 3.10+、Node.js 20+

1. **启动后端（FastAPI，端口 `8000`）**

```bash
cd backend
python -m venv .venv

# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

2. **启动前端（Vite + React，端口 `5173`）**

```bash
cd frontend
npm install
npm run dev
```

打开 `http://127.0.0.1:5173` 即可使用（内置华科沙盒数据开箱即用；在右上角「我的名片」注册后填入 [open.bingyan.net/keys](https://open.bingyan.net/keys) 创建的 API Key 即可切换为真实课表与手机推送）。设计样板页：`/?preview=avatar`（头像）与 `/?preview=card`（卡片）。

### 离线数据合成与小模型微调（GPU 环境）

[`backend/training/generate_synthetic_data.py`](backend/training/generate_synthetic_data.py) 用于调用兼容 OpenAI 格式的 Teacher LLM 批量合成预期对齐样本，[`backend/training/train_match_slm.py`](backend/training/train_match_slm.py) 则在 `BAAI/bge-reranker-v2-m3` 基座上微调多头双向交叉编码器：

```bash
cd backend/training
python generate_synthetic_data.py --num_pairs 2000 --concurrency 16 --output ./HUST-CoMatch-8K.jsonl
pip install torch transformers datasets accelerate
python train_match_slm.py --data_path ./HUST-CoMatch-8K.jsonl --output_dir ./checkpoints/matchust-slm
```

---

<a id="english"></a>

## English

**Matchust** brings the thoughtful card-reading experience and mutual confirmation mechanics of modern matching apps to university life, focusing on high-frequency, genuine peer connections across campus. Built for Huazhong University of Science and Technology (HUST) during the **2026 Bingyan Studio Hackathon**, it centers on four everyday student collaboration scenarios:

- **Competition & Project Teams**: Hackathons, undergraduate research, and modeling contests (matching complementary skills and commitment pace).
- **Sports & Badminton**: Casual workouts and skill-matched games (integrated directly with Bingyan's campus badminton sessions).
- **Quiet Study Sessions**: Course-aligned exam prep with explicit silent/social boundaries and `1037wiki` past-paper resources.
- **Casual Meetups**: One-off meal sharing, weekend campus walks, and interest chats with zero follow-up obligation.

### Key Highlights

1. **Calm, End-to-End Experience Without Social Debt**
   - **Curated Daily Feed (`今日推荐`)**: One candidate at a time — their own words, what they offer / seek / agree to, shared free slots and a fair midpoint, with plain-language reasons and scores tucked into a details panel.
   - **Open Plaza (`搭子广场`)** filters requests by activity, campus and shared availability. Publishing a request returns up to three reciprocal matches.
   - **My Card (`我的名片`)** lets students register a nickname, choose from six paper-cut portraits, change their hair, collar, glasses and colors, or upload a photo. The server stores the avatar and the registering browser keeps the editing credential. Existing posts and related tickets show the updated portrait.
   - **My Contracts** lets registered profiles send, accept, decline and withdraw invitations. Chat and the meetup code unlock after acceptance.

2. **Reciprocal Small Language Model (`Matchust-SLM`) + Nash Social Welfare (`NSW`)**
   - **Beyond Symmetric Cosine Similarity**: Standard bi-encoder embeddings $\cos(e_A, e_B)$ frequently misfire on complementary requests (e.g., matching *Backend seeking UI* with another *Backend seeking UI*, while missing *UI seeking Backend*). Matchust serializes asymmetric `[OFFER]`, `[SEEK]`, and `[BOUNDARY]` slots to model $P(A \to B)$, $P(B \to A)$, and collaboration harmony independently.
   - **Mitigating Plaza Head-of-Line Blocking**: Applies capacity-aware Nash Social Welfare principles across the bilateral compatibility matrix to prevent popular scarce roles (e.g., designers/frontend) from locking up all invites and leaving long-tail students stranded. Live benchmarks are built into the **Algorithm Lab (`算法评测`)** tab.

3. **Deep Integration with Bingyan Open Platform (`open.bingyan.net`)**
   - **Zero-Knowledge Schedule Mask**: Fetches `/v1/schedule/days` and immediately converts schedules in memory into a `7 × 3` binary availability bitmask—**course names and classroom locations are discarded immediately and never stored or shared**.
   - **Campus integrations** include personal calendar sync, 1037wiki search, individual badminton applications and reminders. See [Bingyan integration notes](docs/BINGYAN.md).

### Repository Structure

```text
Matchust/
├── backend/
│   ├── app/
│   │   ├── main.py                      # FastAPI entry point & full-loop REST routes
│   │   ├── db.py                        # SQLite persistence (candidates, contracts, chat messages)
│   │   ├── llm_client.py                # Ephemeral chat partner responder (LLM + HUST fallbacks)
│   │   ├── schemas.py                   # Pydantic request/response models
│   │   ├── data/hust_sandbox.py         # HUST 4-scene sandbox pool & campus midpoints
│   │   ├── integrations/bingyan_client.py # Async Bingyan Open Platform client & ZK bitmask
│   │   └── matcher/slm_engine.py        # Bilateral scorer, NSW allocation & plaza simulator
│   ├── training/
│   │   ├── generate_synthetic_data.py   # Multi-agent Teacher LLM distillation data generator
│   │   └── train_match_slm.py           # Multi-head cross-encoder fine-tuning script (PyTorch)
│   ├── .env.example                     # Environment configuration template
│   └── requirements.txt                 # Backend Python dependencies
├── frontend/
│   ├── public/                           # Site icon
│   ├── src/
│   │   ├── components/                  # Nav, recommendation card, plaza, contract wallet, lab, ui/
│   │   ├── api.ts                       # Typed API client
│   │   ├── types.ts                     # TypeScript definitions
│   │   ├── App.tsx                      # Root application state
│   │   └── index.css                    # Design tokens & typography
│   ├── package.json
│   └── vite.config.ts
└── docs/
    └── ARCHITECTURE.md                  # Detailed algorithm & architecture notes
```

### Quick Start

**Prerequisites**: Python 3.10+, Node.js 20+

1. **Start the Backend (FastAPI on port `8000`)**

```bash
cd backend
python -m venv .venv

# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

2. **Start the Frontend (Vite + React on port `5173`)**

```bash
cd frontend
npm install
npm run dev
```

Visit `http://127.0.0.1:5173`. The app runs out of the box in sandbox mode; click **我的名片 (My Card)** in the top-right corner to register, then paste an API key from [open.bingyan.net/keys](https://open.bingyan.net/keys) to sync your live HUST schedule and phone push notifications. Design review pages: `/?preview=avatar` and `/?preview=card`.

### Offline Data Synthesis & SLM Fine-Tuning (GPU)

[`backend/training/generate_synthetic_data.py`](backend/training/generate_synthetic_data.py) calls an OpenAI-compatible Teacher LLM to synthesize expectation-alignment samples, and [`backend/training/train_match_slm.py`](backend/training/train_match_slm.py) fine-tunes a multi-head reciprocal cross-encoder on `BAAI/bge-reranker-v2-m3`:

```bash
cd backend/training
python generate_synthetic_data.py --num_pairs 2000 --concurrency 16 --output ./HUST-CoMatch-8K.jsonl
pip install torch transformers datasets accelerate
python train_match_slm.py --data_path ./HUST-CoMatch-8K.jsonl --output_dir ./checkpoints/matchust-slm
```

---

## Roadmap

- [x] Full end-to-end closed loop (`Match → Ephemeral Chat → #XXXX Check-in → Reliability Archive`) with SQLite persistence
- [x] Code-generated character avatars (`frontend/src/lib/avatar.ts`), single-card recommendations and instant Top-3 matching upon posting
- [ ] Generate the full `HUST-CoMatch-8K` distillation dataset and plug trained `Matchust-SLM` checkpoints into production inference
- [x] Pair devices with a single-use code, manage competition teams and deliver live inbox updates
- [ ] Evaluate official website SSO when stable account identifiers and third-party client enrollment are documented

## 演示范围 / Demo scope

在两个独立浏览器配置中分别注册名片。一方在广场发布需求，另一方打开帖子并发送邀请。发布者在「我的约定」接受后，双方即可聊天和签到，由邀请人评价归档。已登录设备通过 SSE 同步未读通知和会话变化。访客共用演示行程，旧数据保留在访客区。冰岩连接按名片隔离，凭据仅保存在单个服务进程内，重启后需重新连接。发帖时仅公开主动勾选的空档。真人约定暂不提供冰岩推送和代报名。

演示聊天默认本地生成回复。只有显式设置 `MATCHUST_REMOTE_DEMO_CHAT=1` 并配置模型服务时，才会把演示聊天内容发送给该服务。真人对话不调用模型。

在 backend 目录运行 `.venv\Scripts\python.exe -m unittest discover -s tests -v` 可用临时数据库验证双方权限、聊天方向和并发决策。

Use separate browser profiles to test invitations. Registered profiles see their own tickets. Guests share the demo inbox, including legacy tickets. Bingyan credentials are held per profile in a single worker. Only explicitly selected time slots are published. External processing of demo chat requires explicit opt-in. Recommendations use reciprocal rules and the allocation benchmark uses synthetic data.

广场横幅 / Plaza banner: [VM 4690 Wuhan Huazhong Keji Daxue campus](https://commons.wikimedia.org/wiki/File:VM_4690_Wuhan_Huazhong_Keji_Daxue_campus.jpg) by Vmenkov, cropped and converted to WebP, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
