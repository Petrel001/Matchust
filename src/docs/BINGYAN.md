# 冰岩开放平台与 Matchust 接入调研

核对日期为 2026-12-12，依据为冰岩公开的 [OpenAPI 2.0.0 契约](https://open.bingyan.net/docs/openapi.yaml)、[CLI 使用指南](https://open.bingyan.net/docs/cli.mdx)、[调用上限](https://open.bingyan.net/docs/rate-limits.mdx) 和 [文档索引](https://open.bingyan.net/llms.txt)。接口根地址为 `https://open-api.bingyan.net`。本次使用公开文件和模拟上游验证，未提交真实报名或手机推送。

## 身份与授权

冰岩接受 CLI 授权取得的访问令牌或用户创建的 API Key。CLI 提供浏览器登录和远程设备授权。已查阅的公开资料没有给出面向第三方网站的客户端注册、回调和稳定用户标识契约。`GET /v1/me` 仅保证 `nickname`，其他字段为头像、用户填写的专业和校区。校区可能是默认值。同名、同头像或同校区均不能用于合并账号，也不能据此认定学籍。

Matchust 使用已登录设备签发的 16 位随机登录码。新设备在 5 分钟内兑换一次，获得独立的随机凭据。SQLite 只保存摘要。名片、队伍、约定和通知跟随账号，推荐偏好仍保存在各浏览器。登录新设备会获得同一名片的校园服务操作权限，登录码只应交给本人。冰岩凭据按名片存放在后端内存，断开或重启后需要重连。若所有登录设备的数据都丢失，目前没有通过昵称或冰岩 API Key 找回原名片的途径。

## 校园能力与最小权限

| 用途 | 官方接口 | 权限 | 当前处理 |
| --- | --- | --- | --- |
| 自己的资料 | `GET /v1/me` | `profile:self:read` | 校验连接，仅保留 HTTPS 头像供本人预览 |
| 课表 | `GET /v1/schedule/days` | `schedule:self:read` | 按上海时区读取今天起 7 天，转换成早、午、晚空档。发帖单独勾选公开时段 |
| 已修课程 | `GET /v1/me/courses/completed` | `courses:self:read` | 内存中提取课程计数和资料检索词 |
| 学习资料 | `GET /v1/wiki/search` | `wiki:public:read` | 按课程检索 1037wiki 资料，结果仅作建议 |
| 羽球场次 | `GET /v1/badminton/matches` | `badminton:public:read` | 使用 `matches`、`start` 和 `location` 展示场次 |
| 个人报名 | `POST /v1/badminton/matches/{id}/apply` | `badminton:self:write` | 仅替凭据本人提交，`applied` 仍需组织者审核。不能替全队占位 |
| 本人提醒 | `POST` 与 `DELETE /v1/me/notifications` | `notifications:self:write` | 演示行程可主动设置一分钟后提醒，正文不出现碰面暗号和对方身份 |

按需要在[我的 API Key](https://open.bingyan.net/keys)选择权限。课表依赖 Hustoday 最近一次云端同步，隐藏课程仍可能返回，节假日和调休也可能与现实不同，应允许本人手动修正空档。

## 两套通知的边界

站内申请、审核、邀约和聊天使用 Matchust 自己的 SQLite 收件箱及 SSE。写入与通知在同一事务内完成，提交后唤醒相关名片的在线设备。浏览器通过携带名片请求头的 `fetch` 读取 `/api/notices/stream`，凭据不放入 URL。断线后重连并读取快照，未读数按名片同步。消息中心只包含事件类型、关联对象和提示文案，不存放聊天正文。浏览器关闭后可在下次打开时查看未读事件。当前开发配置使用单进程，多进程部署需共享事件分发和冰岩会话存储，并在反向代理关闭 SSE 缓冲。

冰岩通知只发给凭据本人。创建请求需要长度为 8 至 128 的 `Idempotency-Key`，正文用 `title`、`body` 和 `delivery`。`push` 可带 RFC 3339 的 `at`。成功返回 HTTP 201 和 `message_id`。取消时发送带 JSON 请求体的 DELETE，`message_ids` 为 1 至 100 个正整数，成功返回 204。已投递的手机提醒无法撤回。若后续为真人约定增加手机推送，应先让每位成员分别授权和设置提醒时间。

官方上限按账号计算，HTTP 和 MCP 合并每分钟 240 次。创建通知每分钟 10 次，手机推送每天最多 50 条，按上海时区计日。遇到 429 应遵循 `Retry-After`。无需为群消息轮询冰岩通知接口。
