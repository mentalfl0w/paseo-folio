# 架构与开发说明

[中文首页](../README.zh-CN.md) · [English](architecture.md)

Folio 的插件 ID 固定为 `paseo-folio`。Paseo 负责主机连接、助手进程、模型列表、对话、输入框、标签页、信任确认与主题。Folio 提供办公界面和文档操作，其他插件均为可选。

## 代码地图

| 边界 | 入口 | 职责 |
| --- | --- | --- |
| 客户端 | `index.client.tsx`、`client/tasks.tsx` | 注册侧栏、页面、文件面板和聊天扩展，组织首页、资料库、任务、成果和设置 |
| 共享契约 | `shared/` | 定义 RPC 数据结构、文件引用、任务状态和比较规则，避免依赖浏览器或本地文件系统 |
| 主机 | `index.server.ts`、`server/` | 校验工作区、定位文件、限制读取范围、处理文档、记录版本 |
| 文档引擎 | `office/`、`frame.mjs` | 分开处理浏览器渲染与主机提取、生成副本，预构建结果放在 client 和 server |
| 分发 | `scripts/`、`windows/` | 校验两端入口、构建 npm 包、管理本地安装与回滚 |

## 追踪一次操作

**文档引用。** 从 `client/reading.ts` 和 `client/quote.ts` 进入，阅读器将选段和位置交给客户端。共享的锚点及引用模块保留来源。文件定位和版本检查见 `server/locate.ts`、`server/work-read.ts`。无法唯一定位时应让用户重新选择。

**启动任务。** `client/planner.tsx` 与 `client/launch-task.tsx` 组织任务，通过 Paseo 创建对话。主机在注册前后分别观察工具清单，修改 `index.server.ts` 时须保留顺序。文件工具受交互会话、任务开关和工作区约束，能否传递给模型还取决于 Provider。助手发现超时只重查目录，不自动重发任务。

**成果审阅。** `client/results.tsx` 展示收录记录，`server/review.ts` 和 `server/version-diff.ts` 检查版本并提供比较。确认仅针对该版本。移出记录、修改副本和删除原件是不同操作。

## 状态与兼容

- 输入框文字按主机和目录保存在当前标签页，不恢复附件和授权。任务和成果记录使用工作区元数据，文档草稿和审阅存档也会使用 PASEO_HOME 下的主机存储。升级时保留这些用户数据。
- Paseo 0.22.4 的公开时间线未提供普通附件编号。`server/attachment-history.ts` 以只读方式查询当前会话的有效用户消息，从宿主附加的上传说明和图片记录中提取编号。按消息编号定位，读取前复核工作区、会话、记录序号和上传编号。存储结构不匹配时退回首条消息元数据与原生预览，不另存文件副本。
- `shared/tool-state.ts` 区分登记状态与最近一次执行结果。工具禁用、同名占用或不可用时，不沿用旧的成功状态。没有记录也不能断定其他插件未运行。
- 优先调用 Paseo 接口。网页样式调整仅作用于 Folio 自己的页面。首页在 `client/landscape.tsx` 中使用宿主标记，升级后检查关闭按钮、侧栏、窄窗和插件共存。
- 界面文案通过 `client/lang.ts` 获取，字号与颜色使用 `client/visual.ts`。保持助手名称、文件名和文档内容原样。

## 构建与验证

在根目录执行 `npm ci` 和 `npm run check`。各测试脚本独立运行。打包前检查前后端引用、文档链接和实际归档清单。Linux 或 macOS 可运行 `python3 scripts/test-installer.py`，用临时 CLI 模拟安装失败。

常规构建直接打包已提交的引擎。修改文档引擎时先查看对应构建脚本，执行 `npm ci --prefix office`，按需在对应编辑器或预览器子目录安装依赖。从项目根目录执行 `node office/build-execute.mjs` 更新主机引擎，或用 `npm run build:reader` 更新基础阅读器。同步检查生成文件和第三方署名。

发布前在隔离的 Paseo 主机中安装解包后的插件，验证真实助手调用、关闭文件访问、引用回跳、来源变化、审阅、大字号和双语界面。测试样例不得包含个人文档或凭据。CI 不会自动发布。
