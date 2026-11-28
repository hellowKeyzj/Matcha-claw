# 逐页功能覆盖总账

更新：2026-11-26。按当前源码中的真实入口和用户动作盘点，不以 spec 数量定义产品范围。

## 还差多少

**尚未到收尾，也没有任何页面可宣称当前版本全功能验收完成。**

正式 Playwright `--list` 发现：199 份场景文件；licensed 模式 198 文件、268 项注册测试；unlicensed 模式 2 项，其中账号场景共用，两模式合计 269 项不同测试。列表报告中的 `skipped` 是“仅发现、未执行”，不是本次运行跳过。没有启动 Electron、打开 Profile 或构建应用。

下表只统计 **268 项已写 licensed 测试的当前可核证据**，不是功能完成率：

| 当前证据状态 | 项数 | 如何理解 |
|---|---:|---|
| 历史完整闭环原件仍在，本次重新核对完整证据链 | 7 | 原版本通过；不是当前源码验收 |
| 业务与自有退出通过，原整轮广域守卫失败 | 1 | run163 新建角色会话；原整轮 false 不改写 |
| 保留原件的真实失败 | 1 | run157 YAML 错误后正常刷新仍残留侧栏提示 |
| 有历史 executionVerified／expected，但原场景或报告已不完整 | 59 | 保留历史成绩，不再凭摘要冒充可复核闭环 |
| 有历史执行记录，但未达到 executionVerified／expected，原件已不完整 | 7 | 原失败／未通过记录不改写，当前仍待复验 |
| 当前保留的 execution JSON 中没有匹配记录 | 193 | 可能有历史文字记录或其他归档；不等于从未执行 |
| **合计** | **268** | **除 7 项外，261 项仍需补证或复验；不是“261 项从未测过”** |

此外，Fleet、反馈、Board、Wiki 库内业务，以及多个管理页的实际保存／执行等功能尚未有对应完整场景；它们**不在这 268 项的分母里**。因此不能把 7/268 当全项目完成率，也不能据此推算最终还需写多少测试。

[逐测试身份、当前 spec SHA、历史运行和状态](../.cache/e2e-workspace-tab-drag-20261124/coverage-current-20261126/registered-case-evidence.json) · [六轮保留原件的逐 SHA 复核](../.cache/e2e-workspace-tab-drag-20261124/coverage-current-20261126/retained-evidence-integrity.json)

### 7 项完整原件与 1 项局部通过

| 测试功能 | 原运行 | 本次可复核范围与限制 |
|---|---|---|
| 双运行时默认模型菜单 | run162 | 原三项业务、执行、原生退出、资源释放与报告；保持 Luna，不扩大为模型执行 |
| UTF-8 文本附件混合粘贴 | run162 | 111 字节全文、草稿、暂存与恢复；不等于图片发送或系统剪贴板验收 |
| 双运行时用量统计／窗口／分组 | run162 | 原页面响应、独立算术和退出；不关闭冷启动少计／raw cacheStatus／重试耗尽 |
| Work／Review 未保存表单 | run158 | 草稿、缺成员拒存、取消／Escape和完整原生图保持 |
| 正常 YAML 导入及原图恢复 | run158 | 同次 Call、完整双 Run 与自有清理；不包括错误后侧栏恢复 |
| Work／Review 保存／编辑／删除 | run161 | 多行正文、会话、patch／attempt／历史与另一 Run 隔离 |
| 已保存 Work／Review 四类详情 | run162 | 空产物／输入／初始执行／审核；未验证模型执行及非空产物 |
| 新建角色会话后保存重开 | run163，局部通过 | 业务、独立 UUID／catalog、三个自有会话清理和退出通过；原广域守卫失败，整体 false |

本次复核包括原 manifest 文件 SHA、业务 rawFiles、原 SceneFinishes、报告归档以及源码／工件／运行输入前后快照；**不是重新执行这些场景**。原业务复算与原版本结论见各 run 索引，未把哈希核对冒充新业务验证。

## 页面范围与判定口径

