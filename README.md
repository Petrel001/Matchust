# Matchust

**华科零负担校园组队与找搭子双向推荐平台**（2026 冰岩作坊黑客松作品）

Matchust 借鉴现代匹配产品的精读卡片与双向确认机制，但 **100% 剥离恋爱相亲元素**，专注解决高校校园内 **比赛组队（黑客松 / 大创 / 数模）、运动打球（直连冰岩羽球）、期末静音自习（联动 1037wiki）、日常轻搭** 四类真实连接需求。

---

## 核心特性

### 1. 消费级克制体验（去后台感、无社交包袱）
- **今日推荐（杂志单卡精读流）**：参考 Hinge 与青藤之恋的排版哲学，采用单卡居中问答引文、插画风人物头像与实名学籍徽章，告别表单堆砌。
- **搭子广场（双列实时卡片流）**：参考 Luma 极简卡片流，支持按场景快速浏览校内组局动态，并可一键发布个人找搭子卡片。
- **单次轻约定（一事一约 · 事完即散）**：无需交换私人微信背负长期社交压力，双方确认后生成日历式行程卡，活动结束后自动完结归档。

### 2. 双向互惠配对小模型（`Matchust-SLM`）+ 纳什公平分配（`NSW`）
- **破解传统向量检索的对称性失灵**：传统双塔余弦相似度 $\cos(e_A, e_B)$ 会将“两个纯后端互撞”误判为高相似，却漏杀“后端寻设计 vs 设计寻后端”的异质互补组合。Matchust 显式建模非对称槽位 `[OFFER]` / `[SEEK]` / `[BOUNDARY]`，同时评估 $P(A\to B)$、$P(B\to A)$ 与相处节奏融洽度。
- **消除组队广场“单邀锁死”与马太效应**：引入容量约束的纳什社会福利（Nash Social Welfare）全局图匹配思想，缓解稀缺前端/设计角色被扎堆锁死、长尾同学落单的拥堵问题（内置「算法评测」页提供实时仿真对比）。

### 3. 冰岩开放平台（`open.bingyan.net`）深度融合与隐私保护
- **课表零隐私暴露**：调用 `GET /v1/schedule/days` 后仅在内存中即时提取 `7 × 3` 二进制空闲时段掩码用于匹配共同空档，**原始课程名称与上课教室即刻丢弃，绝不落盘或对外展示**。
- **原生校园服务联动**：支持校验华科学籍资料（`/v1/me`）、同报冰岩校园羽球场次（`/v1/badminton/matches/{id}/apply`）、挂载 `1037wiki` 复习真题包，以及直接写入 **Hustoday 手机锁屏定时提醒 Push**（`/v1/me/notifications`）。

---

## 项目目录结构

```text
Matchust/
├── backend/
│   ├── app/
│   │   ├── main.py                      # FastAPI 服务入口与 REST 路由
│   │   ├── schemas.py                   # Pydantic 数据契约定义
│   │   ├── data/hust_sandbox.py         # 华科四场景沙盒池与跨校区折中地点规则
│   │   ├── integrations/bingyan_client.py # 冰岩开放平台异步客户端与零知识课表转换
│   │   └── matcher/slm_engine.py        # 双向互惠评分引擎、NSW 公平分配与广场死锁仿真
│   ├── training/
│   │   └── train_match_slm.py           # 基于 BAAI/bge-reranker-v2-m3 的多头双向微调脚本
│   ├── .env.example                     # 环境变量配置模板
│   └── requirements.txt                 # Python 后端依赖清单
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.tsx               # 极简顶部导航栏
│   │   │   ├── AvatarPortrait.tsx       # 扁平插画风人物头像组件
│   │   │   ├── CuratedMatchView.tsx     # 「今日推荐」居中杂志单卡视图
│   │   │   ├── PlazaGridView.tsx        # 「搭子广场」双列动态视图
│   │   │   ├── ContractsView.tsx        # 「我的约定」日历式行程卡视图
│   │   │   ├── ProfileDrawer.tsx        # 「我的名片」偏好与冰岩账号同步侧滑抽屉
│   │   │   ├── PublishModal.tsx         # 发布找搭子卡片弹窗
│   │   │   └── AlgorithmLabView.tsx     # 「算法评测」向量陷阱盲测与全局匹配仿真页
│   │   ├── api.ts                       # 前端接口请求封装
│   │   ├── types.ts                     # TypeScript 类型定义
│   │   ├── App.tsx                      # 应用根组件
│   │   └── index.css                    # 设计系统变量与排版样式
│   ├── package.json
│   └── vite.config.ts
└── docs/
    └── ARCHITECTURE.md                  # 算法设计、接口映射与后续迭代路线图
```

---

## 本地快速运行

### 环境要求
- **Python** 3.10+
- **Node.js** 20+

### 1. 启动后端（FastAPI，默认端口 `8000`）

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

### 2. 启动前端（Vite + React，默认端口 `5173`）

```bash
cd frontend
npm install
npm run dev
```

浏览器打开 `http://127.0.0.1:5173` 即可使用。
- 默认内置华科四场景体验数据，开箱即用；
- 点击右上角 **「我的名片」** 粘贴在 [冰岩开放平台](https://open.bingyan.net/keys) 创建的 API Key，即可实时同步个人无课时段并启用真机 Hustoday 手机推送。

---

## 离线配对小模型微调（GPU 环境）

`backend/training/train_match_slm.py` 提供了在 `BAAI/bge-reranker-v2-m3` 基座上微调多头双向交叉编码器（同时回归 $P(A\to B)$、$P(B\to A)$、相处融洽度与 5 类匹配关系归因）的完整 PyTorch 脚本：

```bash
cd backend/training
pip install torch transformers datasets accelerate
python train_match_slm.py --data_path ./HUST-CoMatch-8K.jsonl --output_dir ./checkpoints/matchust-slm
```

---

## 后续迭代计划（TODO）

- [ ] 使用多智能体沙盘并发合成 `HUST-CoMatch-8K` 蒸馏训练集，完成 GPU 实训权重接入与消融指标评测
- [ ] 引入 SQLite / PostgreSQL 持久化存储与基于冰岩 OAuth / 设备码的真实多用户登录体系
- [ ] 打磨移动端扫码响应式体验与卡片细节交互动画
