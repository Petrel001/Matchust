# Matchust 实现说明

[部署指南](../README.md) · [产品需求](../product/README.md) · [架构与算法](docs/ARCHITECTURE.md) · [冰岩接口](docs/BINGYAN.md) · [语义评测](docs/SEMANTIC.md)

## 代码入口

| 模块 | 实现 |
| --- | --- |
| [React 界面](frontend/src/App.tsx) | Vite、TypeScript 和 Tailwind CSS。切换场景时读取本地偏好，取消过期推荐请求，桌面与移动端共用卡片组件。 |
| [请求封装](frontend/src/api.ts) | 通过同源 `/api` 访问服务，按需附带设备凭据。跨设备登录使用一次性登录码。 |
| [FastAPI](backend/app/main.py) | 处理意图解析、发帖、推荐与健康检查，挂载名片、组队、约定和通知路由。 |
| [SQLite](backend/app/db.py) | 保存名片、帖子、约定及消息。初始化逻辑创建表和示例数据。 |
| [名片与隐私](backend/app/profiles.py) | 将设备凭据关联至名片，分别控制公开经历、补充需求和协作偏好的授权。 |
| [双人约定](backend/app/contracts.py) | 校验参与者和状态，处理接受、婉拒、撤回、聊天、签到和评价。 |
| [组队](backend/app/teams.py) | 在事务中检查申请和剩余名额，处理邀请、群聊和共同空档投票。 |
| [通知](backend/app/inbox.py) | 按名片读取未读状态，通过 SSE 通知在线设备。断线后可重新读取数据库。 |

## 从一句话到推荐卡

1. [一句话输入](frontend/src/components/MatchQuery.tsx)更新当前场景偏好。用户另行发帖才会产生广场记录。`POST /api/match/recommend` 按场景读取候选并排除本人的帖子。
2. [双向评分](backend/app/matcher/slm_engine.py)分别检查双方能否满足对方需求，按技能稀缺度加权。明确的供需冲突保持零分。信息不足时提示确认。
3. [语义匹配](backend/app/matcher/semantic.py)将组队文本拆为供给和需求，交叉比较两方的 BGE 向量。分句依赖规则，复杂否定和隐含角色可能误判。[公开帖缓存](backend/app/matcher/post_cache.py)按模型与文本校验向量，私人查询向量只留在进程内。
4. 双方同意后，四维协作偏好最多调整基础分 ±4%。随后考虑共同空档和待处理邀请负载。按作者去重后生成推荐卡，今日推荐最多 30 人，发帖后最多 3 人。分数用于排序，不代表接受概率。
5. 多人补位另用[角色分配算法](backend/app/matcher/team_fit.py)，在明确的角色需求中选择不同候选人，队长确认后发出邀请。

## 数据边界

[冰岩客户端](backend/app/integrations/bingyan_client.py)将课表转换为每周 21 个时段。用户可手动选择公开空档。冰岩凭据按名片保存在单个进程，服务重启后需重连。真人聊天不调用模型。演示聊天默认本地处理，只有主动配置外部服务并启用 `MATCHUST_REMOTE_DEMO_CHAT=1` 才会外发演示聊天内容。

## 验证与复现

在 `src/backend` 激活虚拟环境后运行。基础测试使用临时数据库，缺少本地模型时相关可选测试会跳过。

```sh
python -m unittest discover -s tests -v
```

以下评测需要联网安装模型。`--index` 用临时库测 1,000 条合成候选，常规评测比较结构化、向量混排和精排三种模式。结果仅适用于合成样本。

```sh
python install_models.py --reranker
python evaluate_matching.py
python evaluate_matching.py --index
```

在 `src/frontend` 安装依赖后运行 `npm run lint` 和 `npm run build`。本地开发服务提供 [卡片样板](http://localhost:5173/?preview=card) 与 [头像样板](http://localhost:5173/?preview=avatar)。

[training/](backend/training/) 包含离线合成与模型训练实验。线上默认使用预训练 BGE 或结构化回退，部署无需训练权重。