- 当前固定业务路由 16 个，含 `/settings/*` 与开发预览路由；设置内有 10 个常规区及 1 个开发解锁区。另有 `/login`、`/register`，不能遗漏。
- Teams、文件／工作区、内置浏览器、原生 Board、反馈是嵌入式页面，不能因没有独立侧栏路由漏掉。
- World 是条件页；启用时另有四个导航子页。当前最新完整工件的开关值未取得证明，**不擅自算已关闭或已覆盖**。
- 已安装应用还会动态注册页面；通用 fixture 插件通过不能代表任意插件的全部业务。
- 下列“已有”仅表示代码中有场景／任务；“历史记录通过”也不替代当前原件。除上面 7 项与局部 1 项外，证据须按逐测试索引补齐。
- 场景里正常 UI 操作、公开 API 安全边界、API 产生前提后检查 UI 必须分开计，不能将 API 创建写成 UI 创建。

路由依据：[应用路由](../../src/app/routes.tsx#L39-L62)、各插件注册、[设置注册](../../src/plugins/settings/plugin.ts#L20-L28)、[当前插件装配](../../src/app/plugins.ts#L33-L63)。

## 固定业务页面

| 页面／入口 | 已有场景实际覆盖到哪一步 | 尚未闭环的功能与必要前提 |
|---|---|---|
| **聊天** `/` | 模型菜单、草稿／选区、权限与思考选项、会话检索／改名／删除、真实发送／历史／导出／取消、附件与布局均有场景；完整原件现可核的是模型与混合粘贴 | 目标从草稿到真实提交、编辑／暂停／恢复／完成；提示增强及撤销；原生提问与审批应答；长历史加载／错误与 unknown 恢复。现有 goal-draft 只取消，不算目标执行。需要模型时仅默认 personal/gpt-6-luna。[入口](../../src/plugins/chat/index.tsx#L100-L116)／[增强](../../src/plugins/chat/components/ComposerPromptEnhancement.tsx#L48-L115)／[目标动作](../../src/plugins/chat/ChatGoalDock.tsx#L34-L57)／[提问与审批挂载](../../src/plugins/chat/ChatMessages.tsx#L499-L506) |
| **Agent 管理** `/subagents` | 双运行时目录／草稿／只读人设／模板预览；OpenClaw 基础资料、头像与所选技能工具；Matcha 创建／资料／头像／单个模板实际应用；错误导入有场景但历史被 picker 归属拦住 | 合法配置导入／导出回导、包导出；OpenClaw 模板确认应用；模型／工作区实际变更；Matcha 工具合同与逐工具配置；云包上传／发布／安装需外部账号及单独发布授权。人设当前是只读预览，不虚构正文编辑入口。[配置／包处理](../../src/plugins/agents/pages/index.tsx#L377-L464)／[模板应用](../../src/plugins/agents/pages/index.tsx#L744-L753) |
| **应用目录** `/applications` | 真实 ZIP 导入／iframe 操作／启停／重载／更新／恢复／卸载；检索／详情／返回；“让 Agent 制作”只追加未发送草稿 | Agent 真正制作完成与安装；多 application entry、真实能力及人工确认链；不同类别入口的接入。通用测试插件不代表所有应用。[管理动作](../../src/plugins/application-plugins/AppPluginManager.tsx#L217-L265)／[运行页注册](../../src/plugins/application-plugins/plugin.ts#L25-L47) |
| **应用开发预览** `/applications/development/:developmentId` 及工作区列表 | 空列表、真实开发实例打开／热更新／重开、不完整新版被拒且保留旧版 | 超过 40 项列表分页、多 entry 切换、独立路由直达、从开发到安装态转换；已有预览场景不执行安装。[列表](../../src/plugins/application-plugins/development-workspace.tsx#L81-L107)／[预览](../../src/plugins/application-plugins/DevelopmentPreview.tsx#L138-L191) |
| **频道** `/channels` | 状态与 DTO 边界；双运行时新增入口／取消；已有飞书沙箱的公开启停控制编排 | OpenClaw 新增／编辑／凭证验证与 Agent 绑定；Matcha 微信绑定保存、登录、配对、停止／退出；飞书配对审批、真实删除。账号／扫码／渠道沙箱不能伪造，不对日常频道操作。[配置](../../src/plugins/channels/OpenClawConfiguration.tsx#L202-L230)／[微信](../../src/plugins/channels/MatchaWeixinConfiguration.tsx#L56-L87)／[配对](../../src/plugins/channels/OpenClawPairing.tsx#L26-L60) |
| **连接器** `/connectors` | HTTP 自有连接器创建、编辑／取消、启停／重载／探测／删除均有编排；历史真实执行在 update 路由失败，后续不能算通过 | 当前 update 复验及原保留资源回执核对；MCP stdio／HTTP、CLI、SDK 正向配置；OAuth、私有字段替换；本页嵌入的 connector 类应用插件管理。unknown 不重发、不盲删。[五类](../../src/plugins/connectors/plugin.ts#L36-L48)／[OAuth](../../src/plugins/connectors/oauth.tsx#L129-L171)／[嵌入入口](../../src/plugins/connectors/page.tsx#L442) |
| **用量看板** `/dashboard` | 双运行时统计／窗口／分组；分页、会话明细／跨行隔离、错误重试、离页返回有场景；统计原件可核 | 历史非空首包 28／29 少计必须真实复验；原生 raw cacheStatus／count、补读预算耗尽未证明；当前新版本的分页与明细需完整证据。禁止暖缓存、切运行时或救援 reload 洗绿。[首包与补读](../../src/plugins/dashboard/pages/index.tsx#L48-L91)／[统计](../../src/plugins/dashboard/pages/index.tsx#L93-L147) |
| **Fleet** `/remote-fleet` | **未找到对应 E2E 场景**，不是只有缺少一次运行 | 资源分类／搜索／筛选／详情；连接登记／编辑／探测／删除；环境登记部署；runtime 启停、Endpoint 排空／退役／能力同步；终端打开／重连／关闭；命令／审计／指标。远端环境与凭据未证实可用；先做不需远端写入的页面块，不擅造登录或部署。[真实动作](../../src/plugins/fleet/page.tsx#L174-L196)／[详情页签及命令](../../src/plugins/fleet/components/RemoteFleetDetailPanel.tsx#L126-L171) |
| **原生插件** `/plugins` | 双运行时原生目录、搜索／筛选、列表／详情／重载；明确不切换 | 原生启停与重载后状态及同次回执；按实际 runtime／Agent 范围能力验收。该页不是应用 ZIP 安装页，不混入另一套生命周期。[真实开关](../../src/plugins/native-plugins/page/index.tsx#L134-L145) |
| **模型提供商** `/providers` | 空 key 拒绝、免 key Ollama 账号／模型保存重开／重载／删除；路由 list 与 UI 只读核对 | 带认证账号保存／更新、OAuth／CLI 复用；模型发现导入、快捷添加、能力／高级参数；路由主模型／fallback 顺序／超时保存与清空。当前默认 Luna 不变，不为测试更换默认路由或借用秘密。[模型管理](../../src/plugins/providers/components/ProviderCredentialModelsEditor.tsx#L83-L149)／[路由](../../src/plugins/providers/components/MediaCapabilitiesPanel.tsx#L171-L235) |
| **安全策略** `/security` | 只添加永不匹配的注入 pattern，保存／运行时确认／重载／恢复；不是全页策略覆盖 | 其他策略分区；规则／工具目录及审计命中；六类检查、修复预览／应用／回滚。会降低防护、紧急处置或改基线的操作须单独确认，不因全页任务默认放行。[分区](../../src/plugins/security/policy-sections.tsx#L27-L70)／[检查](../../src/plugins/security/checks.tsx#L15-L74)／[行动中心](../../src/plugins/security/action-center.tsx#L68-L79) |
| **技能** `/skills` | 双运行时目录／筛选／详情；目录导入 82／1024 文件与 1025 拒绝；自有单项启停有场景，历史可用性投影失败保持开放 | 可用性与原生重启用一致性；配置／环境变量、批量启停；ZIP／拖放；ClawHub 发现安装卸载；封装包安装／导出；云包链需真实前提与上传／发布授权。聊天斜杠选择不等于管理页执行。[本地入口](../../src/plugins/skills/transfers/plain.tsx#L17-L49)／[配置与批量](../../src/plugins/skills/sources/installed.tsx#L173-L269)／[云包](../../src/plugins/skills/sources/cloud.tsx#L140-L232) |
| **普通任务** `/tasks` | API 产生／完成 OpenClaw 或 Matcha 任务，UI 查看非空状态／详情／筛选／重载及删除；边界拒绝 | Team 范围任务、长列表加载更多、当前版本完整复验。**页面没有普通任务创建／完成按钮**，不虚构 UI 创建验收。[实际页面](../../src/plugins/tasks/pages/Tasks/index.tsx#L754-L866)／[详情及删除](../../src/plugins/tasks/pages/Tasks/index.tsx#L943-L990) |
| **定时任务** `/tasks?tab=scheduled` | 旧 `/cron` 重定向、OpenClaw 正常 UI 创建／编辑／暂停恢复／删除、草稿／过滤、手动触发编排 | Matcha 正常生命周期、到点自动触发、一次性／时区／投递组合及原生终态；已有手动触发要求安全执行前提，场景存在不等于已获得前提或通过。[表单与控制](../../src/plugins/tasks/pages/Cron/index.tsx#L596-L663)／[触发场景](../src/scenarios/licensed/scheduled-tasks.spec.ts#L63-L81) |
| **Wiki** `/wiki` | **仅首页目录／搜索／刷新、新建表单校验与取消，不选择或创建资料库** | 正常创建／打开资料库；八页签 Wiki／来源／审核／问答／检查／搜索／图谱／维护均需内部业务场景：页面保存／删除／历史恢复、导入与扫描、审核、问答保存、检查修复、检索图谱、ZIP 导入导出／重建索引及选区助手。不得直接登记或修改日常库。[八页签与来源入口](../../src/plugins/wiki/plugin.ts#L40-L74)／[现有首页范围](../src/tasks/wiki-library.task.ts#L21-L68) |

## 设置与账号页面

| 区域 | 已有场景范围 | 尚未闭环／授权边界 |
|---|---|---|
| **登录／注册** `/login`、`/register` | 两页往返与空表单禁提交 | 真实登录／注册／恢复流程需要专用外部账号；不复制日常账号、许可或密钥。[路由](../../src/app/routes.tsx#L47-L48) |
| **授权** `license` | 已授权本地进入；未授权畸形码拒绝；专用 Profile 曾通过正常一次性激活 | 激活、更换、重验／刷新／清除的正式场景；不得清当前专用许可刷用例。一次性激活准备不等于所有授权功能覆盖。[动作](../../src/plugins/account/settings/LicenseSection.tsx#L51-L72) |
| **调用记录** `calls` | 过滤／分页／刷新、同次调用详情及技术历史 | 更多历史与失败恢复；复制 callId 涉及系统剪贴板，现授权下不执行。[入口](../../src/plugins/calls/pages/index.tsx#L85-L151) |
| **网络搜索** `search` | 三 Tab、草稿／非法值／取消／撤销／重载；不保存或启动服务 | 真实配置保存、runtime 集成、查询验证、服务准备／重启／停止；须精确恢复且不触发日常实例重启。[页面](../../src/plugins/search/pages/index.tsx#L49-L81)／[现有草稿范围](../src/tasks/search-settings.task.ts#L18-L60) |
| **运行状态／代理** `gateway` | ready 状态、手动刷新、取消修复；代理确有保存／重载／恢复编排 | Host／Matcha／OpenClaw 正常重启、确认修复、自启、日志／目录操作；需证明只作用于自有实例。**不包含 OpenClaw 未 ready 提前关闭场景**。[状态动作](../../src/plugins/settings/gateway/GatewaySection.tsx#L241-L259) |
| **外观** `appearance` | 三主题／四语言、头像上传裁剪／恢复及重载 | 开机启动、图形加速需系统偏好／重启取舍，不自动扩大权限。[设置](../../src/plugins/settings/AppearanceSection.tsx#L194-L229) |
| **浏览器** `browser` | 四模式保存／重载／恢复 | Relay 扩展页／目录外开；复制目录／扩展页地址不在系统剪贴板授权内。[动作](../../src/plugins/settings/BrowserSection.tsx#L147-L192) |
| **更新** `updates` | 版本及自动检查偏好持久化 | 检查／下载／安装未覆盖；安装替换及重启当前应用须单独批准，不拿偏好通过代替更新链。[动作](../../src/plugins/settings/update/UpdateSettings.tsx#L93-L114) |
| **高级** `advanced` | 开发解锁重载、遥测筛选／排序／样本边界 | 控制台、清空、复制未覆盖；Gateway token／CLI 命令不得读取复制、复述或沿用。[动作](../../src/plugins/settings/AdvancedSection.tsx#L364-L380) |
| **存储位置** `storage` | 四类目录显示及重载 | 原生目录外开与失败重试，不能以显示路径代替 Explorer 实际打开。[目录入口](../../src/plugins/settings/StorageSection.tsx#L82-L105) |
| **诊断** `diagnostics` | 一次正常导出、ZIP CRC／正文／同次 Call、UI 统计；历史文字有成绩，原对应缓存现缺席 | 最新 diagnostics 生产代码后的真实导出、取消／失败恢复、轮转与完整日志来源；已有固定保存位置不等于原生保存对话框通过。[入口](../../src/plugins/settings/DiagnosticsSection.tsx#L19-L23) |
| **团队提示词** `team-prompts`，开发解锁后 | 讨论草稿／保存；设计／介绍／执行／补答预览；全屏场景历史失败 | 其他规则组保存／重载、版本冲突／恢复；全屏收起焦点。预览不是团队真实执行；恢复默认草稿不是默认值已持久化。[注册条件](../../src/plugins/teams/plugin.ts#L18)／[保存与预览](../../src/plugins/teams/settings/TeamPromptsSettings.tsx#L123-L180) |

## 嵌入式页面与条件页

| 页面 | 已有范围 | 尚未闭环／明确限制 |
|---|---|---|
| **文件／工作区** | 31 项：目录树／刷新／错误重试／身份隔离、TXT／CSV／代码／图片／PDF／表格／媒体、页签与拖动等；19 项有历史 verified 执行、3 项历史未通过、9 项未匹配保留 execution，均不等于当前全功能通过 | XLSX 第二页列名历史缺陷；TXT 系统打开与根目录 Explorer 尚未证实成功；溢出菜单、缺失文件错误语义；真实生成文件／Diff／组内跳转、安装 Reader 需核实际覆盖。复制路径现明确禁止，不执行。历史主侧拖动等 raw 当前缺席，先找证据／复验，不凭原摘要新增成绩。[三类工作区](../../src/plugins/files/plugin.ts#L130-L136)／[Reader](../../src/plugins/files/plugin.ts#L78-L98)／[生成物及 Diff](../../src/plugins/files/WorkspacePages.tsx#L60-L119) |
| **Teams 工作流** | 52 份场景／55 项测试（含开发提示词）；手工组队、搜索、控制节点／规则／人工／汇合执行、图编辑、YAML、Work／Review保存与空详情等；完整保留 4 项及局部 1 项，不能推广为整页 | 多会话空选择拒存／rs1→rs0已写但未实机；Work／Review真实模型执行、非空产物／审核及真实文件；多成员／混合 runtime；真实 webhook；返工超限继续／重试；断开端口修复；unknown 创建恢复／失败重试及重启恢复。删除焦点、平移后适应视图、连线传递、规则残错、YAML侧栏残错等历史失败继续开放。TeamSkill当前不支持，保留历史边界但主验收走手工组队，不以包路径设门槛。[节点保存](../../src/plugins/teams/pages/TeamGraphNodeEditor.tsx#L156-L175)／[返工继续](../../src/plugins/teams/chat/TeamGraphRuntimePanel.tsx#L59-L150)／[端口修复](../../src/plugins/teams/pages/TeamGraphPortRepair.tsx#L62-L126) |
| **内置浏览器 IAB** | 6 份文件在正式发现中实际注册 **31 项**，含参数循环而非 19 处 test 语法节点；导航／输入／查找／缩放／历史／下载上传／Cookie及工作区竞态、Agent任务均已有编排，当前没有匹配保留 execution | 当前版本须真实复验；历史删除／过滤分页、下载暂停／恢复／取消等没有确认完整覆盖。现有 iab-browser 的 verifyInputs 会真实 Ctrl+C／Ctrl+V，**与禁止系统剪贴板冲突，不能直接运行整例**；不得悄悄跳过此步骤后仍报 15/15。Agent任务核模型仍只用默认 Luna。[现有剪贴板操作](../src/abilities/iab-browser.ability.ts#L222-L230)／[历史动作](../../src/plugins/iab/HistoryPage.tsx#L104-L154)／[下载动作](../../src/plugins/iab/DownloadsPage.tsx#L15-L35) |
| **原生 Board**（不是用量看板） | **没有对应 Board 功能 E2E**；工作区布局或 fixture 插件 iframe 通过不能代替 | OpenClaw原生会话下标签创建／改名／重排／删除、widget 新建／编辑／删除／跨标签移动／缩放、聊天停靠、原生刷新与身份隔离；canvas／MCP App桥接需真实来源。Matcha显示不支持，不伪造支持。[入口](../../src/plugins/surfaces/plugin.ts#L22-L47)／[原生身份条件](../../src/plugins/surfaces/chat/BoardChatPanel.tsx#L13-L27)／[实际写入](../../src/plugins/surfaces/board/BoardPanel.tsx#L115-L138) |
| **反馈** `feedback:composer` | **未找到反馈页 E2E**；诊断导出不等于反馈业务通过 | 未登录的本地诊断导出；已登录的种类／严重度／必填、附件暂存预览移除与限额、提交中关闭保护、回执／继续提交。真实提交含对外上传，**须单独确认专用账号与发送授权**；不可因持续测试自动发布。[入口](../../src/plugins/feedback/plugin.ts#L10-L18)／[关闭与清理](../../src/plugins/feedback/FeedbackWorkspacePage.tsx#L124-L188)／[提交](../../src/plugins/feedback/FeedbackWorkspacePage.tsx#L322-L380) |
| **World**（条件页） | 19 文件／41 项已写测试；data／model／changes／settings等有历史专项目录与独立前提，不并入当前逐页通过数 | 当前工件开关值、专用存储／资料／Oracle／授权前提及每个功能当前版本未闭环；本次只核入口，不声称完成 World 内部功能分母。没有外部输入或权限时如实阻塞，不伪造资料、库或模型结果。[条件](../../src/plugins/world/feature-flag.ts#L1)／[条件路由](../../src/plugins/world/plugin.ts#L13-L23) |

## 已记录失败与当前阻塞

- **产品历史失败保持开放**：用量首包少计、连接器 update、技能可用性投影、Agent 导入 picker 归属、Matcha 工具合同及逐工具控件、XLSX第二页列名、Teams若干交互及错误恢复。完整原因与原轮限制见 [VALIDATION](VALIDATION.md)。本表不根据 git 历史或维护者口头“已修”改成通过；当前源码变化后的状态必须再次真实观察。
- **测试／环境未证实不冒充产品缺陷**：TXT默认程序／Explorer未观察到、旧测试投影误判、构建输入漂移、归档缺席分别记录，不统称产品 Bug。
- **最新实机被 F 盘存储故障阻塞**：run166 Cargo临时目录创建报 os error23（循环冗余检查），exit101／Job0／无强停；独立依赖复制 mkdir 也报WinError23。后续只读系统查询确认F卷为exFAT、HealthStatus=Warning、OperationalStatus=Full Repair Needed，分区映射Disk1；同时间窗有66条disk事件7，明确记录Harddisk1存在不正确区块。Disk对象的Healthy不覆盖卷告警或实际I/O失败；不进一步断言盘体、线缆或文件系统哪项为根因。空余超过1714GiB，不是本轮磁盘空间底线或人为内存硬限。[原始系统状态与事件](../.cache/e2e-workspace-tab-drag-20261124/storage-blocker-20261126T074006916889Z/windows-storage-state.stdout.json)
- 按用户要求，新增构建／缓存／TEMP均在F盘；没有回E／D构建、采用部分exe、启动旧app或盲重试，也没有修盘／格式化。尚无完整app166，不能运行新会话改绑及原三项并宣称当前源码验收。
- [原失败索引](../.cache/e2e-workspace-tab-drag-20261124/run166-build-failure.json)与[6份原件逐字节归档](../.cache/e2e-workspace-tab-drag-20261124/run166-failure-evidence/archive.json)保留。专用licensed Profile、DB和原始失败不删除。

## 继续顺序与停止边界

1. 当前不再堆叠新的未实机场景，也不重复启动构建；先解除 F 盘真实写入阻塞并重新核源码冻结，再产出完整匹配应用。
2. 首先完成已写的会话改绑块＋原模型菜单／混合粘贴／用量三项，保留任何首败；立即关联业务原件、独立原生事实和正常退出。
3. 再按本总账逐页推进，不把固定三项反复通过算新增；无外部账号即可完成的可逆块优先，已有历史证据先核归档位置，不能只因索引未匹配就称“没跑过”。
4. 真实账号／密钥／远端设备／更新安装／对外上传发布／安全策略降低等触及用户选择与权限时停在边界；系统剪贴板、日常实例和Profile、未知资源明确不碰。
5. 达到完整页面目标、用户叫停或真实权限／外部输入阻塞时如实停止；单块或静态通过不等于全量完成。此总账仍有动态插件与World内部范围未穷尽，不宣称已有最终功能分母。
