# 本地验证记录

## 2026-11-28：工作区改名旧条目的真实 Electron 回归通过

- 现有 `workspace-stale-file.spec.ts` 在隔离 Windows 桌面和专用 licensed Profile 中真实执行 1/1，未新增或修改 E2E 源码。磁盘改名后点击旧条目不误开，公开 `files.stat` 返回 HTTP 422／`notFile`，两次 CallLog 均为 rejected；刷新后新名可打开，47 字节正文与独立磁盘 SHA-256 `01f0577dc35cf2da8d44a2636a750f0189951b914fad8b035e73afff6d836336` 相同。原草稿及原生事实恢复。
- Host 构建与桌面实际加载 Host SHA-256 均为 `025814819de910c7c26d36c362d2de0a9d314609e0b0f3e8da58a309e010780e`；Main、preload、renderer 指纹分别为 `81114581902849ab93b549f0b4db72606379790c00c877b04593b0ac4ad7afb4`、`7cb8f01d7d087759dec9ee52d27f176b0fccccaf251137d40238c6571484b304`、`d5b8a7b7a4aac4a2ee27e9e7451c68c108fad70c839cabd8ba67ea7b5a8802d5`。Playwright 整轮 54.6 秒、用例 22.0 秒，无失败、跳过、重试或 worker error；Electron 与受管 runner exit 0，Host process scope 归零并 graceful，Job 0／无强杀，专用 Profile 锁释放。
- 保留[Playwright 结果](../.scratch/runtime-host-arch-l1-410_66zz/workspace-point-read-desktop-b683o3zd/matcha-history/test-results/results.json)、[拒绝回执](../.scratch/runtime-host-arch-l1-410_66zz/workspace-point-read-desktop-b683o3zd/matcha-history/test-results/shared-electron-0/workspace-stale-file-rejected.json)、[恢复回执](../.scratch/runtime-host-arch-l1-410_66zz/workspace-point-read-desktop-b683o3zd/matcha-history/test-results/shared-electron-0/workspace-stale-file-recovered.json)、[公开 CallLog](../.scratch/runtime-host-arch-l1-410_66zz/workspace-point-read-desktop-b683o3zd/matcha-history/test-results/shared-electron-0/workspace-stale-file-audit.json)、[加载工件指纹](../.scratch/runtime-host-arch-l1-410_66zz/workspace-point-read-desktop-b683o3zd/matcha-history/test-results/shared-electron-0/artifacts.json)、[Electron 退出记录](../.scratch/runtime-host-arch-l1-410_66zz/workspace-point-read-desktop-b683o3zd/matcha-history/test-results/shared-electron-0/exit.json)及 [Host 构建与 Job 回执](../.scratch/runtime-host-arch-l1-410_66zz/workspace-point-read-win-s_mmp90e/host-build.log)。该普通场景没有独立记录 peer drain 阶段，不当作 EOF／peer 专项验收；TeamRun、硬链接、大小边界与取消不在覆盖内。

## 2026-11-26：只读系统事实确认F卷需完整修复，实机暂停

- Windows卷查询返回F盘exFAT／Warning／Full Repair Needed，分区映射Disk1；06:45Z以后66条disk事件7明确记录Harddisk1存在不正确区块，与两处目录创建CRC失败同窗。Disk对象虽为Online／Healthy，不能反证实际I/O错误或卷故障；不把事件进一步推定为已确诊盘体损坏。仅查询系统事实并将原输出保全到E2E证据目录，没有写F、修盘、换盘、构建或启动应用。[系统原始事实](../.cache/e2e-workspace-tab-drag-20261124/storage-blocker-20261126T074006916889Z/windows-storage-state.stdout.json)／[观察与SHA](../.cache/e2e-workspace-tab-drag-20261124/storage-blocker-20261126T074006916889Z/observation.json)
- 当前专用Profile无锁、相关构建／runner进程为空；继承serenity-report未接管或删除。没有新增实机成绩；会话改绑、用量看板与原三项均待可用F盘及重新冻结后的完整最新应用，不把全页目标改成静态交付或使用旧app。[资源只读核对](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-crc-blocked-followup-20261126.json)

## 2026-11-26：逐页功能与可核原件对账，停止用场景文件数表示进度

- 新增[逐页覆盖总账](COVERAGE.md)，按当前源码列16个固定业务路由、10个常规设置区、开发提示词、账号入口和Teams／文件／IAB／Board／反馈等嵌入式页面；World条件与动态插件范围另列，未宣称最终功能分母完整。正式仅发现licensed198文件／268项、unlicensed2项，跨模式269项不同测试；没有启动应用，列表中的skipped不算真实跳过或失败。
- 本次将268项测试按完整身份关联历史execution：7项仍具完整原件闭环、1项业务通过但原整轮false、1项有保留原件的真实失败、59项历史verified但raw／报告不完整、7项历史执行未verified且raw不完整、193项未匹配当前保留execution。后193项不是“从未执行”，7项也仅为原版本，不是当前源码通过率。六轮保留原件的manifest／业务rawFiles／场景／报告与前后快照逐SHA复核通过；当前无匹配完整应用，261项仍需补证或复验，未写场景的功能缺口另列。[逐测试证据索引](../.cache/e2e-workspace-tab-drag-20261124/coverage-current-20261126/registered-case-evidence.json)／[原件复核](../.cache/e2e-workspace-tab-drag-20261124/coverage-current-20261126/retained-evidence-integrity.json)

## 2026-11-26：第166轮仅在F盘构建，两处CRC错误阻塞最新应用

- 遵照用户最新要求，新增原生构建、复用target、TEMP与依赖实复制全部落F盘，不再于E／D盘启动构建。16份冻结输入开编前逐SHA一致；Cargo创建临时目录报数据错误（循环冗余检查，os error23），exit101／Job0／无强停，磁盘最低仍有1714.051GiB。另一独立依赖复制在创建node_modules时也报WinError23；两份原始输出保留，不把错误归因为空间不足、Rust源码、内存上限或权限拒绝。[166失败证据](../.cache/e2e-workspace-tab-drag-20261124/run166-build-failure.json)
- 未生成原生通过证明、未组装完整app166、未启动Electron；多会话空选择拒存与rs1→rs0改绑仍仅静态就绪，原三项未新增实机成绩。没有采用部分exe、回退旧应用、换盘绕过、盲重试或修盘；E盘旧run161目录已由另一维护会话按其用户授权清理，本方不重建。构建／实机窗口已释放，逐页功能与原始证据盘点继续；既有产品失败不关闭。

## 2026-11-26：第165轮触发磁盘保护，未采用部分工件

- 两方冻结13份输入逐SHA匹配后启动唯一Host增量构建，原生进程被2GiB磁盘底线保护停止：exit125、minDisk1.99GiB、Job0、强停仅自有受管构建树；未出现Rust编译错误诊断，未生成通过证明、未组装应用、未启动新功能实机。none内存合同保持，未降低磁盘守卫，原失败与原163／164证据全部保留。[165原始失败](../.cache/e2e-workspace-tab-drag-20261124/run165-build-failure.json)
- E盘随后独立读取已不足0.01GiB；范围内只处理自有run161 Host的已停用、可重建deps缓存，逐文件校验后迁往D盘新独占目录并保原路径。不触碰共享target、报告、原始失败、Profile或DB；迁移或静态就绪均不等于新功能实机通过。

## 2026-11-26：同页会话改绑就绪，第164轮构建后发现真实输入漂移

- 新增已保存Work的多会话空选择拒存、显式rs1→rs0改绑、保存重开及原attempt／catalog保持；复用现有会话创建与保存owner、八层和完整自有清理，不Start、不发模型。199／135／64／17静态通过；当前独立判据只读回放163／162／161／158／157共六份原件，原成绩与SHA保持，包括157原false。新功能尚未实机，不算验收完成。
- 第164轮原生编译exit0、Job0、无强停，但编译期间Host的Cargo.toml及diagnostics/archive/zip.rs、sanitize.rs发生字节变化；严格后件拒绝采用exe，未组装应用、未启动实机，失败原件保留。不用旧app163或不明快照验新源码；待相关实际输入稳定后另开165、唯一增量构建并重新全量匹配。[164原始失败](../.cache/e2e-workspace-tab-drag-20261124/run164-build-failure.json)

## 2026-11-26：第163轮新建角色会话及原三项通过，广域守卫原失败保留

- **实机4/4；18项执行、25项独立会话／绑定、12项原三项、9项原生退出及7项自有资源释放通过。** Work草稿只点击一次“新建会话”，原Call确认leader/rs1；独立推导原生UUID、核对catalog与Team归属，再保存、重开、编辑、删节点、删除Team，三个自有会话全部缺席，双Run与原Chat／草稿现场恢复，不Start、不发模型。两张会话创建与编辑重开截图由对话实际可见图片核看；精确空格、身份与完整图由原件独立复算，不冒称其余截图已目视。[本轮证据索引](../.cache/e2e-workspace-tab-drag-20261124/run163-verification-manifest.json)
- 唯一Host受管增量编译后组装完整app163，8,981源码／12,434运行输入／1,027工件与管理插件前后匹配，198／135／64／17静态通过；99.27秒，无失败／跳过／重试／worker错误，10报告逐SHA保全。原三项保持默认Luna、111字节附件和多行草稿恢复；用量29／3／29、17投影对账，原生回复658ms、回复到页面33ms、独立读取晚421ms，无二次回复，raw cacheStatus／count与重试耗尽未捕获，不关闭历史少计。
- **整轮不标全绿：广域release fence原ready=false、exit1保留。** 其额外Host PID46568经独立原件确认属于另一任务的consent-unmanaged隔离负例，而非本轮Host29780；本轮Electron／双runtime正常退出、Job0、无强停、Profile解锁另有精确证据。运行脚本漏传release退出码、归档后重查results存在性导致错误false，原输出不改，后续仅修辅助入口。Teams整页、模型执行／非空产物／审核、重启与未知提交恢复、157侧栏缺陷及历史用量问题均未关闭。[守卫归属证据](../.cache/e2e-workspace-tab-drag-20261124/run163-broad-fence-classification.json)

## 2026-11-26：第163轮输入冻结，唯一Host受管构建已启动

- 维护方九份Host生产变更已冻结，含新增随包插件能力模块；本方以run161自有NTFS target增量构建一次，420秒、none、jobs1、2GiB磁盘底线，不写共享dist或接触日常实例。完整桌面2,077输入、运行12,434输入、App Server130输入及1,026份非Host工件均逐字节相同，只有Host须更新；构建失败亦保留原件，不采部分exe。
- 新会话核验改为按固定真实阶段推导rs1何时出现，不相信测试自报mutation摘要；162／161／158／157五份原件回放成绩和SHA仍保持。新功能仍未实机，待完整组装及全量preflight后，以第163轮携原三项真实运行、立即保全和独立核验。[阶段核验回放](../.cache/e2e-workspace-tab-drag-20261124/before-role-session-stage-oracle/historical-replay.json)

## 2026-11-26：同页新建角色会话场景就绪，当前生产漂移需最新Host

- 新增正常Work草稿“新建会话”一次点击、同Call确认、独立原生catalog／UUID／ownership核验，再保存、重开、编辑、删节点及删除自有Team；额外rs1与原双Run／rs0逐项隔离，未知不重发、不盲删，不Start、不发模型。沿原保存owner扩展，不增加生命周期或写入旁路。
- 198／135／64／17真实静态通过；独立核验已只读回放162详情、161保存、158草稿／导入及157拒绝失败，原成绩与SHA保持。新功能尚未真实通过；当前app161因 `runtime-host/integrations/openclaw/src/native_config/installed_records.rs` 字节新增而不再匹配，尚未启动163，不用旧应用冒验收。等待当前Host改动冻结后核最新完整工件，仍携模型菜单、文本附件、用量三项。[原件回放](../.cache/e2e-workspace-tab-drag-20261124/before-team-role-session/historical-replay.json)

## 2026-11-26：第162轮Work／Review四类详情及原三项真实闭环通过

- **实机4/4；18项执行、23项独立分工详情、12项原三项、9项原生退出及7项释放全通过。** 两类节点均真实切换产物、无上游输入、原始待开始执行、空审核，再回配置；空完整页摘要、原attempt身份／时间／JSON独立重算，原成员／会话、多行正文、六次保存patch及双Run完整事实保持。自有Team／会话与原草稿／Chat／侧栏／工作区均恢复。六张实际可见截图核看产物／活动／审核；输入由真实UI、DOM及原生事实核验，不冒称截图覆盖。[本轮证据索引](../.cache/e2e-workspace-tab-drag-20261124/run162-verification-manifest.json)
- 完整app161与8,979源码／12,434运行输入／1,027工件及管理插件前后匹配，197／135／64／17静态通过，100.74秒、无失败／跳过／重试／worker错误，10报告逐SHA保全。默认Luna、111字节附件及多行draft恢复通过；用量29／3／29、17投影独立对账，本次原页面回复642ms、回复到页面34ms、独立读取晚470ms，未观察到二次原生回复，未捕获raw cacheStatus／count，不关闭历史少计或耗尽分支。双runtime正常退出、Job0／无强停／Profile解锁；新建角色会话、非空产物／审核、执行与重启恢复、157侧栏缺陷及整页覆盖仍开放。

## 2026-11-26：同页Work／Review四类详情场景就绪，待第162轮实机

- 复用已验保存／编辑／删除链，正常查看Work与Review的产物、无上游输入、展开原始待开始attempt、空审核记录，再返回配置核原成员／会话及多行正文；全程不Start、不发模型、不新建会话。产物走真实 `team.nodeOutput`，独立重算空完整页身份摘要，不照搬控制节点“无产物”判据；完整双Run、原attempt／patch历史与外部facts保持，主失败和清理失败分开保留。
- 真实静态197／135／64／17通过；新独立核验入口已解析，161保存、158草稿／导入、157拒绝失败四份现存原始数据只读回放结果和SHA保持，新详情尚未真实通过。第162轮携原三项，重新核app161与当前生产字节匹配后使用专用licensed Profile实跑；静态与回放不计新业务验收。[历史原件回放](../.cache/e2e-workspace-tab-drag-20261124/before-team-assignment-details/historical-replay.json)

## 2026-11-26：第161轮Work／Review保存生命周期及原三项真实闭环通过

- **实机4/4；18项执行、17项独立分工保存、12项原三项、9项原生退出及7项释放全通过。** Work／Review各8阶段：原leader／rs0保存、多行正文与首尾空格、名称trim、重开编辑、Work可选产物trim后清除、正常删除；六条原graphPatch Call／native terminal、完整attempt与保留事件准确，另一Run／原会话及外部facts不变。自有Team与双会话、草稿／Chat／侧栏／工作区均恢复。六图由对话中实际可见图核看；本地Read图工具返回空，不冒称本地图像渲染成功。[本轮证据索引](../.cache/e2e-workspace-tab-drag-20261124/run161-verification-manifest.json)
- 最新完整app161与8,978源码／12,434运行输入／1,027工件及管理插件前后匹配，196／135／64／17静态通过，96.47秒、无失败／跳过／重试／worker错误，10报告SHA保全；默认Luna无fallback、111字节附件和原多行draft恢复通过。用量29／3／29、17投影独立对账，本次原页面请求确有两次网关回复（737／407ms），最终回复到页面33ms、独立读取晚459ms；未直接捕获cacheStatus／raw count，不关闭历史少计或耗尽分支。双runtime graceful、独立Matcha身份消失、Job0／无强停／Profile解锁通过；159／160构建失败、157侧栏缺陷、详情tabs及全页覆盖仍开放。

## 2026-11-26：完整app161构建成功，保存生命周期及原三项进入真实验收

- 第161轮Host、App Server、桌面／SDK正常完成，均exit0／Job0／无强停；完整应用含8,978源码、12,434运行输入、1,027工件。Host在新NTFS独立target正常产出，SHA `a8558ec876a7ee97c3c68be16c8f5d0f54dde762bf6360cfb22182bf55988cfd`；App Server为 `c4a5b487797b7ca743b507c2a51cbeaabed7f4911690a6be2e2898bcbb125ce8`，仅源码仍相同的576件CLI工件复用153。前后源码及共享dist哨兵保持，不改生产、不据存储对照单独断言超时根因。[完整构建](../.cache/e2e-workspace-tab-drag-20261124/build-run161/assembly.json)
- 下一真实选集为模型菜单、Work／Review保存生命周期、文本附件混合粘贴、用量看板；原launch重新静态检查、冻结输入及完整preflight，使用同一专用licensed Profile／Electron。构建成功不计业务通过，159／160超时原件、157侧栏失败及历史用量缺口仍保留。

## 2026-11-26：第160轮仍在Host链接阶段超时，改用隔离NTFS存储作一次对照

- 第160轮仍退出124／自有Job0，未启动应用；App Server成功，但Cargo未完成Host发布，`deps`中的部分exe/PDB不能当合格工件。原159／160失败、日志、缓存均保留。已只读确证F盘为exFAT、E盘为NTFS，E盘当前约31.7GiB；存储耗时是待证假设，不称根因。[第二次原失败](../.cache/e2e-workspace-tab-drag-20261124/run160-build-failure.json)
- 第161轮只把已停止的本方依赖／指纹缓存逐SHA复制到新E盘独立target，排除旧incremental、PDB及deps可执行文件，保留6GiB输出余量与2GiB运行底线；源码／编译profile／420秒超时不变，正常Cargo重产最终exe。不是原样重试，不复制或发布超时exe、不恢复共享target、不改生产；仍无新增业务通过。

## 2026-11-26：第159轮Host构建超时，保留原失败后同预算增量续编

- 第159轮未启动Electron、没有完整app159，不计新增节点或原三项通过。App Server正常编译并逐SHA核对；Host在420秒边界被自有Job终止，退出124／jobActive0，原日志和回执保留。实际新增diagnostics、OpenClaw、Matcha及Host库，但无Host可执行文件；允许仅一次复用本方已停止F盘缓存，以同420秒上限推进第160轮，不重复复制共享target、不延长超时、不改生产或验收线。[原失败](../.cache/e2e-workspace-tab-drag-20261124/run159-build-failure.json)
- 期间E盘曾低至85MiB，另一会话按其用户指令清理共享Host target后恢复约48GiB；本方未执行该删除。原缓存复制已返回，但不把复制完成当编译证明；后续仅使用独立F盘target，完整源码／工件匹配仍须重核，报告／失败／Profile／DB不动。

## 2026-11-26：Work／Review保存生命周期就绪，生产漂移须重新完整编译

- 当前同页新增正常保存、重开、修改正文／名称、清除Work可选产物、再删除Work与Review；复用原graphPatch锚点／同次Call与分工表单读取，准确区分design正文配置和native公开图，完整核原attempt、六条patch历史、另一Run及外部facts。真实静态196／135／64／17通过；尚未实机，不计业务通过。现存158草稿、158导入及157失败只读复算结果与原SHA相同；110／139／153旧raw目录当前缺席，不能沿用前版九份回放成绩，本轮未删除其证据。
- app153现有14份生产字节漂移，拒绝作为最新应用。peer构建释放已独立核空；E盘仅0.999GiB后，按153本方构建时间／SHA／NTFS全部硬链接，将精确旧exe/PDB校验转存F盘，保留app153／proof／报告／失败／Profile／DB，实际释放2,423,955,456字节。不降2GiB构建底线；native重编使用F盘独立缓存和临时目录，不覆盖共享target或dist。[转存记录](../.cache/e2e-workspace-tab-drag-20261124/owned-native-archive-run159-after.json)／[字节检查](../.cache/e2e-workspace-tab-drag-20261124/before-team-assignment-lifecycle/app153-current-byte-check.json)

## 2026-11-26：第158轮Work／Review草稿及原三项真实闭环，已知侧栏缺陷不关闭

- **实机5/5；18项执行、16项独立分工草稿、16项正常导入、12项固定回归、9项原生退出及7项释放全部通过。** Work／Review各10个阶段，精确原leader／rs0与原生binding、多行正文首尾空格、展开／收起、Work产物草稿、无成员Save本地拒绝、重新选成员、取消／新开／Escape均准确；完整双Run design／native／原attempt／events及外部facts保持，无有效Save、额外会话、Start或模型请求。四张实际截图已查看，自有Team／会话和原现场恢复。[业务与原失败派生](../.cache/e2e-workspace-tab-drag-20261124/business-team-assignment-draft-run158-output-parser-corrected.json)／[整轮索引](../.cache/e2e-workspace-tab-drag-20261124/run158-verification-manifest.json)
- 首离线oracle把CLI轮次变量遮蔽成native Run对象、且把按钮祖先定位文字重复计作palette点击；原异常、首false派生及旧oracle封存。只修输出变量与末级目标解析，仍要求4次实际palette点击，不改原始输入／标准／报告。完整app153与8,976源码／12,434输入／1,027工件及管理插件前后无漂移，195／135／64／17静态通过，108.25秒、无跳过／重试／失败／worker错误，11报告SHA保全。Luna／111字节附件、用量29／3／29及17投影同轮通过；网关706ms、回复到页面37ms、独立读取晚404ms，无补读。双runtime graceful与原进程身份消失已独立核实；已保存Work／Review、YAML侧栏恢复缺陷、历史用量与全页覆盖仍未关闭。当前补俄文真实“Задача”定位，后续launch再核静态，不冒称本轮俄文实机。

## 2026-11-26：同页Work／Review未保存分工表单场景就绪，待第158轮实机

- 新块从正常添加节点进入Work与Review：核精确leader／rs0原会话、多行正文及空格、展开／收起、Work可选产物草稿；移除成员后只点一次Save，核本地明确拒绝且无原生写入，再选回成员、取消、新开及Escape均保持完整双Run。无有效保存、额外会话、Start或模型调用，不外推已保存节点或模型执行；侧栏旧错误缺陷保留且不并入刷绿。
- 复用原完整双Run读取与自有Team清理，窄重命名原YAML专用读取为原生Run快照语义；9份历史业务回放结果与SHA保持。初次Git Bash包装未执行pnpm不计通过；真实lint检出两个未用字段，改为键过滤后195／135／64／17通过，原两份失败输出保留。下一轮携正常导入与原三项，仍须全量preflight，不计静态为实机。

## 2026-11-26：第157轮明确复现正常刷新后侧栏残留，原失败保留且自有现场已恢复

- **实机0/1，整轮false。** 原整页alert基线为空；两个错误YAML各仅正常选择一次，原400／rejected Call与完整双Run保护仍通过。正常刷新后运行图区alert为0，整页仍有1条相同旧错误，真实断言和独立复算均失败；不是YAML保护失效，也不是未知Call。自有Team／双Run／两条会话、原草稿／Chat／侧栏／工作区正常清理恢复，9项原生退出及7项资源释放通过，完整应用／输入前后无漂移。仅复现故障、未选原三项，不借156成绩。[失败索引](../.cache/e2e-workspace-tab-drag-20261124/run157-verification-manifest.json)／[待确认生产修复](../../.scratch/team-yaml-error-recovery/issues/01-stale-sidebar-error-after-refresh.md)
- 已保留失败、截图、报告及精确整页回归断言；不忽略侧栏、不reload救绿、不擅改生产。此错误恢复块保持开放，后续只推进同页不依赖该修复的独立功能。

## 2026-11-26：第156轮拒绝保护及原三项通过，截图发现刷新后侧栏错误残留，整块不计闭环

- **实机5/5，18项执行、15项拒绝保护、16项正常导入、12项原三项、9项双runtime退出及7项释放全部通过；完整错误恢复仍false。** 两个真实文件各选一次，version999及另一自有Run的version2均由原Call明确rejected／HTTP400；原Renderer→Main→native trace独立串联，完整双Run及原attempt／events不变，正常导入／恢复原图也同轮通过。三张截图已查看：刷新清掉运行图区与输入框错误，但侧栏同一旧错误仍在；原判据只查运行图区，不能代替整页恢复，综合manifest保持false。仅E2E补整页alert基线与刷新后精确比较，不改生产、不重写原15项成绩。[原断言结果与整块限制](../.cache/e2e-workspace-tab-drag-20261124/run156-verification-manifest.json)／[真实产品缺口](../.cache/e2e-workspace-tab-drag-20261124/run156-sidebar-error-recovery-gap.json)
- 完整app153与当前8,974源码／12,434输入／1,027工件及管理插件无漂移，真实静态194／135／64／17通过；95.17秒、零失败／跳过／重试／worker错误，11报告SHA保全。默认Luna、111字节附件、原draft恢复、用量29／3／29与17投影均准确；网关802ms、回复到页面37ms、独立读取晚344ms，无补读。双runtime graceful、原进程身份消失、两Job0／无强停／Profile解锁已核；侧栏恢复、历史用量首包／cacheStatus／raw count／耗尽及全页覆盖仍开放，生产修复未授权。

## 2026-11-26：第155轮仅清理154确证自有Team，独立恢复闭环通过

- **实机1/1；18项执行、16项独立恢复、9项双runtime退出及7项资源释放全部通过。** 原154 JSON与notes双SHA、相同专用Profile、原rejected Call、完整双Run design／native／attempt和外部facts逐项保持后，正常确认只删除原Team一次；原Call未重发、无YAML重选／新建／Start，两条自有会话缺席、原草稿／Chat／侧栏／工作区恢复。154首false不改；本轮未选原三项，不冒称拒绝块或原三项通过。[独立恢复](../.cache/e2e-workspace-tab-drag-20261124/business-team-yaml-recovery-run155.json)／[证据索引](../.cache/e2e-workspace-tab-drag-20261124/run155-verification-manifest.json)
- 完整app153与当前8,976源码／12,434运行输入／1,027工件及管理插件无漂移，真实静态195／135／64／17通过；35.02秒、无失败／跳过／重试／worker错误，7报告SHA保全，双runtime graceful、原进程身份消失、两Job0／无强停／Profile解锁。一次性恢复Task／spec和仅为其新增的helper已从活动源码精确移除，冻结源与失败／报告保留；原9份历史业务复算结果及SHA保持。修正后的两文件拒绝仍待新轮携正常导入与原三项实机；历史用量与全页覆盖均未关闭。

## 2026-11-26：第154轮拒绝回执测试误判，原失败与遗留Team保留，先做确证清理

- **2过／1失败／2未执行，整轮false。** 原version999文件只有一次正常选择；Renderer error、Main transport HTTP400及原 `team.graphImportYaml` Call明确rejected／end／outcome=rejected，native received→terminal→response同trace准确。测试误把decode先于业务命令接纳理解成“不会生成Call”，实际外层审计在dispatch前已begin；该错误判据阻止了自有Team删除，附件／用量未执行，不能借153成绩。正常导入同轮16项通过；154首false、20报告及全部恢复失败封存。[原判据归因](../.cache/e2e-workspace-tab-drag-20261124/run154-yaml-rejection-call-diagnosis.json)／[失败索引](../.cache/e2e-workspace-tab-drag-20261124/run154-verification-manifest.json)
- 仅E2E改为绑定原anchor／run／Call、严格rejected终态与HTTP400；不忽略Call、不放过Unknown或其它写入。先按154原证据与Serenity notes双SHA核对Profile、Team、双Run完整design／native、原Call及外部facts，正常UI只删除这一确证自有Team并恢复原Chat／草稿／侧栏，不重选YAML、不修改原154结果。真实静态195／135／64／17通过，最终launch仍再检查。双runtime正常退出9项及owned释放7项已通过；结束fence一度观测到另一个短时构建，后续只读fence已空，未终止该进程。生产未改，新拒绝块尚未闭环。

## 2026-11-26：YAML不支持版本与另一Run文件拒绝场景就绪，待第154轮实机

- 新增独立 `team-graph-yaml-rejection`：正常菜单分别选择自有version999文件、另一自有Run的有效version2文件；各只选一次，核准确错误／toast、完整双Run design／native／原attempt与events不变，再正常刷新清除错误。原生在decode阶段拒绝，早于Organization Call接纳；复用已有Renderer请求／error和同trace哈希Main transport请求／HTTP400日志证明原次终态，不臆造不存在的Call、不加生产probe或替换Promise。未知结果先确认，不重选或盲删。
- 真实静态194／135／64／17通过，9份历史原件只读回放结果及SHA相同；初次回放误选110首false，已改用其既存corrected原件，未重写任何成绩。生产未改且app153当前字节仍匹配，launch继续全量preflight；第154轮携正常导入和原三项共享回归。尚未实机，不计拒绝通过，不外推OS对话框、任意恶意YAML、活动Run、模型或全页覆盖。

## 2026-11-26：第153轮YAML正常导入、原图恢复及原三项真实闭环

- **实机5/5，18项执行、16项独立导入、23项导出、12项固定回归、9项原生退出及7项资源释放全部通过。** 两次正常菜单各选择一份实际UTF-8文件，完整Start→End定义和原Start图恢复匹配；独立YAML解析、两次原Call committed、replacement执行身份哈希及graph_replaced事件／时间均准确，另一Run完整design／native及原会话／facts不变。恢复定义不冒称恢复旧attempt；自有Team／双Run正常删除、草稿／Chat／侧栏／工作区恢复，三图已查看。[导入业务](../.cache/e2e-workspace-tab-drag-20261124/business-team-graph-yaml-import-run153.json)／[整轮证据索引](../.cache/e2e-workspace-tab-drag-20261124/run153-verification-manifest.json)
- 本轮新编Host与桌面完整app153，8,972源码／12,434输入／1,027工件及管理插件前后无漂移；193／135／64／17静态通过，106.97秒、零跳过／重试／失败／worker错误，11报告SHA保全。默认Luna无fallback、111字节附件与原draft恢复，用量29／3／29及17处投影一致；网关640ms、回复到页面33ms、独立读取晚492ms，无补读。双runtime graceful、原进程身份消失、两Job0／无强停／Profile解锁均通过。原147／148／149／151／152失败保留；错误文件、外来Run、复杂节点导入与历史用量首包／cacheStatus／raw count／耗尽及全页覆盖仍未关闭。

## 2026-11-26：旧测试编译物校验转存，第152轮未进入构建，第153轮重新完整编译

- Profile及构建均空；按旧proof、SHA、NTFS fileId／全部硬链接与148构建时间核实，只转存四组闲置旧Host及148 target的exe／PDB到F盘新独立目录，副本逐SHA验证后才移除原精确文件。实际释放4,474,478,592字节，app121／148保留Host未变，原报告／失败／Profile／DB不动；未降磁盘保护或恢复内存硬限。[转存证据](../.cache/e2e-workspace-tab-drag-20261124/owned-native-archive-run152-after.json)
- 第152轮包装前检误将当前脱敏源码与较早151快照比较，assert即停，编译器和应用均未启动，原输出封存；改用已读当前SHA后，第153轮复用原完整构建入口、新build／app目录，不覆盖旧轮结果。尚不计导入或原三项实机成绩。[152未启动记录](../.cache/e2e-workspace-tab-drag-20261124/run152-prebuild-check-failure.json)

## 2026-11-26：第151轮静态通过，生产字节漂移被preflight拦截，应用未启动

- 真实静态193／135／64／17通过；启动前发现诊断归档 `sanitize.rs` 与 `zip.rs` 两份源码已变化，app148不再匹配，原preflight保持false。没有启动Electron，没有导入业务或原三项成绩，也不声称原生正常退出；原日志、输入冻结与失败清单保留。须从当前字节重新完整编译后另轮实机，不修改旧manifest刷绿。[拦截证据](../.cache/e2e-workspace-tab-drag-20261124/run151-preflight-failure-manifest.json)

## 2026-11-26：YAML正常导入与原图恢复场景就绪，待第151轮实机

- 新增独立 `team-graph-yaml-import`，从运行图正常菜单打开真实HTML文件选择，选择各自新空目录中的自有UTF-8文件；第一次导入Start→End含中文emoji，第二次正常导入恢复原Start定义。各只确认原 `team.graphImportYaml` committed，不重选或重发；完整设计图、replacement执行身份哈希、两次graph_replaced事件／时间、另一Run完整design／native及原会话／facts均独立核对。恢复定义不冒称恢复旧attempt，输入实际由既有独立YAML依赖解析。
- 首静态检出测试局部 `typeof` 被控制流缩窄为never，改为明确的输入记录类型后193／135／64／17通过；7份历史原件只读回放结果与SHA保持。生产未改，app148生产字节仍匹配，launch仍须全量preflight；尚未实机，不计导入通过，不外推原生OS对话框呈现、坏文件／外来Run／业务节点导入或全页覆盖。

## 2026-11-26：第150轮YAML真实导出与原三项完整通过

- **实机5/5，18项执行、23项独立YAML导出、17项单Run删除、12项固定回归、9项原生退出及7项资源释放全部通过。** Ability先观察下载，Task正常Click被Serenity单独记录，原导出一点击判据未改；真实UTF-8文件完整定义、中文emoji、节点control与端口／finish／payload逐项匹配，精确只读Call与原生terminal均成功。导出不改完整design／native、原attempt、另一Run／会话与facts；自有Team／双Run、原草稿／Chat／侧栏／工作区恢复，两图已查看。148首false、149静态失败及原报告不改。[导出业务](../.cache/e2e-workspace-tab-drag-20261124/business-team-graph-yaml-export-run150.json)／[整轮证据索引](../.cache/e2e-workspace-tab-drag-20261124/run150-verification-manifest.json)
- 完整app148与当前8,970源码／12,434输入／1,027工件及管理插件无漂移；192／135／64／17静态通过，106.21秒、无跳过／重试／失败／worker错误，11报告SHA保全。默认Luna无fallback、111字节附件原draft恢复，用量29／3／29与17投影匹配；网关742ms、回复到页面53ms、独立读取晚385ms、无补读，历史首包少计／cacheStatus／raw count／耗尽仍开放。双runtime graceful、原进程身份消失、两Job0／无强停／Profile解锁均核实；不外推YAML导入、Work／Review／Human配置或全页完成。

## 2026-11-26：第149轮测试类型检查失败，未启动应用

- `Interaction.where` 的公开actor类型不含 `attemptsTo`，TS2339；不使用Actor强转、不放宽治理规则。最终按原八层职责调整：Ability先注册并保留真实下载Promise，Task直接执行正常Click，再等待同一下载；错误原样保留，独立一点击判据不变。第150轮重新静态／preflight／实机，149原日志与false清单保留，不计业务通过。[静态失败](../.cache/e2e-workspace-tab-drag-20261124/run149-static-failure-manifest.json)

## 2026-11-26：第148轮实机5项通过，YAML点击事件独立判据未通过，原失败保留

- **实机5/5；导出独立22/23，整轮不计通过。** 真实下载868字节UTF-8 YAML，文档身份、中文与emoji、Start／End、端口／finish／payload及完整native／另一Run均匹配，同次只读导出Call与原生succeeded终态已核实。唯一失败为离线要求的导出点击事件缺席：嵌套 `Click.performAs` 确实执行，但绕过Actor公开的活动上报；原141个Interaction均成功，复合下载动作内包含原Call。不改原件或判据，仅改为 `actor.attemptsTo(Click...)` 保留正常独立点击上报，须第149轮新实机证明，不用重算洗绿。[首false业务](../.cache/e2e-workspace-tab-drag-20261124/business-team-graph-yaml-export-run148.json)／[归因](../.cache/e2e-workspace-tab-drag-20261124/run148-yaml-click-reporting-diagnosis.json)
- 18项执行、17项单Run删除、12项原三项、9项双runtime退出及7项资源释放均通过；完整app148／8,970源码／12,434输入／1,027工件及管理插件无漂移，192／135／64／17静态通过，119.40秒、无跳过／重试／worker错误，11报告SHA保全。用量29／3／29、17处投影一致，网关807ms、回复到页面95ms、独立读取晚334ms、无补读；历史首包少计／cacheStatus／raw count／耗尽仍开放。导出画布和删除后保留运行两图已查看；本次只修E2E动作报告，不改生产。[整轮false证据索引](../.cache/e2e-workspace-tab-drag-20261124/run148-verification-manifest.json)

## 2026-11-26：第147轮完整构建因磁盘保护中止，应用与YAML场景均未运行

- 原生编译时空闲磁盘跌破2 GiB，守卫 `disk-free-floor`／exit125，整树终止后Job0；不是8 GiB内存上限，none模式与保护门槛均未放宽。原构建日志与结果保留，未生成完整app147，不计静态或业务通过。[原构建结果](../.cache/e2e-workspace-tab-drag-20261124/build-run147/build-host-result.json)
- 只读证实Profile未锁、进程与构建均空后，仅清理三个旧完整应用中的重复Host、一个仍有同字节副本的旧Host输出、以及本次失败的两个不完整链接输出，实际释放约4.06 GiB；保留报告、原始失败、源码快照、app121与licensed Profile。第148轮重新完整编译，不覆盖147原件。[精确清理记录](../.cache/e2e-workspace-tab-drag-20261124/owned-linker-and-duplicate-cleanup-run148-after.json)

## 2026-11-26：运行图YAML真实下载场景就绪，待新完整应用实机

- 新增独立 `team-graph-yaml-export`，复用原Start→End建图、同次graphPatch与恢复路径，经运行图正常菜单只导出一次；保存真实UTF-8下载文件到新空目录，核原Run文件名、全部graph／workflow／run身份、中文标题、节点control／rework与连线端口／action／payload。独立Python读取下载原字节、解析文档后对完整原生定义，不以按钮点击或下载事件代替内容验收；导出期间完整design／native／原attempt、旁Run、会话与facts须保持，原graph导出Call必须succeeded／read并串原生日志终态。
- 前版静态192／135／64／17通过，6份历史边／审批／汇合／删除／Stop原件复算保持且未改历史文件；最后补充真实观察时间边界后须由launch重新静态验证。第148轮拟携原三项及单Run删除共享回归；运行前生产Rust插件已有新字节，app121不得沿用，须新完整构建与全量preflight。尚未实机，不计新导出通过，不外推导入、业务节点配置导出或全页覆盖。

## 2026-11-26：第146轮单运行删除隔离与原三项完整通过

- **实机5/5，18项执行、17项独立单Run删除、23项待审批停止、12项固定回归、9项原生退出全部通过。** 当前任务02仅一次正常确认，同次 `team.runDelete` purged；目标公开投影404及原生会话缺席，同Team任务01完整design／native／binding与原会话身份不变，正常重新打开。确认前零写入，确认后仅一个删除写Call；4个同已删目标的终态缺席读取单独完整留证，不放过其它错误或未知回执。最终自有Team／双Run与原草稿／Chat／侧栏／工作区恢复，确认框与保留运行两图已查看；145原失败与14报告未改。[删除业务](../.cache/e2e-workspace-tab-drag-20261124/business-team-run-delete-run146.json)／[保留运行](../.cache/e2e-workspace-tab-drag-20261124/run146/shared-electron-0/team-run-delete-survivor.png)
- 原三项及Stop同轮通过；默认Luna无fallback、111字节附件和原draft恢复，用量29／3／29、17处投影匹配，网关662ms、回复到页面40ms、独立读取晚442ms，无补读，历史首包少计／cacheStatus／raw count／耗尽仍开放。完整app121与当前8,967源码／12,433输入／1,027工件及管理插件无漂移，真实静态191／135／64／17通过；103.23秒、零跳过／重试／失败／worker错误、11报告SHA保全。原生退出按本轮实际UTC日志日期读取，双runtime graceful、独立Matcha身份消失、两Job0／无强停／Profile解锁通过。仅未启动Run删除隔离闭环，不外推最后一个Run、活动模型执行删除或全页完成。[整轮证据索引](../.cache/e2e-workspace-tab-drag-20261124/run146-verification-manifest.json)

## 2026-11-26：第145轮单运行删除被测试读取分类误判，原失败保留

- **2过／1失败／2未执行，整轮失败。** 删除确认前无写入；原 `team.runDelete` 已purged，目标公开投影404、原生会话缺席，同Team另一Run完整design／native／binding、原会话身份、Team与外部facts均保持，重新打开正常。唯一业务判据差异是测试把对已删目标的两次rejected designSnapshot和一次failed runSnapshot（loading_team／run_missing）算成了3个额外写入；现有原生日志按原Call串联，非另一Run被删除的产品证据。只在本删除观察边界单列同目标、同purge时间窗且已终态的缺席读取，不放过其它失败读取／未知回执／业务写入；生产未改。[归因与原始回执](../.cache/e2e-workspace-tab-drag-20261124/run145-delete-classification-diagnosis.json)／[原失败业务](../.cache/e2e-workspace-tab-drag-20261124/business-team-run-delete-run145.json)
- 模型菜单与待审批停止实机通过，Stop独立23项通过；附件与用量因首次失败未执行，不借144成绩。源码8,967／运行输入12,433／工件1,027及管理插件无漂移，14报告SHA保全，原生退出9项、资源释放7项通过，自有Team／双Run和原现场恢复核实；确认框与保留运行两图已查看。原145仍false，修正后静态191／135／64／17通过，7份历史原件回放结果与SHA保持，7个离线分类样本拒绝外来Run／未终态／提前读取／其它错误／写命令。下一新run146携原三项和Stop回归，不计新实机通过。[失败证据索引](../.cache/e2e-workspace-tab-drag-20261124/run145-verification-manifest.json)／[历史与分类回放](../.cache/e2e-workspace-tab-drag-20261124/before-run-delete-read-classification/historical-and-classification-replay.json)

## 2026-11-26：单个运行删除隔离场景就绪，待实机

- 新增独立 `team-run-delete`：在同Team两个真实Run中，只从当前运行图菜单删除当前Run；确认框展示原任务标签，确认前不得写入。一次确认后只核原 `team.runDelete` 的purged终态、原公开投影404与原生会话缺席，再重新打开同Team另一Run，完整design／native／binding与会话身份必须保持，最终独立删除剩余Team并恢复现场。不以整队删除覆盖单Run隔离语义。
- 复用原RunSearch同次Call与清理owner，不创建平行删除机制。首静态检出测试读取unknown session及确认框null类型错误，修正类型后191／135／64／17通过，原失败日志保留；生产未改。第145轮携原三项及待审批停止回归，实机与独立复算待执行，不计已通过，不外推最后一个Run／活动模型执行删除或全页覆盖。

## 2026-11-26：第144轮待审批停止运行与原三项完整通过

- **实机5/5，18项执行、23项独立停止业务、22项Human详情回归、12项固定回归、9项原生退出全部通过。** 正常停止一次，同次 `team.runCancel` 确认cancelled；Start保持completed、Human原attempt取消且无输出、End仍pending。原审批ID与正文保留，status=aborted／decision=abort／cause=run_cancelled／note=null；审核页显示“因运行取消而中止”和原创建／处理时间，无备注输入或决定按钮，关闭后原生事实保持。精确同Run26条原生记录只有Start与HumanWaiting两次control commit，无本Run Agent派发；原图、旁Run、bindings及facts保持，自有Team／双Run正常删除恢复，两图已查看。[停止业务](../.cache/e2e-workspace-tab-drag-20261124/business-team-human-stop-run144.json)／[取消画布](../.cache/e2e-workspace-tab-drag-20261124/run144/shared-electron-0/team-human-stop-cancelled.png)／[只读审批](../.cache/e2e-workspace-tab-drag-20261124/run144/shared-electron-0/team-human-stop-review.png)
- 同轮Human详情和原三项通过；默认Luna无fallback、111字节附件与原draft恢复，用量29／3／29、17处投影一致，网关780ms、回复到页面32ms、独立读取晚596ms，无补读。历史首包少计／cacheStatus／raw count／耗尽仍开放。完整app121与当前8,966源码、12,433运行输入、1,027工件及管理插件无漂移；真实静态190／135／64／17通过，113.63秒、零跳过／重试／失败／worker错误、11报告SHA保全。双runtime正常退出、独立Matcha身份消失、两Job0／无强停／Profile解锁均通过；5份历史原件复算相同且未改原件。未验执行中模型取消、重启恢复或全页覆盖。[整轮证据索引](../.cache/e2e-workspace-tab-drag-20261124/run144-verification-manifest.json)

## 2026-11-26：待审批时停止运行场景就绪，待实机

- 新增独立 `team-human-stop`，复用原Human建图到真实waiting的同一流程；正常点击停止一次，只核同次 `team.runCancel` 的cancelled终态，不提交人工决定。须证明Start仍completed、Human原attempt取消且无输出、End保持pending；原审批正文与ID保留，因 `run_cancelled` 中止，节点审核页只读、无备注输入或提交按钮，完整图／bindings／旁Run／facts保持并恢复现场。
- 真正静态190／135／64／17通过；第144轮携原三项及Human详情共享流程回归，完整当前字节应用、专用licensed Profile、none模式。实机及独立复算待执行，不能据按钮消失宣称取消成功，也不外推正在执行的模型取消、重启恢复或全页覆盖。

## 2026-11-26：第143轮汇合输入／审核隔离与原三项完整通过

- **实机5/5，18项执行、21项独立汇合业务、22项Human详情回归、12项固定回归、9项原生退出全部通过。** Join输入准确列出Start与同一Human两个来源；审核页显示空历史，公开review的Join身份及长度前缀SHA独立匹配，Human原审批仍完整保留在其节点，未串入Join。两页完整native／design／原审批／另一Run／bindings／facts及原Call集合保持；同轮Human产物／展开原执行／审核正文备注三页也真实复验通过。两个自有Team／各双Run正常删除并恢复现场，Join输入和审核两图已查看。[汇合业务](../.cache/e2e-workspace-tab-drag-20261124/business-team-join-input-review-run143.json)／[Human详情](../.cache/e2e-workspace-tab-drag-20261124/business-team-human-details-run143.json)／[输入](../.cache/e2e-workspace-tab-drag-20261124/run143/shared-electron-0/team-join-input-review-input.png)／[审核](../.cache/e2e-workspace-tab-drag-20261124/run143/shared-electron-0/team-join-input-review-approval.png)
- 默认Luna无fallback、111字节附件与原draft恢复；用量29／3／29、17处投影一致，网关898ms、回复到页面53ms、独立读取晚213ms，无补读，历史首包少计／cacheStatus／raw count／耗尽仍开放。完整app121与当前8,965源码、12,433运行输入、1,027工件及管理插件无漂移，真实静态189／135／64／17通过；132.98秒、零跳过／重试／失败／worker错误、11报告SHA保全。双runtime正常退出、独立Matcha身份消失、两Job0／无强停／Profile解锁均通过。139／141／142旧原件只读回放相同且未改旧文件；仅无文件产物的输入与空审核隔离闭环，不外推文件预览／分页／停止运行或全页覆盖。[整轮证据索引](../.cache/e2e-workspace-tab-drag-20261124/run143-verification-manifest.json)

## 2026-11-26：汇合输入来源与审核隔离场景就绪，待实机

- 新增独立 `team-join-input-review`，复用原两路gate真实完成链；输入页须准确显示Start与Human两个来源，无伪造文件产物；审核页须为Join自身complete空历史，长度前缀SHA按Join身份独立复算，不串入仍完整保留的Human审批。两页读取须保持完整native／design／原审批／另一Run／bindings／facts及原Call集合，关闭核集合0并独立删除恢复。
- 沿同一已完成节点详情读取窄扩input与空审核语义，不新建资源或审批owner。第143轮携原三项及Human详情回归，完整当前字节应用、专用licensed Profile、none模式；静态与实机待执行，不计已通过，不外推文件预览／审核分页或全页覆盖。

## 2026-11-26：第142轮汇合产物／执行详情与原三项完整通过

- **实机4/4，18项执行、20项独立业务、12项固定回归、9项原生退出全部通过。** 两路gate真实等待并批准后，正常打开Join产物，显示“输出分支：汇合完成”；执行记录展开原attempt1完整JSON，runId／nodeId／nodeExecutionId／状态／reason=edge／createdAt／updatedAt及joined输出逐字段一致。两次详情读取的完整native／design、原审批正文／备注、另一Run／bindings／facts与原Call集合均保持；自有Team与双Run会话正常删除，原草稿／聊天／侧栏／工作区恢复核实。产物和执行两张真实截图已查看。[独立业务](../.cache/e2e-workspace-tab-drag-20261124/business-team-join-details-run142.json)／[产物](../.cache/e2e-workspace-tab-drag-20261124/run142/shared-electron-0/team-join-details-output.png)／[原始执行](../.cache/e2e-workspace-tab-drag-20261124/run142/shared-electron-0/team-join-details-activity.png)
- 默认Luna无fallback、111字节附件与原draft恢复；用量29／3／29、17处投影一致，网关637ms、回复到页面35ms、独立读取晚439ms，无补读，历史首包少计／cacheStatus／raw count／耗尽仍开放。完整app121与当前8,964源码、12,433运行输入、1,027工件及管理插件前后无漂移，真实静态188／135／64／17通过；97.14秒、零跳过／重试／失败／worker错误、10报告SHA归档。双runtime正常退出、独立Matcha PID与原身份消失、两Job0／无强停／Profile解锁通过。139／140／141旧原件只读回放checks／phases／raw SHA／native结果一致、旧文件未改；本轮不外推Input／审核／文件产物或全页完成。[整轮证据索引](../.cache/e2e-workspace-tab-drag-20261124/run142-verification-manifest.json)

## 2026-11-26：汇合产物与原始执行详情场景就绪，待实机

- 新增独立 `team-join-details`，复用双输入Join真实等待／批准／完成链，再经正常节点入口查看产物及展开执行记录；核joined本地化分支、原attempt1完整JSON、reason与创建／更新时间，完整native／design、原审批、另一Run／bindings／facts及原Call集合均不得变化。复用Human详情的同一DOM读取和完整事实判据，不复制资源或审批owner；原Human三页语义保持。
- 第142轮携原三项，使用与当前生产字节匹配的完整应用和专用licensed Profile、none模式；真正静态和实机仍待执行，不计已通过，不外推Input／审核／文件产物或全页覆盖。

## 2026-11-26：第141轮双输入汇合与原三项完整通过，首离线误判保留

- **实机4/4，18项执行、17项独立汇合业务、12项固定回归、9项原生退出全部通过。** Start完成而Human待审批时，只有Start的gate满足，Join与End仍pending；正常批准原审批一次后，同attempt1的Human输出approved、Join输出joined、End完成。七次graphPatch含两条自动保存gate、一Start、一审批及完整图／事件／审批正文与备注均核实；同Run原生四次control.commit按0／1／0／1提交，批准前不推进Join。等待与完成配置两张图已查看，自有Team／双Run会话删除、原facts／draft／chat／侧栏／工作区恢复通过。[业务修正版](../.cache/e2e-workspace-tab-drag-20261124/business-team-join-run-run141-corrected.json)／[等待配置](../.cache/e2e-workspace-tab-drag-20261124/run141/shared-electron-0/team-join-run-waiting-config.png)／[完成配置](../.cache/e2e-workspace-tab-drag-20261124/run141/shared-electron-0/team-join-run-completed-config.png)
- 首离线派生只有UI动作计数false：Python顶层Join建图循环把Serenity动作列表覆盖为端口action字典。原件实际为Start1／Save5／Approve1／Join输入2／配置2，全部Interaction成功；只改局部变量名，不改计数、不重跑应用、不改生产，另存corrected并绑定首false SHA，其余16项结果及全部原证据相同。原件接受，重复批准／提前汇合／错误输出／丢正文／外来attempt五个内存反例均拒绝；外来attempt按缺原身份抛错拒绝，非新实机成绩。[首false](../.cache/e2e-workspace-tab-drag-20261124/business-team-join-run-run141.json)／[归因](../.cache/e2e-workspace-tab-drag-20261124/run141-ui-count-diagnosis.json)／[反例](../.cache/e2e-workspace-tab-drag-20261124/before-join-run/oracle-counterexamples.json)
- 默认Luna无fallback、111字节附件与原draft恢复；用量29／3／29、17处投影一致，网关628ms、回复到页面33ms、独立读取晚477ms，无补读，历史首包少计／cacheStatus／raw count／耗尽仍开放。完整app121与当前8,963源码、12,433运行输入、1,027工件及管理插件无漂移，真实静态187／135／64／17通过，97.87秒、零跳过／重试／失败／worker错误，10报告SHA保全。Electron／Host／双runtime正常退出、独立Matcha原身份消失、两Job0／无强停／Profile解锁均通过；仅一个Start与一个Human两输入汇合，不外推多审批、详情、产物文件、重启或全页覆盖。[整轮证据索引](../.cache/e2e-workspace-tab-drag-20261124/run141-verification-manifest.json)

## 2026-11-26：双输入汇合等待与批准后推进场景就绪，待实机

- 新增独立 `team-join-run`：Start→activate→Human，Start.completed与Human.approved两路gate→Join，Join.joined→finish→End。两条gate经正常连接动作自动保存，只确认各自原Call、不再点击Save；缺少批准时核Start完成、Human等待、Join／End仍pending及单路满足，查看Join配置的真实来源与后续流向。最后只批准原审批一次，核同attempt1全部完成、Join输出joined、原记录／另一Run／bindings／facts保持并独立恢复。
- 复用原Human输入／End建图、graphPatch／Start／审批同次确认与清理，不另建运行owner、不用模型。第141轮携原三项，完整当前字节应用与专用licensed Profile、none模式；静态与实机均未执行前不计通过，历史用量缺口和全页覆盖仍开放。

## 2026-11-26：第140轮节点审核页直接批准与原三项完整通过

- **实机4/4，18项执行、19项独立审批业务、12项固定回归、9项原生退出全部通过。** 真实waiting后仅点Human节点→审核记录，未点顶部待审批；活动面板内单审批从pending→输入备注→approved，输入不改native、不提交Call，最终只有一次审批写入。原approvalId／attempt1／完整图与事件保留，正文／备注正确且决定按钮消失；同Run41条原生日志核实等待→ApprovalResolved→End完成，自有Team／双Run会话删除与原现场恢复通过。待审批与批准后两图已查看，均为节点审核页，不借用顶部Dialog。[业务复算](../.cache/e2e-workspace-tab-drag-20261124/business-team-human-node-approval-run140.json)／[节点待审批](../.cache/e2e-workspace-tab-drag-20261124/run140/shared-electron-0/team-human-node-approval-approval-open.png)／[节点批准后](../.cache/e2e-workspace-tab-drag-20261124/run140/shared-electron-0/team-human-node-approval-approved-open.png)
- 同轮默认Luna无fallback、111字节附件与原draft恢复；用量29／3／29、17处投影一致，网关644ms、回复到页面36ms、独立读取晚458ms，无补读，历史首包少计／cacheStatus／raw count／耗尽仍开放。完整app121与当前8,961源码、12,433运行输入、1,027工件及管理插件无漂移，真实静态186／135／64／17通过，92.30秒、零跳过／重试／失败／worker错误，10报告SHA保全；Electron／Host／双runtime正常退出、独立Matcha原身份消失、两Job0／无强停／Profile解锁通过。139详情22项与137关闭重开19项按原件只读回放通过，未改旧成绩；节点仅验批准，不外推拒绝／中止或完整页覆盖。[整轮证据索引](../.cache/e2e-workspace-tab-drag-20261124/run140-verification-manifest.json)

## 2026-11-26：从节点审核页处理原待审批场景就绪，待实机

- 新增独立 `team-human-node-approval`，沿同一最小Human链在真实waiting后打开节点审核页，不点顶部待审批入口；在当前可见审核面板填写备注、只批准一次，核原approval／attempt完成、正文／备注和已批准记录留存。观察按真实入口定位当前活动面板，避免把隐藏配置textarea当备注；同一原生事实与同次Call判据不变，仅入口的标题／tabs／单记录／ready／footer按实际控件区分。
- 第140轮携原三项，仍专用licensed Profile、完整当前字节应用、none模式；未实机前不计通过，不改生产、不复制审批owner、不借历史成绩。

## 2026-11-26：第139轮人工节点详情与原三项完整通过

- **实机4/4，18项执行、22项独立Human业务、12项固定回归、9项原生退出全部通过。** 一次批准后正常打开同一Human节点，产物显示approved分支；展开原始执行记录，attempt1／run／节点／身份／完整JSON与原生记录一致；审核页保留人工审批标识、正文、备注、approved状态及创建／处理时间。Agent审核历史为同Run／节点的complete空列表，长度前缀SHA独立复算一致，不误报“暂无审核”。查看三页完整native／design／旁Run／bindings／facts／原Call集合保持；自有Team与双Run会话删除、原现场恢复核实。同Run41条原生记录证明等待→审批wake→End完成，无本Run Agent派发；执行与审核两张真实截图已查看。[业务复算](../.cache/e2e-workspace-tab-drag-20261124/business-team-human-details-run139.json)／[执行记录](../.cache/e2e-workspace-tab-drag-20261124/run139/shared-electron-0/team-human-details-activity.png)／[审核记录](../.cache/e2e-workspace-tab-drag-20261124/run139/shared-electron-0/team-human-details-approval.png)
- 默认Luna无fallback、111字节附件及原draft恢复；用量29／3／29、17处投影一致，网关630ms、回复到页面33ms、独立读取晚500ms，无补读，历史首包少计／cacheStatus／raw count／耗尽仍开放。完整app121与当前8,960源码、12,433运行输入、1,027工件及管理插件无漂移，真实静态185／135／64／17通过，94.40秒、零跳过／重试／失败／worker错误、10报告SHA归档。Electron／Host／双runtimegraceful、独立Matcha PID与原身份消失、两Job0／无强停／Profile解锁通过。只覆盖无产物文件、无Agent审核的Human详情，不外推文件预览／分页／模型审核或全页完成。[完整证据索引](../.cache/e2e-workspace-tab-drag-20261124/run139-verification-manifest.json)

## 2026-11-26：第138轮被E2E重复场景门禁阻断，尚未执行详情

- **1过／1失败／2未执行，整轮失败。** Human创建与首条激活边正确，测试 `observeTeamEndNode` 的重复场景白名单遗漏新详情场景，未创建End、未启动／审批；同类 `prepareTeamControlRun` 门禁也存在遗漏。两处改为复用已有 `isTeamHumanExecution`，不改生产、不删断言。原五阶段graph／native／UI均匹配，原失败、修改前Ability、归因与正式false业务派生保留。[归因](../.cache/e2e-workspace-tab-drag-20261124/run138-gate-diagnosis.json)
- 同完整app121／8,960源码／12,433输入／1,027工件与管理插件无漂移；真实静态185／135／64／17通过，55.61秒，13报告SHA归档。自有Team与双Run会话删除、原facts／draft／chat／侧栏恢复核实，原生退出9项、资源释放7项通过；仅模型菜单通过，附件与用量未执行，不借前轮成绩。下一新run139携原三项复验。[失败证据索引](../.cache/e2e-workspace-tab-drag-20261124/run138-verification-manifest.json)

## 2026-11-26：已完成人工节点的产物／执行／审核详情场景就绪，待实机

- 新增独立 `team-human-details`，复用真实批准与原attempt完成链；正常打开Human节点，逐项查看产物、展开原始执行记录、审核记录，核精确输出分支、完整原始attempt、审批正文／备注／状态／双时间与空Agent审核历史的身份摘要。不发模型、不再审批、不改生产；完整native／design／旁Run、原Call集合及双端facts在查看中保持，关闭与独立删除恢复仍保留主失败和各项cleanup错误。
- 第138轮携原三项；静态、完整应用字节匹配和实机均由原launch入口重新核验，准备不计通过。用量历史首包少计／cacheStatus／raw count／补读耗尽与全页覆盖仍开放。

## 2026-11-26：第 137 轮待审批关闭／Esc重开与原三项完整通过

- **实机4/4，18项执行、19项独立审批业务、12项固定回归、9项原生退出全部通过。** 输入备注后关闭与Esc各一次、重开各一次，两个关闭阶段dialog集合均0、重开均1，原备注逐字保留；四阶段完整native与最初waiting相同，审批仍pending／native note=null、无审批写Call。最后只批准一次，原approvalId与attempt1完成、正文／备注及已批准记录保留；完整图、旁Run／bindings／facts、独立删除与原现场恢复核实，同Run45条原生日志证明等待→批准wake→End完成。两张重开截图已查看，按evidence独立命名不覆盖。[业务复算](../.cache/e2e-workspace-tab-drag-20261124/business-team-human-dismiss-run137.json)／[关闭后重开](../.cache/e2e-workspace-tab-drag-20261124/run137/shared-electron-0/team-human-dismiss-close-reopened.png)／[Esc后重开](../.cache/e2e-workspace-tab-drag-20261124/run137/shared-electron-0/team-human-dismiss-escape-reopened.png)
- 默认Luna无fallback、111字节附件及原draft恢复；用量29／3／29、17处投影一致，网关629ms、回复到页面35ms、独立读取晚469ms，无补读，历史首包少计／cacheStatus／raw count／耗尽仍开放。完整app121与当前8,959源码、12,433运行输入、1,027工件及管理插件前后无漂移；真实静态184／135／64／17通过，95.25秒、无跳过／重试／失败／worker错误、10报告SHA归档。Electron／Host／双runtimegraceful、独立Matcha PID与原身份消失、两Job0／无强停／Profile解锁通过；只验同一面板生命周期内备注，不外推重启恢复或全页完成。[完整证据索引](../.cache/e2e-workspace-tab-drag-20261124/run137-verification-manifest.json)

## 2026-11-26：待审批关闭／Esc与备注重开场景就绪，待实机

- 新增独立 `team-human-dismiss`，复用已验批准链；真实输入备注后先正常关闭、重开，再Esc、重开，四个新增阶段均核同一pending审批／attempt／事件／完整图与原waiting快照相同、无审批写Call，重开备注逐字保留。最后才一次正常批准并核原attempt完成，独立删除与现场恢复仍保留主失败和各项cleanup错误。
- 不改生产、不reload或切runtime；备注保持只在同一Run面板生命周期，不外推跨应用重启。Human截图按evidence＋phase命名，消除同轮各分支图片覆盖；下一新run137带原三项，启动前静态及完整app／输入匹配由launch重验，准备不计通过。

## 2026-11-26：第 136 轮人工批准／拒绝／中止及原三项完整通过

- **实机6/6，18项执行、三分支各17项独立业务、12项固定回归、9项原生退出全部通过。** 三个独立自有Team各正常待审批并提交一次决定，原attempt1分别输出approved／rejected／aborted，仅走配置的finish边完成End；审批状态approved／denied／aborted与决定、正文、备注完整保留。拒绝／中止不是取消Run，真实Run均completed。每块四patch／一Start／一审批及原anchor、完整图／事件／attempt、另一Run／bindings／facts和独立现场恢复均核实，同Run原生日志分别41／41／42条、commits索引0／1／0，无Agent activity。[批准](../.cache/e2e-workspace-tab-drag-20261124/business-team-human-approve-run136.json)／[拒绝](../.cache/e2e-workspace-tab-drag-20261124/business-team-human-deny-run136.json)／[中止](../.cache/e2e-workspace-tab-drag-20261124/business-team-human-abort-run136.json)
- 共用判据对135真实原件接受，错误输出／丢正文／错决定／换attempt／外来事件／重复决定点击／busy弹窗／丢备注八个离线反例均拒绝；79个旧顶层块保持，历史成绩未重写。各分支独立JSON和Serenity原件保全，但本轮共享同名phase截图会被后一个场景覆盖，不能把留存图片当三份独立视觉证据；现存拒绝／完成两图已查看，后续按evidence区分文件名。[判据反例](../.cache/e2e-workspace-tab-drag-20261124/before-human-decisions/oracle-branch-verification.json)
- 原三项同轮通过，默认Luna无fallback、111字节附件及原draft恢复；用量29／3／29、17处投影一致，网关628ms、回复到页面33ms、独立读取晚466ms，无补读，历史首包少计／cacheStatus／raw count／耗尽仍开放。完整app121与当前8,958源码、12,433运行输入、1,027工件和管理插件前后无漂移，静态183／135／64／17通过；135.05秒、零跳过／重试／失败／worker错误、12报告SHA归档。Electron／Host／双runtime正常退出、独立Matcha PID与原身份消失、两Job0／无强停及Profile解锁均通过；逐页全量未完成。[整轮独立证据索引](../.cache/e2e-workspace-tab-drag-20261124/run136-verification-manifest.json)

## 2026-11-26：人工决策拒绝／中止分支场景就绪，待实机

- 沿已验HumanDecision链参数化真实决定，新增独立 `team-human-deny` 与 `team-human-abort`；分别只连rejected／aborted→finish→End，正常待审批、填写备注、点击对应决定，核同一审批denied／aborted、原attempt完成且输出精确分支、End完成。中止人工决定不冒称取消整个Run；没有重复审批、API写入或模型派发，复用原同次Call确认与独立恢复链。
- 批准分支原标题／正文／输出保持；三种决定共用UI流程和完整native判据，新增场景各自独立建队／双Run并恢复现场。下一轮run136携批准、拒绝、中止与原三项，真正静态和全量preflight由launch执行，尚不计新分支通过；独立业务仍须按各自原件复算。

## 2026-11-26：第 135 轮人工批准与原三项完整通过

- **实机4/4，18项执行、17项人工审批复算、12项固定回归、9项原生退出通过。** 正常保存Start→HumanDecision→End，四次graphPatch、一次Start、一次批准；真实停在待审批，输入备注前后完整native不变，批准后同一approvalId及原attempt1输出approved、End完成。审批正文／备注与已批准记录保留，12个阶段的完整design／native、安全prompt省略、精确Call／事件身份、旁Run／bindings／facts与原现场恢复逐项核实；41条同Run原生记录证明先两步control等待，再ApprovalResolved唤醒End，无本Run模型activity。[独立业务修正版](../.cache/e2e-workspace-tab-drag-20261124/business-team-human-approve-run135-corrected.json)／[待审批](../.cache/e2e-workspace-tab-drag-20261124/run135/shared-electron-0/team-human-waiting.png)／[批准后](../.cache/e2e-workspace-tab-drag-20261124/run135/shared-electron-0/team-human-approved-open.png)
- 离线首派生仅UI动作计数false：过宽子串把画布“批准/Approved”输出端口也算作批准按钮；实际完整Serenity动作与原生Call均只有一次审批提交。改为精确dialog决定按钮匹配，另存corrected并绑定首派生SHA，首false／原UI和native原件不覆盖，不改生产。两张真实截图已查看。[首派生](../.cache/e2e-workspace-tab-drag-20261124/business-team-human-approve-run135.json)／[计数归因](../.cache/e2e-workspace-tab-drag-20261124/run135-ui-count-diagnosis.json)
- 默认personal/gpt-6-luna无fallback、111字节混合附件与原draft恢复；用量29／3／29、17处原生算术投影匹配，网关740ms、回复到页面34ms、独立读取晚362ms，无补读，历史首包少计／cacheStatus／raw count／耗尽仍开放。完整app121与当前8,956源码、12,433运行输入、1,027工件及管理插件前后无漂移；真实静态181／135／64／17通过，94.12秒、无跳过／重试／失败／worker错误、10报告SHA保全。Electron／Host／双运行时graceful、独立Matcha PID与原身份消失、两Job0／无强停／Profile解锁通过。仅批准分支闭环，拒绝／中止及逐页全量仍未完成。[固定回归](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run135.json)／[证据索引](../.cache/e2e-workspace-tab-drag-20261124/run135-verification-manifest.json)

## 2026-11-26：第 134 轮连线草稿被测试控件混淆阻断，未启动或批准

- **实机1过／1失败／2未执行，整轮失败。** Human节点正常保存，design／公开native及正文安全投影均匹配；Start→Human连线草稿的标题、唯一推进方式、原edgeId、焦点与完整原图正确。测试把节点Dialog的 `aria-busy="false"` 套到正常Sheet，后者本来无该属性、使用disabled fieldset／按钮表示pending；只修E2E按控件精确核验，不改生产、不跳过状态检查。未保存第一边、未启动Run，不能计审批通过。[原执行失败](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run134.json)／[控件归因](../.cache/e2e-workspace-tab-drag-20261124/run134-editor-diagnosis.json)
- 同源码8,956项、12,433运行输入、1,027工件与管理插件前后无漂移，四实际加载SHA核实；真实静态181／135／64／17通过，51.27秒、13报告SHA归档。独立业务仍false，自有Team／双Run会话及原facts／草稿／聊天／侧栏／工作区恢复核实；原生退出9项、资源释放7项通过，Job0／无强停／Profile解锁。模型菜单过，混合粘贴与用量未执行，不借其他轮补成绩；下一新run135携原三项复验。[业务失败](../.cache/e2e-workspace-tab-drag-20261124/business-team-human-approve-run134.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run134-native-exit.json)

## 2026-11-26：第 133 轮人工决策创建被测试投影误判阻断，未进入审批

- **实机1过／1失败／2未执行，整轮失败。** 模型菜单通过；HumanDecision正文已由一次成功graphPatch保存，designSnapshot完整保留prompt，公开runSnapshot按安全合同只投影trigger／rule、不公开节点prompt；测试错误要求两图config完全相同。原件逐字段差异仅 `/nodes/1/config/prompt`，不是丢失正文的产品证据。只修E2E两投影映射，design正文不放宽，后续durable approval.content.body仍须精确匹配；未启动Run、未批准，不能计审批通过。[原失败](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run133.json)／[精确归因](../.cache/e2e-workspace-tab-drag-20261124/run133-projection-diagnosis.json)
- 同源码8,956项、12,433运行输入、1,027工件与管理插件均无漂移，四实际加载SHA核实；真实静态181／135／64／17通过，运行50.48秒、13报告SHA保留。独立业务仍false，原生删除与原facts／draft／chat／侧栏／工作区恢复核实；9项原生退出与7项资源释放通过，Job0／无强停、Profile解锁。混合粘贴和用量未执行，不借132补成绩。下一轮新run134复验。[业务失败](../.cache/e2e-workspace-tab-drag-20261124/business-team-human-approve-run133.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run133-native-exit.json)

## 2026-11-26：人工决策批准场景准备，尚未实机

- 新增独立 `team-human-approve`：正常创建带明确正文的HumanDecision，保存Start.completed→activate→Human.input与Human.approved→finish→End完整链，只启动一次；真实等待审批时核原attempt Waiting、End Pending、审批精确Run／节点／leader／fence派生身份与正文。通过待审批入口填写备注、正常点击批准，核同一审批变approved、原attempt输出approved且End完成；审批保留，不用旧的approvals为空断言，不调用模型。
- 沿既有建队／双Run、graphPatch与Start回执、End创建及正常删除恢复链窄扩；审批Call按精确runId与原anchor核验，不因它缺teamId而漏计。原失败与独立清理错误同时保留，未确认的写入不重发、不盲删。第一个shell驱动只打开cmd提示符，exit0不是检查通过；真正静态首次因editor nullable类型错误失败，仅修类型收窄，原日志保留。下一轮run133带原三项，最终静态和全量preflight均由launch重跑，未运行前不计覆盖。[空执行记录](../.cache/e2e-workspace-tab-drag-20261124/before-next-team-block/static-driver-noop.json)／[真实静态首败](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-human-approve-actual.log)

## 2026-11-26：第 132 轮真实分钟触发与原三项完整通过

- **实机4/4，18项执行、19项独立业务、12项固定回归、9项原生退出全通过。** 正常UI建开始→结束完整图，三次graphPatch分别创建End、保存finish边、保存 `*/1 * * * *`，只启动一次；armed时原initial尝试均pending且只有该Run的Cron，下一整分钟 `20:27:00.004Z` 真实产生batch2／attempt2，Start为trigger、End为edge，均completed，旧attempt完整保留。未手工trigger、改时钟或调用模型；同Run原生日志独立核TriggerFired、双节点control plan和两次committed、无activity.register。[业务及原生行SHA](../.cache/e2e-workspace-tab-drag-20261124/business-team-start-cron-run-run132-native-evidence.json)／[待触发](../.cache/e2e-workspace-tab-drag-20261124/run132/shared-electron-0/team-cron-run-armed.png)／[完成](../.cache/e2e-workspace-tab-drag-20261124/run132/shared-electron-0/team-cron-run-completed.png)
- 完整graphVersion／layout、同次Call与commandId事件、四阶段公开native完整快照、另一Run／bindings／双端facts／chat逐项核实；删除自有Team后triggerList空，双Run会话与原草稿／侧栏／工作区正常恢复。独立核验器首跑因括号未闭合在解析阶段失败，无业务派生；修正语法后19项通过，首份通过派生仍保留，新增原生日志归档与更严格分钟窗口／历史attempt检查另存native-evidence，不覆盖原件。真实原件只读再验通过，错误输出、提前分钟、旧尝试仍current、外来事件、重复Start、布局丢失、删除后仍armed七个离线反例均被拒绝，不将反例当新实机成绩。[判据分支验证](../.cache/e2e-workspace-tab-drag-20261124/before-start-cron-run/oracle-branch-verification.json)
- 原三项同轮通过：默认Luna无fallback、111字节混合附件与原draft恢复；用量29／3／29、17处原生投影一致，网关638ms、回复到页面34ms、独立读取晚429ms，无补读。历史首包少计、cacheStatus／raw count与补读耗尽仍开放。[固定回归](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run132.json)／[时序](../.cache/e2e-workspace-tab-drag-20261124/run132-usage-first-independent-read.json)
- app121经全量preflight与当前8,954源码、12,433运行输入、1,027工件及管理插件前后匹配，四实际加载SHA核实；180场景静态及135／64／17门禁通过，98.13秒、无跳过／重试／失败／worker错误，10报告SHA保全。Electron／Host／双运行时正常退出、独立Matcha PID／父子链与全部原身份消失、两个Job0／无强停及Profile解锁通过。全页覆盖仍未完成，本轮不关闭其他既有缺陷。[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run132.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run132-native-exit.json)／[释放](../.cache/e2e-workspace-tab-drag-20261124/run132-resource-release.json)

## 2026-11-26：真实分钟定时触发的开始→结束场景就绪，尚未实机

- 新增独立 `team-start-cron-run`，复用正常 End／连线创建，保存每分钟Cron，完整图保存后只正常启动一次；先核started、唯一精确armed trigger与原pending尝试，再等真实时钟到点，核新attempt／新batch的trigger来源、开始→结束真实完成与原尝试保留。无模型节点，不手工调用trigger、不改系统时钟、不reload救绿；删除整个自有Team／双Run会话后核triggerList清空及原现场恢复。
- 真实 `check:e2e` 180场景、135／64／17门禁通过，none／Job0／无强停；分钟末启动前短等避开首次只读armed快照与整分钟的竞争，不改变应用定时器或结果。原生coordinator的TriggerFired、control plan与双节点commit须独立核实；静态就绪不算定时执行通过。计划以独立run132携原三项同轮实机，完整preflight匹配才使用app121。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-start-cron-run.log)

## 2026-11-26：第 131 轮 Cron 保存／重开／恢复与原三项完整通过

- **实机4/4，18项执行、16项独立业务、12项固定回归、9项原生退出全通过。** `*/17 * * * *` 正常保存后重开保留，再保存manual、重开恢复原值；同一initial attempt ready→pending→ready，身份／createdAt不变，两个精确graphPatch与commandId对应的原生eventId／sequence／cursor／时间全部核实。完整原图、graphVersion与layout恢复，旁Run／bindings／facts／chat保持；intake与triggerList空证明本块没有注册或执行定时任务。[业务复算](../.cache/e2e-workspace-tab-drag-20261124/business-team-start-cron-save-run131.json)
- 默认Luna无fallback，111字节混合附件及原draft恢复；用量29／3／29、17处投影一致，网关672ms、回复到页面45ms、独立读取晚432ms，无补读，历史首包少计与cacheStatus／raw count／耗尽仍开放。自有Team／双Run会话正常删除，完整原草稿／聊天／侧栏／工作区恢复，Cron和manual两张截图已查看。[固定回归](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run131.json)／[时序](../.cache/e2e-workspace-tab-drag-20261124/run131-usage-first-independent-read.json)
- 完整app121与当前8,952源码、12,433运行输入、1,027工件及管理插件前后无漂移；179场景静态及135／64／17门禁通过，84.89秒、无跳过／重试／失败／worker错误，10报告SHA保全。Electron／Host／双运行时正常退出、独立Matcha PID／父子链、全部原身份消失、两Job0／无强停与Profile解锁通过。129原失败经独立复算仍false，但其完整外部恢复通过；130只停在启动前，两者都不改写。[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run131.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run131-native-exit.json)
- 新旧verifier对16组相同旧原件的checks／raw／结果等价，未改历史文件。既存business110／113／123与当前两版本复算有已记录差异，保留原false；128合成日志的归档字节摘要差异不作新原生事实。本次回放只证明窄扩兼容，不将它冒作重新实机通过。[回放与限制](../.cache/e2e-workspace-tab-drag-20261124/before-start-cron-save/historical-replay.json)

## 2026-11-26：第 130 轮在启动前因独立构建被资源门禁误拦，未执行应用

- 全机Cargo筛选命中另会话 `.claude/worktrees/claude-code-2.1.309/matcha-agent/app-server/Cargo.toml`、独立 `F:/c404-app-server-pfnr_jus/t`，本方完整应用、Profile与报告无占用，当前生产字节也未漂移。第130轮停在static前，没有preflight、应用或业务成绩；不存在可采的execution后件，不算实机失败或通过，启动原件保留。
- 仅收窄本方ignored只读resource fence：必须同时有明确worktree manifest和仓库外非父目录的独立target，且没有licensed或runner占用，才作为独立构建列出；其他Cargo／rustc、同Profile／报告／构建占用仍阻断，完整输入／工件SHA核验不变，不停peer、不改权限。下一轮使用新run131，130原目录和失败不复用。[启动阻断原件](../.cache/e2e-workspace-tab-drag-20261124/run130-launch-driver.log)

## 2026-11-26：第 129 轮 Cron 首次保存被测试游标断言阻断，现场与原生退出已恢复

- **实机1过／1失败／2未执行，整轮失败。** 模型菜单过；Cron实际已以一次 `a6001d30f08746716b5a3ff1f21f59d6` graphPatch成功保存，完整原生快照只有测试预期的 `nextEventCursor` 不同：空事件基线cursor=0，首事件序号1，下一读取cursor=2。测试误按cursor从0累加，另错期待首revision0；真实公开projection与非零event序号合同支持产品当前值，不归咎产品。修正使用首序号max(1,baseline cursor)，核精确commandId对应eventId与时间范围；不删断言、不改生产。[原执行失败](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run129.json)／[快照归因](../.cache/e2e-workspace-tab-drag-20261124/run129-cursor-diagnosis.json)
- 本轮停在saved，重开／恢复manual未执行，混合粘贴和用量也未执行，不能借128成绩补齐。finally正常删除自有Team／两个Run会话，原聊天恢复；独立完整恢复判据待复算。完整app121与8,952源码、12,433运行输入、1,027工件和管理插件前后无漂移；50.76秒、13报告SHA保全。Electron／Host／双运行时正常退出、独立Matcha PID、全部原身份消失、Job0／无强停、Profile解锁均通过。[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run129-native-exit.json)

## 2026-11-26：Cron 自定义配置真实保存／重开／恢复场景就绪，尚未实机

- 新增独立 `team-start-cron-save`，沿正常起始节点编辑器保存 `*/17 * * * *`，重开核定时方式、周期和数字；再正常保存为 manual、重开核原值。公开 design／runSnapshot 核完整图／版本／布局、同一 initial attempt 的 ready→pending→ready、身份与 createdAt 不变、两个同次 graphPatch 及各自原生事件；旁Run、bindings、双端facts和原聊天逐阶段保留。复用原确认与清理链，未知Call不重发、不盲恢复，不通过API写配置。
- 本块Run不启动，原生 startGate 必须始终 intake，triggerList 必须为空；保存定时配置不等于注册或真实定时触发，本块不冒称这两项通过。真实 `check:e2e` 179场景及135／64／17门禁通过，none／Job0／无强停；独立判据历史回放与最新完整应用run129仍待执行。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-start-cron-save.log)

## 2026-11-26：第 128 轮缺产物规则未通过分支与原三项完整通过

- **实机4/4，18项执行、36项独立业务、12项固定回归、9项原生退出全部通过。** 正常保存完整 Start→Rule→End，规则明确为 `assert_artifact_exists`；上游无产物引用，规则真实输出 `failed`，同一 attempt 仍为 `completed`，失败分支的 finish 边满足且 End 完成。同次 Start 成功、四次 graphPatch 和三条原生 control.commit 逐项核实，无本Run Agent activity.register；产物和展开执行记录的两张截图已查看，与原生字段一致。[业务复算](../.cache/e2e-workspace-tab-drag-20261124/business-team-rule-no-artifact-run128.json)
- 默认personal/gpt-6-luna／无fallback，111字节附件与原SHA一致，混合粘贴及原现场恢复通过；用量29／3／29、17处投影一致，首网关662ms、回复到页面34ms、独立读取再晚413ms，无补读。历史首包少计、原生cacheStatus／raw count和补读耗尽仍开放。自有Team／两Run会话正常删除，原facts／草稿／聊天／侧栏／工作区恢复。[固定回归](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run128.json)／[时序](../.cache/e2e-workspace-tab-drag-20261124/run128-usage-first-independent-read.json)
- 当前完整app121与8,950源码、12,433运行输入、1,027工件及管理插件前后无漂移，四加载hash和专用licensed Profile核实；178场景静态及135／64／17门禁通过。91.26秒、无跳过／重试／失败／worker错误，10报告SHA归档；Electron／Host／双运行时正常退出、独立Matcha PID与父子链、全部已知原进程消失、两Job0／无强停、Profile解锁均通过。只收口本规则分支，不等于全页面完成，不覆盖其他规则、真实定时触发或多成员执行。[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run128.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run128-native-exit.json)

## 2026-11-26：无上游产物规则的真实未通过分支就绪，尚未实机

- 新增独立 `team-rule-no-artifact`，复用同一完整三节点执行路径，显式 `assert_artifact_exists`、Start.completed→Rule.input（activate）、Rule.failed→End.input（finish）；核原生无产物引用、规则输出failed但attempt为completed、End真实完成，产物／执行记录显示“检查未通过”并逐字段对照原尝试。只复用已验机制，不用mock、不发模型、不增加权限或改生产；创建、同次Call、恢复与原生退出仍单独核验。
- 静态178／135／64／17通过，十二轮只读回放新旧checks、原SHA与原生执行证据完全一致，保留113／117／124／126失败。准备由run128携原三项实机，静态与已通过规则不代替本未通过分支的真实验收。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-rule-no-artifact.log)／[历史回放](../.cache/e2e-workspace-tab-drag-20261124/before-rule-no-artifact/historical-replay.json)

## 2026-11-26：第 127 轮规则完整执行、产物／执行记录与原三项通过

- **实机4/4，18项执行、35项独立业务、12项固定回归、9项原生退出全部通过。** 正常 UI 构建 Start.completed→Rule.input（activate）、Rule.passed→End.input（finish）；四个精确 graphPatch 后一次 Start `b97a8ceedf5153c901fcac95554291ed` 明确 started。三个原 attempt 身份不变并真实 completed，Rule输出passed、Start／End输出completed；同run原生日志三条control.commit按0／1／2持久提交，无Agent activity.register。产物页签真实显示“输出分支：检查通过”，执行记录展开原始JSON与同一native attempt逐字段／时间一致，截图已查看。[业务独立复算](../.cache/e2e-workspace-tab-drag-20261124/business-team-rule-run-run127.json)／[产物](../.cache/e2e-workspace-tab-drag-20261124/run127/shared-electron-0/team-rule-execution-output.png)／[执行记录](../.cache/e2e-workspace-tab-drag-20261124/run127/shared-electron-0/team-rule-execution-activity.png)
- 默认personal/gpt-6-luna／无fallback，111字节混合附件原字节一致，添加／移除后原draft和staging恢复；用量29／3／29、17处投影与原preload响应匹配，首网关646ms、回复到页面35ms、独立读取再晚449ms，无补读。历史非空首包少计／原生cacheStatus与raw count／耗尽分支仍开放。正常删除自有Team／两个Run会话，完整原facts／draft／chat／侧栏／workspace恢复；不把该场景通过扩为其他规则、多成员、真人审批或Cron执行通过。[固定回归](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run127.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run127-usage-first-independent-read.json)
- 同轮完整app121／1.0.9与当前8,949源码、12,433运行输入、1,027工件及管理插件前后无漂移，四加载hash、专用licensed Profile核实；177场景静态及135／64／17门禁通过。88.54秒、零跳过／重试／失败／worker错误，10报告SHA保全；正常Electron／Host／双运行时退出、独立Matcha PID／父子链、所有已知原身份消失、两Job0／无强停和Profile解锁均通过。原124／126失败与125恢复均独立保留；仅规则执行块收口，逐页全量目标尚未完成。[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run127.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run127-native-exit.json)

## 2026-11-26：第 126 轮在第二条边草稿被测试定位错误阻断，现场与原生退出已恢复

- **实机1过／1失败／2未执行，整轮失败。** 规则与 End 已正常保存，三次 graphPatch 成功；Rule→End 草稿有两个下拉框，E2E错误读取第一个“触发条件”为推进方式，将实际 `passed` 误作 action。同阶段完整 design／native 图、原 attempt、Run binding、双端facts与聊天均未变化；尚未选择 finish、未保存第二边、未点击 Start，不归咎产品执行。修正只定位有四语无障碍名称的“推进方式”，并独立核触发分支 `passed` 和双选项，不跳过断言。[原执行失败](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run126.json)
- 与当前完整 app121 匹配的8,949源码、12,433运行输入、1,027工件及管理插件前后无漂移；54.18秒、13报告SHA保全。finally正常删除自有Team／两Run会话，原facts／草稿／聊天恢复；正常Electron／Host／双运行时退出、独立Matcha PID、原身份消失、Job0／无强停及Profile解锁通过。模型菜单过，混合粘贴与用量未执行，规则输出与Activity仍未验。[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run126-native-exit.json)

## 2026-11-26：规则执行场景已修正完整链，等待新轮实机

- 规则执行现在经正常 UI 创建并连接 Start.completed→Rule.input（activate）、Rule.passed→End.input（finish），四次 graphPatch 后才准许一次 Start；以三个原 attempt、两个边、完整 design／native 快照及五次同次 mutation 验证，保留真实产物／执行记录页签核对。拒绝明确记为 rejected，不当作 started；清理重核同次拒绝、完整原图／attempt 和双 Run binding 未变才删除，未知结果仍禁止盲恢复。删除前先确认回执，避免已知拒绝后再打开确认弹窗污染现场。
- 正式活动场景静态 177／135／64／17 通过，一次性恢复场景已移除。独立判据只读回放九轮原件保持全部旧 checks／raw SHA／结果不变，run113／117仍失败；run124可完整输出失败结果，不因缺恢复文件崩溃，也不把拒绝洗绿。下一轮 run126 与原三项同轮实机；当前仍不计规则执行通过。

## 2026-11-26：第 125 轮仅恢复第 124 轮原失败现场，独立核验通过

- 单独启动与当前生产字节匹配的完整 app121，按 SHA 封存的第124轮 Team／双 Run／endpoint binding、原草稿与聊天基线承接，未重采受污染 before。只确认原 Start 的明确 rejected 与原图／attempt／binding 完全未变；一次正常 UI 删除精确自有 Team，两个会话缺席、双端完整 facts、原草稿来源／运行时、聊天／侧栏／工作区均回到原基线。**本轮仅恢复，不计规则执行通过，不抵消第124轮失败。** [恢复独立复算](../.cache/e2e-workspace-tab-drag-20261124/business-team-rule-recovery-run125-corrected.json)
- 实机 1/1、18项执行通过，37.84秒；178场景静态及原135／64／17门禁通过。8,951源码、12,433运行输入、1,027工件和管理插件前后一致，报告SHA归档；正常Electron／Host／双运行时退出、独立Matcha PID、全部原身份消失、两个Job0／无强停、Profile解锁通过。恢复离线首次误按 note 名查侧栏断言，真实Serenity已解析为控件定位器；原false保留，修正版10项全true，原UI／native材料未改。一次性恢复入口已冻结保存在本轮输入副本，结束后从活动场景移除，不留下硬编码补丁。[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run125.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run125-native-exit.json)

## 2026-11-26：第 124 轮规则执行失败，已归因为测试漏 End 与拒绝终态漏识别

- **实机 1 过、1 失败、2 未执行，整轮失败。** 测试只构建 Start→Rule，缺少正式启动要求的 End；同次 Start Call `4d5d829b9ef670d9e7f3a61a52a9c3a3` 在 14ms 内明确 `rejected`，原生日志同 trace 为 `missing_start_or_end`，未重发。不是已证明的产品规则执行缺陷。E2E 核验漏识别 rejected，重复等到超时，又阻断删除；删除确认遮挡后续草稿与聊天恢复，自有 Team／两个 Run 会话尚待专门恢复，不把进程退出当现场恢复。[原失败与执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run124.json)／[原业务证据](../.cache/e2e-workspace-tab-drag-20261124/run124/shared-electron-0/team-rule-run.json)
- 源码／运行输入／完整 app121 工件和管理插件前后匹配，正常 Electron／Host／双运行时退出、原进程身份消失、Job0／无强停及 Profile 解锁独立通过。模型菜单已通过；混合粘贴与用量看板因首次失败停止，**未执行**。修正仅限 E2E：补 Start→Rule→End 完整链，区分已拒绝与已启动；恢复只按原证据的精确 Team／Run／binding 和同一已终结 Call，通过正常 UI 删除并对照原始现场，不能重采受污染的 before。[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run124-native-exit.json)

## 2026-11-26：规则节点真实执行与已完成详情场景就绪，尚未实机验收

- 新增独立 `team-rule-run`：正常创建显式 `assert_all_upstream_completed` 规则，以真实端口和明确 `activate` 连线接入 Start，一次正常启动后核 Start 的 `completed` 输出、规则的 `passed` 输出、同一 attempt 身份和完成状态；再在真实产物／执行记录页签对照原生输出与展开后的完整尝试记录。正常删除整个自有 Team／两 Run 会话恢复原现场，原始 Start／graphPatch Call 只确认不重发；不发送模型消息，不外推其他规则、失败分支或多成员执行。
- 真实 `check:e2e` 通过：177 场景、135 lint 正反例、64 层间边、17 结构样例，none 模式 exit0／Job0／无强停；九轮历史原件新旧判据一致，保留历史失败。计划由独立 run124 携原三项实机，实际完整输入／工件匹配后才复用 app121，否则重新编译；静态就绪不计功能覆盖。[静态原件](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-rule-run.log)／[历史回放](../.cache/e2e-workspace-tab-drag-20261124/before-rule-run/historical-replay.json)

## 2026-11-26：第 123 轮整理布局持久化与原三项完整通过

- **实机 4/4，18 项执行与 22 项布局业务复算通过。** 自有 Start→End 图一次正常整理，canonical 坐标 Start `(12,12)`、End `(156,12)`；只改布局，graphVersion／definition／原 attempt 不变，新增一条原生 `graph_patch_accepted`。端口与 SVG 实际端点、上下游顺序核实；切到另一任务后旧画布确实卸载，返回新画布仍呈现相同持久位置，两次精确原生会话绑定均与原 Electron 日志一致。最终删除整个自有 Team／两 Run 会话并恢复原现场，不声称中间图逐节点恢复。[业务修正版](../.cache/e2e-workspace-tab-drag-20261124/business-team-canvas-arrange-run123-corrected.json)／[整理后](../.cache/e2e-workspace-tab-drag-20261124/run123/shared-electron-0/team-canvas-arrange-arranged.png)／[返回后](../.cache/e2e-workspace-tab-drag-20261124/run123/shared-electron-0/team-canvas-arrange-reopened.png)
- 离线首次派生因把完整 identity 对象与三字段摘要做全等比较而失败，原失败／原件完整保留；修正版按明确 binding hash、instanceHash 和未改原日志逐项复算，没有修改产品或放宽 UI／业务预期。截图已查看。[首次派生失败](../.cache/e2e-workspace-tab-drag-20261124/business-team-canvas-arrange-run123.json)
- 模型菜单、111 字节混合粘贴和用量看板的 12 项固定回归同轮通过，默认 Luna／无 fallback；29／3／29 条用量、17 处投影一致，网关回复后 32ms 页面收到、463ms 后独立读取，历史少计／原生 cacheStatus／补读耗尽仍开放。真实静态 176 场景及原分层门禁通过；最新完整 app121 与当前 8,947 源码、12,433 运行输入、1,027 工件及管理插件输入前后一致。89.61 秒、零跳过／重试／失败／worker 错误；10 报告 SHA 归档，Electron／Host／双运行时正常退出、独立 Matcha PID、全部已知原进程消失、两个 Job0／无强停和 Profile 解锁核实。仅本块完成，不等于全量逐页完成。[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run123.json)／[固定回归](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run123.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run123-native-exit.json)

## 2026-11-26：整理布局与跨任务返回场景就绪，尚未实机验收

- 新增独立 `team-canvas-arrange`：正常创建自有 Start→End 连线，真实点击一次整理布局，核两节点持久坐标、布局单独变化／graphVersion 不变、原 attempt 与公开 Call；核上下游顺序、端口及 SVG 实际连线端点。正常侧栏切到另一自有任务再返回，核旧画布卸载、新画布呈现相同保存布局及精确原生会话绑定，不用 API 写布局或救援 reload。
- 本块通过删除整个自有 Team／两 Run 会话恢复外部现场，不声称整理后逐个删节点已恢复中间原图；独立清理保留主失败和各项恢复失败。八轮历史原件的新旧判据一致，旧失败不改写；静态与本轮真实运行由独立 run123 重新执行，尚不计功能覆盖。当前生产源码与完整 app121 相同，实际启动前仍核全量运行输入及工件，变更则重新编译。[历史回放](../.cache/e2e-workspace-tab-drag-20261124/before-canvas-arrange/historical-replay.json)

## 2026-11-26：第 122 轮画布横纵方向切换与原三项完整通过

- **实机 4/4，18 项执行、17 项方向业务和 12 项固定回归独立通过。** 真实双节点画布纵向→横向→纵向，已保存 End 坐标的换轴投影和 Start／End 端口朝向一致；完整设计／运行快照、原 attempt 与旁事实保持，方向切换没有新增写入。正常删除 End 后完整原图／版本／布局恢复，再删除自有 Team／双 Run 会话并恢复原草稿、聊天、工作区与侧栏。已查看横向及恢复截图，不外推自动布局或跨重启保持。[业务复算](../.cache/e2e-workspace-tab-drag-20261124/business-team-canvas-direction-run122.json)／[横向](../.cache/e2e-workspace-tab-drag-20261124/run122/shared-electron-0/team-canvas-direction-horizontal.png)／[恢复](../.cache/e2e-workspace-tab-drag-20261124/run122/shared-electron-0/team-canvas-direction-restored.png)
- 原模型菜单、111 字节混合粘贴和用量看板同轮通过，默认 `personal/gpt-6-luna`／无 fallback；29／3／29 条用量、17 处页面投影独立对账，网关回复后 35ms 页面收到，402ms 后开始独立读取。历史非空首包少计、原生 cacheStatus／原始条数与补读耗尽仍开放。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run122.json)／[时序](../.cache/e2e-workspace-tab-drag-20261124/run122-usage-first-independent-read.json)
- 使用仍匹配当前源码／运行输入的完整 app121／1.0.9，99.58 秒、无跳过／重试／失败／worker 错误；8,945 源码、12,433 运行输入、1,027 工件及管理插件输入前后相同，四加载指纹与同应用／专用 licensed Profile 核实，10 份报告 SHA 保全。Electron／Host／OpenClaw／Matcha 正常退出、独立 Matcha PID／父子链与全部已知原进程消失、两个 Job0／无强停及 Profile 解锁均通过。本块收口不等于全量逐页完成，既有产品缺陷不因本轮成功关闭。[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run122.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run122-native-exit.json)

## 2026-11-26：第 121 轮节点拖动持久化、原位恢复与原三项完整通过

- **实机 4/4，18 项执行、18 项节点业务和 12 项固定回归独立通过。** 在纵向画布以真实指针移动自有 End，canonical 坐标 `(-269,-20)→(-229,44)`，对应屏幕右移 64px／下移 40px；反向拖回原坐标后正常删除节点，完整图／graphVersion／布局恢复。四份精确 graphPatch Call 均 `succeeded`／`command_committed`，原 attempt、旁 Run、Team 与双端事实不变；自有 Team／两份会话清理和原草稿／聊天／侧栏恢复核实。已查看移动及恢复截图。不外推横向拖动、自动布局或任务执行。[业务复算](../.cache/e2e-workspace-tab-drag-20261124/business-team-node-position-run121.json)／[移动](../.cache/e2e-workspace-tab-drag-20261124/run121/shared-electron-0/team-node-position-moved.png)／[恢复](../.cache/e2e-workspace-tab-drag-20261124/run121/shared-electron-0/team-node-position-restored.png)
- 双运行时模型菜单、111 字节文本附件混合粘贴及用量看板同轮通过，默认 `personal/gpt-6-luna`／无 fallback 和原现场保持。用量 29／3／29 条、17 处页面投影逐项对账；网关回复后 38ms 页面收到，657ms 后开始独立读取，本次未观察补读。历史非空首包少计、原生 cacheStatus／原始条数与补读耗尽仍开放。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run121.json)／[时序](../.cache/e2e-workspace-tab-drag-20261124/run121-usage-first-independent-read.json)
- 本轮重新编译完整 app121／1.0.9，Host 2,406 输入和桌面／SDK均正常构建，无内存硬限、Job0／无强停；运行 109.95 秒、无跳过／重试／失败／worker 错误，8,945 源码、12,433 运行输入、1,027 工件及管理插件输入前后相同。四加载指纹、同应用与专用 licensed Profile 核实，10 份报告 SHA 保全。Electron／Host／OpenClaw／Matcha 正常退出，独立 Matcha PID／父子链、全部已知原进程消失、两个 Job0／无强停及 Profile 解锁通过。第 120 轮磁盘失败原件不改；仅本功能块收口，全量页面与既有缺陷仍开放。[完整构建](../.cache/e2e-workspace-tab-drag-20261124/build-run121/assembly.json)／[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run121.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run121-native-exit.json)

## 2026-11-26：第 120 轮 Host 链接触发磁盘保护，未组装或启动应用

- 正式守卫确认构建／Profile 空闲后编译当前源码；Host 链接阶段 E 盘最低 1.931GiB，触发保留 2GiB 的磁盘保护，exit125／Job0，整树强停。`capGiB=null`，不是内存上限，也不是业务验收失败；无完整 assembly、未启动 Electron，节点拖动和方向切换仍未实机通过。[原构建结果](../.cache/e2e-workspace-tab-drag-20261124/build-run120/build-host-result.json)／[失败归档](../.cache/e2e-workspace-tab-drag-20261124/run120-disk-stop.json)
- 仅对已正常释放且逐字节 SHA 相同的自有历史 Host 副本做硬链接去重，全部路径、字节、原报告与失败原件保持，未清 Profile／DB／未知缓存、未降低磁盘保护。释放约 2.39GiB 后现有余量约 4.32GiB，下一轮使用独立 run121 完整构建；不把 run120 残留产物当成功工件。[去重一](../.cache/e2e-workspace-tab-drag-20261124/run120-stopped-duplicate-deduplication.json)／[去重二](../.cache/e2e-workspace-tab-drag-20261124/run120-earlier-stopped-duplicate-deduplication.json)

## 2026-11-26：画布横纵方向切换场景已补，静态通过，尚未实机验收

- 新增独立 `team-canvas-direction` 场景：正常创建自有 End，在真实双节点画布切换横向后再切回纵向，核已存坐标的换轴投影、Start／End 端口朝向、完整原生图及 attempt 不变；仅正常创建／删除节点产生两份原 Call，方向按钮不得写原生布局。最后删除自有节点恢复完整原图，再独立清理 Team／会话并恢复原现场。不覆盖自动布局、连线重排或方向跨重启保持。
- 真实 `check:e2e` 通过：175 场景、135 lint 正反例、64 层间边和 17 结构例，exit0／Job0／无强停；六轮历史原件回放与修改前判据一致。静态通过不计实机覆盖。另一会话正独占 Cargo，本方未启动第 120 轮；释放后完整编译最新应用，先跑节点拖动及原三项，再单独闭环本块。[静态原件](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-canvas-direction.log)／[历史回放](../.cache/e2e-workspace-tab-drag-20261124/before-canvas-direction/historical-replay.json)

## 2026-11-26：节点拖动持久化与原位恢复场景就绪，尚待最新完整应用实跑

- 新增独立 `team-node-position` 场景：正常创建自有 End，真实指针拖动后核设计／运行快照仅该节点布局变化，再反向拖回原坐标，最后正常删除恢复完整原图、版本与原会话现场。按实际横／纵布局核坐标换轴，四份原始 graphPatch Call 只确认不重发，原 attempt 和旁事实保持；不以画布平移或 API 写入替代拖节点。
- 真实 `check:e2e` 通过：174 场景、135 lint 正反例、64 层间边和 17 结构例；无内存硬限，exit0／Job0／无强停。修改前后判据只读回放六轮既有原件一致，不覆盖历史失败。尚未实机，本块不计覆盖；待实际 Cargo 释放后完整编译，带模型菜单、混合粘贴和用量看板同轮复验。[静态原件](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-node-position.log)／[历史回放](../.cache/e2e-workspace-tab-drag-20261124/before-node-position/historical-replay.json)

## 2026-11-26：第 119 轮规则节点生命周期与原三项完整闭环通过

- **实机 4/4，18 项执行核验、14 项规则业务和 12 项固定回归全通过。** 规则节点显式选择 `pass_through` 创建、重开后修改为 `assert_no_blocking_gate`、保存重开保留，再正常删除恢复完整原图／graphVersion／布局；三份精确 graphPatch Call 均 `succeeded`／`command_committed`，默认 `failed:3` 和原 attempt 身份保持。自有 Team／双 Run 会话清理、双端事实及原聊天／创建草稿恢复独立核实。没有启动规则执行，不外推规则运行结果。第 117 轮期待错误和第 118 轮文档漂移原件均保留，不改写旧轮结果。[业务复算](../.cache/e2e-workspace-tab-drag-20261124/business-team-rule-lifecycle-run119.json)／[重开画面](../.cache/e2e-workspace-tab-drag-20261124/run119/shared-electron-0/team-rule-node-saved-reopened.png)
- 模型菜单、混合粘贴、用量看板同轮独立通过；默认 Luna／无 fallback，111 字节附件完整字节和原现场恢复核实。用量 29／3／29 条、17 处原生投影对账；网关首回复后 36ms 到页面，439ms 后开始独立读取，本次未观察补读。历史首包少计、cacheStatus／原始条数与补读耗尽仍开放。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run119.json)／[时序](../.cache/e2e-workspace-tab-drag-20261124/run119-usage-first-independent-read.json)
- 复用仍匹配当前生产／运行输入的完整 app118／1.0.9；8,941 源码（含本验证文档）、12,433 运行输入、1,027 工件及管理插件输入前后完全相同。85.9 秒、零跳过／重试／失败／worker 错误，10 份报告 SHA 保全；无内存硬限、保留 Job 托管，Electron／Host／OpenClaw／Matcha 正常退出，独立 Matcha PID／父子链及全部已知原进程消失、两个 Job0／无强停、Profile 解锁均通过。本块完成不等于全部页面完成，连线投影与规则残留错误等原缺陷保持开放。[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run119.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run119-native-exit.json)

## 2026-11-26：第 118 轮规则生命周期与原三项通过，但本方运行中改文档使整轮输入核验失败

- **实机 4/4，规则业务 14 项、固定回归 12 项及原生退出独立通过；整轮仍未通过。** 正常创建 `pass_through` 规则节点，重开后改 `assert_no_blocking_gate`、保存重开准确保留，再正常删除节点恢复完整原图／graphVersion／布局。默认 `failed:3` 与原 attempt 身份保持；三份精确 graphPatch Call 均 `succeeded`／`command_committed`，旁 Run、Team、双端事实及整个自有 Team 删除后的原现场恢复核实。没有启动规则执行，不外推运行语义。第 117 轮测试期待失败保持原件。[规则业务](../.cache/e2e-workspace-tab-drag-20261124/business-team-rule-lifecycle-run118.json)／[重开画面](../.cache/e2e-workspace-tab-drag-20261124/run118/shared-electron-0/team-rule-node-saved-reopened.png)／[删除恢复](../.cache/e2e-workspace-tab-drag-20261124/run118/shared-electron-0/team-rule-node-deleted.png)
- 原模型菜单、混合粘贴和用量看板同轮通过；Luna／无 fallback、111 字节完整附件和恢复、29／3／29 条用量的 17 处投影均独立复算。首网关回复后 35ms 页面收到数据、453ms 后独立读取，本次未观察补读；历史少计、首包 cacheStatus／原始条数及补读耗尽仍开放。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run118.json)／[时序](../.cache/e2e-workspace-tab-drag-20261124/run118-usage-first-independent-read.json)
- 最新完整 app118／1.0.9，90.97 秒、零跳过／重试／失败／worker 错误；运行使用 `capGiB=null`／`commitHardLimitBytes=null`，保留 Job 托管。生产源码、实际 E2E 代码、运行输入、工件、管理插件与四加载指纹均相同，但本方在 16:36:10Z 更新了本验证文档，唯一 `sourceUnchanged=false`／`executionVerified=false`。原文档快照与前后 SHA 已保全，不归咎其他会话、不排除文档绕过原验收。Electron／Host／OpenClaw／Matcha 正常退出，独立 Matcha PID／父子链与全部已知原进程消失、两个 Job0／无强停、Profile 解锁和 10 份报告 SHA 保全均通过。[执行未通过](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run118.json)／[本方文档漂移](../.cache/e2e-workspace-tab-drag-20261124/run118-documentation-drift.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run118-native-exit.json)
- 下一轮 run119 保持整树输入不变复验；当前另一会话 none 模式 Cargo 单测实际占用，未启动新实机，不中断或并发争用。现有 app118 只有在全量生产及运行输入仍匹配时才复用，否则完整重编；本块尚不计完整验收，全量逐页覆盖未完成。

## 2026-11-26：按用户要求取消构建／E2E 人为内存硬限

- 自有完整构建和实机驱动改用既有 `windows-bounded-run.py` 的 `none` 模式，取消 Host／桌面／静态／E2E／进程观察器的固定 GiB 上限；保留整树 Job 托管、无 breakaway、timeout、磁盘门槛和 owned 清理，没有裸跑或更改权限。独立父子进程实测 `capGiB=null`／`commitHardLimitBytes=null`、exit0／Job0／无强停。首个内联 smoke 因引号导致 SyntaxError 的原件保留，纠正驱动后通过，不把首次失败改写。[无硬限实测](../.cache/e2e-workspace-tab-drag-20261124/before-memory-cap-removal/verification.json)
- 第 118 轮完整应用在此要求前已启动构建并成功，不能追认该构建已移除硬限，也不为改参数重复编译；launch118 已使用新的无硬限模式，业务与退出通过，但因本方文档漂移未通过整轮输入核验，详见上节。

## 2026-11-26：第 117 轮规则创建因测试漏算默认返工额度失败，原件保留，尚未完成生命周期

- **1 通过／1 失败／2 未运行。** 模型菜单通过；规则显式选择 `pass_through` 后真实创建成功，原 Call `68551bbff958052fc1f446f03b325647` 为 `succeeded`／`command_committed`，设计和运行快照一致。失败来自本方期待 `reworkLimits={}`，遗漏既有 canonical 默认 `failed:3`；源码 `NodeDefinition::new`／`default_rework_limits` 与公开工具 schema 均有独立依据，不是新产品缺陷。已保全改前测试、首次业务派生、截图、同次 Call 与完整快照，只纠正 E2E 和离线判据为精确 `failed:3`，未改生产、不删除比较字段。原 runner 与业务结果仍失败，不把离线纠正当成完成重跑。[期待归因](../.cache/e2e-workspace-tab-drag-20261124/before-rule-default-correction/attribution.json)／[原始失败](../.cache/e2e-workspace-tab-drag-20261124/run117-command.log)／[创建画面](../.cache/e2e-workspace-tab-drag-20261124/run117/shared-electron-0/team-rule-node-created.png)
- 重开、改规则、保存、重开确认和逐节点删除均未执行，混合粘贴与用量看板因首败未运行。失败后正常删除整个自有 Team，双 Run 会话 binding 缺席、双端事实、原创建草稿和聊天恢复独立核实；13 份原始报告 SHA 保全。三组历史原件只读回放保持 checks／SHA，缺失生命周期阶段仍失败。[业务](../.cache/e2e-workspace-tab-drag-20261124/business-team-rule-lifecycle-run117.json)／[历史回放](../.cache/e2e-workspace-tab-drag-20261124/before-rule-default-correction/replay.json)
- 最新完整 app117／1.0.9，2,406 Host 输入，自身 Cargo 与隔离桌面／SDK编译通过；8,941 源码、12,433 运行输入、1,027 工件及管理插件输入前后无漂移。静态 173 场景／135 lint／64 边／17 结构通过，但本块实机 52.8 秒、runner exit1。Electron／Host／OpenClaw／Matcha 正常退出，独立 Matcha PID／路径／父子链与全部已知原进程消失核实，两个 Job0／无强停、Profile 解锁。后续诊断日志和插件缓存切片获各自用户授权继续修改，下一轮 run118 须纳入新字节；当前不计规则生命周期通过，全量覆盖仍未完成。[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run117/assembly.json)／[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run117.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run117-native-exit.json)

## 2026-11-26：第 116 轮编译通过，最后一份插件客户端源码变化使组装拒绝

- Host 与隔离桌面／SDK 均 exit0／Job0、无强停；桌面编译后检测 `src/plugins/native-plugins/plugin-client.ts` 与冻结输入不同，Host 输入保持相同，桌面／运行输入失配而正确拒绝。未创建完整 app116 或 assembly、未启动应用，规则节点与固定三项仍未运行；原始日志、前后 SHA 和资源释放保留。对应会话现已明确三份 Renderer 全部落盘并转只读，下一轮 run117 纳入最终字节，不重用本轮漂移工件。[原件](../.cache/e2e-workspace-tab-drag-20261124/run116-source-drift.json)／[资源释放](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-after-build116-0016.json)

## 2026-11-26：第 115 轮 Host 编译成功，前端源码变化导致组装拒绝

- 最新 diagnostics／Matcha 日志链已被自身 Host Cargo 实际编译，2,406 项 Host 输入无漂移，exit0／Job0、无强停，峰值 7.237 GiB。但桌面组装前检测 `src/plugins/native-plugins/store.ts` 相对本轮冻结字节变化，桌面／运行输入不再匹配，正确停止；未编桌面、未创建完整 app115 或 assembly、未启动应用，规则节点与固定三项均未运行。保留前后 SHA 和原始拒绝，不改他人源码、不采用过时 app113；资源已释放，下一轮 run116 按新字节完整构建。[漂移保全](../.cache/e2e-workspace-tab-drag-20261124/run115-source-drift.json)／[Host 构建](../.cache/e2e-workspace-tab-drag-20261124/build-run115/native-artifact-proof.json)／[资源释放](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-after-build115-0015.json)

## 2026-11-25：规则节点真实保存／修改／删除场景就绪，尚待新完整应用实跑

- 新增[规则节点生命周期](../src/scenarios/licensed/team-rule-lifecycle.spec.ts)：显式选择 `pass_through` 后正常创建，重开核持久规则，再改 `assert_no_blocking_gate`、保存重开核实，最后正常删除恢复完整原图／graphVersion／布局。复用原建团、双 Run、精确同次 graph Call 与独立清理；不先触发已知的无规则保存错误，不修改或关闭第 106 轮残留错误缺陷。本块不启动任务、不声称执行过规则。
- 真正静态检查已通过 173 场景、135 lint、64 边、17 结构，exit0／Job0／无强停；首个 Git Bash→cmd 驱动仅打开提示符、虽 exit0 但没有执行检查，原件单独记录为 no-op，不算静态通过。五组历史成功／失败原件离线回放 checks／SHA 保持；新增代码与静态不是实机覆盖。当前诊断与插件前端已出现新生产字节，app113 不能验这些变化；等实际写入收束后下一轮完整重编，带原三项实跑，不扩大生产修复。[真正静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-rule-lifecycle-actual.log)／[驱动空执行原件](../.cache/e2e-workspace-tab-drag-20261124/rule-lifecycle-static-driver-noop.json)／[历史回放](../.cache/e2e-workspace-tab-drag-20261124/before-rule-lifecycle/historical-replay.json)

## 2026-11-25：第 114 轮纯 Start→End 正常完成及原三项独立通过

- **实机 4/4，独立业务 24 项与固定三项 12 项全通过。** 正常创建自有 Start→End／`finish` 图，只点一次启动；原 Call `a6b43cb16ddbc37f9b2cbdb671679fab` 为 `succeeded`／`started`。两原 attempt 身份不变，Start 以 `initial`、End 以 `edge` 完成并输出 `completed`；完整图仅状态变化，定义版本、布局及旁 Run／Team／会话事实保持，页面真实显示已完成且无启动／停止按钮。同 Run 既有日志精确两次 control commit（step 0／1），无 Agent activity，未运行模型任务；不外推 provider 侧零调用。正常删除自有整个 Team 后，双 Run binding 缺席及原现场恢复独立核实。[业务复算](../.cache/e2e-workspace-tab-drag-20261124/business-team-control-run-run114.json)／[完成画面](../.cache/e2e-workspace-tab-drag-20261124/run114/shared-electron-0/team-control-run-completed.png)
- 原模型菜单、混合粘贴、用量看板同轮通过；默认 Luna／无 fallback，111 字节完整附件及恢复核实。用量页面 29／3／29 条、17 处原生投影对账，网关首回复后 33ms 到页面，390ms 后才开始独立读取；本次未观察补读，不关闭历史少计、首包 cacheStatus／原始条数及补读耗尽缺口。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run114.json)／[首次请求时序](../.cache/e2e-workspace-tab-drag-20261124/run114-usage-first-independent-read.json)
- 复用刚完整编译且仍逐字匹配当前生产／运行输入的 app113／1.0.9，不是旧应用替代验收。172 场景／135 lint／64 边／17 结构静态通过；8,938 源码、12,433 运行输入、1,027 工件及管理插件输入前后相同，四加载指纹和同应用核实。86.2 秒、零跳过／重试／失败／worker 错误，10 份报告 SHA 保全。Electron／Host／OpenClaw／Matcha 正常退出，Matcha PID／创建时间／精确 exe 及父子链独立捕获并核退出后消失；两个 Job0／无强停、Profile 解锁。连线策略投影缺陷仍失败，不因本块通过关闭；全量逐页覆盖未完成。[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run114.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run114-native-exit.json)

## 2026-11-25：第 113 轮实机确认连线传递策略投影错误，原失败与正常退出均保全

- **1 通过／1 失败／2 未运行。** 模型菜单通过；连线经 Cancel／Escape 丢弃草稿且无原生写入。正常保存 `activate`／`includeUpstreamResult=false` 后，同次 Call `d2ceb90e0347fec98ded13c299d60e25` 为 `succeeded`／`command_committed`，`team.designSnapshot` 正确读回 false，但同 Team／Run／edge 的 `team.runSnapshot` 仍返回 true；除这一布尔外完整原生图均符合预期，原 attempt 与旁路事实不变。已查同轮既有日志并核源码：`team_public_edge_legacy_json` 硬编码 true，设计投影则读取 canonical payload。这是返回投影错误，不是保存失败；未运行下游任务，不能断言实际传递也错误。严格断言保留，不改生产。[精确归因](../.cache/e2e-workspace-tab-drag-20261124/run113-edge-payload-attribution.json)／[业务失败](../.cache/e2e-workspace-tab-drag-20261124/business-team-edge-edit-run113.json)／[失败画面](../.cache/e2e-workspace-tab-drag-20261124/run113/shared-electron-0/team-edge-saved.png)
- 后续重开、恢复原值、逐项删边／节点因首败未执行；清理通过正常删除整个自有 Team，双 Run 会话 binding 缺席、双端事实、原创建草稿和聊天现场独立恢复。首份业务派生整体失败，但“恢复原版本”子项仅遍历已有阶段而误为 true；保留原件，离线补全阶段及完整原生图要求后，该子项准确为 false，其他 checks／原件 SHA 不变，不补跑或改断言刷绿。[完整性更正](../.cache/e2e-workspace-tab-drag-20261124/business-team-edge-edit-run113-completeness-corrected.json)。混合粘贴和用量看板未运行，不能拼接旧成绩；历史用量首包少计等缺口不变。13 份原始报告 SHA 保全。[原始执行](../.cache/e2e-workspace-tab-drag-20261124/run113-command.log)／[独立执行核验](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run113.json)
- 最新完整 app113／1.0.9：自身 Host Cargo、隔离桌面／SDK 重编，2,405 Host 输入；8,938 源码、12,433 运行输入、1,027 工件及管理插件输入前后相同，四加载指纹与同应用身份核实。静态 172 场景／135 lint／64 边／17 结构通过不代表本块通过；实机 60.6 秒、runner exit1，workerError 仅为首次失败停止通知。Electron／Host／OpenClaw／Matcha 正常退出，全部已知原进程消失、两个 Job0／无强停、Profile 解锁。Matcha 本次首次独立捕获 PID 35048、精确 app 路径及 Host→Electron 父子链；退出核验首次因 Windows `\\?\` 路径前缀误拒绝，原件保留，独立 `samefile` 与 SHA 证实同一文件后只更正离线比较，不重跑应用或放宽业务断言。[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run113/assembly.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run113-native-exit.json)／[路径误拒绝原件](../.cache/e2e-workspace-tab-drag-20261124/before-native-exit-path-identity/proof.json)
- 本块未通过，等待生产修复授权；继续下一独立的纯控制运行与固定三项，不无新证据重复本块，全量逐页覆盖仍未完成。

## 2026-11-25：第 112 轮被实际 Cargo 占用拒绝，未开始编译或实机

- 15:21:25Z 前一次资源快照为空，但 15:21:56Z 正式组装守卫发现 15:21:46Z 新建的 Cargo PID 34704／30772，立即拒绝。未创建 build/app112、run112 或 launch 清单，连线编辑与固定三项均未运行；保留原始日志与 SHA，不终止其他进程、不绕守卫、不重复本轮。下一轮使用 run113，在实际释放后重新冻结当前输入并完整编译；这不是产品失败，也不是任何功能通过。[资源拒绝](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-assembly-run112.json)／[原始输出](../.cache/e2e-workspace-tab-drag-20261124/run112-build-driver.log)／[未启动保全](../.cache/e2e-workspace-tab-drag-20261124/run112-resource-block.json)

## 2026-11-25：纯控制节点启动场景已补，连线编辑与本块均待最新完整应用实跑

- 新增[纯控制运行场景](../src/scenarios/licensed/team-control-run.spec.ts)，复用原 Start→End 正常建图，点击一次启动后核精确 `team.runStart` 原 Call、两个原 attempt 身份与完成输出、同版本完整图／布局及页面完成状态；独立核验器另要求同 Run 现有日志的两次 control commit、无 Agent activity，再删除自有 Team 并恢复双端会话目录与原现场。不新增生产日志、不发送模型；本块尚未运行，不能记覆盖通过。
- 静态 172 场景、135 lint 样例、64 层间边、17 结构样例通过，exit0／Job0／无强停；首次 unused-vars 拒绝原件保留，改为直接从已保存的原生图推导终态，没有删断言或放宽治理。六组历史原件只读回放保持 checks／SHA。第 112 轮尚未创建：插件 Rust／Renderer 刚收束并释放 Cargo，另一会话新诊断包生产改动仍待收束；不使用过时 app110 或无 assembly 的 app111。连线编辑与固定三项先按新轮完整构建验收，控制运行另轮验收；全量逐页覆盖未完成。[静态结果](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-before-control-run-final.log)／[首轮静态拒绝](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-before-control-run.log)／[历史回放](../.cache/e2e-workspace-tab-drag-20261124/before-control-run-oracle-final-replay.json)

- 下一轮自有驱动增加有界、只读进程取证：从本轮 Electron PID 沿父子关系读取实际 exe 路径／PID／创建时间，不读目标命令行或环境、不接管其他实例；随后与原 Host／Matcha 正常退出回执及进程消失分别核对。查询语法和无关进程排除已实际验证，第 107／110 轮退出原件只读回放保持 checks／SHA，不回填历史缺失 PID；尚未运行新应用，不能宣布该取证缺口已闭合。[历史回放](../.cache/e2e-workspace-tab-drag-20261124/before-native-process-capture/replay.json)

## 2026-11-25：第 111 轮连线编辑静态通过，组装因共享产物变化拒绝，未启动应用

- 新增[连线编辑场景](../src/scenarios/licensed/team-edge-edit.spec.ts)，正常修改推进方式及上游传递，用 Cancel 和 Escape 分别丢弃，再保存／重开／恢复原值；复用原连线与 End 生命周期、同次 graph Call 和完整图恢复。171 场景、135 lint 样例、64 层间边、17 结构样例静态通过，六组历史原件只读回放保持原 checks／SHA；尚无本块实机通过证据。
- 有界 Host 和隔离桌面／SDK 编译均 exit0／Job0、无强停，编译后生产源码／Host／桌面／运行输入均无漂移。但最后组装检测共享 sentinel 变化而拒绝，没有完成 assembly 清单、没有启动 Electron，四项均未运行。保留原始失败，不重用半成品或补写成功；只读观察同窗共享 SDK、Main 更新时间及新开发监听／Electron，不将时间相关当写入归属证据。原前置 sentinel 仅在内存、未落盘，不能虚构具体哪一组前后 SHA 失败；后续构建增加前后原件落盘，原拒绝不改写。自有 Job 和 Profile 已释放，不接管或关闭日常开发实例。[组装拒绝](../.cache/e2e-workspace-tab-drag-20261124/run111-assembly-rejected.json)／[共享产物后件](../.cache/e2e-workspace-tab-drag-20261124/run111-shared-sentinels-after.json)／[资源释放](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-released-build111.json)

## 2026-11-25：第 110 轮真实连线保存、重开、删除与原三项闭环通过

- **实机 4/4，独立业务和退出核验通过。** 正常创建自有 End，从 Start 出口点击 End 入口，三种合法推进方式明确显示；未选择时保存禁用、原生未新增连线。选择 `finish` 后正常保存，完整原生图只新增精确端口／动作／payload 的连线；真实 SVG 键盘重开保留配置，展开技术信息核精确 edgeId 和端点。正常删除连线恢复两节点图，再删除自有 End 恢复完整原图／graphVersion／布局；四份 graphPatch 均为精确同 Run 的 `succeeded`／`command_committed`。双 Run、Team、双端事实、聊天及清理后完整会话 binding 缺席均独立核实，未启动 Run 或发送模型。[业务复算](../.cache/e2e-workspace-tab-drag-20261124/business-team-edge-lifecycle-run110-action-parser-corrected.json)／[连线重开](../.cache/e2e-workspace-tab-drag-20261124/run110/shared-electron-0/team-edge-reopened.png)／[连线删除](../.cache/e2e-workspace-tab-drag-20261124/run110/shared-electron-0/team-edge-deleted.png)
- 首次离线派生把带父节点定位器的入口按钮点击也算成节点打开，只有动作计数失败；保留首派生和 SHA，新文件按最终节点目标更正后，17 项全 true、原件 SHA 和其他 checks 不变，无 UI 补跑或业务断言放宽。[首次派生](../.cache/e2e-workspace-tab-drag-20261124/business-team-edge-lifecycle-run110.json)
- 原模型菜单、混合粘贴、用量看板同轮独立通过；默认 Luna／无 fallback，111 字节附件和完整恢复核实。17 处用量投影与真实页面 29／3／29 对账，原生回复后 34ms 到页面、420ms 后独立读取，本次未观察补读。历史首包少计、原生首包 cacheStatus／条数及补读耗尽仍开放；未发送动作不等于 provider 侧零调用。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run110.json)／[时序](../.cache/e2e-workspace-tab-drag-20261124/run110-usage-first-independent-read.json)
- 自身有界 Cargo 后隔离重编桌面／SDK，完整 app110／1.0.9；170 场景、135 lint 样例、64 层间边、17 结构样例静态通过。8,931 源码、12,433 运行输入、1,027 工件和 8,829 管理插件输入前后无漂移；86.1 秒、零跳过／重试／失败／worker 错误，10 份报告 SHA 保全。Electron／Host／OpenClaw 正常退出、已知原进程消失、Job0／无强停、Profile 解锁，Matcha 仅有同轮 graceful owner 回执、未独立捕获 PID。未修改生产；连线配置修改、取消、传递策略等尚未覆盖，全量逐页覆盖未完成。[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run110/assembly.json)／[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run110.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run110-native-exit.json)

## 2026-11-25：第 109 轮实际构建占用被前置拒绝，未开始构建或实机

- 第 108 轮前端写入已由实际 owner 确认全部收束；新轮在前置守卫检测到另一个仍运行的 Vite 进程（PID 44092，13:41:49Z 创建），立即拒绝，未创建 build/app109、未启动 Electron，四项全未运行。保留原始资源拒绝；未终止该进程或绕过守卫。owner 随后确认其构建正常退出／Job0 并释放，下一轮重新查证实际资源后构建，不把此拒绝计作产品失败或验收通过。[原始拒绝](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-assembly-run109.json)／[保全记录](../.cache/e2e-workspace-tab-drag-20261124/run109-resource-block.json)

## 2026-11-25：第 108 轮连线场景静态通过，构建因前端源码漂移中止，未启动应用

- 新增[连线生命周期场景](../src/scenarios/licensed/team-edge-lifecycle.spec.ts)，通过正常 Start 出口与自有 End 入口连接；核对无推进方式时不可保存、明确选择 `finish` 后正常保存、真实 SVG 连线键盘重开、技术身份、删除连线及节点后完整图／布局恢复。复用 End 创建和既有精确 graph Call 核验，不另建夹具。静态通过 170 场景、135 lint 样例、64 层间边、17 结构样例，五组历史原件只读回放保持 checks／SHA；这些不是实机通过。
- 自身有界 Cargo 校验成功，2,402 项 Host 输入无漂移，隔离复制 Host 后检测到 `workspace/context.tsx` 与 `TitleBar.tsx` 已变化，正确停止桌面编译／组装；随后捕获同窗 `workspace/actions.ts`、`app/plugins.ts`、`feedback/open.tsx` 的变化。本轮无完整 app108、未启动 Electron／未运行四项，不回滚他人源码、不覆盖初始指纹。Job0／无强停、Profile 解锁和构建进程释放已核实，等实际写入收束后新轮按最新源码重建；全量逐页覆盖仍未完成。[输入漂移](../.cache/e2e-workspace-tab-drag-20261124/run108-build-input-drift.json)／[构建拒绝](../.cache/e2e-workspace-tab-drag-20261124/build-run108/source-check-after-native.json)／[资源释放](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-released-build108.json)

## 2026-11-25：第 107 轮结束节点真实保存、重开、删除及原三项闭环通过

- **实机 4/4，独立业务与正常退出核验通过。** 正常添加结束节点、修改标题并保存；精确 `team.graphPatch` 同次回执为 `succeeded`／`command_committed`，原生完整图只新增自有 End 与其布局位置，未启动 Run。重开保留标题及结束语义说明，正常点击删除节点产生第二个精确已提交 Call，完整原生图／graphVersion／布局恢复原值。原生初始尝试随新增为 Start ready＋End pending，删除后只剩原 Start；旁 Run、团队、双端事实及聊天不变。四份创建／删除团队回执、两个完整会话 binding 缺席及原现场恢复独立通过。[业务](../.cache/e2e-workspace-tab-drag-20261124/business-team-end-lifecycle-run107.json)／[保存画面](../.cache/e2e-workspace-tab-drag-20261124/run107/shared-electron-0/team-end-node-created.png)／[删除恢复](../.cache/e2e-workspace-tab-drag-20261124/run107/shared-electron-0/team-end-node-deleted.png)
- 固定模型菜单、混合粘贴及用量看板同轮独立通过，默认 Luna／无 fallback，附件与完整现场恢复核实；用量 17 处统计／过滤／分组／分页与真实页面 29／3／29 对账，原生回复后 36ms 到页面、439ms 后独立读取，本轮未观察补读。历史首包少计、原生首包 cacheStatus／条数和补读耗尽仍开放，未发送模型动作不等于 provider 侧零调用。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run107.json)／[时序](../.cache/e2e-workspace-tab-drag-20261124/run107-usage-first-independent-read.json)
- 静态通过 169 场景、135 lint 样例、64 层间边、17 结构样例，复用仍匹配当前生产字节的完整 app106／1.0.9；8,920 源码、12,424 运行输入、1,025 工件及 8,829 管理插件输入前后无漂移。单 licensed Profile／Electron／worker，87.9 秒，零跳过／重试／失败／worker 错误，10 份报告 SHA 保全。Electron／Host／OpenClaw 正常退出、已知原 PID 消失、Job0／无强停／Profile 解锁；Matcha 只有同轮 graceful owner 回执，未独立捕获 PID。未改生产；规则错误提示、删除焦点、平移适应视图及全量逐页覆盖仍未闭环。[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run107.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run107-native-exit.json)

## 2026-11-25：第 106 轮最新完整应用复现规则选择后的残留错误提示

- **实机 1 通过／1 失败／2 未运行。** 模型菜单通过；规则草稿在无效保存后选“直接放行”，控件为有效值 `pass_through`／`aria-invalid=false`，底部仍显示“请选择检查规则。”，纠正后的断言准确失败。该次完整图、Team／两个 Run、原生事实及聊天未变、无图修改；失败归于编辑器保留旧 `error`、规则切换只更新 `scriptReviewRule`，不是后端保存失败。混合粘贴和用量看板因首败未执行。保留原失败，不加延时或放宽提示断言，不越权修生产；本块待生产修复授权后再验，不无新证据重复启动。[精确归因](../.cache/e2e-workspace-tab-drag-20261124/run106-rule-stale-alert-attribution.json)／[失败画面](../.cache/e2e-workspace-tab-drag-20261124/run106/shared-electron-0/team-rule-draft-pass-through.png)／[原始输出](../.cache/e2e-workspace-tab-drag-20261124/run106-command.log)
- 收束后自行 Cargo 校验并隔离重编桌面／SDK，完整 app106／1.0.9；2,402 项 Host 输入与新工件来源核实。静态通过 168 场景、135 lint 样例、64 层间边、17 结构样例；8,918 源码、12,424 运行输入、1,025 工件及 8,829 管理插件输入前后无漂移，排除第 105 轮源码漂移。54.0 秒，13 份报告 SHA 保全；workerErrors 仅为首次失败停止通知，业务与执行均失败。[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run106/assembly.json)／[执行失败](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run106.json)／[业务失败](../.cache/e2e-workspace-tab-drag-20261124/business-team-rule-draft-run106.json)
- 四份同次创建／删除回执、完整会话 binding 缺席及原现场恢复独立通过；Electron／Host／OpenClaw 正常退出、已知原进程消失、Job0／无强停、Profile 解锁。Host 原 PID 后被新建 `conhost.exe` 复用，创建时间晚于本轮退出，不终止该无关进程。Matcha 仅有同轮 graceful owner 回执，未独立捕获 PID。全量逐页覆盖仍未完成。[资源释放](../.cache/e2e-workspace-tab-drag-20261124/run106-resource-release.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run106-native-exit.json)

## 2026-11-25：第 105 轮规则草稿发现残留错误提示，另有 Host 源码漂移，未完成验收

- 新增[规则检查草稿场景](../src/scenarios/licensed/team-rule-draft.spec.ts)，真实检查七类节点入口、展开／按钮收起／Escape 收起、无规则保存拒绝、四种规则及说明切换、标题草稿、取消后重开恢复默认。**原 runner 4/4 不代表业务已正确**：本轮先按源码现状把残留错误写入预期，独立查看真实画面后发现：选中有效规则、`aria-invalid=false` 时，底部仍显示“请选择检查规则。”，五个后续阶段均如此。原生完整图、两个 Run、团队及双端事实没有改变；未有效保存、执行规则或调用模型。已纠正 E2E 与独立判据，要求有效选择不再显示缺规则错误；用同份原件重算明确失败，没有改生产或重写原 runner／报告。[缺陷原件复算](../.cache/e2e-workspace-tab-drag-20261124/run105-rule-validation-stale-alert.json)／[纠正后的业务失败](../.cache/e2e-workspace-tab-drag-20261124/business-team-rule-draft-run105-validation-corrected.json)／[真实画面](../.cache/e2e-workspace-tab-drag-20261124/run105/shared-electron-0/team-rule-draft-artifact-exists.png)
- 首次离线动作计数还把带父定位器的两次规则项点击误算成添加按钮点击；首派生保留，按最终操作目标更正后，从同一原件核实实际五次按钮、两次规则项、一次无效保存及四次规则选择。该派生只证明当时按源码编写的期待，不能覆盖随后发现的错误提示缺陷；最终业务以纠正后的失败为准。[首次派生](../.cache/e2e-workspace-tab-drag-20261124/business-team-rule-draft-run105.json)／[动作解析更正](../.cache/e2e-workspace-tab-drag-20261124/business-team-rule-draft-run105-action-parser-corrected.json)
- 静态通过 168 场景、135 lint 样例、64 层间边、17 结构样例，实机 88.9 秒、原三项独立通过；用量实际 29／3／29，历史首包少计等边界仍开放。工件、运行输入及管理插件输入相同，但另一会话自 12:50:20Z 起写入 5 份 Host 源码，晚于本轮 12:49:12Z 启动；`sourceUnchanged=false`／`executionVerified=false` 原件保留，完整 app104 不能算对应更新后的源码。下一轮须待收束并重编 Host，不以原 runner 4/4 洗绿。[精确漂移](../.cache/e2e-workspace-tab-drag-20261124/run105-source-drift.json)／[执行失败](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run105.json)／[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run105.json)
- 四份同次创建／删除回执、两个完整会话 binding 缺席、原现场恢复及 10 份报告 SHA 保全通过。Electron／Host／OpenClaw 正常退出，已知原 PID 消失、Job0／无强停、Profile 解锁；Matcha 仅有同轮 graceful owner 回执，未独立捕获 PID。当前规则草稿仍失败，全量覆盖未完成；本会话未修改其他会话的 5 份 Rust 文件或生产 UI。[退出](../.cache/e2e-workspace-tab-drag-20261124/run105-native-exit.json)

## 2026-11-25：第 104 轮节点详情、初始记录与原三项实机通过

- **实机 4/4，独立业务与正常退出核验通过。** 九阶段正常 UI 检查配置／产物／输入／执行／审核页签、草稿跨页签保留、取消重开恢复原值及详情关闭。执行页真实展开原始记录，唯一初始尝试的 Run／节点／尝试身份、`initial`／`ready`、次数、时间与完整 JSON 均与同次原生快照一致；产物、上游输入及审核目录为空。完整图、双 Run、团队、双端事实与聊天不变，四份同次创建／删除回执、两个完整会话 binding 缺席及原现场恢复通过。第 103 轮错误前提的原失败未改写。[业务重算](../.cache/e2e-workspace-tab-drag-20261124/business-team-node-details-run104-action-parser-corrected.json)／[真实执行记录](../.cache/e2e-workspace-tab-drag-20261124/run104/shared-electron-0/team-node-details-activity.png)
- 首次离线业务派生只因动作名解析期待 `by role (tab`、实际 Serenity 序列为 `by role "tab" (` 而拒绝；原派生及 SHA 保留，新文件从同一原件重算 13 项全通过，除动作解析外 checks 和原件 SHA 均未改变，没有补跑或回填 UI 证据。[首次离线拒绝](../.cache/e2e-workspace-tab-drag-20261124/business-team-node-details-run104.json)
- 原三项独立通过：默认 Luna／无 fallback，111 字节附件及完整恢复核实；用量 17 处投影与真实页面 29／3／29 对账，首次原生回复后 35ms 到页面、450ms 后独立读取，本次无补读。首包 cacheStatus／原始条数、历史少计和补读耗尽仍未闭环，未发送动作不等于 provider 侧零调用证明。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run104.json)／[时序](../.cache/e2e-workspace-tab-drag-20261124/run104-usage-first-independent-read.json)
- 另一会话的三份 Host 源码收束后，自身执行有界 Cargo 校验并复制最新 Host，桌面／SDK 隔离重编，组装完整 1.0.9 app104，不替换共享 dist。静态通过 167 场景、135 lint 样例、64 层间边、17 结构样例；8,916 源码、12,424 运行输入、1,025 工件及 8,829 管理插件输入前后无漂移。单 licensed Profile／Electron／worker，89.4 秒，零跳过／重试／失败／worker 错误，10 份报告 SHA 保全。Electron／Host／OpenClaw 正常退出、已知原 PID 消失、Job0／无强停／Profile 解锁；Matcha 只有同轮 graceful owner 回执，未独立捕获 PID。未改生产，全量逐页覆盖未完成。[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run104/assembly.json)／[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run104.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run104-native-exit.json)

## 2026-11-25：第 103 轮节点详情首败，确认为测试误判初始执行记录

- **实机 1 通过／1 失败／2 未运行。** 模型菜单通过；节点详情在首次配置读取失败，混合粘贴和用量看板未执行。错误前提是“未启动 Start 没有执行记录”：同次原生 Run 为 `created`、startGate 为 `intake`，但已有唯一 `start:attempt:1`，`reason=initial`／`status=ready`。源码初始化即创建该尝试，Run 快照投影全部 attempts，执行页签应显示它，不应要求空态。其余配置 UI、图、Team／Run、原生事实及聊天不变，没有图修改调用。下一轮改为逐字段核对初始记录及可见展示，保留本轮失败，不过滤记录或修改生产。[原失败](../.cache/e2e-workspace-tab-drag-20261124/run103-command.log)／[原生与 UI 原件](../.cache/e2e-workspace-tab-drag-20261124/run103/shared-electron-0/team-node-details.json)／[业务失败](../.cache/e2e-workspace-tab-drag-20261124/business-team-node-details-run103.json)
- 静态通过 167 场景、135 lint 样例、64 层间边、17 结构样例；完整 1.0.9 app99 对应的 8,916 源码、12,424 运行输入、1,025 工件和额外管理插件输入前后无漂移。四份同次创建／删除回执、两个完整会话 binding 缺席及原现场恢复通过，13 份报告 SHA 保全。Electron／Host／OpenClaw 正常退出，已知原 PID 消失、Job0／无强停、Profile 解锁；Matcha 仅有同轮 graceful owner 回执，未独立捕获 PID。workerErrors 仅为 `maxFailures=1` 提前停止通知，不推断另一个产品异常；执行及业务失败均不改写。[执行失败](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run103.json)／[资源释放](../.cache/e2e-workspace-tab-drag-20261124/run103-resource-release.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run103-native-exit.json)

## 2026-11-25：节点四页签场景首轮静态拒绝，尚未启动应用

- 新增[节点详情场景](../src/scenarios/licensed/team-node-details.spec.ts)：在未启动的自有 Start 上检查产物／输入／执行／审核空态，与公开完整 Run 快照和同节点审核目录核对；跨页签保留未保存标题，取消重开回原值，再从产物页关闭。只做读取与草稿，不保存、不启动、不创建产物或审批，独立清理原现场。
- 第 102 轮结构发现 167 场景，但 Page 层动态计算定位器 key 被既有 `e2e/governance` 正确拒绝；应用、预检与正式 launch 均未启动，四个场景全未执行。只改为五个明确纯定位器，不改治理或业务断言；驱动输出固定 UTF-8，避免打印原 ESLint 失败时 GBK 编码报错遮住输出。原静态日志、SHA、Job0／无强停与资源空闲事实保全，修正后静态和实机待下一轮。[首败](../.cache/e2e-workspace-tab-drag-20261124/run102-static-failure.json)／[完整静态输出](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run102.log)

## 2026-11-25：第 101 轮 Webhook 草稿与原三项闭环通过

- **实机 4/4，独立业务及退出核验通过。** 九阶段真实 UI 核对路径去首尾斜杠、公网 URL 拼接、非 HTTP(S) 地址提示、含 `..` 和空路径保存拒绝；取消重开恢复手动触发，再切 Webhook 时路径和临时公网地址均为空。完整原生图／graphVersion、两个 Run、团队、双端事实和聊天不变，自有触发器目录始终为空，无图修改调用；四份同次创建／删除回执及两个完整 session binding 缺席、原现场恢复通过。不覆盖有效注册、实际触发或 URL 复制，未读写系统剪贴板或读取 token 原值。[业务](../.cache/e2e-workspace-tab-drag-20261124/business-team-start-webhook-draft-run101.json)／[真实预览](../.cache/e2e-workspace-tab-drag-20261124/run101/shared-electron-0/team-start-webhook-public-preview.png)
- 同轮原三项独立通过，默认 Luna／无 fallback，111 字节附件及完整恢复原件核实；用量 17 处投影与真实页面 29／3／29 条对账，原生首次回复后 33ms 到页面、450ms 后才独立读取，本次无补读。首包原生 cacheStatus／条数、历史少计和补读耗尽未闭环，未发送动作不等于 provider 侧零调用证明。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run101.json)／[时序](../.cache/e2e-workspace-tab-drag-20261124/run101-usage-first-independent-read.json)
- 静态通过 166 场景、135 lint 样例、64 层间边、17 结构样例。完整 1.0.9 app99 的桌面／Host 输入与 1,025 工件仍相符，另独立验证最新 task-manager 21 份源码编译产物及分发镜像；8,914 源码、12,424 运行输入及新增 8,829 管理插件输入前后无漂移。专用 Profile 实际部署的 23 份插件代码／清单与镜像相同，原生 marker 签名一致，不将此当 TodoWrite 业务验收。[构建复核](../.cache/e2e-workspace-tab-drag-20261124/run101-plugin-build-proof.json)／[实际部署](../.cache/e2e-workspace-tab-drag-20261124/run101-managed-plugin-deployment.json)
- 单 licensed Profile／Electron／worker，87.8 秒，零跳过／重试／失败／worker 错误，10 份报告 SHA 保全。Electron、Host、OpenClaw 正常退出、已知原 PID 消失、Job0／无强停／Profile 解锁；Matcha App Server 有同轮 graceful owner 回执，未独立捕获 PID。未改生产，历史失败不改写，全量逐页覆盖未完成。[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run101.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run101-native-exit.json)

## 2026-11-25：起始节点 Webhook 草稿场景静态通过，待共享插件镜像收束后实跑

- 新增[Webhook 草稿场景](../src/scenarios/licensed/team-start-webhook-draft.spec.ts)：真实 UI 验证路径去首尾斜杠、公网 URL 拼接、非 HTTP(S) 地址提示、含 `..` 与空路径保存拒绝；取消重开恢复手动触发，再切 Webhook 核路径及临时公网地址均为空。逐阶段保存完整图／版本、双 Run、团队、双端事实、聊天、调用与自有触发器目录。仅预览，不有效保存、注册入口、发送请求或读写系统剪贴板；只读取复制 token 按钮的禁用状态，不读取 token。
- `check:e2e` 通过（166 场景、135 lint 样例、64 层间边、17 结构样例），自有核验器语法及第 94—100 轮七组历史原件只读回放保持原 checks／SHA。第 101 轮尚未启动，不能记业务通过。已证实完整 app99 的 `build` 指向共享目录，另一会话正重编 `build/openclaw-plugins/task-manager/**`，仅在该实际输入收束后再启动；下一轮额外冻结全部管理插件镜像及 task-manager 源码／编译产物，前后核 SHA，不回填历史轮。

## 2026-11-25：第 100 轮起始节点定时草稿及原三项闭环通过

- **实机 4/4，独立业务与退出核验通过。** 正常 UI 预览默认每 10 分钟、每小时及自定义 17 分钟／3 小时／14:23 的 Cron 表达式；输入 60 分钟后原位显示无效提示，点击保存被拒绝、弹窗仍在且出现保存错误。取消重开恢复原生手动触发。八阶段完整原生图／graphVersion、两个 Run、团队、双端事实和聊天逐字段不变，自有团队公开触发器目录始终为空，没有新增图修改调用。四份同次创建／删除回执、两个完整 session binding 缺席及原现场恢复独立通过；未有效保存、注册定时或启动任务。[业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-team-start-cron-draft-run100.json)／[无效保存实机画面](../.cache/e2e-workspace-tab-drag-20261124/run100/shared-electron-0/team-start-cron-invalid-save-rejected.png)
- 原模型菜单、混合粘贴及用量看板同轮通过；默认 Luna／无 fallback，111 字节 UTF-8 附件与完整 UI／原生恢复独立核实。17 处用量投影与真实页面响应 29／3／29 对账；首次原生回复后 34ms 到页面、423ms 后才独立读取，本次未观察补读。原生首包 cacheStatus／条数、历史少计与补读耗尽仍开放，未发送模型动作不等于 provider 侧零调用证明。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run100.json)／[时序](../.cache/e2e-workspace-tab-drag-20261124/run100-usage-first-independent-read.json)
- 静态通过 165 场景、135 lint 样例、64 层间边、17 结构样例；复用逐字节匹配当前生产与运行输入的完整 1.0.9 app99。8,912 项源码、12,424 项运行输入、1,025 项工件及四加载指纹前后相同。单 licensed Profile／Electron／worker，89.3 秒、零跳过／重试／失败／worker 错误，10 份报告 SHA 保全。Electron、Host、OpenClaw 正常退出、已知原 PID 消失、Job0／无强停、Profile 解锁；Matcha App Server 有同轮 graceful owner 回执，未独立捕获 PID。未改生产；删除焦点、平移后适应视图及全量逐页覆盖仍未闭环。[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run100.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run100-native-exit.json)

## 2026-11-25：第 99 轮 1.0.9 完整应用标题保存、恢复及原三项闭环通过

- **实机 4/4，独立业务与退出全部通过。** 自有 Start 标题真实保存、重开保留新值，再正常保存改回原标题，原生 graphVersion 回到原值；两份精确 `team.graphPatch` 为 `succeeded`／`command_committed`，点击前 anchor、唯一原 callId、只改标题的完整图差异与旁 Run／团队／双端事实不变均复算。四个创建／删除调用及两个完整 session binding 缺席、原草稿／聊天／工作区／侧栏恢复通过。不把这块外推触发配置、布局、其他节点或模型执行。[独立业务](../.cache/e2e-workspace-tab-drag-20261124/business-team-node-save-run99.json)
- 固定三项同轮通过；默认 Luna、无 fallback，111 字节 UTF-8 附件和完整 UI／原生恢复原件独立核实。用量 17 处统计／时间窗／分组／分页对账，真实页面响应 29／3／29；首个原生回复后 33ms 到页面、463ms 后才独立读取，未观察补读。原生首包 cacheStatus／条数、历史少计与补读耗尽仍开放，零发送动作不等于 provider 侧零调用。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run99.json)／[时序](../.cache/e2e-workspace-tab-drag-20261124/run99-usage-first-independent-read.json)
- 按当前清单隔离重编桌面与 SDK，完整应用版本 1.0.9；Host 2,402 项输入及 Matcha 工件逐字节匹配才复用，未覆盖共享产物。静态通过 164 场景、135 lint 样例、64 层间边、17 结构样例；8,910 项源码、12,424 项运行输入、1,025 项工件及四个加载指纹前后一致。单 licensed Profile／Electron／worker，87.1 秒、零跳过／重试／失败／worker 错误，10 份报告 SHA 保全。Electron、Host、OpenClaw 正常退出、已知原 PID 消失、Job0／无强停、Profile 解锁；Matcha App Server 有同轮 graceful owner 回执，未独立捕获 PID。第 98 轮清单漂移失败不改写，删除焦点与平移适应视图缺陷仍开放，全量覆盖未完成。[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run99/assembly.json)／[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run99.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run99-native-exit.json)

## 2026-11-25：第 98 轮标题保存与原三项业务通过，收证前清单漂移保留整轮失败

- **实机 4/4，独立业务与退出通过，整轮输入核验失败。** 正常保存自有 Start 标题，原生图仅标题改变，重开保留新值；再次正常保存恢复 `Start`，graphVersion 精确回到原值。两份精确 `team.graphPatch` 同次回执为 `succeeded`／`command_committed`，每次点击前 Call anchor 及唯一 Run 身份均复算；旁 Run、其他图字段、团队、双端事实和聊天保持，最终只清理自有团队／两个会话并恢复原现场。未启动任务或模型。[业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-team-node-save-run98.json)
- 固定三项独立通过，页面真实响应 29／3／29，17 处用量对账、111 字节 UTF-8 附件与完整恢复原件通过，Luna／无 fallback 不变。本次原生回复后 34ms 到页面、400ms 后才独立读取；首包原生 cacheStatus／条数、历史少计及补读耗尽仍开放，未发送动作不等于 provider 侧零调用证明。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run98.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run98-usage-first-independent-read.json)
- 静态通过 164 场景、135 lint 样例、64 层间边和17 结构样例。8,910 项源码、1,025 项工件及四个实际加载指纹前后相同，但12,424 项运行输入中的根 `package.json` SHA 变化；对照原构建源码清单，实际仅版本 `1.0.8`→`1.0.9`。mtime=11:07:54.383Z，晚于测试结束11:07:52.825Z，但在后置取证前，原 `runtimeInputsUnchanged=false`／`executionVerified=false` 不改写，不记完整验收。下一轮须按当前字节重新构建，不继续用旧清单应用。[漂移原件](../.cache/e2e-workspace-tab-drag-20261124/run98-runtime-input-drift.json)／[执行核验：失败](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run98.json)
- 单 licensed Profile／Electron／worker，87.9 秒、零跳过／重试／业务失败／worker 错误，10 份报告 SHA 保全；Electron、Host、OpenClaw 正常退出、已知原 PID 消失、Job0／无强停、Profile 解锁；Matcha App Server 有同轮 graceful owner 回执，未独立捕获 PID。未改生产。[退出](../.cache/e2e-workspace-tab-drag-20261124/run98-native-exit.json)

## 2026-11-25：第 97 轮起始节点草稿取消、重开与原三项同轮通过

- **实机 4/4，独立业务与退出核验通过。** 正常 UI 打开自有 Start 节点，默认标题聚焦，修改含中文／emoji 的未保存标题；展开 1766×863、收起恢复 960×823，输入始终保留。取消后重开恢复原生原标题，Escape 后弹窗集合为 0。七阶段完整图／graphVersion、两个 Run、团队、双端原生事实与聊天逐字段不变，截到原 Call anchor 的新增调用中没有团队修改；四个同次创建／删除调用、两个完整 session binding 缺席及原草稿／聊天／工作区／侧栏恢复均独立通过。只覆盖 Start 标题草稿与取消，不外推保存、触发配置、其他节点或图编辑。[业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-team-node-draft-run97.json)／[真实展开画面](../.cache/e2e-workspace-tab-drag-20261124/run97/shared-electron-0/team-node-draft-expanded.png)
- 固定模型菜单、混合粘贴和用量看板同轮通过；默认 `personal/gpt-6-luna`、无 fallback，111 字节 UTF-8 附件／SHA、完整 UI 和双端目录／路由原件独立复算。看板 17 处统计／筛选／分组／分页一致，实际页面响应 29／3／29；本次页面首次请求内观察到两次原生 `sessions.usage` 回复（658／423ms），最终回复后 34ms 到页面、520ms 后才独立读取。原生首包 cacheStatus／条数未捕获，不能用这次补读关闭历史少计或耗尽问题；Debugger 会影响时序，未发送模型动作不等于 provider 侧零调用证明。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run97.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run97-usage-first-independent-read.json)
- `check:e2e` 通过（163 场景、135 lint 样例、64 层间边、17 结构样例）；仍复用匹配当前生产字节的完整 app93，8,908 项源码、12,424 项运行输入、1,025 项工件及四个真实加载指纹前后相同。单 licensed Profile／Electron／worker，85.0 秒，零跳过、重试、失败或 worker 错误，10 份报告 SHA 保全。Electron、Host、OpenClaw 正常退出、已知原 PID 消失、Job0／无强停／Profile 解锁；Matcha App Server 有同轮 graceful owner 回执，未独立捕获 PID。未改生产；删除焦点与平移后适应视图偏移仍开放，全量逐页覆盖未完成。[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run97.json)／[资源释放](../.cache/e2e-workspace-tab-drag-20261124/run97-resource-release.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run97-native-exit.json)

## 2026-11-25：第 96 轮再次复现平移后适应视图偏移，节点草稿独立块待验

- **实机仍为 1 通过／1 失败／2 未运行。** 仅补几何读取，不改步骤、断言或 1.5px 误差。初始 clientHeight=713／surface=681（内边距上下各 16）；平移出现横向溢出后 clientHeight=703，反向精确恢复节点屏幕位置但保留扩展范围；适应视图移除溢出并恢复 clientHeight=713／scrollTop=scrollLeft=0，surface 却仍为旧高度 671，节点 y 再次 502→497。独立算得高度少 10px、中心上移 5px；对应生产读取可用尺寸与适应视图状态链，不是鼠标位移误差。原生图与现场不变，未加生产观测、不修改产品，不再无新证据重复跑此失败块。[同轮几何核验](../.cache/e2e-workspace-tab-drag-20261124/run96-canvas-fit-geometry.json)／[原失败](../.cache/e2e-workspace-tab-drag-20261124/run96-command.log)
- 静态通过 162 场景；8,906 项源码、12,424 项运行输入、1,025 项工件前后不变，仍为匹配当前字节的完整 app93。原自有团队／两个 Run 的同次调用、七项原现场恢复、13 份报告 SHA 保全和正常退出均独立核实；已知原 PID 消失、Job0／无强停、Profile 解锁。Matcha App Server 仍仅有同轮 graceful owner 回执，未独立捕获 PID。业务和整轮执行保留失败，固定后两项未运行。[业务失败](../.cache/e2e-workspace-tab-drag-20261124/business-team-canvas-pan-run96.json)／[执行失败](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run96.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run96-native-exit.json)
- 下一块新增[起始节点草稿场景](../src/scenarios/licensed/team-node-draft.spec.ts)：正常点击自有原生 Start，修改未保存标题，展开／收起保留输入，取消后重开恢复原标题，再用 Escape 关闭；每阶段保存真实 UI、原生图／版本、Team／Run、双端事实、聊天及完整调用原件，独立清理与恢复。未点保存／删除节点／启动，不触发 Webhook／Cron／模型；新块静态与实机尚未执行，不算通过。

## 2026-11-25：第 95 轮正反向真实平移正确，适应视图偏移保留失败

- **实机 1 通过／1 失败／2 未运行。** 模型菜单通过；现有 trace 独立证实两组真实 mouse move／down／move（8 步）／up，节点精确移动 +80×48px、再 -80×48px 回原位，图坐标不变。随后点适应视图，节点 y=502→497，触发原 1.5px 恢复断言；trace 同时显示内容高度 681→671、父层 translateY=305→300，原生图、graphVersion、两个 Run、团队、双端事实和聊天不变。可用高度／滚动条因果尚未直接采到，不放宽像素误差、不判产品已正确；最终选择工具及固定后两项未运行，不计整块通过。[动作与几何原件核验](../.cache/e2e-workspace-tab-drag-20261124/run95-canvas-pan-observations.json)／[原失败](../.cache/e2e-workspace-tab-drag-20261124/run95-command.log)
- `check:e2e` 通过（162 场景、135 lint 样例、64 层间边、17 结构样例）。资源明确归还后独立核空闲，复用仍匹配当前生产输入的完整 app93；8,906 项源码、12,424 项运行输入、1,025 项工件和四个实际加载指纹前后不变。四个同次创建／删除回执与七项原现场恢复独立通过，13 份失败报告按 SHA 保全；Electron、Host、OpenClaw 正常退出、已知原 PID 消失，Matcha App Server 有同轮 graceful owner 回执但未独立捕获 PID。Job0、无强停、Profile 解锁。失败不因资源释放而改写。[业务核验：失败](../.cache/e2e-workspace-tab-drag-20261124/business-team-canvas-pan-run95.json)／[执行核验：失败](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run95.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run95-native-exit.json)
- 仅在原 E2E 读取处补存 client／scroll 尺寸、滚动位置、内边距和 surface／父层变换，原场景、顺序、断言、误差与生产代码均不变；新增几何原件待下一轮真实复验，不回填第 95 轮。

## 2026-11-25：真实鼠标平移已补独立场景，静态与实机待资源归还

- 新增[平移场景](../src/scenarios/licensed/team-canvas-pan.spec.ts)，复用同一真实团队／两个 Run、原生图和自有清理链；从节点中心真实 mouse down／move／up，前移 80×48px、反向拖回，再点适应视图和选择工具。新增屏幕位置、抓取／释放光标、手势端点及各阶段原始图／原生事实核对，区分屏幕移动与图坐标编辑，不复用工具切换成绩冒充平移通过。
- 自有离线核验脚本语法通过；E2E 静态和真实应用均尚未执行。第 95 轮尚未采输入或启动；专用资源已在空闲且未锁时交给另一会话执行其删除专项，期间不并发构建、静态或实机测试，不改写既有失败或通过记录。

## 2026-11-25：第 94 轮画布缩放、适应视图、工具切换与原三项同轮通过

- **实机 4/4，独立业务与退出核验通过。** 正常 UI 创建自有单 leader 团队和两个真实任务，画布七阶段实际比例 100%→120%→100%→83%→100%，随后平移／选择工具切换正确。标题、节点布局、完整公开原生图／graphVersion、两个 Run、团队、双端原生事实和聊天均不变；同次创建／删除回执成功，两个完整 session binding 从未饱和 Matcha 目录消失，原草稿、聊天、工作区和侧栏恢复。只覆盖缩放、适应视图及工具切换，不冒称真实拖动平移、布局、图编辑或模型执行。[独立业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-team-canvas-controls-run94.json)／[120% 实机画面](../.cache/e2e-workspace-tab-drag-20261124/run94/shared-electron-0/team-canvas-zoom-in.png)
- 固定模型菜单、混合粘贴和用量看板同轮通过。默认 `personal/gpt-6-luna`、无 fallback；粘贴 UTF-8 文件 111 字节／SHA、原文件集合、多行草稿、完整侧栏、消息／弹窗／附件计数、双端目录与路由均从保存的原始快照独立复算。用量 17 处统计／时间窗／分组／分页一致，实际页面响应 29／3／29，OpenClaw `reported`、Matcha `observed`；首个原生回复后 36ms 到页面，414ms 后才独立读取，未观察补读。首包原生 cacheStatus／原始条数、历史少计和补读耗尽仍未闭环；零发送动作不作为 provider 侧零调用证明。[三项独立核验](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run94.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run94-usage-first-independent-read.json)
- `check:e2e` 通过（161 场景文件、135 lint 样例、64 层间边、17 结构样例）。复用仍匹配当前源码的第 93 轮完整编译应用；8,905 项源码、12,424 项运行输入、1,025 项工件和四个真实加载指纹前后一致。单 licensed Profile／Electron／worker，84.7 秒，零跳过、重试、失败或 worker 错误，10 份报告按 SHA 保全。Electron、Host、OpenClaw 正常退出、已知原 PID 消失；Matcha App Server 有同轮 graceful owner 回执，未独立捕获 PID。Job0、无强停、Profile 解锁。未改生产；第 92 轮默认焦点缺陷继续开放，逐页覆盖尚未完成。[执行核验](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run94.json)／[资源释放](../.cache/e2e-workspace-tab-drag-20261124/run94-resource-release.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run94-native-exit.json)

## 2026-11-25：第 93 轮画布放大正确，测试误把只读调用当修改

- **实机 1 通过／1 失败／2 未运行。** 模型菜单通过；画布真实 100%→120%，比例与百分比一致，标题、节点布局、完整原生图／graphVersion、两个 Run、团队、双端原生事实和聊天逐字段不变。首败为 E2E 将同次 `outcome=read` 的 `team.runList`、`team.designSnapshot` 误算为修改，后续缩小、适应视图、工具切换和固定后两项未执行，不记整块通过。仅修测试分类：只有已知读取命令且同次成功 `read` 回执才排除；真实修改及未知／失败调用仍拦截，原失败不改写。[失败输出](../.cache/e2e-workspace-tab-drag-20261124/run93-command.log)／[独立核验：失败](../.cache/e2e-workspace-tab-drag-20261124/business-team-canvas-controls-run93.json)／[120% 实机画面](../.cache/e2e-workspace-tab-drag-20261124/run93/shared-electron-0/team-canvas-zoom-in.png)
- 8,905 项源码、12,424 项运行输入、1,025 项工件前后无漂移；四个同次创建／删除调用成功，两个完整 session binding 缺席与七项原现场恢复独立通过。日志复制已在真实失败路径执行，本轮无 EBUSY，完整关停日志已保存；Electron、Host、OpenClaw 正常退出、已知原 PID 消失、Job0／无强停、Profile 解锁，13 份报告 SHA 保全。Matcha App Server 仍只有 graceful owner 回执，未独立查 PID。业务失败不因退出成功而覆盖。[执行核验：失败](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run93.json)／[资源释放](../.cache/e2e-workspace-tab-drag-20261124/run93-resource-release.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run93-native-exit.json)

## 2026-11-25：第 92 轮真实焦点留在团队操作按钮，运行输入漂移保留失败

- **实机 1 通过／1 失败／2 未运行。** 模型菜单通过；团队删除确认默认焦点再次失败。两份直接 DOM 快照均显示页面有焦点、可见，菜单 0、确认框 1，实际 activeElement 为精确自有团队的「操作」按钮，弹窗不包含焦点，取消／删除按钮均未 active。正式取消及 Escape 未到达；混合粘贴和用量因首次失败未运行，不能记通过。不手动聚焦或改断言掩盖问题，未改生产。[原始焦点与 trace 边界](../.cache/e2e-workspace-tab-drag-20261124/run92-focus-and-trace.json)／[失败输出](../.cache/e2e-workspace-tab-drag-20261124/run92-command.log)
- 自有团队及两个 Run 的四个同次调用终态成功；独立核验两个完整 session binding 从未饱和 Matcha 目录消失，原团队、原生目录、草稿、聊天与侧栏七项恢复通过。默认焦点和取消业务仍失败，清理成功不覆盖主失败。[独立业务核验：失败](../.cache/e2e-workspace-tab-drag-20261124/business-team-delete-cancel-run92.json)
- 最新桌面和 SDK 隔离重编，2,402 项 Host 输入及 Matcha 工件匹配才复用；静态通过 161 场景。8,905 项源码和 1,025 项工件前后相同，但 12,424 项运行输入中 7 份共享 OpenClaw 文件于 09:30:07Z 变化，写进程未捕获，保留运行输入漂移失败，不修改原指纹。源码已核到日常开发入口会在 Vite／Electron 启动前同步执行共享包补丁（`scripts/dev.mjs:31` → `scripts/patch-openclaw-dev.mjs`）；这能解释变更入口，不足以认定具体写入者。测试日志另遇 EBUSY，截断关停部分；已将失败日志复制加入现有日志串行链，`check:e2e` 通过（161 场景），尚待真实失败路径复验。[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run92/assembly.json)／[执行核验：失败](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run92.json)／[运行输入漂移](../.cache/e2e-workspace-tab-drag-20261124/run92-runtime-input-drift.json)
- 原执行核验因测试日志缺少 Host 关停段仍为失败；不改写它。另从同轮专用 Profile 已落盘原生日志取得 Host scope0／graceful、OpenClaw 同 PID exit0／graceful、Matcha graceful owner 回执，独立确认已知原 PID 消失、Electron exit0、Job0／无强停、Profile 解锁及 13 份报告 SHA 保全。Matcha App Server PID 仍未独立捕获。[独立原生退出补证](../.cache/e2e-workspace-tab-drag-20261124/run92-independent-native-release.json)

## 2026-11-25：团队画布控件已补场景，尚未实跑

- 新增[独立场景](../src/scenarios/licensed/team-canvas-controls.spec.ts)：正常 UI 创建自有单 leader 团队和两个真实任务，仅操作放大、缩小、适应视图及选择／平移工具切换；保存七阶段画布比例、百分比、标题、节点布局、公开原生完整图、任务和调用原件，离线逐字段复算，并独立清理自有团队及恢复原现场。不把工具切换当实际拖动平移，也不覆盖图编辑、布局或模型执行。
- 最终 `check:e2e` 通过（161 场景文件、135 lint 样例、64 层间边、17 结构样例），Job0、无强停；自有 Python 证据脚本语法通过。新增画布及混合粘贴完整快照尚未真实执行，不计业务通过。[静态原件](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-canvas-final.log)

## 2026-11-25：团队删除确认默认焦点失败，取消与 Escape 尚未验收

- 等待生产输入稳定期间，仅补固定混合粘贴的原始前后证据：原侧栏与草稿、消息计数、双端原生目录和路由，以及暂存／移除／恢复时的真实读回；运行时断言不变。离线核验改为逐字段复算，不再只依赖恢复布尔值。`check:e2e` 通过（160 场景文件、135 lint 样例、64 层间边、17 结构样例），新增快照尚未实跑，不能据此补记历史轮独立验收。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-paste-snapshots.log)
- 第 89 轮原生专用构建准备又发现桌面输入变化，未启动编译或应用。第 90、91 轮 Host 有界编译均成功，2,402 项 Host 输入未变、Job0、无强停；但编译期间团队侧栏／store／运行面板的桌面输入继续变化，均在桌面编译前中止，未启动 Electron，四个场景全部未执行。已确认这三处及 OpenClaw bundle 仍由另一项团队删除优化写入，暂停重复构建，等待其收束通知后重新核输入；不冻结或改写他人文件，也不把原生编译成功算业务通过。[第 89 轮拒绝](../.cache/e2e-workspace-tab-drag-20261124/run89-refused.json)／[第 90 轮漂移](../.cache/e2e-workspace-tab-drag-20261124/run90-build-drift.json)／[第 91 轮漂移](../.cache/e2e-workspace-tab-drag-20261124/run91-build-drift.json)

- **第 86 轮实机 1 通过／1 失败／2 未运行。** 模型菜单通过；正常 UI 创建唯一自有单 leader 团队及两个原生任务后，删除确认框数量为 1、描述包含自有团队名，但「取消」在 5 秒内未成为 activeElement。正式取消按钮及 Escape 步骤尚未执行，混合粘贴与用量看板因首次失败未运行，不能算本块通过。现有日志与 trace 未捕获实际焦点，不凭组件中的 `cancelRef.focus()` 断言产品已正确，也不把菜单焦点恢复推测写成根因；原焦点断言保留，未改生产。[场景](../src/scenarios/licensed/team-delete-cancel.spec.ts)／[失败输出](../.cache/e2e-workspace-tab-drag-20261124/run86-command.log)／[业务核验失败原件](../.cache/e2e-workspace-tab-drag-20261124/business-team-delete-cancel-run86.json)
- finally 正常点击取消关闭自有确认框，再通过同次公开原生回执删除自有团队；独立复算 4 个调用均成功，两个保存 binding 的完整 identity／endpointSessionId 均从未饱和 Matcha 目录消失，原团队、双端目录与路由、创建草稿、聊天和侧栏逐字段恢复。此清理不代表正式取消业务通过。13 份报告按 SHA 保全；Electron、Host、OpenClaw 正常退出，已知原 PID 消失、Job0、无强停、Profile 解锁。Matcha App Server 只有同轮 graceful owner 回执，未独立核 PID。[执行核验：失败](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run86.json)／[资源释放](../.cache/e2e-workspace-tab-drag-20261124/run86-resource-release.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run86-native-exit.json)
- 第 85 轮检测到团队 store 源码漂移，正确拒绝旧应用，未启动 Electron；第 86 轮隔离重编桌面及 SDK，当前输入重新编译的 1,025 项工件与旧版字节相同，Host 和 Matcha 输入匹配才复用。实跑前后 8,902 项源码、12,378 项运行输入及 1,025 项工件不变。第 87 轮补焦点只读观察时，静态检查发现 NodeList 迭代类型不支持，未启动应用；只改为 `Array.from`，未改配置或断言。第 88 轮 `check:e2e` 通过（160 场景文件、135 lint 样例、64 层间边、17 结构样例），但原生 OpenClaw adapter 源码更新，预检拒绝旧 Host，所有场景均未运行。[第 85 轮拒绝](../.cache/e2e-workspace-tab-drag-20261124/preflight-run85.json)／[重编组装](../.cache/e2e-workspace-tab-drag-20261124/build-run86/assembly.json)／[第 87 轮静态首败](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run87.log)／[第 88 轮拒绝](../.cache/e2e-workspace-tab-drag-20261124/preflight-run88.json)

## 2026-11-25：真实团队任务搜索、排序、打开与精确清理通过

- **第 84 轮实机 4/4。** 经正常手动组队 UI，选择已有 Matcha leader，创建唯一自有团队及两个真实任务；公开 `team.runList` 确认任务编号 1／2、两个不同 Run 和独立原生会话。9 份搜索快照核对标签匹配、首尾空格、任务 02→01 降序、团队名称／Run ID 不作为标签匹配、清空恢复收起与展开；点击匹配任务 01 后，以已有 Renderer composer 日志中的身份／endpointSessionId 摘要独立复算确认实际打开。中文标签没有大小写差异，本轮不冒称验证英文大小写或跨团队同名标签。[场景](../src/scenarios/licensed/team-run-search.spec.ts)／[独立业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-team-run-search-run84.json)／[实机排序画面](../.cache/e2e-workspace-tab-drag-20261124/run84/shared-electron-0/team-run-search-sorted.png)
- 每次 mutation 点击前保存公开 Call anchor，完整 Renderer 手动候选绑定 UUID 团队身份；4 个同次原生调用确认 materialized／created／created／tombstoned。删除只走自有团队的正常确认框，两个保存的原生 session identity 和 endpointSessionId 均从未饱和 Matcha 目录消失，原双端 Agent／会话、路由和团队集合逐字段恢复；原创建草稿、运行时、聊天、分组、模式、工作区及侧栏显隐恢复。这里只验证单 leader 搜索前提，不包含多成员介绍、模型执行或数据库物理删除。[原始前后事实](../.cache/e2e-workspace-tab-drag-20261124/run84/shared-electron-0/team-run-search.json)
- 固定模型菜单、文本附件混合粘贴和用量看板同轮通过；默认 `personal/gpt-6-luna`、无 fallback，111 字节附件／SHA、原暂存与草稿保持。看板 17 处原始 payload 独立复算，实际页面响应 29／3／29，OpenClaw `reported`、Matcha `observed`。首个网关回复后 33ms 页面收到，430ms 后才独立读取，本轮未观察补读；历史首包少计、cacheStatus 和补读耗尽继续开放。固定粘贴例完整 UI／原生恢复仍受既有原件边界限制，未执行模型发送动作不等于 provider 侧零调用证明。[三项核验](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run84.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run84-usage-first-independent-read.json)
- `check:e2e` 通过（159 场景文件、135 lint 样例、64 层间边、17 结构样例）；当前生产源码与第 82 轮完整编译应用逐字节匹配，未重复空编译。8,901 项源码、12,378 项运行输入、1,025 项工件及四个真实加载指纹前后一致。单 licensed Profile／Electron／worker，82.0 秒，零跳过、重试、失败和 worker 错误，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出并核已知原 PID 消失；Matcha App Server 有 graceful owner 回执，未独立查 PID。Job0、无强停、Profile 锁释放，未改生产源码。[实机](../.cache/e2e-workspace-tab-drag-20261124/run84-command.log)／[执行核验](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run84.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run84-native-exit.json)
- 第 83 轮在打开匹配任务时失败：测试 CSS 定位器把标题换行编码为反斜杠 n，实际行标题包含真正换行；此前 8 处搜索观察通过，固定后两项未执行。只将点击定位改为精确 Run UUID 后缀，标签和完整标题核验不变；失败轮 4 个原生调用、两个会话删除、原现场恢复及正常退出均独立核实，13 份失败报告保留。第 84 轮离线核验首遍又错误地要求事件描述展开 notes 选择器；修正为原始步骤加同轮 notes 实值对照，三份原件 SHA 不变，派生首败保留，未重跑应用或改断言。[实机首败](../.cache/e2e-workspace-tab-drag-20261124/run83-team-run-search-failure.json)／[失败轮退出](../.cache/e2e-workspace-tab-drag-20261124/run83-native-exit.json)／[派生首败](../.cache/e2e-workspace-tab-drag-20261124/business-team-run-search-run84-first-derivation.json)

## 2026-11-25：团队会话搜索控件通过，真实任务筛选仍待验

- **第 82 轮实机 4/4。** 新增团队模式搜索框的打开、输入、纯空格、清空、Escape 归还焦点、重开与按钮关闭；7 份原始快照独立核对，原聊天、原生目录、分组、模式及侧栏显隐恢复。专用 Profile 当前 Renderer 团队集合为空，未调用任何 Team 的 Run 列表；这不证明原生全局不存在团队，也不能算真实任务 label 匹配、排序或打开通过。本轮不创建 Team／Run、不执行模型发送。[场景](../src/scenarios/licensed/team-search-controls.spec.ts)／[独立核验](../.cache/e2e-workspace-tab-drag-20261124/business-team-search-controls-run82.json)／[画面](../.cache/e2e-workspace-tab-drag-20261124/run82/shared-electron-0/team-search-controls-whitespace.png)
- 固定三项同轮通过：默认 `personal/gpt-6-luna`、无 fallback，目录及路由前后相同；混合粘贴 111 字节／SHA、原暂存与草稿保持。看板 17 处统计、日期窗、分组和分页独立复算，页面实际响应 29／3／29；OpenClaw 本轮 coverage 为 `reported`，Matcha 为 `observed`，不沿用旧轮 coverage 结论。首个原生回复后 45ms 页面收到数据，390ms 后才独立读取，未观察补读；历史首包少计、cacheStatus 和补读耗尽仍开放。固定粘贴例完整 UI／原生恢复仍只有运行时断言；零消息字段不是 provider 侧零调用证明。[三项核验](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run82.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run82-usage-first-independent-read.json)
- `check:e2e` 通过（158 场景文件、135 lint 样例、64 层间边、17 结构样例）。Host 重新执行有界 Cargo 构建，桌面与 SDK 的 2,067 项输入、Matcha 工件逐字节匹配才复用；最终完整应用冻结 8,899 项源码、12,378 项运行输入（含 OpenClaw 包文件）、1,025 项工件和四个实际加载指纹，本轮前后相同。单专用 licensed Profile／Electron／worker，80.9 秒，零跳过、重试、失败和 worker 错误；9 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出并独立核已知 PID 消失，Matcha App Server 有同轮 graceful owner 回执，未独立查其 PID；Job0、无强停、Profile 锁释放。未修改生产源码。[组装](../.cache/e2e-workspace-tab-drag-20261124/build-run82/assembly.json)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run82-command.log)／[执行核验](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run82.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run82-native-exit.json)
- 第 77、78 轮因共享 Cargo 占用拒绝启动，第 79 轮限时等待仍未释放，均未执行场景。第 80 轮实际启动后 OpenClaw 三次以 1 退出，原生日志为 `ERR_MODULE_NOT_FOUND`；E2E 隔离包遗漏 pnpm 兄弟依赖布局，业务场景均未执行。保留旧应用、失败报告和原生退出事实，未把 Electron 正常退出算整轮通过。第 81 轮组装又检测到共享 OpenClaw 两项文件变化而中止；逐字节核对已与独立补丁副本相同，随后第 82 轮按当前原包依赖布局及完整输入重新组装。没有改产品、绕门禁或重写失败结果。[占用](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-launch-run77.json)／[限时等待](../.cache/e2e-workspace-tab-drag-20261124/wait-for-peer-build-run79.json)／[启动失败原件](../.cache/e2e-workspace-tab-drag-20261124/run80-startup-failure.json)／[失败轮报告](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run80.json)／[失败进程释放](../.cache/e2e-workspace-tab-drag-20261124/run80-failed-openclaw-release.json)

## 2026-11-25：聊天会话侧栏添加 Agent 入口与返回恢复通过

- **第 76 轮实机 4/4，新增侧栏添加入口。** 从会话侧栏点击「添加 Agent」，直接进入真实管理页，默认「我的 Agent」激活、空搜索、网格与新增按钮可用，创建弹窗为 0。实际显示 OpenClaw 两个 Agent，与同轮原生目录身份和名称逐项一致；从 Chat 导航返回后，原 disclosure、选中会话、草稿、可见行、模式和侧栏显隐均恢复。双端 Agent／会话目录（本次返回 100／3 条）、路由、display 和 avatar 前后相同，新增 Agent 修改调用集合为空。只验 Agent 模式入口，不外推 Team 创建入口或管理页两个运行时均点击过。[场景](../src/scenarios/licensed/session-add-agent.spec.ts)／[独立业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-session-add-agent-run76.json)／[实际目录画面](../.cache/e2e-workspace-tab-drag-20261124/run76/shared-electron-0/agent-directory-openclaw-sidebar-entry.png)
- 固定模型菜单、文本附件混合粘贴和用量看板同轮通过。混合文件精确 111 字节／SHA、原有暂存与草稿保持；看板 17 处从原始 payload 独立复算，实际页面响应 29／3／29。首个原生回复后 52ms 页面收到数据，再过 493ms 才独立读取，本轮未观察补读；历史首包少计、cacheStatus 和补读耗尽仍开放。未执行模型发送 UI 动作，不把元数据当 provider 侧零调用证明；固定粘贴例完整 UI／原生恢复仍只有运行时断言。[三项核验](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run76.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run76-usage-first-independent-read.json)
- `check:e2e` 通过（157 场景文件、135 lint 样例、64 层间边、17 结构样例）。第 75 轮预检发现团队侧栏源码变化，拒绝旧应用，未启动 Electron；随后隔离重编桌面与 SDK，2,402 项 Host 输入及 Matcha 的 577 项工件匹配才复用。第 76 轮 8,897 项源码、2,401 项运行输入、1,025 项工件和四个实际加载指纹前后一致。单专用 licensed Profile／Electron／worker，104.6 秒，零跳过、重试、失败或 worker 错误；10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出、已知原 PID 消失；Matcha App Server 有同轮 graceful owner 回执，未独立查 PID。Job0、无强停、锁释放。仅改 E2E，未改生产。[旧应用拒绝](../.cache/e2e-workspace-tab-drag-20261124/preflight-run75.json)／[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run76/assembly.json)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run76-command.log)／[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run76.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run76-native-exit.json)
- 离线核验器先因原生可空名称假设错误报错，随后又因根 PageElements 的 Serenity 描述匹配错误漏掉一项已通过的弹窗计数断言；两份派生首败均保留。仅修核验器，原始三份证据摘要一致，没有重跑应用或放宽断言。[可空名称首败](../.cache/e2e-workspace-tab-drag-20261124/business-session-add-agent-run76-first-derivation-error.json)／[集合描述首败](../.cache/e2e-workspace-tab-drag-20261124/business-session-add-agent-run76-first-derived-result.json)

## 2026-11-25：空 Matcha 会话分组与原界面恢复同轮通过

- **第 74 轮实机 4/4，空分组独立验收通过。** 本轮唯一 Agent 的原生 UUID 与完整名称相符；所属分组从收起展开，空态 1、会话行 0、「全部删除（0）」计数为 0，同时满足 `aria-disabled=true` 与不可用断言；Escape 后菜单和弹窗均为 0，焦点回到同一操作按钮。最终重读调用集合只有该 UUID 的 create/delete，与两份同次成功回执全字段一致；工作区及 UUID 父目录消失，双端公开目录 100／3 条、路由、其他 Agent、display 和 avatar 恢复。新增保存的原始前后快照逐字段相同，包括 disclosures、选中会话、输入框及可见行；另核原 Agent／团队模式与侧栏显隐。两张实机截图只佐证管理卡片 2→1，不冒充空态菜单截图。[独立业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-session-empty-group-run74.json)／[恢复前后原件](../.cache/e2e-workspace-tab-drag-20261124/run74/shared-electron-0/session-search.json)
- 固定三项同轮通过：模型路由和双端目录前后相同，混合粘贴精确 111 字节／SHA、原有 3 项暂存与草稿保持，看板 17 处原始数据独立对账、实际页面响应 29／3／29。首个网关回复后 52ms 到页面，再过 343ms 才独立读回；未观察补读，历史首包少计／cacheStatus／补读耗尽仍开放。无模型发送 UI 动作，不宣称 provider 侧零调用；固定粘贴例的完整 UI／原生恢复仍受其原始记录边界限制。[三项核验](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run74.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run74-usage-first-independent-read.json)
- `check:e2e` 通过（156 场景文件、135 lint 样例、64 层间边、17 结构样例）。第 73 轮编译的完整应用仍匹配当前生产源码；8,895 项源码、2,401 项运行输入、1,025 项工件及四个真实加载指纹在本轮前后无漂移。单专用 licensed Profile／Electron／worker，90.1 秒，零跳过、重试、失败或 worker 错误，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出并独立核原 PID 消失；Matcha App Server 有同轮 graceful owner 回执，未独立查 PID。Job0、无强停、锁释放。仅补原测试的恢复证据与最终调用核对，未改生产。[实机](../.cache/e2e-workspace-tab-drag-20261124/run74-command.log#L4-L13)／[执行核验](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run74.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run74-native-exit.json)
- 本轮离线复算器首遍错误地按未解析的 notes 表达式匹配断言名，而 Serenity 保存的是解析后的字面值，导致模式／显隐匹配为空；原始实机断言均成功。修正为与同轮便签的实际值精确比较，原始证据 SHA 不变，首次派生失败文件保留。不以此重新启动应用，也未放宽场景断言。[首次派生结果](../.cache/e2e-workspace-tab-drag-20261124/business-session-empty-group-run74-first-derivation.json)

## 2026-11-25：空 Matcha 会话分组实机通过，原界面恢复证据待补验

- **第 73 轮实机 4/4；空分组核心行为通过，暂不记完整验收。** 真实 UI 创建本轮独有 Matcha Agent，精确分组展开后空态 1、会话行 0、「全部删除（0）」不可用；Escape 后菜单和弹窗集合均为 0，焦点回到同一操作按钮。同次 create/delete 两份原生成功回执匹配 UUID；双端公开目录始终 100／3 条、路由及其他 Agent 不变，托管工作区已删除。但原 disclosure、选中会话、输入框及可见行前后快照未保存，最终调用集合也未再读；不能用恢复成功标志代替独立核验。已在原 Ability 补存完整恢复快照及最终调用集合，待后续实机复验，不修改生产行为。[场景](../src/scenarios/licensed/session-empty-group.spec.ts)／[本轮业务事实及缺证据项](../.cache/e2e-workspace-tab-drag-20261124/business-session-empty-group-run73.json)
- 模型菜单、混合粘贴、用量看板同轮通过。看板 17 处统计、日期窗、分组、分页和 coverage 从原始 payload 独立复算，实际页面响应 29／3／29 条，未用独立后读替换首包；首个网关回复后 36ms 到页面，再过 415ms 才独立读回，本轮未观察补读。原独立核验脚本依赖的旧缓存文件缺失，已改为离线复算；Question 与本轮及仍保留的第 67 轮冻结摘要相同，不声称恢复了更早缺失基线。混合文件 111 字节及 SHA、原有 3 项暂存和草稿已重算，原生目录及完整 UI 恢复仍是运行时断言，未另存前后 payload。未观察模型发送 UI 动作，不把写死计数字段当 provider 侧零调用证明；历史看板少计、首包 cacheStatus 及补读耗尽缺口继续开放。[三项核验](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run73.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run73-usage-first-independent-read.json)
- `check:e2e` 通过（156 场景文件）；第 73 轮在隔离目录重编桌面和 SDK，Host 的 2,402 项输入及 Matcha 的 577 项工件匹配才复用。8,895 项源码、2,401 项运行输入、1,025 项工件和四个真实加载指纹前后无漂移。单专用 licensed Profile／Electron／worker，100.3 秒，零跳过、重试或 worker 错误，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，原 PID 消失；Matcha App Server 有同轮 graceful owner 回执，未独立查 PID。Job0、无强停、锁释放。[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run73/assembly.json)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run73-command.log#L4-L13)／[执行核验](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run73.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run73-native-exit.json)
- 第 70、71 轮仍遇到同一 peer Cargo 构建，未抢占。其自然退出后，第 71 轮静态检查通过，但预检发现三项 Teams 生产源码变化，正确拒绝旧应用，未启动 Electron。第 72 轮隔离构建遗漏 Git ignored 的既有 IAB guard 两项资源，复制时 ENOENT，未组装或启动应用；原失败日志保留。第 73 轮只修隔离 staging 清单，再正常构建成功，没有放宽门禁。[第 70 轮占用](../.cache/e2e-workspace-tab-drag-20261124/wait-for-peer-build-run70.json)／[第 71 轮预检](../.cache/e2e-workspace-tab-drag-20261124/preflight-run71.json)／[第 72 轮构建失败](../.cache/e2e-workspace-tab-drag-20261124/build-run72/build-desktop.log)

## 2026-11-25：空 Matcha 会话分组已补场景，实机待构建空闲

- 新增[场景](../src/scenarios/licensed/session-empty-group.spec.ts#L6-L17)：只创建并清理本轮独有的 Matcha Agent，验证分组空态、「全部删除（0）」不可用、Escape 关闭后焦点返回，并对照原生目录及路由；不提交任何会话删除。第 68 轮启动前发现另一项 Cargo 构建及其 rustc 子进程仍在运行，未进入静态检查或启动 Electron。[首次占用](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-before-static-run68.json)
- 第 69 轮准备时，最新完整应用的生产源码及运行输入同构建记录一致，专用 Profile 未占用；限时等待后仍是同一 Cargo 进程在编译，未终止或抢占。新增场景与模型菜单、混合粘贴、用量看板三项均未执行，不计通过。未改生产代码。[占用复核](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-before-resume-run69.json)／[等待结果](../.cache/e2e-workspace-tab-drag-20261124/wait-for-peer-build-run69.json)

## 2026-11-25：收起当前 Matcha 会话分组不丢历史，回车恢复原选中行

- **第 67 轮实机 4/4，新增会话分组收起与键盘展开。** 先从普通 Matcha 分组打开一个既有会话，再点击同一分组收起，按一次回车展开。行数 3→0→3，恢复完全相同的行及选中会话，两次操作的焦点都在分组按钮。收起期间同一条历史消息保持可见，逐阶段核对正文和公开原生历史不变；打开会话的同次 `sessions.load` 原生 200 与页面身份、消息 ID 摘要和正文吻合。最后恢复原空草稿、分组及显隐，双端原生目录和路由不变。只验普通窗口的 Matcha 分组，不覆盖其他运行时或重载后保持展开。[场景](../src/scenarios/licensed/session-group-disclosure.spec.ts)／[独立业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-session-group-disclosure-run67.json)
- 模型菜单、混合粘贴和用量看板同轮通过，无模型消息；看板 29／3／29 条、17 处对账一致。首个网关回复后 37ms 到页面，再过 431ms 开始独立读回；本轮未观察到补读，不关闭历史少计或补读耗尽缺口。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run67.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run67-usage-first-independent-read.json)
- `check:e2e` 通过（155 场景文件）。第 64 轮编译的完整应用仍匹配当前生产源码；630 项测试输入、8,894 项源码、2,401 项运行输入、1,025 项工件及四个实际加载指纹一致。单专用 licensed Profile／Electron／worker，76.4 秒，零跳过、重试或 worker 错误；10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出并独立核对原 PID 消失；Matcha App Server 有同轮正常退出回执，未独立查 PID。Job0、无强停、专用锁已释放。未改生产代码。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run67.log#L9-L14)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run67-command.log#L4-L13)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run67.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run67-native-exit.json)

## 2026-11-25：取消 Matcha 批量删除确认实机通过

- **第 66 轮实机 4/4，新增验证两种取消方式。** 菜单和确认描述均显示 3 条，与独立重算的合资格 Matcha 会话数相等。确认默认聚焦「取消」；分别点击取消和按 Escape 后，弹窗与菜单均关闭，焦点回到同一分组按钮。两次取消后分别核对双端目录（本次返回 100／3 条）、默认路由和聊天状态不变，最终恢复原列表。未提交删除，不覆盖实际批删、其他 Agent 或零可删除项。[场景](../src/scenarios/licensed/session-batch-cancel.spec.ts)／[独立业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-session-batch-cancel-run66.json)
- 模型菜单、混合粘贴和用量看板同轮通过，无模型消息。看板 29／3／29 条、17 处一致，首个网关回复后 38ms 到页面，410ms 后开始独立读回。本轮未观察到补读，不关闭历史少计或补读耗尽缺口。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run66.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run66-usage-first-independent-read.json)
- `check:e2e` 通过（154 场景文件）。第 64 轮编译的完整应用仍匹配，629 项测试输入、8,893 项源码、2,401 项运行输入、1,025 项工件及四个实际加载指纹一致。单专用 licensed Profile／Electron／worker，81.6 秒，零跳过、重试或 worker 错误，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，已知原 PID 消失；Matcha App Server 有同轮正常退出回执，未独立查 PID。Job0、无强停、专用锁已释放。未改生产代码。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run66.log#L9-L14)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run66-command.log#L4-L13)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run66.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run66-native-exit.json)

## 2026-11-25：从会话搜索结果打开既有历史实机通过

- **第 65 轮实机 4/4，新增验证从搜索结果打开会话。** Matcha 分组 3 条筛到 1 条，点击结果后同次原生 `sessions.load` 返回 200；独立核对完整会话身份的日志摘要、原生用户消息 ID／正文与实际页面。按 Escape 关闭搜索，焦点回搜索按钮、列表恢复 3 条，同一会话和消息仍显示。最后恢复原空草稿、组展开及显隐，公开历史、双端会话目录和默认路由不变。不外推到团队、OpenClaw 或全部历史正文。[场景](../src/scenarios/licensed/session-search-open.spec.ts)／[独立业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-session-search-open-run65.json)
- 模型菜单、文本附件混合粘贴（111 字节）和用量看板同轮通过，无模型消息。看板 29／3／29 条、17 处与原生读回一致；首个网关回复后 43ms 页面收到数据，独立读回再晚 270ms 开始。本轮未触发补读，不能据此结案历史少计；补读耗尽仍未覆盖。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run65.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run65-usage-first-independent-read.json)
- `check:e2e` 通过（153 场景文件）。使用第 64 轮新编译的完整应用，628 项测试输入、8,892 项源文件、2,401 项运行输入、1,025 项工件及四个实际加载指纹一致。单专用 licensed Profile／Electron／worker，83.0 秒，零跳过、重试或 worker 错误，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同轮正常退出回执；已知原 PID 消失、Job0、无强停、专用锁释放。未改生产代码。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run65.log#L9-L14)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run65-command.log#L4-L13)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run65.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run65-native-exit.json)

## 2026-11-25：从会话搜索结果打开既有历史，前两轮未启动

- 新增[场景](../src/scenarios/licensed/session-search-open.spec.ts)：按现有普通 Matcha 会话标题筛选，点击结果后对照该会话原生历史；关闭搜索后原列表恢复、已选会话和原消息仍在，最后恢复原空草稿。只读历史，不发送或改会话。第 63 轮 `check:e2e` 通过（153 场景文件），但启动前发现团队运行图和运行标签两个源码输入变化，未使用旧应用启动。新场景与固定三项均未运行；保留预检原件，未改生产。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run63.log#L9-L14)／[预检](../.cache/e2e-workspace-tab-drag-20261124/preflight-run63.json#L26-L40)
- 第 64 轮隔离重编桌面和 SDK 成功，复核 2,402 项原生输入一致后复用原生工件。`check:e2e` 和启动前源码、运行输入及完整工件核对均通过；但最终占用检查发现另一项 Cargo 构建正在运行，未启动 Electron，新场景和固定三项均未执行。专用 Profile 未占用，未中断其他构建或改生产代码。[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run64/assembly.json)／[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run64.log#L9-L14)／[预检](../.cache/e2e-workspace-tab-drag-20261124/preflight-run64.json)／[占用记录](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-launch-run64.json#L7-L27)

## 2026-11-25：从聊天输入框用 Shift+Tab 到达会话列表分隔条

- **第 62 轮实机 4/4，新增验证反向 Tab 可达。** 先确认聊天输入框有焦点，只按一次 `Shift+Tab` 就到达分隔条，实际宽度、ARIA 值和保存值仍为 200px，随后才按 Home 和方向键。保存 216px 后重载，新文档无需再调宽即显示 216px；拖回 200px 时未替换新文档的输入框，随后恢复原草稿。双端原生会话返回（100／3 条）及模型路由逐项一致。本轮只验证普通窗口中从已聚焦输入框出发的反向 Tab，不外推到正向 Tab、收起后的焦点顺序或应用重启。[场景](../src/scenarios/licensed/chat-sessions-resize.spec.ts)／[实际按键与焦点](../.cache/e2e-workspace-tab-drag-20261124/run62/serenity/7fdb0016243fa4e60484-e3ce436a1b9ff375f8c5-da39a3ee5e-0-0/events.ndjson#L27-L62)／[独立核验](../.cache/e2e-workspace-tab-drag-20261124/business-sessions-tab-run62.json)
- 模型菜单、混合粘贴和用量看板同轮通过，无模型消息。看板实际返回 29／3／29 条，17 处与独立原生读回一致；首个网关回复后 45ms 页面收到数据，再过 388ms 开始独立读回。本轮未触发补读，不关闭历史少计或补读耗尽缺口。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run62.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run62-usage-first-independent-read.json)
- `check:e2e` 通过（152 场景文件）。复核 627 项测试输入、8,891 项源文件、2,401 项运行输入、1,025 项工件和四个加载指纹，沿用匹配的第 61 轮完整应用。单专用 licensed Profile／Electron／worker，84.5 秒，零跳过、重试或 worker 错误，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同轮正常退出回执；已知原 PID 消失、Job0、无强停、专用锁释放。未改生产代码。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run62.log#L9-L14)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run62-command.log#L4-L13)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run62.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run62-native-exit.json)

## 2026-11-25：手动收起会话列表，重载仍收起，展开恢复原宽

- **第 61 轮实机 4/4，新增验证手动显隐跨重载。** 点击标题栏收起后，会话列和分隔条宽度归零，聊天主区从 890px 扩到 1096px；新文档未再点击就仍收起，`aria-expanded=false`。通过标题栏展开后恢复 200px，保存的宽度始终未变。每次切换保留当前文档里的输入框；最终恢复原草稿和显隐，双端原生会话返回（100／3 条）及默认模型路由逐项一致。只验普通窗口、最初为展开的分支，不外推到跨进程重启或窄窗。[场景](../src/scenarios/licensed/chat-sessions-visibility.spec.ts)／[原始布局](../.cache/e2e-workspace-tab-drag-20261124/run61/shared-electron-0/chat-sessions-visibility.json)／[独立业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-sessions-visibility-run61.json)
- 模型菜单、混合粘贴和用量看板同轮通过，无模型消息。**看板本轮实际触发补读**：同一连接两个不同请求，首包后约 531ms 发第二次，第二包后 37ms 页面收到 29 条，独立读回再晚 268ms 开始。实际返回 29／3／29 条，17 处对账一致。未取得首包状态、条数或缺项，历史少计和补读耗尽仍未结案。[三项核验](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run61.json)／[补读时序](../.cache/e2e-workspace-tab-drag-20261124/run61-usage-first-independent-read.json)
- `check:e2e` 通过（152 场景文件），新编译桌面及 SDK，匹配 2,402 项原生输入后复用原生工件；627 项测试输入、8,891 项源文件、2,401 项运行输入、1,025 项工件及四个加载指纹一致。单专用 licensed Profile／Electron／worker，86.1 秒，零跳过、重试或 worker 错误；10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同轮正常退出回执；已知原 PID 消失、Job0、无强停、专用锁释放。未改生产代码。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run61.log#L9-L14)／[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run61/assembly.json)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run61-command.log#L4-L13)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run61.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run61-native-exit.json)

## 2026-11-25：手动收起会话列表的重载用例前两轮未启动

- 新增[独立场景](../src/scenarios/licensed/chat-sessions-visibility.spec.ts)：经标题栏手动收起，重载后仍收起、聊天可用，再展开应保留原宽度；最后恢复原草稿和显隐，核对两端原生会话及模型路由。第 59 轮 `check:e2e` 通过（152 场景文件），但冻结后 [Chat 源码变化](../.cache/e2e-workspace-tab-drag-20261124/build-run59/source-check-before-desktop.json)，桌面编译、Electron 和固定三项均未启动。不计实机通过，未改生产代码。[静态检查](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run59.log#L9-L14)

- 第 60 轮 `check:e2e` 通过。预检时已有原生构建占用，E 盘当时剩余约 1.75 GiB，低于桌面构建 2 GiB 保留线。未并行编译、未启动 Electron；专用 Profile 未占用。[静态检查](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run60.log#L9-L14)／[构建前资源记录](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-before-build-run60.json)

## 2026-11-25：会话列表重载保宽实机通过

- **第 58 轮实机 4/4，新增验证重载保宽。** 在宽度原为 200px 的窗口以真实按键保存 216px；独立核对重载确实创建新文档，新文档未再调宽即显示 216px，实际列宽、ARIA 和本地保存值一致。随后拖回原 200px，期间未替换同一新文档的输入框；经侧栏恢复原 Matcha 空草稿。前后完整聊天状态、默认模型路由和两端原生会话返回（100／3 条）一致。不外推到应用重启、窄窗、Tab 导航或自动恢复 Agent 选择。[场景](../src/scenarios/licensed/chat-sessions-resize.spec.ts)／[原始布局](../.cache/e2e-workspace-tab-drag-20261124/run58/shared-electron-0/chat-sessions-resize.json)／[独立业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-sessions-reload-run58.json)
- 模型菜单、混合粘贴和用量看板同轮通过，未发送模型消息。看板实际返回 29／3／29 条，17 处对账一致；首个网关回复后 38ms 到页面，未触发补读，不关闭历史少计或补读耗尽。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run58.json)／[用量时序](../.cache/e2e-workspace-tab-drag-20261124/run58-usage-reread-verification.json)
- `check:e2e` 通过。新编译桌面与 SDK，2,402 项原生 Host 输入一致才复用已验证工件；626 项测试输入、8,890 项工作树文件、2,401 项运行输入、1,025 项工件及四个实际加载指纹核对一致。专用 licensed Profile／单 Electron／单 worker，81.7 秒，零跳过、重试或 worker 错误。10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同轮正常退出回执；已知原 PID 已消失、Job0、无强停、专用锁释放。未改生产代码。[静态检查](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run58.log#L9-L14)／[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run58/assembly.json)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run58-command.log#L4-L13)／[执行核对](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run58.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run58-native-exit.json)

## 2026-11-25：会话列表重载后显示新宽度，首轮恢复检查失败

- **第 57 轮实机 1 通过／1 失败／2 未运行。** 真实按键保存 216px；新文档未再调宽就显示 216px，随后拖回原 200px。独立核对实际宽度、已存值、模型路由及两端会话返回（100／3 条）均正确。失败只在收尾：重载进入 OpenClaw 空草稿，未通过 UI 恢复原 Matcha 空草稿。保留原断言；测试收尾现改为先核拖宽未替换输入框，再经原有侧栏动作恢复空草稿，最后仍逐项核原布局、聊天及原生清单。改后尚未实跑。[首败](../.cache/e2e-workspace-tab-drag-20261124/run57-command.log#L6-L24)／[独立事实](../.cache/e2e-workspace-tab-drag-20261124/failure-sessions-reload-run57.json)
- 启动前源码和完整工件匹配、四个实际加载指纹一致；运行期间另有团队模块 4 个源文件变化，整轮不计验收通过。只有模型菜单返回通过，混合粘贴和看板因首败未运行，无新增用量补读证据。13 份报告归档；Electron、Host、OpenClaw 正常退出，Matcha App Server 有同轮正常退出回执；已知原 PID 消失，Job0、无强停，专用锁释放。未改生产代码。[执行核对](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run57.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run57-native-exit.json)

## 2026-11-25：会话列表重载保宽实机受阻

- 第 51–54 轮未启动 Electron：第 51 轮发现旧工件与源码不同；第 52 轮发现两个清单对同一源码的哈希不一致；第 53 轮桌面编译通过，但聊天源码在组装前变化；第 54 轮完整组装后，启动预检又发现团队模块 5 个源文件已变化。[第 51 轮预检](../.cache/e2e-workspace-tab-drag-20261124/preflight-run51.json#L36-L55)／[第 52 轮清单差异](../.cache/e2e-workspace-tab-drag-20261124/build-run52/source-check-before-desktop.json)／[第 53 轮编译后差异](../.cache/e2e-workspace-tab-drag-20261124/build-run53/source-check-after-desktop.json)／[第 54 轮启动预检](../.cache/e2e-workspace-tab-drag-20261124/preflight-run54.json#L26-L44)
- 第 55 轮 `check:e2e` 通过，冻结的 626 项测试输入未变。新版本的 Renderer 编译失败：[团队运行面板](../../src/plugins/teams/chat/TeamGraphRuntimePanel.tsx#L23) 引用了审批组件未导出的 `TeamApprovalDrafts`，报错的两份源码与当前工作树一致。构建退出 1，Job0、无强停；未组装完整应用、未启动 Electron、未占用专用 Profile。重载保宽与固定三项本轮未运行，看板历史少计和补读耗尽仍未验收；未改生产代码。[静态检查](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run55.log#L9-L14)／[首个编译错误](../.cache/e2e-workspace-tab-drag-20261124/build-run55/build-desktop.log#L89-L98)／[构建退出](../.cache/e2e-workspace-tab-drag-20261124/build-run55/build-desktop-result.json)

- 第 56 轮 `check:e2e` 通过；源码更新后重编，Renderer 因 [团队画布重复声明 `canonicalPositions`](../../src/plugins/teams/pages/TeamRunGraphCanvas.tsx#L1053) 失败。失败输入与当时工作树一致，构建退出 1、Job0、无强停；未组装完整应用或启动 Electron，不计任何实机通过。保留原错误，未改生产代码。[静态检查](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run56.log#L9-L14)／[编译原件](../.cache/e2e-workspace-tab-drag-20261124/build-run56/build-desktop.log#L89-L101)／[构建退出](../.cache/e2e-workspace-tab-drag-20261124/build-run56/build-desktop-result.json)

## 2026-11-25：会话列表键盘调宽实机通过

- **第五十轮实机 4/4，新增 1 项。** 右工作区关闭时，焦点留在会话列表分隔条；六次真实按键得到 200、200、216、420、420、404px，核对两端限位、16px 步进、实际列宽和本地保存值，聊天主区最窄 670px。最后用分隔条拖回原 200px，保留同一个聊天输入节点。独立比较前后当前聊天、模型路由和两端原生会话列表的完整返回（OpenClaw 100 条、Matcha Agent 3 条），均未变化。只验当前窗口键盘调宽和保存值，不外推窄窗、Tab 导航或重载后的宽度恢复。[场景](../src/scenarios/licensed/chat-sessions-resize.spec.ts)／[布局原件](../.cache/e2e-workspace-tab-drag-20261124/run50/shared-electron-0/chat-sessions-resize.json)／[独立业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-sessions-resize-run50.json)
- 模型菜单、混合粘贴、用量看板同轮通过，无模型消息。看板 29／3／29 条、17 处一致，首包后 44ms 到页面，未触发补读；历史少计和补读耗尽仍未验收。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run50.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run50-usage-reread-verification.json)
- 第四十八、四十九轮分别在 lint 和类型检查失败，应用未启动；保留[两次之一的 lint 日志](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run48.log#L11-L21)及[类型检查日志](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run49.log#L11-L16)。第五十轮 `check:e2e` 通过（151 场景文件），626 项测试输入、与源码匹配的完整工件及四个实际加载指纹已核验。单专用 licensed Profile／Electron／worker，81.6 秒，零跳过、重试或 worker 错误，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同轮正常退出回执；已知原 PID 消失、无强停、专用锁释放。未改生产代码。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run50.log#L9-L14)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run50-command.log#L4-L13)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run50.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run50-native-exit.json)

## 2026-11-25：关闭后台工作区目录页签不切换当前预览

- **第四十七轮实机 4/4，新增验证 1 个动作。** 从两份同名 TXT 的现有场景点击未选中目录页签的关闭按钮，只有目录页消失；两份文件的页签、面板标识及正文不变，仍显示晚班记录。随后关闭晚班页，回到早班记录。独立核对点击、原有两次 `stat`／两次正文读取和同 Agent 两次精确原件读回；关目录期间没有原生文件调用，整段无文件写入。原草稿、原生清单恢复，自有 Agent 及工作区已删除。两个文件页签仍显示同一标题，本轮不验证路径辨识或系统外开。[场景](../src/scenarios/licensed/workspace-file-identity.spec.ts)／[关闭后画面](../.cache/e2e-workspace-tab-drag-20261124/run47/shared-electron-0/workspace-file-identity-directory-closed.png)／[独立业务核验](../.cache/e2e-workspace-tab-drag-20261124/business-background-tab-run47.json)
- 模型菜单、混合粘贴、用量看板同轮通过，零模型消息。看板 29／3／29 条、17 处一致；首包后 36ms 到页面，未触发补读，不计历史少计或补读耗尽验收。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run47.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run47-usage-reread-verification.json)
- `check:e2e` 通过，625 项测试输入与源码、完整工件和四个实际加载指纹一致。单专用 licensed Profile／Electron／worker，100.4 秒，零跳过、重试或 worker 错误，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同轮正常退出回执；已知原 PID 消失、Job0、无强停、锁释放。未改生产代码。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run47.log#L9-L14)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run47-command.log#L4-L13)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run47.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run47-native-exit.json)

## 2026-11-25：工作区根目录外开取得真实 Shell 失败回执

- **第四十六轮实机 3 通过、1 失败、1 未执行。** 真实「在文件管理器中打开」只点击一次，只读观察 Renderer 原始调用返回 `Failed to open path`；IPC 链路记录 `ok` 只是有返回，未见新 Explorer 窗口。根目录原生读回 200、标记目录存在。该 Agent 的公开路径带 Windows 扩展前缀，去掉前缀才与磁盘路径一致；调用参数的普通路径比较失败，但本轮没有记录实参字符串，故尚未证实该前缀就是 Windows 拒绝原因，也不能外推到 TXT「系统打开」。未改生产、未改路径重发、未操作既有 Explorer 窗口。[原始返回与路径证据](../.cache/e2e-workspace-tab-drag-20261124/run46-folder-open-failure.json)／[实机失败](../.cache/e2e-workspace-tab-drag-20261124/run46-command.log#L9-L60)
- 模型菜单、混合粘贴、用量看板通过独立复核；工作区「＋」菜单因首败未执行。自有 Agent／目录已清理，原草稿与原生清单恢复，零模型消息。看板 29／3／29 条、17 处一致，首包后 36ms 到页面，无补读；历史少计及补读耗尽仍未验收。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run46.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run46-usage-reread-verification.json)
- `check:e2e` 通过；源码、完整工件和四个实际加载指纹一致，625 项测试输入冻结。单专用 licensed Profile／Electron／worker，107.3 秒，runner 退出 1，15 份原报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同轮正常退出回执；已知原 PID 消失、Job0、无强停、锁释放。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run46.log#L9-L14)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run46.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run46-native-exit.json)

## 2026-11-25：工作区「在文件管理器中打开」首轮未证实根目录外开

- **第四十五轮实机 4 通过、1 失败、1 未执行。** 点一次目录页「在文件管理器中打开」，`shell:openPath` 有 IPC 回执，但未观察到新 Explorer 窗口打开该 Agent 根目录；不把 IPC 返回当外开成功，不接管既有窗口。独立按同一 Agent 核验根目录返回 200 且含精确标记目录；这只证明根目录可读。工作区「＋」菜单回归因首败未执行。自有 Agent／目录均已清理，原草稿及原生清单恢复。[场景](../src/scenarios/licensed/workspace-folder-open.spec.ts)／[首败](../.cache/e2e-workspace-tab-drag-20261124/run45-command.log#L9-L26)／[窗口与原生回执](../.cache/e2e-workspace-tab-drag-20261124/run45-folder-open-first-failure.json)
- 「定位文件」同轮通过：Explorer 只选中原 TXT，测试窗口已关闭且独立复查句柄消失，原件与原生文件账无新增写入。模型菜单、混合粘贴和用量看板通过独立核对，零模型消息；看板 29／3／29 条、17 处一致，首包后 34ms 到页面，未触发补读。[定位文件回归](../.cache/e2e-workspace-tab-drag-20261124/run45-file-reveal-regression.json)／[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run45.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run45-usage-reread-verification.json)
- `check:e2e` 通过；源码、完整工件和四个加载指纹一致，624 项测试输入冻结。单专用 licensed Profile／Electron／worker，131.4 秒，runner 退出 1，15 份原报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同轮正常退出回执；已知原 PID 消失、Job0、无强停、锁释放。根目录外开与 TXT「系统打开」均未验收；两个按钮共用 `shell:openPath`，共同缺少系统结果不等于已定位共同根因。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run45.log#L9-L14)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run45.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run45-native-exit.json)

## 2026-11-25：TXT「系统打开」预启动观察仍未见记事本

- **第四十四轮实机 3 通过、1 失败、2 未执行。** 等 Windows 观察器就绪后只点一次「系统打开」。约 12 秒内 95 次采样未见同一会话的新记事本进程，不是候选路径过滤掉了已见进程。`shell:openPath` 的 IPC 已返回，但原件没有返回字符串；进程启动事件订阅被系统拒绝，轮询不能排除两次采样之间的短暂启动。本轮未证实打开、正文或编辑器正常关闭；「定位文件」和普通 TXT 因首败未执行。2,051 字节原件和预览不变，自有 Agent／目录已清理，原草稿及清单恢复。[实机首败](../.cache/e2e-workspace-tab-drag-20261124/run44-command.log#L9-L24)／[动作与原生观察核对](../.cache/e2e-workspace-tab-drag-20261124/run44-file-open-failure.json)
- 模型菜单、混合粘贴和用量看板通过独立核对，零模型消息。看板 29／3／29 条、17 处一致，首包后 40ms 回到页面，未触发补读；历史少计及补读耗尽仍未验收。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run44.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run44-usage-reread-verification.json)
- `check:e2e` 通过；源码、完整工件和四个加载指纹一致，623 项测试输入冻结。单专用 licensed Profile／Electron／worker，106.6 秒，runner 退出 1，15 份原报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同轮正常退出回执；已知原 PID 消失、Job0、无强停、锁释放。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run44.log#L9-L14)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run44.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run44-native-exit.json)

## 2026-11-25：TXT 预览「系统打开」首轮未证实编辑器打开

- **第四十三轮实机 3 通过、1 失败、2 未执行。** 点击一次真实「系统打开」，`shell:openPath` 有 IPC 回执；点击后观察窗口未匹配到该文件的记事本进程，未证实编辑器是否打开、显示正文或正常关闭。IPC 返回不等于系统打开成功，原件不足以区分未启动、短暂启动后退出或观察器漏报。「定位文件」与普通 TXT 回归因首败未执行。2,051 字节原件及预览未改写，自有 Agent／目录已删除，原草稿与原生清单恢复。[场景](../src/scenarios/licensed/workspace-file-open.spec.ts)／[首败](../.cache/e2e-workspace-tab-drag-20261124/run43-command.log#L9-L24)／[首败原件核对](../.cache/e2e-workspace-tab-drag-20261124/run43-file-open-first-failure.json)
- 模型菜单、混合粘贴和用量看板通过独立核对，零模型消息。看板 29／3／29 条、17 处一致，首包后 35ms 回到页面，未触发补读，不计历史少计或补读耗尽通过。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run43.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run43-usage-reread-verification.json)
- `check:e2e` 通过；本轮源码、完整工件及四个加载指纹一致，623 项测试输入已冻结。单专用 licensed Profile／Electron／worker，108.7 秒，runner 退出 1，15 份原报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同轮正常退出回执；原已知 PID 消失、Job0、无强停、专用锁释放。原件时间为 2026-11-24 UTC。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run43.log#L9-L14)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run43.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run43-native-exit.json)

## 2026-11-25：TXT 预览「定位文件」实机通过

- **第四十二轮新增 1 项、回归 4 项，实机 5/5。** 真实点击预览页眉「定位文件」，Windows Explorer 新开一扇可见窗口，在精确父目录中仅选中自有 TXT；核窗后只关闭该窗口，独立再查句柄已消失。预览正文和 2,051 字节原件不变，关闭预览后回到原目录。原生账两次列目录、一次 `stat`、两次 `readText`（首次预览和同 Agent 独立读回），无写入。不含「系统打开」或打开工作区根目录。[场景](../src/scenarios/licensed/workspace-file-reveal.spec.ts)／[原生选择原件](../.cache/e2e-workspace-tab-drag-20261124/run42/shared-electron-0/workspace-file-reveal.json)／[独立业务核对](../.cache/e2e-workspace-tab-drag-20261124/business-file-reveal-run42.json)
- 普通 TXT、模型菜单、文本附件混合粘贴、用量看板同轮通过。两个自有 Agent／目录已清理，原草稿与运行时清单恢复；零模型消息。看板 29／3／29 条、17 处一致，首个网关响应后 35ms 到页面，未触发补读；历史少计和补读耗尽仍未验收。[TXT 回归](../.cache/e2e-workspace-tab-drag-20261124/business-text-run42.json)／[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run42.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run42-usage-reread-verification.json)
- `check:e2e` 通过；源码、2,401 项运行输入、1,025 个工件与四个加载指纹一致。620 项测试输入冻结，单专用 licensed Profile／Electron／worker，116.0 秒，零跳过、重试和 worker 错误，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同轮正常退出回执；已知原 PID 消失、Job0、无强停、锁释放。原件时间为 2026-11-24 UTC。保留第四十一轮首败；独立核对命令的输入截断及断言标签引号误比均在原报告上复算，不改判据、不重跑。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run42.log#L9-L14)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run42-command.log#L4-L14)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run42.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run42-native-exit.json)

## 2026-11-25：TXT 预览「定位文件」首轮失败，未触发系统操作

- **第四十一轮实机 3 通过、1 失败、1 未执行。** TXT 页签已选中，但懒加载页眉还没挂载，测试对「定位文件」按钮的单次探测在 250ms 后失败。原轨迹在失败后约 18ms 已捕获同一活动面板中的可用按钮；按钮未点击，Explorer 选择未验证，后续普通 TXT 回归未执行。仅将测试改为等待真实按钮可用，修订版在第四十二轮通过。[首败](../.cache/e2e-workspace-tab-drag-20261124/run41-command.log#L9-L17)／[轨迹核对](../.cache/e2e-workspace-tab-drag-20261124/run41-file-reveal-first-failure.json)／[测试修正](../src/tasks/workspace-file-reveal.task.ts#L19-L21)
- 模型菜单、文本附件混合粘贴、用量看板均通过独立核对；看板 29／3／29 条、17 处一致，首个网关响应后 35ms 返回页面，未触发补读。自有 Agent／目录已清理，原草稿与原生清单恢复；零模型消息。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run41.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run41-usage-reread-verification.json)
- `check:e2e` 通过；源码、完整工件及四个加载指纹核对一致。单专用 licensed Profile／Electron／worker，92.5 秒，达首败上限后 runner 退出 1；15 份原报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同轮正常退出回执；已知原 PID 消失、Job0、无强停、专用锁已释放。原件时间为 2026-11-24 UTC。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run41.log#L9-L14)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run41.json)／[报告归档](../.cache/e2e-workspace-tab-drag-20261124/run41-report-archive.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run41-native-exit.json)

## 2026-11-25：从工作区树重新选择已在主区打开的 TXT

- **第四十轮新增 1 项、回归 4 项，实机 5/5**。把自有 TXT 移到主区并滚到页尾，切回聊天，再点击侧栏文件树的同一行。仍是原主区页签和原预览节点，正文及 1,008px 阅读位置不变，侧栏没有重复预览。关闭主区文件后回到聊天。独立核对同一 Agent、路径及 2,051 字节原件：重选只查一次文件元数据，不重读正文或写回；原生账共两次列目录、两次 `stat`、两次 `readText`（首次打开及独立读回）。仅验同文件仍开着时重选，不含关页重开、磁盘变更或系统打开。[场景](../src/scenarios/licensed/workspace-text-reselect.spec.ts)／[重选画面](../.cache/e2e-workspace-tab-drag-20261124/run40/shared-electron-0/workspace-text-reselect-reselected.png)／[独立业务核对](../.cache/e2e-workspace-tab-drag-20261124/business-text-reselect-run40.json)
- 原 TXT 预览、模型菜单、文本附件混合粘贴、用量看板同轮通过。两个自有 Agent／目录已清理，原草稿和运行时清单恢复；零模型消息。看板 29／3／29 条、17 处一致，首个网关回复后 39ms 返回页面，未触发补读；历史少计和补读耗尽仍未验收。[TXT 回归](../.cache/e2e-workspace-tab-drag-20261124/business-text-run40.json)／[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run40.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run40-usage-reread-verification.json)
- `check:e2e` 通过；完整应用与本轮生产源码一致，单专用 licensed Profile／Electron／worker，111.7 秒，无跳过、重试或 worker 错误。616 项冻结测试输入、8,880 项源码、2,401 项运行输入、1,025 个工件及四个加载指纹一致，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同次退出回执；已知原进程消失，Job0、无强停、专用锁释放。独立界面核验首次把抽象步骤标签当成完整路径，改用原步骤记录和路径笔记复算通过，未修改用例或重跑。原件时间为 2026-11-24 UTC。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run40.log#L9-L14)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run40-command.log#L4-L14)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run40.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run40-native-exit.json)

## 2026-11-25：从主区拖页签自动展开已收起的侧栏

- **第三十九轮新增 1 项、回归 6 项，实机 7/7**。先用快捷键把自有 TXT 移到主区，再收起侧栏。鼠标按住拖动时，右侧自动展开 640px 落点，原页签仍留主区；松手后才移到侧区并获得焦点。原预览未重建，正文与 380px 阅读位置不变。独立按 Agent、路径和时间窗确认 2,051 字节原件与原生读回一致：两次列目录、一次 `stat`、两次 `readText`（打开及独立读回），拖动不重读、不写回。仅覆盖当前窗口从主区拖入已收起的侧栏，不含系统文件拖放。[场景](../src/scenarios/licensed/workspace-tab-closed-side-drag.spec.ts)／[起拖前](../.cache/e2e-workspace-tab-drag-20261124/run39/shared-electron-0/workspace-tab-closed-side-drag-closed.png)／[按住时](../.cache/e2e-workspace-tab-drag-20261124/run39/shared-electron-0/workspace-tab-closed-side-drag-target-side.png)／[松手后](../.cache/e2e-workspace-tab-drag-20261124/run39/shared-electron-0/workspace-tab-closed-side-drag-side.png)／[独立业务核对](../.cache/e2e-workspace-tab-drag-20261124/business-closed-side-drag-run39.json)
- 普通双向拖放、全屏拖入与移出落点取消、模型菜单、文本附件混合粘贴、用量看板均通过；四个自有 Agent／目录已清理，原草稿及运行时清单恢复，零模型消息。看板 29／3／29 条、17 处核对一致，首个网关回复后 42ms 返回页面，未触发补读；历史少计和补读耗尽仍未验收。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run39.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run39-usage-reread-verification.json)
- `check:e2e` 通过；复用与本轮生产源码一致的完整应用，单专用 licensed Profile／Electron／worker，152.1 秒，无跳过、重试或 worker 错误。615 项冻结测试输入、8,879 项源码、2,401 项运行输入、1,025 个工件及四个加载指纹核对一致，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同次退出回执；已知原进程消失、Job0、无强停、专用锁释放。原件时间为 2026-11-24 UTC。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run39.log#L9-L14)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run39-command.log#L4-L16)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run39.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run39-native-exit.json)

## 2026-11-25：工作区子目录读取失败后，用提示里的刷新恢复

- **第三十八轮新增 1 项、回归 5 项，实机 6/6**。只在自有 Agent 的工作区把一个目录临时换成普通文件；从保留的目录行展开，真实页面显示同一路径及「工作区读取失败：不是文件夹」。磁盘还原后点提示里的「刷新」，原提示消失，重新展开能看到原 43 字节的「交接清单.txt」，没有打开正文。独立按 Agent 及路径核到原生 422→200、原文件指纹不变；原生六次列目录（页面四次、独立两次），无正文读写。仅验子目录路径类型变化，不含根目录故障、网络错误或外部文件管理器。[场景](../src/scenarios/licensed/workspace-directory-retry.spec.ts)／[错误截图](../.cache/e2e-workspace-tab-drag-20261124/run38/shared-electron-0/workspace-directory-retry-rejected.png)／[恢复截图](../.cache/e2e-workspace-tab-drag-20261124/run38/shared-electron-0/workspace-directory-retry-recovered.png)／[原生与业务核对](../.cache/e2e-workspace-tab-drag-20261124/business-directory-retry-run38.json)
- 手动刷新、目录展开和固定三项同轮复验通过；只清理三个自有 Agent／目录，恢复原草稿和运行时清单。零模型消息。看板 29／3／29 条、17 处核对一致，首包后 34ms 返回，未触发补读；历史少计和补读耗尽仍未验收。[目录回归与清理](../.cache/e2e-workspace-tab-drag-20261124/run38-directory-regressions.json)／[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run38.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run38-usage-reread-verification.json)
- `check:e2e` 通过；运行源码匹配的完整应用、单专用 licensed Profile／Electron／worker，131.3 秒，无跳过、重试或 worker 错误。614 项冻结测试输入、8,878 项源码、2,401 项运行输入、1,025 个工件及四个加载指纹一致，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同次退出回执；已知原进程消失，Job0、无强停、专用锁释放。原件时间为 2026-11-24 UTC。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run38.log#L9-L14)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run38-command.log#L4-L15)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run38.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run38-native-exit.json)

## 2026-11-25：工作区 TXT 阅读器即时切换与重开实机通过

- **第三十七轮新增 1 项、回归 6 项，实机 7/7**。在同一 TXT 页导入阅读器，当前页立即切换到插件；卸载时立即恢复内置。两次切换分别关闭重开，仍显示对应阅读器。独立比对五次页面正文、2,051 字节原件、同一 Agent 下的原生读回，以及 ZIP 摘要、安装回执与原生 bundle。原生账为两次列目录、三次 `stat`、六次 `readText`（三次打开、两次即时切换、一次独立回读），无文件写入。只卸载本次插件，原有三个插件、原草稿和 Agent 清单恢复。仅验 TXT，不含其他格式、系统文件选择框或沙箱边界。[场景](../src/scenarios/licensed/workspace-reader.spec.ts)／[插件实时预览](../.cache/e2e-workspace-tab-drag-20261124/run37/shared-electron-0/workspace-reader-installed-live.png)／[实时恢复内置](../.cache/e2e-workspace-tab-drag-20261124/run37/shared-electron-0/workspace-reader-removed-live.png)／[独立业务核对](../.cache/e2e-workspace-tab-drag-20261124/business-reader-run37.json)
- 第三十五轮漏导入，静态未通过、未启动应用。第三十六轮界面完成切换，但原断言漏算安装、卸载各一次即时重读，故场景失败、后续页签场景未执行。保留失败；补断言验证当前页确实切换，并逐次核对调用，不是放宽计数。[静态首败](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run35.log#L11-L16)／[实机首败](../.cache/e2e-workspace-tab-drag-20261124/run36-command.log#L11-L25)／[原生归因](../.cache/e2e-workspace-tab-drag-20261124/run36-reader-first-failure.json)
- 模型菜单、混合粘贴、用量看板，以及应用插件生命周期、更新恢复和工作区页签同轮回归通过，不计新增。零模型消息。看板 29／3／29 条、17 处核对一致，首包后 40ms 返回、未补读；历史少计与补读耗尽仍未结案。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run37.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run37-usage-reread-verification.json)
- `check:e2e` 通过。完整应用与本轮源码匹配，单专用 licensed Profile／Electron／worker，153.0 秒、无跳过、重试或 worker 错误。611 项冻结测试输入、8,875 项源码、2,401 项运行输入、1,025 个工件及四个实际加载指纹一致，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同次退出回执；已知原进程消失，Job0、无强停、专用锁释放。原件时间为 2026-11-24 UTC。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run37.log#L9-L14)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run37-command.log#L4-L16)／[工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run37.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run37-native-exit.json)

## 2026-11-25：工作区损坏 WAV 提示与同路径重开恢复实机通过

- **第三十四轮新增 1 项、回归 4 项，实机 5/5**。打开 21 字节损坏文件，原生读取成功、界面提示无法预览且没有播放器。关闭页签回到目录，在磁盘上仅替换本次自有文件；再点同一路径，六秒录音从 0 秒暂停起步，错误消失。独立解析 48,044 字节 WAV，与原生读回和播放器 Blob 指纹一致；关页后播放器消失、原 Blob URL 不再可读。原生账为两次列目录、两次 `stat`、四次二进制读取（页面和独立读回各两次），无原生文件写入。只验证手动关闭后重开，不代表自动重试或应用内修复文件。[场景](../src/scenarios/licensed/workspace-audio-recovery.spec.ts)／[损坏截图](../.cache/e2e-workspace-tab-drag-20261124/run34/shared-electron-0/workspace-audio-recovery-damaged.png)／[恢复截图](../.cache/e2e-workspace-tab-drag-20261124/run34/shared-electron-0/workspace-audio-recovery-reopened.png)／[界面、原件及原生账](../.cache/e2e-workspace-tab-drag-20261124/business-audio-recovery-run34.json)
- 正常 WAV 播放、暂停和关闭释放同轮独立回归，两个自有 Agent 与目录均已清理，原草稿和双运行时清单恢复；未调用模型。模型菜单、混合粘贴和用量看板通过；看板 29／3／29 条、17 处一致，首包后 36ms 返回，未触发补读，历史少计与补读耗尽仍未结案。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run34.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run34-usage-reread-verification.json)
- `check:e2e` 通过。源码匹配的完整应用、单专用 licensed Profile／Electron／worker，112.2 秒，无跳过、重试或 worker 错误。607 项冻结测试输入、8,871 项源码、2,401 项运行输入、1,025 个工件和四个加载指纹一致，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同次退出回执；已知原进程消失，Job0、无强停、专用锁释放。独立核对首次误把点击前记录时间等同于事件时间，相差 1ms；用原事件顺序复算通过，未修改场景断言或重跑。原件时间为 2026-11-24 UTC。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run34.log#L9-L14)／[实机原件](../.cache/e2e-workspace-tab-drag-20261124/run34-command.log#L4-L14)／[执行与工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run34.json)／[归档](../.cache/e2e-workspace-tab-drag-20261124/run34-report-archive.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run34-native-exit.json)

## 2026-11-25：工作区「＋」菜单取消和打开目录实机通过

- **第三十三轮新增 1 项、回归 3 项，实机 4/4**。按下方向键展开「＋」菜单，实测 8 个选项、焦点落在首项；Esc 关闭且焦点回到「＋」，没有新增页签。鼠标重开并选择「工作区」，当前 Agent 的目录成为唯一页签。界面路径与有明确 Agent 范围的原生列表、磁盘目录一致；原生仅在选择后列一次根目录，另一次是独立读回。已清理本次自有 Agent 与目录，恢复原草稿，无模型调用。仅验这个菜单入口，不含其他选项或溢出分页。[场景](../src/scenarios/licensed/workspace-launcher.spec.ts)／[界面与原生核对](../.cache/e2e-workspace-tab-drag-20261124/business-launcher-run33.json)
- 模型菜单、文本附件混合粘贴、用量看板同轮通过，不计新增。看板 29／3／29 条、17 处一致，首个网关回复后 37ms 页面收到数据，未触发补读；历史少计与补读耗尽仍未结案。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run33.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run33-usage-reread-verification.json)
- `check:e2e` 通过。使用与当前源码匹配的完整应用、单专用 licensed Profile／Electron／worker，95.2 秒，无跳过、重试或 worker 错误。606 项冻结测试输入、8,870 项源码、2,401 项运行输入、1,025 个工件和四个加载指纹一致，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同次退出回执；已知原进程消失，Job0、无强停、专用锁释放。原件时间为 2026-11-24 UTC。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run33.log#L9-L14)／[实机原件](../.cache/e2e-workspace-tab-drag-20261124/run33-command.log#L4-L13)／[执行与工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run33.json)／[归档](../.cache/e2e-workspace-tab-drag-20261124/run33-report-archive.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run33-native-exit.json)

## 2026-11-25：工作区 TXT 超过 50 MiB 的预览提示实机通过

- **第三十二轮新增 1 项、回归 3 项，实机 4/4**。点击 52,428,801 字节的「超限记录.txt」，页签显示超限提示及可用的「系统打开」「定位文件」按钮，不显示正文；关闭该页签后原目录重新选中。原生账为两次目录读取、点击后一次 `stat`、独立一次 `stat`，无正文读取或写入；原生大小、修改时间与磁盘元数据一致。仅清理本次自有 Agent 和工作区，原草稿与双运行时清单恢复，未调用模型。未点击外部操作，也未验恰好 50 MiB 或其他格式。[场景](../src/scenarios/licensed/workspace-preview-limit.spec.ts)／[截图](../.cache/e2e-workspace-tab-drag-20261124/run32/shared-electron-0/workspace-preview-limit.png)／[界面核对](../.cache/e2e-workspace-tab-drag-20261124/run32-preview-limit-ui-verification.json)／[原生核对](../.cache/e2e-workspace-tab-drag-20261124/business-preview-limit-run32.json)
- 模型菜单、文本附件混合粘贴、用量看板同轮通过，不计新增。看板 29／3／29 条、17 处一致，首个网关回复后 41ms 页面收到数据，本轮未触发补读；历史少计和补读耗尽仍未结案。[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run32.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run32-usage-reread-verification.json)
- 第三十一轮因测试有未用导入未启动 Electron，原日志保留。修正后 `check:e2e` 通过；使用与当轮源码匹配的完整应用、单专用 licensed Profile／Electron／worker，95.5 秒，无跳过、重试或 worker 错误。603 项测试输入、8,867 项源码、2,401 项运行输入、1,025 个工件和四个实际加载指纹一致，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同次退出回执；已知原进程均消失，Job0、无强停、专用锁释放。原件时间为 2026-11-24 UTC。[首轮静态失败](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run31.log#L13-L21)／[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run32.log#L9-L14)／[实机原件](../.cache/e2e-workspace-tab-drag-20261124/run32-command.log#L4-L13)／[执行与工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run32.json)／[归档](../.cache/e2e-workspace-tab-drag-20261124/run32-report-archive.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run32-native-exit.json)

## 2026-11-25：工作区嵌套目录展开、收起与空目录实机通过

- **第三十轮新增 1 项、回归 5 项，实机 6/6**。打开工作区后逐层展开「班次」，看到「交接清单.txt」；收起父目录再展开，原分支和文件行恢复，未重新请求目录。展开空目录后没有子项，且不再显示展开箭头。对照六次界面状态、两张截图和 29 字节测试原件；原生调用为页面四次列目录、独立三次列目录，无预览读取或文件写入。仅清理本次自有 Agent 和工作区，原草稿恢复，未调用模型。本项是浏览目录，不重复计文件预览或手动刷新。[场景](../src/scenarios/licensed/workspace-directory-tree.spec.ts)／[收起截图](../.cache/e2e-workspace-tab-drag-20261124/run30/shared-electron-0/workspace-directory-tree-folder-collapsed.png)／[空目录截图](../.cache/e2e-workspace-tab-drag-20261124/run30/shared-electron-0/workspace-directory-tree-empty-expanded.png)／[界面核对](../.cache/e2e-workspace-tab-drag-20261124/run30-directory-tree-ui-verification.json)／[原生账](../.cache/e2e-workspace-tab-drag-20261124/business-directory-tree-run30.json)
- CSV、原目录刷新、模型菜单、文本附件混合粘贴和用量看板同轮通过，不计新增。看板 29／3／29 条、17 处一致，首个网关回复后 43ms 页面收到数据，未触发补读；历史少计与补读耗尽仍未关闭。[CSV](../.cache/e2e-workspace-tab-drag-20261124/business-csv-run30.json)／[目录刷新](../.cache/e2e-workspace-tab-drag-20261124/business-directory-refresh-run30.json)／[固定三项](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run30.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run30-usage-reread-verification.json)
- 第二十九轮因新增测试的 TypeScript 语法错误未启动 Electron，保留原日志。修正后 `check:e2e` 通过；使用与当轮源码匹配的完整应用、单专用 licensed Profile／Electron／worker，138.5 秒，无跳过、重试或 worker 错误。600 项测试输入、8,864 项源码、2,401 项运行输入、1,025 个工件及四个加载指纹一致，10 份报告原样归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同次退出回执；已知原进程均消失，Job0、无强停、锁释放。原件时间为 2026-11-24 UTC。[首轮静态失败](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run29.log#L9-L16)／[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run30.log#L9-L14)／[实机原件](../.cache/e2e-workspace-tab-drag-20261124/run30-command.log#L4-L15)／[执行与工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run30.json)／[归档](../.cache/e2e-workspace-tab-drag-20261124/run30-report-archive.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run30-native-exit.json)

## 2026-11-25：全屏工作区拖出落点再松手实机通过

- **第二十八轮新增 1 项、回归 5 项，实机 6/6**。把同一已滚动预览拖到左半落点，再移到右半松手；高亮退去、松手后落点消失，窗口保持全屏，主区没有新页签。原预览仍在侧区选中，正文与 380px 阅读位置不变。独立核对两份全屏场景的页面截图、各自 2,051 字节原件和原生账：各有两次列目录、一次 `stat` 及两次文本读取（页面打开与独立读回）；拖动期间没有重读或写回。两个自有 Agent 与工作区均已清理，原草稿恢复；没有模型调用。本项不含 Escape 取消、系统文件拖入或溢出菜单。[场景](../src/scenarios/licensed/workspace-tab-fullscreen-drag-cancel.spec.ts)／[拖到落点](../.cache/e2e-workspace-tab-drag-20261124/run28/shared-electron-0/workspace-tab-fullscreen-drag-cancel-target-main.png)／[松手后](../.cache/e2e-workspace-tab-drag-20261124/run28/shared-electron-0/workspace-tab-fullscreen-drag-cancel-cancelled.png)／[界面核对](../.cache/e2e-workspace-tab-drag-20261124/run28-fullscreen-drag-ui-verification.json)／[原件及原生账](../.cache/e2e-workspace-tab-drag-20261124/run28-fullscreen-drag-native-verification.json)
- 同轮普通双向拖放、全屏落入主区、模型菜单、文本附件混合粘贴和用量看板通过，不计新增。看板 29／3／29 条、17 处一致，首个原生回复后 36ms 页面收到数据，未触发补读；历史少计与补读耗尽仍未关闭。[普通拖放](../.cache/e2e-workspace-tab-drag-20261124/business-tab-drag-run28.json)／[三项复验](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run28.json)／[看板原生时序](../.cache/e2e-workspace-tab-drag-20261124/run28-usage-reread-verification.json)
- `check:e2e` 通过。使用同源码匹配的完整应用、单专用 licensed Profile／Electron／worker，135.0 秒，无跳过、重试或 worker 错误。597 项测试输入、8,861 项源码、2,401 项运行输入、1,025 个工件和四个实际加载指纹一致，10 份原始报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 有同次原生退出回执；已知原进程均消失，Job0、未强停、锁释放。独立核对首次匹配了多条场景中的零页签断言，收窄到恢复之后复算通过，未改 E2E 断言或重跑。原件时间为 2026-11-24 UTC。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run28.log#L9-L14)／[实机原件](../.cache/e2e-workspace-tab-drag-20261124/run28-command.log#L4-L15)／[执行与工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run28.json)／[归档](../.cache/e2e-workspace-tab-drag-20261124/run28-report-archive.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run28-native-exit.json)

## 2026-11-25：全屏工作区文件拖入主区实机通过

- **第二十七轮新增 1 项、回归 4 项，实机 5/5**。按住拖动时仍全屏，落点从左缘覆盖 576／1,152 像素；松手才恢复双区，同一预览移到主区并获焦，2,051 字节正文、71 处 CRLF 和 380px 阅读位置不变。原生调用到锚点共两次列目录、一次 `stat` 及两次文本读取（页面打开与落点后独立读回）；拖动不重读，不写回。自有工作区和 Agent 已清理，原草稿恢复，未发送模型消息。仅覆盖放入主区，不含取消拖动、系统文件拖入或仍未修的溢出菜单。[场景](../src/scenarios/licensed/workspace-tab-fullscreen-drag.spec.ts)／[拖动中](../.cache/e2e-workspace-tab-drag-20261124/run27/shared-electron-0/workspace-tab-fullscreen-drag-target-main.png)／[松手后](../.cache/e2e-workspace-tab-drag-20261124/run27/shared-electron-0/workspace-tab-fullscreen-drag-main.png)／[界面核对](../.cache/e2e-workspace-tab-drag-20261124/run27-fullscreen-drag-ui-verification.json)／[原件及原生账](../.cache/e2e-workspace-tab-drag-20261124/run27-fullscreen-drag-native-verification.json)
- 普通双向拖放、模型菜单、文本附件混合粘贴和用量看板均通过，不计新增。看板本轮为 29／3／29、17 处核对一致；首个网关回复后 36ms 页面即收到数据，未触发补读。历史少计及补读耗尽仍未验明。[普通拖放](../.cache/e2e-workspace-tab-drag-20261124/business-tab-drag-run27.json)／[三项复验](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run27.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run27-usage-reread-verification.json)
- `check:e2e` 通过。复用逐字节核对与本轮生产源码一致的完整应用；专用 licensed Profile、单 Electron／worker，116.9 秒，无跳过、重试或 worker 错误。596 项冻结测试输入、8,860 项源码、2,401 项运行输入、1,025 个工件和四个实际加载指纹一致，10 份报告按 SHA 归档。Electron、Host、OpenClaw 正常退出，Matcha App Server 由同次原生退出回执确认；Job0、未强停、专用锁释放。原件时间为 2026-11-24 UTC。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run27.log#L9-L14)／[实机原件](../.cache/e2e-workspace-tab-drag-20261124/run27-command.log#L4-L14)／[执行与工件](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run27.json)／[归档](../.cache/e2e-workspace-tab-drag-20261124/run27-report-archive.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run27-native-exit.json)

## 2026-11-25：工作区溢出菜单拒绝真实文件页 ID，看板实机触发自动补读

- **第二十六轮实机 3 通过、1 失败**。目录加 49 个文件时栏内 50 项；打开第 50 个文件后出现「全部已打开页签（51）」，栏内 40 项。点击后 Electron Main 报 `Invalid in-app browser request`，菜单没打开；文件页 ID 实测 624 字符，菜单接口最多 256 字符。翻页、找回原预览和 Escape 未执行，未改生产。[问题单](../../.scratch/workspace-tab-overflow/issues/01-long-file-page-id-rejects-menu.md)／[原失败](../.cache/e2e-workspace-tab-drag-20261124/run26-command.log#L4-L25)／[实际点击](../.cache/e2e-workspace-tab-drag-20261124/run26-overflow-click-verification.json)
- 模型菜单、混合粘贴、用量看板同轮通过。看板仍为 29／3／29 条、17 处精确核对。**首次页面请求返回前，Host 在同一连接上收到两次原生回复。按网关时长回推，补读约在首包后 547ms 发起；第二包后 34ms 页面收到 29 条，独立读回随后才开始**，与 Host 的 500ms 首次补读一致。网关日志未保留两包的 `cacheStatus` 或首包条数，不能反推历史缺项、确定本次补了哪一条，或验收补读耗尽分支。[三项独立复验](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run26.json)／[补读原生时序](../.cache/e2e-workspace-tab-drag-20261124/run26-usage-reread-verification.json)
- `check:e2e` 通过；隔离重编桌面，复用输入未变且字节已核对的原生工件。单专用 Profile／Electron／worker，115.5 秒、零重试；595 项测试输入、8,859 项源码、2,401 项运行输入、1,025 个工件及四个加载指纹匹配，15 份报告归档。50 份原件和带 scope 的目录及首尾读回一致，105 次文件调用无写入；确认自有 Agent 删除、面板清零和草稿恢复，无模型调用。四个进程正常退出，Job0、未强停、锁已释放；runner 因真实菜单失败退出 1。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run26.log#L9-L14)／[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run26/assembly.json)／[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run26.json)／[文件及清理](../.cache/e2e-workspace-tab-drag-20261124/run26-overflow-native-verification.json)／[正常退出](../.cache/e2e-workspace-tab-drag-20261124/run26-native-exit.json)

## 2026-11-25：第二十五轮未到菜单，已修正测试定位

- **第二十五轮实机 3 通过、1 失败**：模型菜单、混合粘贴、用量看板均通过独立核对。溢出场景在打开工作区目录前就失败：旧定位把聊天侧栏的 Agent、团队两个 `tabpanel` 算进工作区。首败和恢复时的原 trace 都显示两个侧栏面板、零工作区面板；Call Log 锚点后没有文件调用。已将定位收窄到工作区页签栏的同级面板，仍检查未显示的面板；未改业务断言或生产。50→51 页、菜单翻页、找回预览和 Escape 尚未实跑，菜单 ID 长度冲突仍是源码假设。[首败](../.cache/e2e-workspace-tab-drag-20261124/run25-command.log#L4-L30)／[DOM 与 Call Log 核对](../.cache/e2e-workspace-tab-drag-20261124/run25-overflow-first-failure.json)／[测试定位](../src/pages/workspace-tabs.page.ts#L13-L22)
- `check:e2e` 通过。使用与当轮源码匹配的最新完整应用，专用 licensed Profile、单 Electron／worker，109.2 秒，无跳过或重试。8,859 项源码、2,401 项运行输入、1,025 个工件及四个实际加载指纹匹配，595 项冻结测试输入一致，19 份原始报告归档。runner 因场景失败退出 1；自有 Agent 的原生创建、删除回执匹配，目录已移除，原草稿和原生清单已恢复。Electron、Host、OpenClaw、Matcha App Server 正常退出，进程组清空，无强停，本轮专用锁已释放。未发送模型消息。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run25.log#L9-L14)／[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run25/assembly.json)／[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run25.json)／[原生边界](../.cache/e2e-workspace-tab-drag-20261124/run25-native-boundaries.json)／[释放](../.cache/e2e-workspace-tab-drag-20261124/run25-resource-release.json)
- 看板本轮 29／3／29 条，17 处与原生统计一致，OpenClaw 七天 841,663 tokens。首次原生回复后 49ms 页面即收到 29 条，未走至少等待 500ms 的自动补读；上游日志仍没有同次 `cacheStatus`，不关闭历史少计问题。[三项独立复验](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run25.json)／[首包时序](../.cache/e2e-workspace-tab-drag-20261124/run25-native-boundaries.json#L21-L31)

### 进入第二十五轮之前

- [新场景](../src/scenarios/licensed/workspace-tab-overflow.spec.ts)覆盖侧区从 50 到 51 页、原生菜单翻页找回已有预览以及 Escape 保留选择；清理先用页签栏 Home 找回被移出可见栏的目录，再分别尝试自有 Agent 删除和草稿恢复。第二十轮测试数组类型错误已修正；第二十一轮静态通过，启动前发现 `teams/store.ts` 变化而拒用旧应用。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run21.log)／[工件拦截](../.cache/e2e-workspace-tab-drag-20261124/preflight-run21.json)
- 第二十二轮桌面编译退出 0，但 `organization/.../projection_changes.rs` 同次变化，未组装；第二十三轮 Host 触及 420 秒预算（exit124，仅自有 Job 强停并排空）；第二十四轮 Host 在并行编辑的 `sessions/src/owner/question.rs` 缺少 `QuestionAvailability`／`QuestionReceipt` 导入而退出 101，无强停、Job0。没有代改生产。[桌面构建](../.cache/e2e-workspace-tab-drag-20261124/build-run22/build-desktop-result.json)／[漂移](../.cache/e2e-workspace-tab-drag-20261124/build-run22/source-check-after-desktop.json)／[Host 超时](../.cache/e2e-workspace-tab-drag-20261124/build-run23/build-host-result.json)／[Host 编译错误](../.cache/e2e-workspace-tab-drag-20261124/build-run24/build-host.log)
- 第二十至二十四轮没有启动 Electron。清理已核对停用且可重建的本任务旧应用及编译缓存，释放 731,594,752 字节，保留失败原件、报告和 Profile。本节原件时间为 2026-11-24 UTC。[资源核对](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-released-host-run24.json)／[缓存清理](../.cache/e2e-workspace-tab-drag-20261124/owned-cache-cleanup-run23.json)

## 2026-11-24：切换 Agent 的工作区隔离实机验收通过

- **第十九轮新增 1 项、固定复验 3 项，实机 4/4**。从聊天侧栏 A→B→A，目录页签保留、根目录跟随，旧预览在两次切换时均关闭；同一相对路径的「交接记录.txt」分别显示 31／50 字节原件，切回 A 后从目录重新打开原件。三次页面打开各有一次 stat／readText；另按两个原生 Agent ID 分别读回，无文件 API 写入。两套自有 Agent 和工作区经各自原生回执清理，原草稿及相关目录、路由不变，未发送模型消息。[场景](../src/scenarios/licensed/workspace-agent-switch.spec.ts)／[实机](../.cache/e2e-workspace-tab-drag-20261124/run19-command.log#L4-L13)／[独立业务核对](../.cache/e2e-workspace-tab-drag-20261124/business-agent-switch-run19.json)
- `check:e2e` 通过。重编已变化的桌面，复用逐字节核对且输入未变的原生工件。专用 licensed Profile、单 Electron／worker，114.6 秒，无跳过、重试或 worker 错误；运行前后源码、2,401 项运行输入和 1,025 个工件一致，592 项冻结测试输入及四个加载工件匹配，10 份报告原样归档。Electron、Host、OpenClaw 和 Matcha App Server 均正常退出，专用锁释放，无强停。[静态](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run19.log#L9-L14)／[构建](../.cache/e2e-workspace-tab-drag-20261124/build-run18/assembly.json)／[执行](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run19.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run19-native-exit.json)
- 模型菜单、文本附件混合粘贴、用量看板同轮通过。看板 29／3／29 条、17 处统计核对通过；首包在原生响应后 33ms 到达，未走自动补读，不关闭历史少计问题。第十八轮先被新场景 TypeScript 错误拦截，未启动应用；修正测试代码后才进入第十九轮。当前只验了同一 Matcha 运行时内两个 Agent 的普通目录／TXT 切换，不含 TeamRun 或跨运行时文件切换。[三项复验](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run19.json)／[首包](../.cache/e2e-workspace-tab-drag-20261124/run19-input-and-first-response.json)／[第十八轮静态失败](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run18.log#L9-L19)

## 2026-11-24：工作区鼠标双向拖动实机验收通过

- **第十七轮新增 1 项、固定复验 4 项，实机 5/5**。侧区→主区→侧区，两次拖动均保留同一预览、2,051 字节正文、380px 滚动位置，焦点落到拖完的页签；原生账确认拖动不重读、不写入，自有工作区及草稿恢复。模型菜单、文本附件混合粘贴、用量看板和原 TXT 同轮通过，未发送模型消息。[实机原件](../.cache/e2e-workspace-tab-drag-20261124/run17-command.log#L4-L14)／[拖放独立核验](../.cache/e2e-workspace-tab-drag-20261124/business-tab-drag-run17.json)／[三项复验核验](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run17.json)／[TXT 核验](../.cache/e2e-workspace-tab-drag-20261124/business-text-run17.json)
- `check:e2e` 通过；专用 licensed Profile、单 Electron／worker，129.1 秒，无跳过、重试或 worker 错误。8,853 项源码、2,401 项运行输入和 1,025 个工件在运行前后不变，四个加载工件匹配，10 份报告按指纹归档。Electron、Host、OpenClaw 各自退出 0、无信号，原进程均已退出，专用锁释放，无强停。[执行与指纹](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run17.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run17-native-exit.json)／[归档](../.cache/e2e-workspace-tab-drag-20261124/run17-report-archive.json)
- 看板仍为 29／3／29 条，17 处与原生统计一致。首次 OpenClaw 网关返回后 45ms，页面就收到数据，未走至少再等 500ms 的 Host 补读。本轮未复现历史少计，不能判定修复。拖放只覆盖普通分区的双向移动，不含拖放取消、全屏拖动或其他工作区功能。[首包核对](../.cache/e2e-workspace-tab-drag-20261124/run17-input-and-first-response.json)／[看板问题单](../../.scratch/dashboard-usage-snapshot/issues/01-nonempty-startup-snapshot.md#comments)

### 前轮未验收记录

- [新增场景](../src/scenarios/licensed/workspace-tab-drag.spec.ts)检查已滚动的同一文件页签从侧区拖进主区再拖回，保留原预览、正文、滚动位置和焦点，且不重新读文件。首轮 2 通过、1 失败、2 未运行：用量看板的首次 OpenClaw 响应少 1 条（28→29，七天少 450,098 tokens），阻止拖放及 TXT 回归执行；只读回查专用 Profile 的当前缓存，两轮共三个历史缺项均未匹配到汇总，但首轮已展示的 28 条中也有两条未匹配；当前缓存不能还原当时回包，少计原因仍未确定。[首轮原件](../.cache/e2e-workspace-tab-drag-20261124/run1-command.log)／[用量差值](../.cache/e2e-workspace-tab-drag-20261124/dashboard-run1-difference.json)／[缓存回查](../.cache/e2e-workspace-tab-drag-20261124/dashboard-owned-rollup-timing.json)。同版 OpenClaw 自带看板把非 `fresh` 结果标为未完整，间隔 5 秒最多补查 3 次；首轮当时 MatchaClaw 未读取这个状态。可作为修法依据，但不能反推之前少计的回包一定非 `fresh`。[上游实现核对](../.cache/e2e-workspace-tab-drag-20261124/dashboard-upstream-cache-policy.json)
- 第二轮模型菜单、混合粘贴、看板通过；拖放场景在动鼠标前失败，TXT 回归未运行。原 trace 中 Playwright 已判定预览可见，Serenity 另用元素中心命中判断，长正文未通过该等待。现由 Ability 等同一预览真实可见，保留 5 秒预算和业务判据。两轮完整工件匹配当时源码，Electron／Host 均正常退出；第二轮独立确认自有 Agent、工作区及原草稿恢复。[第二轮原件](../.cache/e2e-workspace-tab-drag-20261124/run2-command.log)／[原生清理](../.cache/e2e-workspace-tab-drag-20261124/cleanup-tab-drag-run2.json)／[退出](../.cache/e2e-workspace-tab-drag-20261124/run2-resource-release.json)
- 改正等待后 `check:e2e` 通过；第三次启动前发现 Cron 源码已变，未运行旧工件。第四次重编 Rust Host 在 Cron 投影报 `E0425` 等错误；源码更新后第五次编过 Cron 模块，但 OpenClaw 的 Cron 投影仍缺新字段且投递字段类型不匹配（`E0063`、`E0308`）。两次编译均退出 101，资源守卫排空，未启动 Electron。未修改这些生产文件；拖放与同轮回归仍待当前源码编译通过后实跑。[静态检查](../.cache/e2e-workspace-tab-drag-20261124/check-e2e-at-run3.log)／[工件核对](../.cache/e2e-workspace-tab-drag-20261124/preflight-run3.json)／[第四次编译](../.cache/e2e-workspace-tab-drag-20261124/run4-host-build.log#L2793-L2810)／[第五次编译](../.cache/e2e-workspace-tab-drag-20261124/run5-host-build.log#L2982-L3028)
- 第六次编过 Cron 和 OpenClaw，进入 Host 最终编译后触及 240 秒预算；仅本次编译进程被守卫终止并排空，没有启动 Electron。两处 Cron 源码在编译期间又有改动，未将旧 Host 文件当本次产物。[超时原件](../.cache/e2e-workspace-tab-drag-20261124/run6-host-build.log#L4937-L4983)／[资源与源码核对](../.cache/e2e-workspace-tab-drag-20261124/build-blocked-run6.json)
- 第七次在 Windows 链接阶段触及 E 盘 1 GiB 保护线，退出 125，未启动 Electron。只把本次中断产生的两个链接输出按 SHA 移存到 C 盘，释放 2.15 GiB；保留原始日志及字节，未移动已验 Host 或改 Profile。下一次将调试符号输出到 C 盘，保留两边磁盘保护，不把编译或链接当作 E2E 通过。[磁盘保护原件](../.cache/e2e-workspace-tab-drag-20261124/build-blocked-run7.json)／[移存核对](../.cache/e2e-workspace-tab-drag-20261124/run7-incomplete-link-relocation.json)
- 第八次调试符号写入 C 盘，Host 编译退出 0，E 盘最低余量 2.126 GiB，守卫正常排空。启动前后比对发现 OpenClaw 的 Cron 协议源码在编译期间变更，因此拒绝该工件，未启动桌面构建或 Electron。[编译与漂移核对](../.cache/e2e-workspace-tab-drag-20261124/build-blocked-run8.json)／[编译末尾](../.cache/e2e-workspace-tab-drag-20261124/run8-host-build.log#L4981-L4984)
- 第九次 Host 编译成功且原生输入匹配，已保全产物。桌面源码快照复制到 `Cron/index.tsx` 时，该文件再度变更，桌面未编译，Electron 未启动。重新冻结桌面源码，通过同一原生输入核对后只重编桌面，不重复编译已核过的 Host。[Host 核对](../.cache/e2e-workspace-tab-drag-20261124/run9-host-proof.json)／[桌面快照失败](../.cache/e2e-workspace-tab-drag-20261124/build-blocked-run9.json)
- **第十轮五项业务均未执行**：`check:e2e` 通过，完整应用及四工件指纹、589 个测试输入均匹配。共享准备等不到网关，模型菜单被记为 0ms 失败，其余四项未运行。已归档 6 份报告，无场景级原件。Electron 正常退出；RuntimeHost 在启动阶段退出 1，未启动 OpenClaw，进程树清空且锁已释放。第二轮有同样的 PostgreSQL 拒绝连接告警，Host 仍就绪。第十轮对应源码中 [Cron 注册了新订阅](../../runtime-host/host/src/composition/host/mod.rs#L394-L406)，[模块却未声明](../../runtime-host/modules/cron/src/lib.rs#L23-L32)，[启动校验会拒绝](../../runtime-host/platform/src/module.rs#L767-L774)；同次日志未保留最初的致命错误行，不把数据库告警当根因。未改生产、数据库或断言。[失败原件](../.cache/e2e-workspace-tab-drag-20261124/run10-command.log#L6-L31)／[源码及启动证据](../.cache/e2e-workspace-tab-drag-20261124/run10-startup-attribution.json)／[退出及归档](../.cache/e2e-workspace-tab-drag-20261124/run10-resource-release.json)
- 第十一次确认 [Cron 已声明两条订阅](../../runtime-host/modules/cron/src/lib.rs#L23-L32)，并且 [Host 复用这些声明](../../runtime-host/host/src/composition/host/mod.rs#L394-L413)。启动构建前发现已有 Cargo 测试在编译同一 Rust 工作区，本轮未启动自己的编译或 Electron，未打断已有任务。[占用原件](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-launch-host-run11.json)
- 第十二轮修复后的 Host 和 OpenClaw 已就绪，源码、完整工件与 `check:e2e` 均核对通过。**模型菜单 1 失败、其余 4 未运行**：重载前双运行时菜单通过，重载后 OpenClaw 仍显示 Luna；Matcha 空草稿连续 10 次只显示「选择模型」。当时 Host 状态读取 503，页面未重新加载默认路由；模型目录仍返回 3 项，独立核对原生默认路由和两套会话目录均未变、未发送消息。原日志确认 [Host 私有控制通道在重载前已断开](../.cache/e2e-workspace-tab-drag-20261124/run12/shared-electron-0/electron.log#L495-L509)；[Cron 事件的生产方与解码方约束不一致](../../.scratch/dashboard-usage-snapshot/issues/03-matcha-draft-default-missing-after-reload.md#comments)，可导致这一断线，实际失败帧未落盘。保留 12 份报告；Electron、Host、OpenClaw 正常退出，锁释放。未改生产或断言。[原失败](../.cache/e2e-workspace-tab-drag-20261124/run12-command.log#L6-L17)／[独立业务与退出核对](../.cache/e2e-workspace-tab-drag-20261124/model-menu-failure-run12.json)／[资源释放](../.cache/e2e-workspace-tab-drag-20261124/run12-resource-release.json)

- 第十三轮 Host 编译成功，但编译期间 Cron 源码变更，未使用该工件或启动应用。[漂移原件](../.cache/e2e-workspace-tab-drag-20261124/build-run13/source-check-host.json)
- 第十四轮 `check:e2e` 通过；专用 Profile、单 Electron／worker，模型菜单、混合粘贴、看板、鼠标拖放、TXT **实机 5/5**，126.6 秒，无跳过、重试或 worker 错误。加载的四个工件与启动前指纹一致；但运行期间有 35 项生产源码变更，其中 19 项也在运行输入清单内，**不计为当前源码整轮验收通过**。10 份报告按指纹归档；Electron、Host、OpenClaw 均退出 0、无信号，Host scope 清空、无强停、锁已释放。未发送模型消息。[运行原件](../.cache/e2e-workspace-tab-drag-20261124/run14-command.log#L4-L14)／[执行与漂移](../.cache/e2e-workspace-tab-drag-20261124/execution-after-run14.json)／[退出及归档](../.cache/e2e-workspace-tab-drag-20261124/run14-resource-release.json)／[原生退出](../.cache/e2e-workspace-tab-drag-20261124/run14-native-exit.json)
- 拖放独立核对通过：侧区→主区→侧区，保留同一预览节点、2,051 字节正文、380px 滚动位置，焦点跟随页签。拖动前页面一次 `stat`、一次读取，拖动后独立回读一次；两次拖动期间没有重读或写入。自有 Agent 和工作区已删除，原草稿恢复。TXT 为固定复验，不计新增。[拖放原生核验](../.cache/e2e-workspace-tab-drag-20261124/business-tab-drag-run14.json)／[拖回截图](../.cache/e2e-workspace-tab-drag-20261124/run14/shared-electron-0/workspace-tab-drag-side.png)／[TXT 核验](../.cache/e2e-workspace-tab-drag-20261124/business-text-run14.json)
- 第一份实际看板响应为 OpenClaw 29 条，后续 Matcha 3 条、返回 OpenClaw 29 条，17 处页面统计与原生读回一致。首个网关请求耗时 691ms，页面紧随其后收到 29 条，未走至少再等 500ms 的 Host 自动补读。**普通回归通过，历史冷启动少计及补读分支仍未实机验证。**[独立统计](../.cache/e2e-workspace-tab-drag-20261124/business-regression-run14.json)／[看板问题单](../../.scratch/dashboard-usage-snapshot/issues/01-nonempty-startup-snapshot.md#comments)

- 第十五轮先让已有 Cargo 任务结束，再启动本轮构建。Cargo 4 分 47 秒编译成功（退出 0），但其进程组仍剩 1 个子进程，资源守卫到 420 秒按超时清理本轮 Job（退出 124）。未据此认定构建通过或启动 Electron；同时检测到 Electron 控制通道源码另有变化。[占用原件](../.cache/e2e-workspace-tab-drag-20261124/resource-fence-launch-host-run15.json)／[编译与清理原件](../.cache/e2e-workspace-tab-drag-20261124/build-run15/build-host.log#L4984-L4986)
- 第十六轮以同一 Cargo 参数确认 Host 可用，命令和守卫均退出 0、无强停；桌面启动前发现另外两处团队界面源码变更，未组装或实跑。第十七轮重新冻结桌面源码，只复用经 2,402 项原生输入和二进制指纹核过的 Host，独立完成桌面及 SDK 构建。[Host 收尾](../.cache/e2e-workspace-tab-drag-20261124/build-run16/build-host.log#L4979-L4981)／[桌面漂移](../.cache/e2e-workspace-tab-drag-20261124/build-run16/source-check-before-desktop.json)／[第十七轮组装](../.cache/e2e-workspace-tab-drag-20261124/build-run17/assembly.json)

## 2026-11-24：工作区旧条目可安全拒绝并恢复，缺失文件却提示权限或连接故障

- **新增 1 失败，产品未修**：自有工作区文件已在磁盘改名；点击目录树仍展示的 `交接草稿.txt`，页面未开预览、原生未读正文，但错误提示让用户检查权限和运行时连接，未说明文件不存在。页面 `files.stat` 记录 `failed/unavailable`，独立检查同一旧路径返回 503；按当前源码，Matcha 原生的缺失路径错误在 binding 被归为 `Unavailable`。正常刷新后直接打开 `交接定稿.txt` 成功，预览和原生回读均与 47 字节原件一致。[场景](../src/scenarios/licensed/workspace-stale-file.spec.ts)／[错误提示原件](../.cache/e2e-workspace-stale-file-20261124/run2/shared-electron-0/workspace-stale-file-rejected.json)／[恢复预览](../.cache/e2e-workspace-stale-file-20261124/run2/shared-electron-0/workspace-stale-file-recovered.png)／[业务核验](../.cache/e2e-workspace-stale-file-20261124/business-stale-file-run2.json)
- **同轮 4 通过、1 失败**：模型菜单、混合粘贴、用量看板和受共用夹具改动影响的目录刷新通过；后者不计新增。`check:e2e` 通过，专用 Profile、单 Electron／worker，当前源码与完整工件及四个实际加载指纹一致。113.2 秒，15 份报告保留，Electron／Host 正常退出，锁释放，只清理自有 Agent 并恢复原草稿。另保留首轮因测试多点一次目录而折叠的原件；未降低提示断言。用量看板本轮 29／3／29，17 处核对通过；历史少计仍缺同次投影前响应，未宣布修复。[第二轮核验](../.cache/e2e-workspace-stale-file-20261124/verification-complete-run2.json)／[退出](../.cache/e2e-workspace-stale-file-20261124/run2-resource-release.json)／[首轮归因](../.cache/e2e-workspace-stale-file-20261124/failure-attribution-run1.json)

## 2026-11-24：工作区文件外部改名后，手动刷新目录实机通过

- **新增 1 通过**：从独立 Matcha 工作区展开本次自有目录，先看到 `交接草稿.txt`；在磁盘将该文件改为 `交接定稿.txt` 后，点击真实刷新按钮并重新展开目录。新名出现，旧名消失，47 字节内容未变。两次原生目录读回与 UI 路径、实际文件名和大小一致；6 次目录调用均成功（页面 4 次、独立核对 2 次），没有预览读取或原生文件写入。只删除本次 Agent 和工作区，原草稿与原生清单恢复。仅验证手动刷新，不是应用内改名或自动监听。[场景](../src/scenarios/licensed/workspace-directory-refresh.spec.ts)／[刷新后截图](../.cache/e2e-workspace-directory-refresh-20261124/run1/shared-electron-0/workspace-directory-refresh-after.png)／[原生核验](../.cache/e2e-workspace-directory-refresh-20261124/business-directory-refresh-run1.json)
- **同轮 4/4**：目录刷新、模型菜单、混合粘贴、用量看板。`check:e2e` 通过；同一专用 Profile、单 Electron／worker，实机 97.2 秒。9064 份源码、583 个测试输入、1214 个工件、2401 个运行输入及四个实际加载指纹一致；Electron 和 Host 正常退出、原进程消失、锁释放，10 份报告逐 SHA 归档。未改生产或调用模型；看板本轮 29／3／29。OpenClaw 已安装版本的 WebSocket 成功响应日志只接收请求标识、结果和日志元数据，不带 usage payload；开 verbose 也不能补回历史首次缺项的 `cacheStatus`，仍未修复。[完整核验](../.cache/e2e-workspace-directory-refresh-20261124/verification-complete-run1.json)／[退出](../.cache/e2e-workspace-directory-refresh-20261124/run1-resource-release.json)

## 2026-11-24：工作区不同目录的同名文件各自独立实机通过

- **新增 1 通过**：同一独立 Matcha 工作区的两个目录各有一份 `交接记录.txt`。两份原件均 31 字节但正文不同，实际打开得到两个独立页签和面板，来回切换分别显示早班、晚班正文；仅关闭晚班页签后原早班页签自动恢复。独立核对五次页面、两份原件与对应原生读回；页面各一次 `stat` 和文本读取，切换或关闭不重读、不写回。原草稿、自有 Agent 和工作区恢复。只覆盖同一工作区的两份同名文件，不外推跨 Agent 或路径提示。两页签显示同一文件名，视觉上未区分来源。[场景](../src/scenarios/licensed/workspace-file-identity.spec.ts)／[双页签](../.cache/e2e-workspace-file-identity-20261124/run1/shared-electron-0/workspace-file-identity-second-opened.png)／[仅余原页签](../.cache/e2e-workspace-file-identity-20261124/run1/shared-electron-0/workspace-file-identity-second-closed.png)／[原生核验](../.cache/e2e-workspace-file-identity-20261124/business-identity-run1.json)
- **同轮 4/4**：同名文件、模型菜单、混合粘贴、用量看板。`check:e2e` 通过；专用 Profile、单 Electron／worker，实机 101.4 秒。9061 份源码、580 个测试输入、1214 个工件、2401 个运行输入及四个实际加载指纹一致；Electron 和 Host 正常退出、原进程消失、锁释放，10 份报告逐 SHA 归档。未改生产或调用模型；看板本轮 29／3／29，历史冷启动缺项仍未修。[完整核验](../.cache/e2e-workspace-file-identity-20261124/verification-complete-run1.json)／[退出](../.cache/e2e-workspace-file-identity-20261124/run1-resource-release.json)

## 2026-11-24：工作区 Markdown 折叠清单实机通过

- **新增 1 通过**：从独立 Matcha 工作区打开 `收班指南.md`。交接清单默认收起，点击后显示粗体提示和两条待办，按回车收起，焦点留在「交接清单」，外侧正文始终可见。独立比对原件、三次 DOM 和截图；187 字节原件与原生读回一致。页面一次 `stat`、一次文本读取，另一次独立读回，无原生文件写入；自有 Agent 和工作区删除，原草稿恢复。仅验这一 Markdown 交互，不重复计通用预览。[场景](../src/scenarios/licensed/workspace-markdown-disclosure.spec.ts)／[展开截图](../.cache/e2e-workspace-markdown-disclosure-20261124/run1/shared-electron-0/workspace-markdown-expanded.png)／[原生核验](../.cache/e2e-workspace-markdown-disclosure-20261124/business-markdown-run1.json)
- **同轮 4/4**：Markdown、模型菜单、混合粘贴、用量看板；专用 Profile、单 Electron／worker，静态通过，实机 102.1 秒。9058 份源码、577 个测试输入、1214 个工件、2401 个运行输入及四个实际加载指纹一致；Electron 和 Host 正常退出、原进程消失、锁释放，10 份报告逐 SHA 归档。准备时等共享构建空闲才启动，结束时另一构建不占本轮锁。独立核验首试误把末尾换行拆丢，保留原失败并复算同轮原件，未重跑或改断言。看板本轮 29／3／29，历史冷启动缺项仍未修；未改生产或调用模型。[完整核验](../.cache/e2e-workspace-markdown-disclosure-20261124/verification-complete-run1.json)／[首次独立核验](../.cache/e2e-workspace-markdown-disclosure-20261124/verify-markdown-run1.log)／[退出](../.cache/e2e-workspace-markdown-disclosure-20261124/run1-resource-release.json)

## 2026-11-24：工作区 TXT 原样预览及滚动真实通过

- **新增 1 通过**：从独立 Matcha 工作区文件树打开 `值班记录.txt`，真实滚轮使原先不可见的最后一行进入视口。两次页面正文和独立原生读回逐字节匹配 2051 字节原件，保留 71 处 CRLF、缩进、制表符、尾部空格及字面标签。页面一次 `stat`、一次文本读取，另一次独立读取，无原生文件写入；自有 Agent 和工作区正常删除，原草稿与原生清单恢复。未验证其他编码、编辑或下载。[场景](../src/scenarios/licensed/workspace-text.spec.ts)／[末行截图](../.cache/e2e-workspace-text-20261124/run1/shared-electron-0/workspace-text-scrolled.png)／[独立业务核验](../.cache/e2e-workspace-text-20261124/business-text-run1.json)
- **同轮 4/4**：模型菜单、混合粘贴、用量看板及 TXT；单 Electron／worker、同一专用 Profile，实机 103.0 秒，[静态检查](../.cache/e2e-workspace-text-20261124/check-e2e-at-run1.log)通过。9055 份源码、574 个测试输入、1214 个工件、2401 个运行输入及四个实际加载指纹一致。Electron 与 Host 正常退出，10 份报告逐 SHA 归档。首次事后检查遇到更晚启动的另一专用实例，原结果保留；本轮 worker 无清理错误且原进程均消失，随后只读复核时专用锁已不存在。未改生产或调用模型；看板本轮 29／3／29，历史冷启动缺项仍未修。[完整核验](../.cache/e2e-workspace-text-20261124/verification-complete-run1.json)／[首次锁检查](../.cache/e2e-workspace-text-20261124/resource-fence-released-run1.json)／[复核](../.cache/e2e-workspace-text-20261124/resource-fence-rechecked-released-run1.json)

## 2026-11-24：工作区 XLSX 第二页丢失列名，产品缺陷已复现、未修

- **3 通过、1 失败**。分开核对表头和数据后，两次打开库存明细第 2 页均丢失「编号／品名／在库／备注」，第 200 条被渲染为列头、第 201 条是唯一正文行。查原件确认两条数据都在，并非底层读丢或切表串数据。`SheetViewer` 先把列头和数据一起切页，`StructuredTablePreview` 再把每页第一行当表头；旧场景只比较全部单元格文本，因此未拦住此缺陷。现保留严格断言、未改生产。[失败场景](../src/scenarios/licensed/workspace-sheet.spec.ts)／[第 2 页截图](../.cache/e2e-workspace-sheet-headers-20261124/run1/shared-electron-0/workspace-sheet-next.png)／[独立核验](../.cache/e2e-workspace-sheet-headers-20261124/business-sheet-run1.json)
- 静态通过；同一专用 Profile、单 Electron／worker、与现行源码匹配的完整应用，实机 110.2 秒。模型菜单、混合粘贴、用量看板在同轮通过，看板历史缺项仍未修。原件与只读原生回执一致，自有 Agent 和工作区正常删除，草稿恢复；Electron 与 Host 正常退出，锁释放，15 份报告归档。原失败和退出分别保留，不因清理成功改变 runner exit 1。[原始失败](../.cache/e2e-workspace-sheet-headers-20261124/run1-command.log#L4-L25)／[完整核验](../.cache/e2e-workspace-sheet-headers-20261124/verification-complete-run1.json)／[退出](../.cache/e2e-workspace-sheet-headers-20261124/run1-resource-release.json)

## 2026-11-24：工作区 WebM 播放、暂停与跳转真实通过

- **新增 1 通过**：从独立 Matcha 工作区文件树打开 6 秒的 `茶室短片.webm`，初始画面正常且未自动播放。真实点击原生播放／暂停按钮和进度条，约 0.30 秒暂停、跳到 4.57 秒并显示第二幕。独立解码 72 帧，对照两幕截图与播放器画面；28,121 字节原件与浏览器 Blob、同 scope 原生读回一致。页面一次 `stat`、一次二进制读取及一次独立读回，无原生文件写入。关闭页签后原 Blob 不可读，自有 Agent 和工作区清理，原草稿恢复。只验这一 WebM 的预览与进度操作，不覆盖其他编码、全屏或外部打开。[场景](../src/scenarios/licensed/workspace-video.spec.ts)／[第二幕截图](../.cache/e2e-workspace-video-20261124/run1/shared-electron-0/workspace-video-sought.png)／[独立业务核验](../.cache/e2e-workspace-video-20261124/business-video-run1.json)
- **同轮 5/5**：新增视频、共用原生控件的 WAV、模型菜单、混合粘贴、用量看板。`check:e2e` 通过；run1 真实 Electron 138.9 秒，专用 Profile／单 worker；9052 份源码、571 个测试输入、1214 个工件、2401 个运行输入与四个加载指纹一致。Electron 与 Host 正常退出，锁释放，10 份报告逐 SHA 归档。未调用模型或修改生产。独立核验曾误按正序读取原生日志、拿含控件遮罩的全图比原始色值；改为核同一回执及未遮挡画面，同轮证据未改，[两次原失败一](../.cache/e2e-workspace-video-20261124/verify-video-run1-initial.log)／[二](../.cache/e2e-workspace-video-20261124/verify-video-run1.log)。[完整核验](../.cache/e2e-workspace-video-20261124/verification-complete-run1.json)／[退出](../.cache/e2e-workspace-video-20261124/run1-resource-release.json)
- 看板本轮 29／3／29。核实已安装 OpenClaw 的汇总在缓存重算时可返回未计量条目并附 `cacheStatus`，Rust 投影未读取该字段。历史首次少两条的同次原始响应未取得，该机制是候选原因，不算已经归因或修复。[源码机制核对](../.cache/e2e-workspace-video-20261124/dashboard-native-cache-source.json)

## 2026-11-24：工作区 PDF 原件预览与关闭释放真实通过

- **新增 1 通过**：从独立 Matcha 工作区文件树打开 `报名表.pdf`，真实预览绘出正文和左右两块报名时段，独立核对截图色块的位置与像素。1201 字节原件与浏览器 Blob、同 scope 原生读回一致；Call Log 核到页面一次 `stat`、一次二进制读取及一次独立读回，无原生文件写入。关闭页签后原 Blob URL 不再可读，只清理自有 Agent 和工作区，原草稿与目录恢复。只验普通单页 PDF，不覆盖打印、交互表单或外部打开。[场景](../src/scenarios/licensed/workspace-pdf.spec.ts)／[实机截图](../.cache/e2e-workspace-pdf-20261124/run2/shared-electron-0/workspace-pdf-preview.png)／[独立业务核验](../.cache/e2e-workspace-pdf-20261124/business-pdf-run2.json)
- **固定回归 3 同轮通过，0 失败／未运行**：单 Electron／worker、同一专用 Profile，run2 实机 97.1 秒，`check:e2e` 通过。9048 份源码、567 个测试输入、1214 个工件、2401 个运行输入前后匹配；核实实际加载的四个工件及 Electron／Host 正常退出，锁释放，10 份报告逐 SHA 归档。未调用模型或改生产；看板本轮 29／3／29，不能据此宣布历史冷启动缺项已修复。[完整核验](../.cache/e2e-workspace-pdf-20261124/verification-complete-run2.json)／[退出](../.cache/e2e-workspace-pdf-20261124/run2-resource-release.json)
- run1 因新增截图变量的 `Buffer` 类型过窄未通过静态检查，未启动 Electron；修正类型后重新实机执行，未改变渲染判据。[原失败](../.cache/e2e-workspace-pdf-20261124/check-e2e-at-run1.log)

## 2026-11-24：工作区 JSON 只读预览与查找真实通过

- **新增 1 通过**：从独立 Matcha 工作区文件树打开 `清单.json`，六行与原件一致。真实 Ctrl+F 查到两处，下一处／上一处分别高亮第 4／2 行；无结果时上下按钮禁用，替换始终禁用。Escape 关闭并回到预览，按键未改正文。独立解析 100 字节 UTF-8 原件，核原生一次页面 `stat`、一次文本读取及一次独立读回，无原生文件写入；只删除自有 Agent 和工作区，原草稿及目录恢复。仅覆盖工作区 JSON 只读查找，不覆盖编辑、差异视图或其他代码格式。[场景](../src/scenarios/licensed/workspace-code.spec.ts)／[第二条匹配截图](../.cache/e2e-workspace-code-20261124/run4/shared-electron-0/workspace-code-next.png)／[独立业务核验](../.cache/e2e-workspace-code-20261124/business-code-run4.json)
- **固定回归 3 同轮通过，0 失败／未运行**：使用与当前生产源码匹配的完整编译应用、同一专用 Profile 和单 Electron／worker，run4 实机 94.6 秒；[静态检查](../.cache/e2e-workspace-code-20261124/check-e2e-at-run4.log)通过，9044 份源码、1214 个工件、2401 个运行输入和四个实际加载指纹一致。Electron 与 Host 正常退出，锁释放，10 份报告逐 SHA 归档。未调用模型或改生产。看板本次 29／3／29；历史首次 27 条的原始上游状态仍缺，不算修复。[完整核验](../.cache/e2e-workspace-code-20261124/verification-complete-run4.json)／[退出](../.cache/e2e-workspace-code-20261124/run4-resource-release.json)
- run1、run3 分别因测试读错 Monaco 语言属性和用可访问角色定位隐藏的替换按钮失败，修正定位，保留原断言。run2 混合粘贴移除后测试过早读取正被删除的自有暂存文件，Windows 返回 `EPERM`，看板与 JSON 未运行；改为先等自有文件名消失，再核剩余文件字节，不吞错误。三次失败保留原报告及正常退出证据。[run1 定位](../.cache/e2e-workspace-code-20261124/run1-locator-boundary.json)／[run2 暂存](../.cache/e2e-workspace-code-20261124/run2-paste-release-boundary.json)／[run3 隐藏控件](../.cache/e2e-workspace-code-20261124/run3-replace-locator-boundary.json)

## 2026-11-24：工作区 WAV 播放、暂停与关闭释放真实通过

- **新增 1 通过**：从独立 Matcha 工作区打开 6 秒的 `试音.wav`，初始不自动播放。两次实际点击 Chromium 原生控件，播放进度推进到 0.279 秒，暂停在 0.284 秒且不再前进；关闭预览后原 Blob URL 不再可读。独立解码核对 48,044 字节原件、浏览器来源和原生读取：页面一次 `stat`、一次二进制读取，另一次只读用于核原件。自有 Agent 和工作区已清理，原草稿及原生清单已恢复。只验工作区 WAV 播放器，不覆盖扬声器输出、视频或聊天附件。[场景](../src/scenarios/licensed/workspace-audio.spec.ts)／[暂停截图](../.cache/e2e-workspace-audio-20261124/run1/shared-electron-0/workspace-audio-paused.png)／[独立业务核验](../.cache/e2e-workspace-audio-20261124/business-audio-run1.json)
- **固定回归 3 同轮通过，0 失败／未运行**：同一专用 Profile、单 Electron／worker，使用与当前生产源码匹配的完整编译应用。run1 实机 93.3 秒；[静态检查](../.cache/e2e-workspace-audio-20261124/check-e2e-at-run1.log)通过，9040 份源码、1214 个工件、2401 个运行输入及四个实际加载指纹一致。Electron 和 Host 正常退出、锁释放，10 份报告逐 SHA 归档。未调用模型或修改生产；看板本次 29／3／29，尚无历史缺项当次的原始上游证据，不算修复。[完整核验](../.cache/e2e-workspace-audio-20261124/verification-complete-run1.json)／[退出](../.cache/e2e-workspace-audio-20261124/run1-resource-release.json)

## 2026-11-24：工作区 XLSX 工作表切换与分页真实通过

- **新增 1 通过**：从独立 Matcha 工作区文件树打开 `库存.xlsx`，明细表 202 行分成 200 + 2 行，翻页无漏行、重行；从末页切到 3 行汇总表，切回明细回到第 1 页，再用上一页按钮返回。六次页面逐格比对独立解析的 XLSX 原件，检查页码和边界按钮。原生仅一次页面 `stat` 和二进制读取，另一次只读核原件，切表和翻页不重读。自有 Agent 和工作区已删除，原草稿与原生清单已恢复；未调用模型、未改生产。仅验 XLSX 预览，不覆盖 XLS、编辑或公式计算。[场景](../src/scenarios/licensed/workspace-sheet.spec.ts)／[末页截图](../.cache/e2e-workspace-sheet-20261124/run2/shared-electron-0/workspace-sheet-next.png)／[独立业务核验](../.cache/e2e-workspace-sheet-20261124/business-sheet-run2.json)
- **固定回归 3 同轮通过，0 失败／未运行**：同一专用 Profile、单 Electron／worker，使用与当前生产源码逐字节核对匹配的完整编译应用。run2 实机 97.2 秒，[静态检查](../.cache/e2e-workspace-sheet-20261124/check-e2e-at-run2.log)通过；9035 份源码、1214 个工件、2401 个运行输入及四个实际加载指纹一致。Electron 和 Host 正常退出，锁释放，10 份报告逐 SHA 归档。用量看板本轮 29／3／29，未复现历史冷启动缺项，不算修复。[完整核验](../.cache/e2e-workspace-sheet-20261124/verification-complete-run2.json)／[退出](../.cache/e2e-workspace-sheet-20261124/run2-resource-release.json)
- run1 因测试把 Serenity 的可解析定位器误标为裸 `PageElement`，停在 TypeScript 检查，未启动 Electron；改用 `Click.on` 的实际参数类型，未改断言。[原始失败](../.cache/e2e-workspace-sheet-20261124/check-e2e-at-run1.log#L12-L29)

## 2026-11-24：工作区 PNG 原图预览与重开真实通过

- **新增 1 通过**：从独立 Matcha 工作区的文件树打开 `横幅.png`，关闭再重开。两次均实际解码 96×64 原图；独立比对 176 字节原件、浏览器图像字节、全图像素及同次原生回执。每次页面执行一次 `stat` 和一次二进制读取；另外两次只读用于核原件，没有原生文件写入。自有 Agent 和工作区删除，原聊天草稿及原生清单恢复，未调用模型。[场景](../src/scenarios/licensed/workspace-image.spec.ts)／[重开截图](../.cache/e2e-workspace-image-20261124/run2/shared-electron-0/workspace-image-reopened.png)／[独立业务核验](../.cache/e2e-workspace-image-20261124/business-image-run2.json)
- **固定回归 3 同轮通过，0 失败／未运行**：同一专用 Profile／Electron、与当前源码匹配的完整应用。run2 实机 99.1 秒，[静态检查](../.cache/e2e-workspace-image-20261124/check-e2e-at-run2.log)通过；9030 份源码、1214 个工件、2401 个运行输入及四个实际加载指纹一致。Electron 和 Host 正常退出、锁释放，10 份报告逐 SHA 归档。用量看板本轮 29／3／29，历史冷启动缺项未修；本项不涉及聊天附件历史或模型读图。[完整核验](../.cache/e2e-workspace-image-20261124/verification-complete-run2.json)／[退出](../.cache/e2e-workspace-image-20261124/run2-resource-release.json)
- run1 因测试像素比较调用不存在的 `Buffer.repeat`，停在 TypeScript 检查，未启动应用；修正为等值的 Buffer 填充，未改产品或放宽断言。[原始失败](../.cache/e2e-workspace-image-20261124/check-e2e-at-run1.log#L11-L17)

## 2026-11-24：工作区插件开发新包被拒绝，原版预览仍可用

- **新增 1 通过**：正常开发实例从工作区打开 1.0.0；新 ZIP 漏打入口，真实上传返回 HTTP 400，原生状态与页面均显示同一错误。原 iframe 没换，计数从 1 点击到 2；关闭后从列表重开仍是 1.0.0，可再次点击。独立从两份 ZIP 复算并核原 revision、digest、HTML 和已安装清单未变；只停止自有实例，临时目录释放，工作区恢复。未改生产代码或调用模型。[场景](../src/scenarios/licensed/application-plugin-development-rejection.spec.ts)／[拒绝后截图](../.cache/e2e-application-development-rejection-20261124/run4/shared-electron-0/application-development-preview-rejected.png)／[独立业务核验](../.cache/e2e-application-development-rejection-20261124/business-development-rejection-run4.json)
- **固定回归 3 同轮通过，0 失败／未运行**：模型菜单、文本附件混合粘贴和用量看板。run4 使用经确认匹配当前源码的完整应用、同一个专用 Profile 和 Electron，84.7 秒；[静态检查](../.cache/e2e-application-development-rejection-20261124/check-e2e-at-run4.log)通过，9027 份源码、1214 个工件、2401 个运行输入及四个实际加载指纹匹配。Electron 和 Host 正常退出、锁释放，9 份报告独立归档。看板本轮 29／3／29，历史冷启动缺项未修。[完整核验](../.cache/e2e-application-development-rejection-20261124/verification-complete-run4.json)／[退出](../.cache/e2e-application-development-rejection-20261124/run4-resource-release.json)
- 首次因共享 Serenity 报告未启动，单独静态通过；另一次启动前遇到专用 Profile 锁，未启动。run4 保留原 runner 配置，三类报告写入本轮独占目录，不移动已有共享报告。[报告门禁](../.cache/e2e-application-development-rejection-20261124/resource-fence-before-static-run1.json)／[本轮报告摘要](../.cache/e2e-application-development-rejection-20261124/run4-report-archive.json)

## 2026-11-24：工作区真实插件开发实例打开、热更新、重开通过

- **新增 1 通过**：用正常 `app_plugins_sdk` 创建独占开发实例，向专用实例上传两份实际 ZIP；从工作区列表打开 1.0.0，同一页签自动加载 1.1.0，关闭后重开仍是 1.1.0。三个画面均实际点击计数器，独立从两份 ZIP 复算摘要并核原生 revision 1 → 2、预览 HTML 与安装清单未变。只停止本例实例，原生临时目录已释放、原工作区恢复；测试包留在本轮证据目录。未安装插件、运行 watch 或后台、调用模型。[场景](../src/scenarios/licensed/application-plugin-development-preview.spec.ts)／[重开截图](../.cache/e2e-application-development-preview-20261124/run4/shared-electron-0/application-development-preview-reopened.png)／[独立业务核验](../.cache/e2e-application-development-preview-20261124/business-development-preview-run4.json)
- **固定回归 3 同轮通过，0 失败／未运行**：模型菜单、文本附件混合粘贴和用量看板。run4 专用 Profile、同一完整应用和 Electron，91.2 秒；[完整静态](../.cache/e2e-application-development-preview-20261124/check-e2e-at-run4.log)通过，9026 份源码、1214 个工件、2401 个运行输入及四个加载指纹一致。Electron 和 Host 正常退出，锁释放，9 份报告逐 SHA 保全。看板本轮 29／3／29，历史冷启动缺项未修。[完整核验](../.cache/e2e-application-development-preview-20261124/verification-complete-run4.json)／[退出](../.cache/e2e-application-development-preview-20261124/native-process-release-run4.json)
- 保留首编 Host 缺导入、首轮静态 selector 类型错误和 run3 独立核验误把上一版正常日志当失败的原件。run3 依实际日志语义复算通过；run4 仅把测试包存放位置移出专用 Profile，断言未变。[编译](../.cache/e2e-application-development-preview-20261124/build-run1/build-host.log#L115)／[静态](../.cache/e2e-application-development-preview-20261124/check-e2e-at-run2.log#L11)／[核验归因](../.cache/e2e-application-development-preview-20261124/independent-log-history-boundary-run3.json)

## 2026-11-24：工作区「插件开发预览」真实空列表通过

- **新增 1 通过**：从工作区打开开发实例列表、刷新、关闭后重开。三次 UI 空态都与 Main 返回的实际零实例一致，刷新同一按钮确实从可用进入等待再恢复；原工作区状态恢复，3 项已安装插件及版本号 314 未变。只验空列表，非空实例、实际插件预览及热更新未验；未安装插件或调用模型。[场景](../src/scenarios/licensed/application-plugin-development-list.spec.ts)／[重开截图](../.cache/e2e-application-development-list-20261124/run1/shared-electron-0/application-development-list-reopened.png)／[原生核验](../.cache/e2e-application-development-list-20261124/business-development-list-run1.json)
- **固定回归 3 通过，0 失败／未运行**：模型菜单、文本附件混合粘贴和用量看板。run1 在匹配最新源码的完整应用与同一专用 Profile 上实跑 82.0 秒，[静态检查](../.cache/e2e-application-development-list-20261124/check-e2e-at-run1.log)通过；四个加载工件匹配、Electron 和 Host 正常退出、锁释放，9 份报告逐 SHA 保全。看板本次回包 29／3／29 条，不关闭历史冷启动缺项。[完整核验](../.cache/e2e-application-development-list-20261124/verification-complete-run1.json)／[退出](../.cache/e2e-application-development-list-20261124/native-process-release-run1.json)

## 2026-11-24：工作区 HTML、CSV 与固定三项在最新版同轮通过

- **run16 实机 5/5 通过**：HTML 正文和 SVG 字节与原件相同，两张 48×32 图片均解码，原生审计只有一次页面图片读取；CSV 两次预览均匹配 75 字节原件。模型菜单、文本附件混合粘贴及看板同轮通过，看板返回 29／3／29 条，17 次页面与原生统计一致；本轮未复现历史冷启动缺项，不算修复。125.6 秒，9023 份源码、1214 个工件、2401 个运行输入及四个实际加载指纹一致。Electron 和 Host 正常退出、进程释放、专用 Profile 解锁，10 份报告逐 SHA 保全。[完整核验](../.cache/e2e-workspace-html-20261124/verification-complete-run16.json)／[HTML 原生核验](../.cache/e2e-workspace-html-20261124/business-html-run16.json)／[CSV 原生核验](../.cache/e2e-workspace-html-20261124/business-csv-run16.json)／[退出](../.cache/e2e-workspace-html-20261124/native-process-release-run16.json)
- run15 隔离编译与完整组装成功；静态检查前有另一个匹配资源门禁的 Node 进程，未启动 Electron。确认进程退出、报告与 Profile 无占用后，run16 复用同一组装工件并重新核对源码。[原始记录](../.cache/e2e-workspace-html-20261124/run15-build-and-prelaunch.log)
- 新增的 [HTML 场景](../src/scenarios/licensed/workspace-html.spec.ts) 从真实工作区打开 `样本.html`；两处相对引用均显示同一张 48×32 图片，原生审计确认页面只读取图片一次。独立解码比对 HTML 正文和 SVG 原件，核对自有 Agent 与工作区删除、原草稿及原生清单恢复。run3 的 HTML 和受影响的 CSV 两项通过并正常退出；未包含固定三项，不拼接成绩。[截图](../.cache/e2e-workspace-html-20261124/run3/shared-electron-0/workspace-html-preview.png)／[HTML 核验](../.cache/e2e-workspace-html-20261124/business-html-run3.json)／[CSV 核验](../.cache/e2e-workspace-html-20261124/business-csv-run3.json)／[退出与范围](../.cache/e2e-workspace-html-20261124/verification-scope-run3.json)
- 独立核验首试把 1 秒抽样的 Renderer 日志当计数，且由 Playwright 首例时间加时长推得的窗口早于实际操作；按 Serenity 原始边界、全量原生调用及独立字节重算，未重跑或改断言。Chromium 报告不识别 `navigate-to` 指令；本轮只验证预览与 iframe 属性，不验收导航限制或其他媒体格式。[核验归因](../.cache/e2e-workspace-html-20261124/independent-reader-corrected-attribution-run3.json)
- run4 的 HTML、CSV 和固定三项断言均通过，看板 29／3／29，应用正常退出，10 份报告保全；但 `team-approval-drafts.ts` 在应用退出后、最终指纹核对前改变，已编译应用不再对应当时最新源码。按同一验收规则不计整轮通过。[执行](../.cache/e2e-workspace-html-20261124/execution-after-run4.json)／[变化证据](../.cache/e2e-workspace-html-20261124/source-drift-run4.json)／[退出](../.cache/e2e-workspace-html-20261124/native-process-release-run4.json)
- run5 的隔离编译正常退出，但编译期间聊天和团队页面有四个生产文件变化。run6 在隔离快照中因团队提示词页面重复声明中止，随后核对工作区该文件已变化；run7 编译正常退出，但 `useTeamPrompts.ts` 在编译期间发生变化。三轮均未组装或启动 Electron，未修改生产源码。[run5 变化](../.cache/e2e-workspace-html-20261124/build-run5/source-check-desktop.json)／[run6 编译原件](../.cache/e2e-workspace-html-20261124/build-run6/build-desktop.log)／[run6 输入核对](../.cache/e2e-workspace-html-20261124/build-run6/compiler-boundary.json)／[run7 变化](../.cache/e2e-workspace-html-20261124/build-run7/source-check-desktop.json)
- run8 桌面编译正常退出，但编译期间团队模块两份 Rust 源码变化，旧 Host 不能再复用；未启动 Electron。[编译结果](../.cache/e2e-workspace-html-20261124/build-run8/build-desktop-result.json)／[变化证据](../.cache/e2e-workspace-html-20261124/build-run8/source-check-desktop.json)
- run9 的 Host 正常编译、Job 排空；桌面编译因团队聊天仍引用已移除的 `useTeamRunLabels` 导出失败。该轮编译后 Host 两份投影源码也发生了变化；未组装或启动 Electron，未修改生产源码。[Host 结果](../.cache/e2e-workspace-html-20261124/build-run9/build-host-result.json)／[桌面编译原件](../.cache/e2e-workspace-html-20261124/build-run9/build-desktop.log)
- run10 的团队面板缺失导入已在当前源码补齐；Host 编译进入最终 crate 后超过 240 秒，守卫返回 124，只终止本次 Job，未组装或启动 Electron。[编译原件](../.cache/e2e-workspace-html-20261124/build-run10/build-host.log)／[资源结果](../.cache/e2e-workspace-html-20261124/build-run10/build-host-result.json)
- run11 的 Host 编译退出 0，整树排空，编译前后源码无变化；随后另一构建占用共享资源，未封存 Host 或启动 Electron，保留原件并在资源释放后重新验证。[Host 结果](../.cache/e2e-workspace-html-20261124/build-run11/build-host-result.json)／[占用记录](../.cache/e2e-workspace-html-20261124/resource-fence-after-host-run11.json)
- run12 已封存与当轮源码匹配的 Host；桌面编译虽正常退出，编译期间团队图和 store 又有变化，未组装应用、未启动 Electron。[Host 封存](../.cache/e2e-workspace-html-20261124/build-run12/host-proof.json)／[变化证据](../.cache/e2e-workspace-html-20261124/build-run12/source-check-desktop.json)
- run13 复用 SHA 已核对的 Host，桌面快照复制期间 `teams/store.ts` 已与刚读取的指纹不同，未开始编译或启动。保持原验收线，不在同一输入变化窗口盲目重跑。[复制与变化证据](../.cache/e2e-workspace-html-20261124/build-run13/source-drift-before-compile.json)
- run14 在 210 秒内未等到连续 120 秒无生产写入的窗口，返回 75；未编译、未启动 Electron，也未使用旧工件代替。[等待原件](../.cache/e2e-workspace-html-20261124/run14-stability-wait.log)

## 2026-11-24：HTML 预览首轮选集被看板冷启动少两条拦住

- run1 因新测试的调用记录数组缺类型，停在静态检查；补类型后 run2 静态通过。run2 模型菜单和文本附件混合粘贴通过；用量看板失败，随后 HTML、CSV 两项未运行。完整应用的四个加载工件与当前生产源码匹配，Electron 和 Host 正常退出、专用 Profile 解锁，16 份报告逐 SHA 保全。[静态失败](../.cache/e2e-workspace-html-20261124/check-e2e-at-run1.log)／[本轮执行](../.cache/e2e-workspace-html-20261124/execution-after-run2.json)／[原报告](../.cache/e2e-workspace-html-20261124/run2-report-archive.json)／[进程释放](../.cache/e2e-workspace-html-20261124/native-process-release-run2.json)
- 看板首个 HTTP 200 返回 27 条，后续四次取证快照均含相同的 29 条。原页近七天显示 749,805 token，缺两条共 91,858 token；页面与首个响应一致，差异已出现在上游响应。Gateway 同次日志只有耗时，没有首个原始结果或 `cacheStatus`，不能断言原生缓存就是根因，也不算故障恢复通过。未暖缓存、救援重载、放宽断言或改生产。[逐条复算](../.cache/e2e-workspace-html-20261124/dashboard-run2-difference.json)／[同次 Gateway 日志核对](../.cache/e2e-workspace-html-20261124/dashboard-run2-gateway-observations.json)
- 复查本地 28 份无替换、无观察错误的页面响应原件：recent 样本共 81 次，OpenClaw 55、Matcha 26，均返回 HTTP 200。没有真实的未知记录、原生结果未知、截断或 recent 失败样本，不新增假数据或把详情 503 当汇总失败。首个 OpenClaw 上游响应的缓存状态与两条缺失记录的原始状态仍不可得。

## 2026-11-24：团队「任务讨论」提示词保存、重载与恢复真实通过

- **新增 1 通过**：从正常设置入口编辑并保存「任务讨论」，重载界面后重新进入，逐字核对已保存正文。第二次正常保存恢复原文。独立核对只有这两次原生成功保存，版本 0 → 1 → 2；19 项原值、默认值及开发者开关全部恢复。未执行团队或调用模型。[场景](../src/scenarios/licensed/team-prompts-save.spec.ts)／[重开截图](../.cache/e2e-team-prompts-save-20261124/run2/shared-electron-0/team-prompts-saved-reopened.png)／[原生核验](../.cache/e2e-team-prompts-save-20261124/business-team-prompts-save-run2.json)
- **固定回归 3 通过，选集内 0 失败／未运行**：模型菜单、文本附件混合粘贴、用量看板。run2 静态及实机通过，93.6 秒；9012 源码／1214 工件／2401 运行输入和四个加载 SHA 均匹配，Electron 和 Host 正常退出，原进程消失、专用 Profile 解锁，9 份报告逐 SHA 保全。看板实际返回 29／3／29，本次没有未知用量、截断或汇总失败；历史冷启动缺项仍未关闭。[固定回归](../.cache/e2e-team-prompts-save-20261124/business-regression-run2.json)／[完整核验](../.cache/e2e-team-prompts-save-20261124/verification-complete-run2.json)／[进程释放](../.cache/e2e-team-prompts-save-20261124/native-process-release-run2.json)
- 构建首轮检测到团队界面源码在编译期间变化，未组装或启动；测试首轮因缺 `isEnabled` 导入止于静态。两次原件保留。本轮不覆盖其他提示词写入、冲突恢复或全屏焦点。[构建漂移](../.cache/e2e-team-prompts-save-20261124/source-drift-build-run1.json)／[静态失败](../.cache/e2e-team-prompts-save-20261124/check-e2e-at-run1.log)

## 2026-11-24：工作区 CSV 展开、预览与刷新重开真实通过

- **新增 1 通过**：在独立 Matcha Agent 工作区展开目录，预览 CSV，收起目录后刷新并重开同一文件。两次表格都与 75 字节原件一致，独立复算三行、中文、引号、字段内逗号和空格子，并核对 12 条原生读取回执。只创建并删除自有 Agent 及文件，原聊天草稿和原生清单恢复；未调用模型。[场景](../src/scenarios/licensed/workspace-csv.spec.ts)／[重开截图](../.cache/e2e-workspace-csv-20261124/run11/shared-electron-0/workspace-csv-reopened.png)／[原生核验](../.cache/e2e-workspace-csv-20261124/business-csv-run11.json)
- **固定回归 3 通过，选集内 0 失败／未运行**：模型菜单、文本附件混合粘贴、用量看板。run11 静态及实机通过，100.0 秒；与当前源码匹配的完整应用中，9011 源码／1214 工件／2401 运行输入和四个实际加载 SHA 均一致。Electron 与 Host 正常退出，原进程消失、专用 Profile 解锁，10 份报告逐 SHA 保全。看板响应 29／3／29 条，本轮无未知用量、截断或汇总读取失败，不关闭历史冷启动缺项。[固定回归](../.cache/e2e-workspace-csv-20261124/business-regression-run11.json)／[完整核验](../.cache/e2e-workspace-csv-20261124/verification-complete-run11.json)／[进程释放](../.cache/e2e-workspace-csv-20261124/native-process-release-run11.json)

## 2026-11-24：工作区 CSV 已核对真实读数，run4 因源码变动未验收

- run4 在同一专用应用通过 CSV 和模型菜单、文本附件混合粘贴、用量看板四项（106.2 秒）。首次展开目录并预览，手动收起后刷新，无需再次展开即可重开文件。独立核对 75 字节原件、三行表格和 12 条原生目录／文件读取回执；自有 Agent 及文件已删除，原草稿恢复，未发送模型消息。[场景](../src/scenarios/licensed/workspace-csv.spec.ts)／[重开截图](../.cache/e2e-workspace-csv-20261124/run4/shared-electron-0/workspace-csv-reopened.png)／[原生核验](../.cache/e2e-workspace-csv-20261124/business-csv-run4.json)
- **run4 整轮未通过**：静态检查、四个加载工件、正常退出及 10 份报告哈希均核对通过，但运行中四个生产 Rust 文件发生变化。run5 预检又确认团队界面源码也与旧工件不匹配，未启动。看板 run4 响应 29／3／29，历史冷启动缺项仍未关闭。[执行记录](../.cache/e2e-workspace-csv-20261124/execution-after-run4.json)／[报告保全](../.cache/e2e-workspace-csv-20261124/run4-report-archive.json)／[源码变化](../.cache/e2e-workspace-csv-20261124/source-drift-run4.json)／[run5 预检](../.cache/e2e-workspace-csv-20261124/preflight-run5.json)
- run1 因测试未使用的导入止于静态；run2 因专用 Profile 正被占用未启动。run3 固定三项通过、CSV 刷新断言失败：关闭预览不清除目录中的选中项，刷新会重新展开其祖先。run4 改为先手动收起并确认文件不可见，再验证刷新恢复；未改生产行为。[run1 静态失败](../.cache/e2e-workspace-csv-20261124/check-e2e-at-run1.log)／[run2 资源检查](../.cache/e2e-workspace-csv-20261124/resource-fence-before-static-run2.json)／[run3 归因](../.cache/e2e-workspace-csv-20261124/refresh-selection-boundary-run3.json)／[run3 原报告](../.cache/e2e-workspace-csv-20261124/run3-report-archive.json)
- run6 仅编译：新 Host 编译触发 Job 内存上限，原日志同时记录 Rust 读取 crate 元数据时的 Windows 1455。run7 单任务编译生成了新二进制、Cargo 返回 0，但有一个 Job 子进程未自行退出，守卫超时返回 124；不把这次编译记为完整成功。两次均未启动 Electron。[run6 原件](../.cache/e2e-workspace-csv-20261124/build-run6/build-host.log)／[run7 原件](../.cache/e2e-workspace-csv-20261124/build-run7/build-host.log)／[run7 守卫](../.cache/e2e-workspace-csv-20261124/build-run7/build-host-result.json)
- run8 复用增量缓存，Host 与隔离桌面／SDK 构建均正常返回，组装前后生产输入一致。首次准备误查旧包组装路径，在静态前停止；run9 静态通过，但本轮验证记录在检查期间更新，输入核对在启动前拒绝。run10 发现另一个 Electron E2E 持有专用 Profile，未启动、不抢锁。CSV 和固定三项均未在新版应用上执行。[新版应用组装](../.cache/e2e-workspace-csv-20261124/build-run8/assembly.json)／[run8 准备失败](../.cache/e2e-workspace-csv-20261124/launch-preparation-run8.log)／[run9 静态](../.cache/e2e-workspace-csv-20261124/check-e2e-at-run9.log)／[run9 准备失败](../.cache/e2e-workspace-csv-20261124/launch-preparation-run9.log)／[run10 占用核对](../.cache/e2e-workspace-csv-20261124/resource-fence-before-static-run10.json)

## 2026-11-24：定时任务状态筛选与双运行时隔离通过

- **新增 1 通过**：同一条两年后才到期的 OpenClaw 测试任务，暂停前只出现在「启用」、暂停后只出现在「暂停」，切换运行时自动回「全部」。核对五种筛选的计数、任务身份和两类空态，共 11 次页面观测；Matcha 未混入 OpenClaw 的任务。原生回执确认只创建、暂停、删除该测试任务，原有两条禁用的系统任务及 Matcha 清单均未改动。未触发调度、外部投递或模型；「执行中」「失败」只验证零结果，未覆盖非空状态。[场景](../src/scenarios/licensed/scheduled-task-filters.spec.ts)／[实机截图](../.cache/e2e-scheduled-filters-20261124/scheduled-filters-run3.png)／[同次原生核验](../.cache/e2e-scheduled-filters-20261124/business-filters-run3.json)
- **run3 固定回归 3 通过，选集内 0 失败／未运行**：模型菜单、文本附件混合粘贴、用量看板。完整静态通过，95.9 秒；8937 源码／960 工件／2347 运行输入与四个实际加载 SHA 一致。专用 Profile 上 Electron 和 Host 正常退出、无强停，原进程消失、锁释放，12 份报告逐 SHA 保全。看板本次响应 29／3／29，不关闭历史冷启动缺项；未知用量、截断和汇总失败仍缺真实输入。[完整核验](../.cache/e2e-scheduled-filters-20261124/verification-complete-run3.json)
- run1 在静态阶段因 Question 的动态属性访问被分层规则拒绝，未启动。run2 新增 1 失败、模型菜单通过、另 2 项未运行：把两条原生记录误当成可显示任务，实际都为禁用的系统任务。原证据及 13 份报告保留，应用正常退出；run3 仅补独占的远期测试任务。run3 的独立读取首试将排序摘要和原生返回顺序直接比较，按同次原件归一顺序后复核，未改变 E2E 断言或重跑。[静态失败](../.cache/e2e-scheduled-filters-20261124/check-e2e-at-run1.log)／[run2 原生证据](../.cache/e2e-scheduled-filters-20261124/filter-precondition-run2.json)／[run2 报告归档](../.cache/e2e-scheduled-filters-20261124/run2-report-archive.json)／[读取顺序归因](../.cache/e2e-scheduled-filters-20261124/independent-order-boundary-run3.json)

## 2026-11-24：定时任务创建草稿校验、计划预览与取消通过

- **新增 1 通过**：实际表单分别拒绝空名称、空消息、空 Cron 表达式和过去的单次时间；切回周期后保留草稿，预览从默认 09:00 变为自定义 18:00，取消重开恢复空表单和默认 09:00。独立核对前后两条原生读取回执及完整任务清单摘要：原 2 条均未变化，没有新增写入或触发调用。未创建、执行、外部投递或调用模型。[场景](../src/scenarios/licensed/scheduled-task-draft.spec.ts)／[实机截图](../.cache/e2e-scheduled-draft-20261124/scheduled-draft-run1.png)／[原生与页面核验](../.cache/e2e-scheduled-draft-20261124/business-draft-run1.json)
- **固定回归 3 通过，选集内 0 失败／未运行**：模型菜单、文本附件混合粘贴、用量看板。完整静态通过，83.9 秒，8936 源码／960 工件／2347 运行输入与四个实际加载 SHA 一致；同一专用 Profile，Electron 和 Host 正常退出、无强停，原进程消失、锁释放，12 份报告逐 SHA 保全。看板实际响应 29／3／29；当前样本没有未知记录、截断或汇总读取故障，不算这些分支或历史冷启动缺项已验收。[固定回归](../.cache/e2e-scheduled-draft-20261124/business-regression-run1.json)／[完整核验](../.cache/e2e-scheduled-draft-20261124/verification-complete-run1.json)

## 2026-11-24：旧会话用量明细的真实错误态与手动重试通过

- **新增 1 通过**：展开已知旧会话，只该行显示错误；收起后消失，重开产生另一条真实请求。两个请求均返回 503，各与同次 OpenClaw Gateway 的 `INVALID_REQUEST`、未取得会话原文日志对应。29 条汇总、12,891,294 token 和第 2 页行顺序不变；回第 1 页重开有效明细，6 个时间点与原生读取一致，没有重发有效明细请求。[场景](../src/scenarios/licensed/usage-session-unavailable.spec.ts)／[实机截图](../.cache/e2e-dashboard-detail-unavailable-20261124/dashboard-detail-error-run1.png)／[独立核验](../.cache/e2e-dashboard-detail-unavailable-20261124/business-unavailable-run1.json)
- **固定回归 3 通过，选集内 0 失败、0 未运行**：模型菜单、文本附件混合粘贴、用量看板。完整静态通过，93.7 秒；8935 源码、960 工件、2347 运行输入和四个加载 SHA 匹配。专用 Profile 上 Electron 和 Host 正常退出、无强停，原进程消失、锁释放，11 份报告逐 SHA 保全。独立核验首试因两处记录时钟相差 1 ms 未匹配重试；按同路径、同状态的实际 Renderer 回执核对同次原件，未重跑或改变测试期望。只验错误态，未修复旧会话明细或历史冷启动缺项，不算全页面覆盖。[原核验问题](../.cache/e2e-dashboard-detail-unavailable-20261124/independent-clock-boundary-run1.json)／[完整核验](../.cache/e2e-dashboard-detail-unavailable-20261124/verification-complete-run1.json)

## 2026-11-24：从聊天返回用量看板保留筛选和页码真实通过

- **新增 1 通过**：OpenClaw 以「全部／按时间」离开第 2 页，进入可用的聊天页后正常返回；未重载或切换运行时，筛选、页码和 5 条有序记录都保留，返回时有一条新的原生统计响应。翻回第 1 页，先前打开的明细不自动展开；手动重开核对原会话 6 个时间点，沿用同一份原生明细，不重复请求。[场景](../src/scenarios/licensed/usage-navigation.spec.ts)／[返回截图](../.cache/e2e-dashboard-navigation-20261124/dashboard-after-return-run2.png)／[独立核验](../.cache/e2e-dashboard-navigation-20261124/business-navigation-run2.json)
- **固定回归 3 通过，run2 选集内 0 失败、0 未运行**：模型菜单、文本附件混合粘贴、用量看板。完整静态通过，92.7 秒；8933 源码、960 工件、2347 运行输入和四个加载 SHA 匹配。专用 Profile 上 Electron 和 Host 正常退出、无强停，原进程消失、锁释放，11 份报告逐 SHA 保全。未调用模型、未改生产；历史冷启动少一条仍未修复。[固定回归](../.cache/e2e-dashboard-navigation-20261124/business-regression-run2.json)／[完整核验](../.cache/e2e-dashboard-navigation-20261124/verification-complete-run2.json)
- **run1 新增 1 失败、固定 3 项业务通过、0 未运行**：OpenClaw 第 2 页首条真实记录仍在汇总中，但明细返回 503，页面显示读取失败；同次 Gateway 日志确认 `INVALID_REQUEST`，原因是未取得会话原文。具体为何未取得尚未查明。原轮未走到离开与返回，Electron 和 Host 正常退出，14 份报告保全。run2 在第 1 页验证可读明细，再从第 2 页往返；不算修复第 2 页的旧记录明细。[原始失败](../.cache/e2e-dashboard-navigation-20261124/run1-command.log)／[同次原生归因](../.cache/e2e-dashboard-navigation-20261124/detail-failure-attribution-run1.json)

## 2026-11-24：用量看板会话明细跨行、筛选和运行时隔离真实通过

- **新增 1 通过**：打开 Matcha 第二行自动收起第一行；真实「7 天」筛选无已知记录，返回「已返回记录」恢复第二行且没有再发明细请求。切到 OpenClaw 不携带旧明细，再切回 Matcha 不自动展开，点开原行产生一个新请求。按原页面响应和独立原生读取核对 4 个明细请求、6 次明细画面及 9 次用量统计；两条同为 28,737 token 的会话用不同会话身份与时间区分。[场景](../src/scenarios/licensed/usage-session-detail-isolation.spec.ts)／[实际第二行](../.cache/e2e-dashboard-detail-isolation-20261124/run2/shared-electron-0/usage-details-c93d85bf-1329-4619-a412-54564ac2fb9c-2-matcha-agent-opened.png)／[独立业务核验](../.cache/e2e-dashboard-detail-isolation-20261124/business-isolation-run2.json)
- **固定回归 3 通过，run2 选集内 0 失败、0 未运行**：模型菜单、文本附件混合粘贴、用量看板；原看板实际响应 29／3／29。完整静态通过，94.1 秒，8932 源码／960 工件／2347 运行输入和四个实际加载 SHA 不变。专用 Profile 上 Electron、Host 正常退出，无强停，原进程消失、锁释放，9 份报告逐 SHA 保全。只改测试，未调用模型；历史冷启动缺项和用量未知／截断／错误分支仍未验收。[固定回归](../.cache/e2e-dashboard-detail-isolation-20261124/business-regression-run2.json)／[完整核验](../.cache/e2e-dashboard-detail-isolation-20261124/verification-complete-run2.json)／[资源释放](../.cache/e2e-dashboard-detail-isolation-20261124/run2-resource-release.json)
- run1 的 4 项用例断言均通过，正常退出，固定 3 项已独立核对；但新增场景的日志没有解析嵌套 Question，漏了 6 个阶段的计数和画面字段，独立核验失败，新增块未验收。仅修测试日志取值后重跑，未改变断言；run1 的失败和 9 份报告保留。[首轮独立核验失败](../.cache/e2e-dashboard-detail-isolation-20261124/independent-evidence-error-run1.json)／[首轮报告归档](../.cache/e2e-dashboard-detail-isolation-20261124/run1-report-archive.json)

## 2026-11-24：用量看板完整分页和切换回首页真实通过

- **新增 1 通过**：用 OpenClaw 实际返回的 29 条记录，从第 1 页走到第 6 页再逐页返回；逐行核对顺序、会话身份和 token 数，末页 4 条，首末页对应按钮禁用。分别从第 2 页切换分组、时间或运行时，均回到首页；切回 OpenClaw 也不会恢复第 2 页。26 次画面分别与同场景原始页面响应和独立原生读取相符，原运行时和默认筛选恢复；未生成用量或调用模型。[场景](../src/scenarios/licensed/usage-pagination.spec.ts)／[末页截图](../.cache/e2e-dashboard-pagination-20261124/final-openclaw-page-run1.png)／[独立业务核验](../.cache/e2e-dashboard-pagination-20261124/business-pagination-run1.json)
- **固定回归 3 通过，选集内 0 失败／未运行**：模型菜单、文本附件、原用量看板。新增和原看板的证据按场景时间、请求 ID 分开核对；原场景实际响应为 29／3／29。完整静态通过，112.5 秒；8931 源码／960 工件／2347 运行输入及四个加载 SHA 不变。专用 Profile 上 Electron 和 Host 正常退出、无强停，原进程消失、锁释放，11 份报告逐 SHA 保全。历史冷启动少一条仍未修复，不算全页覆盖。[固定回归](../.cache/e2e-dashboard-pagination-20261124/business-regression-run1.json)／[完整核验](../.cache/e2e-dashboard-pagination-20261124/verification-complete-run1.json)／[资源释放](../.cache/e2e-dashboard-pagination-20261124/run1-resource-release.json)

## 2026-11-24：团队提示词「成员介绍」资料拼装、填入项校验和放弃真实通过

- **新增 1 通过**：分别核对介绍规则与资料引导；删除或重复「角色标识」都不能保存，恢复一次后可保存但未点击。原文、草稿、放弃后三次完整预览均有新原生成功回执；成员名、角色和三段示例资料填入准确，编辑资料不改介绍规则，放弃后预览逐字恢复。19 项配置及 revision 0 不变，原开发者开关恢复；未生成真实成员介绍、未保存或调用模型。[场景](../src/scenarios/licensed/team-prompts-introduction-preview.spec.ts)／[草稿截图](../.cache/e2e-team-prompts-introduction-20261124/run1/shared-electron-0/team-prompts-introduction-preview.png)／[独立业务核验](../.cache/e2e-team-prompts-introduction-20261124/business-team-introduction-run1.json)
- **固定回归 3 通过，0 失败／未运行**：模型菜单、文本附件、用量看板。看板实际响应 29／3／29，历史冷启动缺项仍未关闭。完整静态通过，78.5 秒；8929 源码／960 工件／2347 运行输入及四个实际加载 SHA 不变。专用 Profile 上 Electron 和 Host 正常退出、无强停，原进程消失、锁释放，10 份报告逐 SHA 保全。未执行实际保存或全屏焦点，不是全页验收。[固定回归](../.cache/e2e-team-prompts-introduction-20261124/business-regression-run1.json)／[完整核验](../.cache/e2e-team-prompts-introduction-20261124/verification-complete-run1.json)／[资源释放](../.cache/e2e-team-prompts-introduction-20261124/run1-resource-release.json)

## 2026-11-24：团队提示词「工作流设计」草稿预览和恢复默认真实通过

- **新增 1 通过**：原文、合成草稿、恢复默认三次预览各有新原生成功回执。逐字核对正文，只有设计规则变化，示例团队、运行标识和两名示例成员不变；恢复默认后全文回到本次原样。保存／恢复按钮状态、19 项原生配置及 revision 0 不变、开发者开关恢复均已核验。未保存、建图、执行团队或调用模型；本次原正文恰为默认，未验证覆盖已保存的自定义项。[场景](../src/scenarios/licensed/team-prompts-design-preview.spec.ts)／[草稿截图](../.cache/e2e-team-prompts-design-20261124/run1/shared-electron-0/team-prompts-design-preview.png)／[独立业务核验](../.cache/e2e-team-prompts-design-20261124/business-team-design-run1.json)
- **固定回归 3 通过，0 失败／未运行**：模型菜单、文本附件、用量看板；看板响应 29／3／29，早期冷启动缺项未修，缺首个上游原始响应。完整静态通过，76.6 秒；8928 源码／960 工件／2347 运行输入以及四个实际加载 SHA 不变。专用 Profile 上 Electron 和 Host 正常退出、无强停，原进程消失、锁释放，10 份报告逐 SHA 保全。仅此块，不是全页验收。[固定回归](../.cache/e2e-team-prompts-design-20261124/business-regression-run1.json)／[完整核验](../.cache/e2e-team-prompts-design-20261124/verification-complete-run1.json)／[资源释放](../.cache/e2e-team-prompts-design-20261124/run1-resource-release.json)

## 2026-11-24：团队提示词「节点执行」四种拼装示例真实通过

- **新增 1 通过**：工作、审核及各自续办四种示例；选预览不改编辑规则，切审核返工规则则联动到审核示例。独立核对四份真实正文和各自的新原生成功回执：审核才有返工流向，续办保留各自的完成协议，并追加补办说明和示例用户补充。19 项配置及 revision 0 不变，无原生保存或执行命令，原设置恢复。未执行团队或调用模型。[场景](../src/scenarios/licensed/team-prompts-execution-preview.spec.ts)／[实际截图](../.cache/e2e-team-prompts-execution-20261124/run1/shared-electron-0/team-prompts-execution-preview.png)／[独立业务核验](../.cache/e2e-team-prompts-execution-20261124/business-team-execution-run1.json)
- **固定回归 3 通过，0 失败／未运行**：模型菜单、文本附件、用量看板；看板页面响应 29／3／29，历史冷启动缺项仍未解决。完整静态通过，75.9 秒；8927 源码／960 工件／2347 运行输入及四个加载 SHA 不变。专用 Profile 上 Electron 和 Host 正常退出、无强停，原进程消失、锁释放，10 份报告逐 SHA 保全。未同轮复跑补答、全屏或其他提示词场景，不算全页完成。[固定回归](../.cache/e2e-team-prompts-execution-20261124/business-regression-run1.json)／[完整核验](../.cache/e2e-team-prompts-execution-20261124/verification-complete-run1.json)／[资源释放](../.cache/e2e-team-prompts-execution-20261124/run1-resource-release.json)

## 2026-11-24：频道新增入口和取消草稿真实验收通过

- **新增 1 通过**：OpenClaw 的新增目录显示五种频道，Matcha 直接打开微信绑定。默认 Agent 与原生目录一致；空会话下核对保存／登录按钮，取消重开后草稿清空、原运行时恢复。双运行时四份原生库存前后一致，新增写入、登录和连接操作 0。[场景](../src/scenarios/licensed/channels-add-drafts.spec.ts)／[OpenClaw 截图](../.cache/e2e-channels-add-drafts-20261124/openclaw-channel-draft-run3.png)／[Matcha 截图](../.cache/e2e-channels-add-drafts-20261124/matcha-channel-draft-run3.png)／[独立业务核验](../.cache/e2e-channels-add-drafts-20261124/business-channels-add-drafts-run3.json)
- **固定回归 3 通过，0 失败／未运行**：模型菜单、文本附件、用量看板；未发送模型消息。看板实际响应 29／3／29，17 次投影与原生数据相符，历史冷启动缺项仍未解决。run3 完整静态通过，75.5 秒；8926 源码／960 工件／2347 运行输入及四个实际加载 SHA 不变。同一专用 Profile，Electron 和 Host 正常退出、无强停，原进程消失、Profile 解锁，14 份报告逐 SHA 保全。[固定回归](../.cache/e2e-channels-add-drafts-20261124/business-regression-run3.json)／[完整核验](../.cache/e2e-channels-add-drafts-20261124/verification-complete-run3.json)／[资源释放](../.cache/e2e-channels-add-drafts-20261124/run3-resource-release.json)
- C 盘仍无空间，本轮仅将测试驱动进程树的临时目录指向 E 盘，核对 Node 实际取值后启动；未改系统设置、未删除旧文件，不改测试或退出判据。下方 run2 失败原样保留。频道账号保存、登录与连接不在本轮范围，全页覆盖未完成。[临时目录证据](../.cache/e2e-channels-add-drafts-20261124/driver-temp-run3.json)／[本轮报告保全](../.cache/e2e-channels-add-drafts-20261124/run3-report-archive.json)

## 2026-11-24：频道新增入口和取消草稿断言通过，整轮因临时盘满未验收

- **新增 1 项操作通过**：OpenClaw 显示五种可添加频道，Matcha 直接打开微信绑定；默认 Agent、空会话时的按钮状态和取消后重开清空均通过。双运行时四份库存前后一致，锚点后 10 条原生调用均为读取，未保存、登录或连接。[场景](../src/scenarios/licensed/channels-add-drafts.spec.ts)／[OpenClaw 目录](../.cache/e2e-channels-add-drafts-20261124/openclaw-channel-draft-run2.png)／[Matcha 草稿](../.cache/e2e-channels-add-drafts-20261124/matcha-channel-draft-run2.png)／[业务核验](../.cache/e2e-channels-add-drafts-20261124/business-channels-add-drafts-run2.json)
- **固定回归 3 项操作通过，0 项未运行；整轮失败**。模型菜单、文本附件和用量看板的业务证据独立复算通过；看板响应 29／3／29，历史冷启动缺项仍未解决。run2 完整静态通过，8926 源码／960 工件／2347 运行输入及四个实际加载 SHA 不变。73.5 秒后退出阶段报 `ENOSPC`，C 盘临时目录所在卷剩余 0 字节；确切写入文件未确认。runner exit 1，缺 Electron 正常退出收据。Host 已正常退出，原进程消失、Profile 解锁、14 份报告逐 SHA 保全；不能以资源释放代替验收。[原命令](../.cache/e2e-channels-add-drafts-20261124/run2-command.log)／[固定回归核验](../.cache/e2e-channels-add-drafts-20261124/business-regression-run2.json)／[失败和资源核验](../.cache/e2e-channels-add-drafts-20261124/failure-and-release-run2.json)
- run1 因两个未使用导入止于静态，未启动应用。后续复跑前同时检查系统临时盘和工作区空间；专用 Profile 和原报告不动，不放宽正常退出判据。[原静态失败](../.cache/e2e-channels-add-drafts-20261124/check-e2e-at-run1.log)

## 2026-11-24：运行状态页手动刷新与取消修复真实通过

- **新增 1 通过**：手动刷新 Matcha Agent，独立比对页面本次请求与唯一新 Rust 状态回执，均为 `running`。打开 OpenClaw 修复确认框，默认焦点在「取消」，取消后弹窗数量为 0，双方仍运行，原生启停／重启／修复操作 0；没有确认修复或调用模型。[场景](../src/scenarios/licensed/runtime-status-actions.spec.ts)／[确认框截图](../.cache/e2e-runtime-status-actions-20261124/openclaw-repair-confirmation-run2.png)／[独立业务核验](../.cache/e2e-runtime-status-actions-20261124/business-runtime-status-run2.json)
- **固定回归 3 通过，实跑 0 失败／未运行**：模型菜单、文本附件、用量看板；本轮看板响应 29／3／29，不关闭历史冷启动缺项。完整静态通过，run2 71.9 秒；8925 源码／960 工件／2347 运行输入和四个加载 SHA 不变。专用 Profile 解锁，Electron 和 Host 正常退出、无强停，12 份报告逐 SHA 保全。[固定回归](../.cache/e2e-runtime-status-actions-20261124/business-regression-run2.json)／[完整核验](../.cache/e2e-runtime-status-actions-20261124/verification-complete-run2.json)／[资源释放](../.cache/e2e-runtime-status-actions-20261124/run2-resource-release.json)
- run1 因新增测试未使用导入止于静态，应用未启动。run2 独立核验器首试漏匹配报告的截图标签引号，保留原件，只校正报告读取并对同次证据复核，未重跑应用。[原静态失败](../.cache/e2e-runtime-status-actions-20261124/check-e2e-at-run1.log)／[原核验失败](../.cache/e2e-runtime-status-actions-20261124/independent-runtime-status-run2-initial.json)

## 2026-11-24：团队提示词「完成补答」三种拼装示例真实通过

- **新增 1 通过**：仅修复格式、声明冲突、缺少声明三种预览逐项核对正文、规则和结果声明；只切换示例不改变正在编辑的规则，改规则则联动示例。四次新 Rust 预览成功，19 项正文、默认值和 revision 0 不变，0 次保存。原规则、示例、编辑模式和开发者开关恢复；未执行团队或调用模型。[场景](../src/scenarios/licensed/team-prompts-repair-preview.spec.ts)／[实际预览](../.cache/e2e-team-prompts-examples-20261124/run2/shared-electron-0/team-prompts-repair-preview.png)／[独立业务核验](../.cache/e2e-team-prompts-examples-20261124/business-team-prompts-run2.json)
- **固定回归 3 通过，0 失败／未运行**：模型菜单、文本附件、用量看板；本轮看板页面响应为 29／3／29，不关闭历史冷启动缺项。完整静态通过，run2 74.7 秒；8924 源码／960 工件／2347 运行输入和四个实际加载 SHA 不变。同一专用 Profile，Electron 正常退出、Host graceful／scope 0、Job 0 无强停，原进程消失、锁释放，10 份报告逐 SHA 保全。[固定回归](../.cache/e2e-team-prompts-examples-20261124/business-regression-run2.json)／[完整核验](../.cache/e2e-team-prompts-examples-20261124/verification-complete-run2.json)／[资源释放](../.cache/e2e-team-prompts-examples-20261124/run2-resource-release.json)
- 首轮原样保留：**新增 1 失败、固定 1 通过／2 未运行**。录像显示正文已渲染，Playwright 83 次判可见；Serenity 对长正文中心点另作命中检查，超出滚动区而超时。只将 Page 可见定位改为含可见正文的滚动区，不改生产、超时或正文和回执断言。原轮正常退出、未保存、13 份报告保全。[原命令](../.cache/e2e-team-prompts-examples-20261124/run1-command.log)／[录像帧](../.cache/e2e-team-prompts-examples-20261124/repair-run1-trace-preview.jpg)／[归因](../.cache/e2e-team-prompts-examples-20261124/visibility-attribution-run1.json)／[原轮资源释放](../.cache/e2e-team-prompts-examples-20261124/run1-resource-release.json)

## 2026-11-24：团队提示词「任务讨论」的草稿、预览与放弃真实通过

- **新增 1 通过**：通过正常开发者开关进入，原正文、合成草稿的多行预览逐字核对，各有一条 Rust 成功回执。空正文和额外占位符均阻止保存；放弃恢复原正文，开发者开关恢复关闭。19 项原生正文、默认值及 revision 0 均不变，新增保存调用 0；未验证持久化保存或其他分组，未执行团队、调用模型。[场景](../src/scenarios/licensed/team-prompts-draft.spec.ts)／[实际预览](../.cache/e2e-team-prompts-20261124/run3/shared-electron-0/team-prompts-edited-preview.png)／[独立业务核验](../.cache/e2e-team-prompts-20261124/business-team-prompts-run3.json)
- **固定回归 3 通过，选集内 0 失败／未运行**：模型菜单、文本附件、用量看板；页面实际响应 29／3／29，历史冷启动差异未关闭。完整静态通过；run3 74.7 秒，8923 源码／960 工件／2347 运行输入及四个加载 SHA 不变。Electron 正常退出、Host graceful／scope 0、Job 0 无强停，原进程消失、Profile 解锁、10 份报告逐 SHA 保全。[固定回归](../.cache/e2e-team-prompts-20261124/business-regression-run3.json)／[完整核验](../.cache/e2e-team-prompts-20261124/verification-complete-run3.json)／[资源释放](../.cache/e2e-team-prompts-20261124/run3-resource-release.json)

## 2026-11-24：全屏提示词编辑器收起后未恢复焦点，保留失败

- run2 已核对原预览、完成全屏编辑；真实「收起」后弹窗数为 0，展开按钮可定位但 5 秒内未获焦点。**新增 1 失败、固定 1 通过／2 未运行，runner exit 1**。放弃恢复原正文、原生配置和开发者开关，不曾保存。应用正常退出、原生进程与锁释放，13 份报告保全。保留独立全屏场景及原断言，不以普通编辑的通过覆盖该失败；未改生产。run1 仅因测试参数类型失败，未启动应用。[全屏场景](../src/scenarios/licensed/team-prompts-fullscreen.spec.ts)／[失败依据](../.cache/e2e-team-prompts-20261124/fullscreen-focus-failure-run2.json)／[原命令](../.cache/e2e-team-prompts-20261124/run2-command.log)／[资源释放](../.cache/e2e-team-prompts-20261124/run2-resource-release.json)／[最初静态失败](../.cache/e2e-team-prompts-20261124/check-e2e-at-run1.log)

## 2026-11-24：手动组队的成员选择与队长交接真实通过

- **新增 1 通过**：从团队侧栏打开创建弹窗，核对 OpenClaw／Matcha Agent 的可选原生名单（各 1 名，OpenClaw 系统 Agent 不可选）；搜索空态、跨运行时保留已选、指定唯一队长、移除队长后自动交接、移除最后一人后禁止提交，9 个阶段逐项核对。取消恢复原字段、运行时、页签与触发按钮焦点；团队列表、双运行时 Agent／会话、模型路由不变，原生新增创建调用 0。未创建团队、执行 TeamSkill 或调用模型。[场景](../src/scenarios/licensed/team-member-draft.spec.ts)／[实际双运行时队长](../.cache/e2e-team-member-draft-20261124/run2/shared-electron-0/team-member-draft-mixed-leader.png)／[独立业务核验](../.cache/e2e-team-member-draft-20261124/business-team-member-draft-run2.json)
- **固定回归 3 通过，0 失败／未运行**：模型菜单、文本附件、用量看板；实际页面响应 29／3／29，不关闭历史冷启动差异。完整静态通过，run2 77.7 秒，8916 源码／960 工件／2347 运行输入及四加载 SHA 不变。Electron 正常退出、Host graceful／scope 0、Job 0 无强停，原进程消失、专用 Profile 解锁，10 份报告保全。run1 静态因未使用导入失败，未启动应用。[原静态失败](../.cache/e2e-team-member-draft-20261124/check-e2e-at-run1.log)／[固定回归](../.cache/e2e-team-member-draft-20261124/business-regression-run2.json)／[完整核验](../.cache/e2e-team-member-draft-20261124/verification-complete-run2.json)／[资源释放](../.cache/e2e-team-member-draft-20261124/run2-resource-release.json)

## 2026-11-24：应用目录「让 Agent 制作」追加草稿真实通过

- **新增 1 通过**：在真实「添加插件」菜单选择「让 Agent 制作」，自动回到原 Matcha Agent 草稿；原两行逐字保留，第三行仅追加一次中文提示。用户消息仍为 0，双运行时原生会话与模型路由不变；完整安装清单仍为 3 项／revision 282，开发实例仍为 0，自有草稿已清除。未发送或调用模型，未制作、预览或安装插件。[场景](../src/scenarios/licensed/application-plugin-authoring.spec.ts)／[实际草稿](../.cache/e2e-application-authoring-20261124/run1/shared-electron-0/application-plugin-authoring-draft.png)／[独立业务核验](../.cache/e2e-application-authoring-20261124/business-application-authoring-run1.json)
- **固定回归 3 通过，0 失败／未运行**：模型菜单、文本附件、用量看板；用量本轮实际页面响应 29／3／29，历史冷启动 28／29 差异仍未关闭。完整静态通过，run1 76.8 秒，8915 源码／960 工件／2347 运行输入及四加载 SHA 不变。Electron 正常退出、Host graceful／scope 0、Job 0 无强停，原进程消失、专用 Profile 解锁，9 份共享报告逐 SHA 保全。辅助准备首试因脚本复制的换行校验停在静态和应用启动前，不计场景运行。[准备原件](../.cache/e2e-application-authoring-20261124/launcher-preparation-run0.json)／[固定回归](../.cache/e2e-application-authoring-20261124/business-regression-run1.json)／[完整核验](../.cache/e2e-application-authoring-20261124/verification-complete-run1.json)／[资源释放](../.cache/e2e-application-authoring-20261124/run1-resource-release.json)

## 2026-11-24：调用记录筛选、翻页、刷新及同次历史真实通过

- **新增 1 通过**：设置内正常进入调用记录，首页和下一页各 50 条且原生 ID 无重叠；手动刷新有真实页面请求，诊断模块与「成功」各 18 条，「等待中」为 0。打开原生确认的诊断记录，核对字节、条目、技术 ID 与 4 版状态变更；关闭恢复原行焦点。业务核验读取当轮 Rust 公共资料与 UI，不导出新归档。未覆盖系统剪贴板、超过 50 版历史、专门的推送事件或失败重试。[独立核验](../.cache/e2e-call-log-20261124/business-call-log-run5.json)／[详情](../.cache/e2e-call-log-20261124/run5/shared-electron-0/call-log-detail.png)／[分页](../.cache/e2e-call-log-20261124/run5/shared-electron-0/call-log-page-2.png)／[空态](../.cache/e2e-call-log-20261124/run5/shared-electron-0/call-log-empty.png)
- **固定回归 3 通过，0 失败／未运行**：默认 `personal/gpt-6-luna`、文本附件、用量看板；未发模型消息，历史冷启动 28／29 差异继续保留。完整静态通过，run5 78.4 秒，8914 源码／960 工件／2347 运行输入及四加载 SHA 不变。Electron 正常退出、Host graceful／scope 0、Job 0 无强停，原进程消失、专用 Profile 解锁、10 份报告保全。run4 仅供静态通过，旧编号检查拒绝在启动前运行，不计业务成绩。[原三项](../.cache/e2e-call-log-20261124/business-regression-run5.json)／[执行](../.cache/e2e-call-log-20261124/execution-after-run5.json)／[正常退出](../.cache/e2e-call-log-20261124/run5-resource-release.json)／[完整核验](../.cache/e2e-call-log-20261124/verification-complete-run5.json)

## 2026-11-24：调用记录首轮实跑发现测试跨快照读取，原结果保留

- run1 仅静态：测试字段名与分层门禁的 `module` 禁用名冲突，改测试命名、未改规则。run2 完整静态通过，真实 Electron 运行 **新增 1 失败、固定 3 未运行，runner exit 1**。系统约每 5 秒记录一次 `repair.status`，调用记录随事件重读；测试逐单元格采集期间首屏滚动更新，随后又读到两条更新的原生记录。原始 UI 与后读列表不是同一快照，不能判产品丢行。[静态失败](../.cache/e2e-call-log-20261124/check-e2e-at-run1.log)／[原始实跑](../.cache/e2e-call-log-20261124/run2-command.log)／[行偏移与时序](../.cache/e2e-call-log-20261124/first-page-attribution-run2.json)
- 改为在两次相同原生读之间一次性采集全部 UI 单元格，保存首个失配，不跳过新记录、不停实时更新、不改生产。原 run2 Electron 正常退出、Host graceful／scope 0、Job 0，原进程退出、锁释放，12 份报告逐 SHA 保全。[执行与工件](../.cache/e2e-call-log-20261124/execution-after-run2.json)／[资源释放](../.cache/e2e-call-log-20261124/run2-resource-release.json)
- run3 的首页／下一页／返回／刷新均核对 50 行，诊断模块及成功筛选各核对 18 行，两次原生读相同。打开详情时，测试错误地把 Serenity note 的描述写进 CSS 行号；未验证详情、空态或固定三项。已按真实行号修正，不改断言。原失败与 12 份报告保留，已独立核正常退出和资源释放。[原始失败](../.cache/e2e-call-log-20261124/run3-command.log)／[实际列表](../.cache/e2e-call-log-20261124/run3/shared-electron-0/call-log.json)／[资源释放](../.cache/e2e-call-log-20261124/run3-resource-release.json)

## 2026-11-24：应用目录只读浏览真实通过，固定三项同轮通过

- **新增 1 项**：从正常应用入口逐项核对 3 个已安装应用，验证按真实 ID、名称、描述检索，详情与 Main 原生清单一致，返回保留查询并恢复条目焦点，无匹配时清除搜索恢复全量和输入焦点。8 个阶段独立复算；完整目录及 revision 282 不变。实际截图核对详情、空结果和清除。未打开或修改已安装应用。[原生与 UI 核验](../.cache/e2e-application-browse-20261124/business-application-browse-run2.json)／[详情](../.cache/e2e-application-browse-20261124/run2/shared-electron-0/application-plugin-browse-detail.png)／[空结果](../.cache/e2e-application-browse-20261124/run2/shared-electron-0/application-plugin-browse-absent.png)／[清除](../.cache/e2e-application-browse-20261124/run2/shared-electron-0/application-plugin-browse-cleared.png)
- **固定回归 3 通过，0 失败／未运行**：默认 `personal/gpt-6-luna` 无 fallback、111 字节 UTF-8 附件、用量看板 17 次投影及真实页面响应 29／3／29；未发模型消息，看板历史冷启动 28／29 不因本轮通过关闭。[固定回归](../.cache/e2e-application-browse-20261124/business-regression-run2.json)
- 完整静态通过；真实 run2 88.7 秒，8908 源码／960 工件／2347 运行输入和四加载 SHA 前后不变。同一专用 licensed 实例，runner exit 0、无 worker 错误、Electron 正常退出、Host graceful／scope 0、Job 0 无强停，实际 PID 消失、锁释放、10 份报告逐 SHA 保全。仅此应用浏览块通过，不代表应用页其余功能已验收。[静态](../.cache/e2e-application-browse-20261124/check-e2e-at-run2.log)／[执行](../.cache/e2e-application-browse-20261124/execution-after-run2.json)／[资源释放](../.cache/e2e-application-browse-20261124/run2-resource-release.json)／[完整核验](../.cache/e2e-application-browse-20261124/verification-complete-run2.json)

## 2026-11-24：应用目录 run1 定位到测试选择器重复，固定三项未运行

- 最新完整应用打开了应用列表，但测试的 `button[id]` 同时匹配插件标题和「更多操作」，首阶段无法读取条目。**新增 1 失败、固定 3 未运行，runner exit 1**。仅把标题及焦点定位收窄到真正的插件标题，不改业务断言或生产代码。[原始失败](../.cache/e2e-application-browse-20261124/run1-command.log)
- 独立比对 Main 原生目录，前后均为 revision 282、3 个应用，完整数据不变。Electron 正常退出、Host graceful／scope 0、Job 0 无强停，原进程均已消失，10 份报告逐 SHA 保全。[执行与工件](../.cache/e2e-application-browse-20261124/execution-after-run1.json)／[资源释放](../.cache/e2e-application-browse-20261124/run1-resource-release.json)

## 2026-11-24：诊断包正文与同次原生回执真实通过，固定三项同轮通过

- 本轮新增 **1 项**：正常设置页一次导出，实际 ZIP **2 条目／131,482 字节**，CRC、正文及安全边界独立核对通过；页面成功提示、归档 ID 和统计与唯一 collect、download 及同次 completed 回执一致。实际截图显示 2 条目且不显示本地路径。仅释放本次确认的保存副本，保留证据 ZIP 和原生归档。本包只包含状态 JSON 与有界 OpenClaw 日志；未实际触发通用文件日志摘要、原生保存对话框、取消／轮转或恢复。[独立核验](../.cache/e2e-diagnostics-content-20261124/business-diagnostics-run1.json)／[实际截图](../.cache/e2e-diagnostics-content-20261124/run1/shared-electron-0/diagnostics-archive-saved.png)
- 固定回归 **3 项**：模型菜单 `personal/gpt-6-luna` 无 fallback、111 字节 UTF-8 文本附件、用量看板 17 次投影与实际页面响应 29／3／29。未调用模型；看板调试观察影响时序，历史冷启动 28／29 差异仍未关闭。[回归复算](../.cache/e2e-diagnostics-content-20261124/business-regression-run1.json)
- 最新完整应用复用已核 Windows Host `58410c3a…`，正式重编桌面和 SDK，期间生产源码无漂移；实跑 89.3 秒，同一专用 licensed 实例，8908 源码／960 工件／2347 运行输入及四加载 SHA 前后不变。runner exit 0、无 worker 错误，Electron 正常退出、Host graceful／scope 0、Job 0，实际 PID 均已消失，锁与报告资源释放。仅诊断此块及固定回归通过，不是全页验收。[组装](../.cache/e2e-diagnostics-content-20261124/build-current/assembly.json)／[运行退出](../.cache/e2e-diagnostics-content-20261124/execution-after-run1.json)／[资源释放](../.cache/e2e-diagnostics-content-20261124/run1-resource-release.json)／[完整汇总](../.cache/e2e-diagnostics-content-20261124/verification-complete-run1.json)

## 2026-11-24：诊断实跑准备更新；Host 已核对，桌面源码待冻结

- 诊断成功提示在正常 UI 出现时即读取，并将提示、页面统计、ZIP 和同次原生回执的条目数对齐；不要求 4 秒提示在解析 ZIP 后仍可见。最新 `check:e2e` 通过（100 场景／135 lint／64 边／17 结构），未启动应用。[静态检查](../.cache/e2e-diagnostics-content-20261124/check-e2e-toast-capture.log)
- 生产侧已重新开始收口。Windows x64 Host 的有界 Cargo 构建正常退出；独立核对实际二进制 SHA `58410c3a…`、2355 个构建清单输入及其余 46 个未变 Host 输入。桌面源码仍在写入，未冻结或组装完整应用。诊断入口将在完整工件就绪后重跑静态与资源检查，再跑诊断及固定三项；本轮两类真实通过均为 0，看板历史冷启动差异仍未关闭。[工件与准备](../.cache/e2e-diagnostics-content-20261124/host-reuse-and-launch-preparation.json)

## 2026-11-24：应用目录新增检索／详情／返回焦点覆盖，看板补首次失配证据；实跑被当前生产Main边界阻塞

- 新增Applications只读场景，复用现有Fixture注入的ApplicationPlugin：从正常侧栏进入，不造包／安装／打开应用；运行时读取Main公开完整catalog和revision，核全部列表、大小写与首尾空格ID／名称／描述搜索、详情名称／版本／来源／开关／全部能力、返回保留查询并聚焦原条目、无匹配与清除后完整列表／搜索焦点。最后独立恢复查询／侧栏并核完整原生目录不变；真实安装条目缺失时失败，不自动补包。[场景](../src/scenarios/licensed/application-plugin-browse.spec.ts)／[范围](../.cache/e2e-application-browse-20261124/acceptance-boundary.json)／[基线](../.cache/e2e-application-browse-20261124/baseline.json)
- 用量看板仅补E2E首次及45秒终态失配留证：保留当次native snapshot、原页面Promise响应、后读UI与截图；截图／debugger影响时序明确记录。原45秒预算、原生只读范围、精确Question与固定三项不变；不暖缓存、不救援重载、不改生产freshness，历史28／29缺项仍open。[改动基线](../.cache/e2e-usage-failure-evidence-20261124/baseline.json)／[原Question未变核对](../.cache/e2e-usage-failure-evidence-20261124/final-inputs.json)
- 初次静态在新增标签模板的unknown类型收窄处exit2，原失败保留，已作局部类型修正；修正后及最终恢复断言完整检查均100场景／135lint／64边／17结构通过（4GiB整树Job0），不计功能通过；新代码尚无真实应用成绩。[原始静态失败](../.cache/e2e-application-browse-20261124/check-e2e-initial.log)／[修正后检查](../.cache/e2e-application-browse-20261124/check-e2e-final.log)／[最终代码检查](../.cache/e2e-application-browse-20261124/check-e2e-freeze.log)
- 当前实跑存在真实权限边界：peer已停止生产写入，其23文件最终SHA与当前字节逐一匹配；control.ts仍只有isTeamChange引用而无定义，tsconfig.node未纳入新event源。开发watcher会因Electron落盘重启日常实例，生产收口已暂停，本侧无代修／停止watcher权限。**未构建未完成版本、未用旧app、未启动诊断或应用目录E2E；本轮新增通过0、固定回归新通过0。**专用Profile无锁、共享报告为空，全部生产缺陷和未覆盖页继续open；待真正可构建版本后依块同轮跑固定三项。[当前阻塞与SHA](../.cache/e2e-application-browse-20261124/current-app-blocker.json)

## 2026-11-24：诊断导出新增正文／同call核验已补，初次静态通过，待最新完整应用实跑

- 窄扩现有DiagnosticsArchive owner与正式场景，不另建生命周期：一次正常页面导出后，核唯一collect／download及opaque ID、同call completed收据、UI条目／字节；将仅本次导出保全到新空证据目录，以Python -I只读ZIP CRC／完整正文／边界／允许条目、Host双peer封闭状态与脱敏日志结构，不解压、不执行、不读取继承导出或其他Profile内容。仅删除SHA仍匹配的自有saved copy，原生owner归档和证据保留。[范围](../.cache/e2e-diagnostics-content-20261124/acceptance-boundary.json)／[基线](../.cache/e2e-diagnostics-content-20261124/baseline.json)
- 完整静态99场景／135lint／64边／17结构初次及最终检查均通过，**尚未真实验收**；正式E2E固定保存位置不等于原生保存dialog通过，未验证轮转／取消／任意秘密脱敏／故障恢复。后续按peer实际生产字节与完整app SHA再冻结，原三项只算固定回归、不算新增；技能可用性／连接器update等已证失败继续保留。[初次静态](../.cache/e2e-diagnostics-content-20261124/check-e2e-initial.log)／[最终静态](../.cache/e2e-diagnostics-content-20261124/check-e2e-final.log)
- 独立ZIP／同call／固定回归／实际退出核验器及正式构建组装衔接已准备，未执行freeze、构建或启动。17:25:42Z实际核到10个生产输入已偏离旧完整app，peer确认还在写组织事件／刷新链；专用Profile无锁、共享报告为空。**不以旧app跑“最新源码验收”**，待该真实生产写入结束后集中构建；此时未占Profile／报告／构建目录。[实际源码差异](../.cache/e2e-diagnostics-content-20261124/source-drift-coordination.json)／[组装准备来源](../.cache/e2e-diagnostics-content-20261124/build-preparation-provenance.json)
- 后续peer报告开发watcher会因Electron源码保存而重启日常实例，已暂停该侧Electron后续写入；本侧只读核当前control.ts仍仅引用isTeamChange而无定义，不冻结这些未完成字节、不代修生产、不操作watcher／日常实例。launch及核验入口已改为本块尚未生成的新完整app，避免误用旧路径；准备脚本仅语法检查，等待实际可构建生产版本。[准备状态与SHA](../.cache/e2e-diagnostics-content-20261124/prepared-verifiers-current.json)

## 2026-11-24：新增启停覆盖确证生产可用性投影残留，run4保留失败并转下一独立块

- 完整可见状态断言下run4 **1固定回归通过／1新增失败／2未运行／exit1**，117.0秒。本次自有技能导入→自动启用→卡片禁用→重载→详情重启用均实际到达；同enable call succeeded／accepted／invalidKeys=[]、native disabled=false／eligible=true／selectable=true／reason=null，而详情可用性仍“已禁用”、card“不可选择”，双开关与底部“已启用”。前4份投影一致，第5份确切失败，不是超时或原生启用失败。[原始失败](../.cache/e2e-skills-state-20261124/run4-command.log)／[独立原生与源码归因](../.cache/e2e-skills-state-20261124/failure-attribution-run4.json)
- 根因链：InstalledOwner复制的selectedSkill仅更新enabled、保留旧disabled reason；store更新enabled与reason但保留禁用时eligible/selectable。**未改生产，未refresh／reload救绿，不再同前提重跑本块。**finally正常UI精确卸载，5次owned write与双peer事实恢复、source释放；8906源码／960工件／2346输入稳定，Electron正常exit0、Host scope0／graceful、Job0，原PID29496／54284／2144实际gone，13报告保全。原三项最近完整结果仍为run2独立3通过，不拼入run4；接着补诊断包正文／同call收据，不把固定回归算新增。[执行工件](../.cache/e2e-skills-state-20261124/execution-after-run4.json)／[实际释放](../.cache/e2e-skills-state-20261124/run4-resource-release.json)

## 2026-11-24：可用性复现run3先遇测试底部文案重复定位，已收窄，原轮仍失败

- 新完整断言下run3 **1通过／1失败／2未运行／exit1**，109.5秒；导入、禁用、重载可用性与原生值一致，但详情底部`div.border-t span`同时命中文案span和Switch内部thumb，strict mode直接拒绝，尚未重新启用。本次只改Page为底部左侧直接文案span，不用first／忽略重复／减少断言；原生5xx或可用性问题未在此轮得到新动态结论。[原始失败](../.cache/e2e-skills-state-20261124/run3-command.log)
- 自有技能仍由正常UI精确卸载，同call removed、双peer目录／Session／routing恢复、source释放；8906源码／960工件／2346输入无漂移，Electron正常exit0、Host scope0／graceful、Job0，原PID2980／43228／55540实际gone、11报告保全。run2画面矛盾继续open，不以本轮清理通过代替业务通过。[执行](../.cache/e2e-skills-state-20261124/execution-after-run3.json)／[实际释放](../.cache/e2e-skills-state-20261124/run3-resource-release.json)

## 2026-11-24：启停run2原始4项通过，但画面暴露可用性矛盾，不计整块验收通过

- run2原runner **4通过／exit0／worker errors=[]**，153.3秒；固定回归原三项完整通过，17份用量投影／页面29／3／29及附件全文恢复一致。自有技能5次精确write及6份开关／manifest观察通过，双peer事实恢复、自有source释放；8906源码／960工件／2346输入前后稳定，Electron正常exit0、Host scope0／graceful、Job0无强停，原PID35592／37912／38028实际不存在，9报告保全。[原始输出](../.cache/e2e-skills-state-20261124/run2-command.log)／[原三项独立复算](../.cache/e2e-skills-state-20261124/business-regression-run2.json)／[实际释放](../.cache/e2e-skills-state-20261124/run2-resource-release.json)
- 实阅本次enabled-detail截图发现：底部与双开关已启用，详情“可用性”仍已禁用，底层card不可选择；同阶段native为disabled=false／eligible=true／selectable=true／reason=null。原开关断言及冻结独立oracle漏验可用性，**原始run与窄oracle保留，不覆盖洗绿；补充完整验收verifiedPassed=false**。现仅扩E2E读取card／详情可用性和底部文案，并在新run3验证原生一致性；不修产品、SDK或降低期待，原三项不算新增覆盖。[画面与原生矛盾](../.cache/e2e-skills-state-20261124/visual-state-run2.json)／[未通过的合并验收](../.cache/e2e-skills-state-20261124/verification-complete-run2.json)

## 2026-11-24：自有技能启停首轮失败定位为E2E标题锚点，原失败保全，待修后复验

- 源码匹配完整app同轮run1 **1通过／1失败／2未运行／exit1**，整轮102.6秒。导入、自带自动启用、卡片禁用、重载后disabled与完整正文核对均已到达；打开详情后读取底层card时，原E2E以同名h3求closest article，真实trace内card与modal两标题都命中，modal没有article祖先，Serenity返回null后抛nodeName异常。详情重启用尚未点击，不称启停整块通过。仅将原Page卡片锚点从同名heading收窄为同名标题button，未改产品／SDK／期待／超时／picker边界。[原始失败](../.cache/e2e-skills-state-20261124/run1-command.log)／[独立归因](../.cache/e2e-skills-state-20261124/failure-attribution-run1.json)
- finally已通过原UI精确卸载本次合成技能，同call removed、双peer目录／Session／routing精确恢复，自有source释放；未重试任何mutation。8906源码／960工件／2346输入与四加载SHA稳定，Electron正常exit0、Host scope0／graceful、Job0无强停；原PID18280／10060／64100实际不存在、Profile解锁、11报告逐SHA保全。**原run1保持失败，原三项本轮未完整执行；后继需新run全选集重新实跑，不拼历史成绩。**[执行与工件](../.cache/e2e-skills-state-20261124/execution-after-run1.json)／[实际释放](../.cache/e2e-skills-state-20261124/run1-resource-release.json)

## 2026-11-24：自有技能禁用／详情重启用场景已补，静态通过，待真实运行

- 复用原Fixture-owned LocalSkills及真实目录picker，新增独立skills-state场景：仅创建本次两文件合成技能，经正常UI导入与自动启用、卡片禁用、同Renderer重载、详情重启用、再次重载和精确卸载。每次变更绑定同call与typed config result；原完整manifest、双peer其余目录／Session／routing前后核对，独立恢复UI与释放自有source，不执行技能、不碰继承连接器。窄扩原回执核对以区分导入与随后自动启用，不用另一Ability重复拥有资源。[场景](../src/scenarios/licensed/skills-state.spec.ts)／[基线](../.cache/e2e-skills-state-20261124/baseline.json)／[范围](../.cache/e2e-skills-state-20261124/acceptance-boundary.json)
- 完整静态99场景／135lint／64边／17结构通过；**尚未业务通过**。下一轮仍以逐SHA匹配的最新完整app、专用licensed与原三项同run执行，OpenClaw没有Matcha式Session application回执，不伪造ACK或执行证明；既有生产阻塞均不关闭。[静态](../.cache/e2e-skills-state-20261124/check-e2e-initial.log)

## 2026-11-24：双peer技能目录与原三项同轮真实通过（4通过）

- 同一licensed／Electron／worker，run1 **4通过／runner exit0／worker errors=[]**，整轮146.2秒；OpenClaw真实33项、Matcha默认Agent真实2项，24份技能观察完整核对卡片／搜索／来源／六种状态／网格列表／双peer详情及同Renderer重载，目录／scope／Session／routing前后不变，0技能mutation／模型消息。原三项另17份用量投影与原Promise完整29／3／29响应一致，111字节中文UTF-8附件全文及草稿／暂存恢复独立通过，默认personal/gpt-6-luna无fallback。[原始输出](../.cache/e2e-skills-directory-20261124/run1-command.log)／[技能独立核验](../.cache/e2e-skills-directory-20261124/business-skills-run1.json)／[原三项独立复算](../.cache/e2e-skills-directory-20261124/business-regression-run1.json)／[合并验收](../.cache/e2e-skills-directory-20261124/verification-complete-run1.json)
- 8905源码／960工件／2346运行输入、四实际加载SHA及冻结测试／核验器前后稳定，复用仍逐SHA匹配源码的最新已编译完整app-current（Host b7e1c639…），不称再次全量编译。Electron正常exit0signal=null、Host scope0／graceful、Job0无强停，峰2.341GiB；原owned PID41592／33304／63796实际不存在、Profile解锁、9报告逐SHA保全。四截图真实非空，本次两张画面可见详情正文及Matcha双卡片；DOM／原生字段独立核验通过，但不冒称四张均视觉检查。独立oracle不重实现ICU名称排序，仅独立核名称全集与启用／核心分组后沿冻结全网格顺序验证筛选。**未验安装／启停／配置／批量／卸载／执行／当前Session加载；连接器update路由、导入owner0、Matcha工具及看板历史28／29仍open，全页未完成。**[源码工件与退出](../.cache/e2e-skills-directory-20261124/execution-after-run1.json)／[实际资源释放](../.cache/e2e-skills-directory-20261124/run1-resource-release.json)／[报告保全](../.cache/e2e-skills-directory-20261124/run1-report-archive.json)

## 2026-11-24：双peer技能目录正式场景已补，静态通过，待源码匹配应用实跑

- 新增skills-directory场景，复用原唯一Fixture／UseElectron，不替换本地技能导入owner。只读双peer真实完整目录：OpenClaw runtime-instance、Matcha默认Agent scope，精确核卡片名称／正文／来源／版本／原生可用性／开关可用状态及卸载权限，补首尾空格大写ID／名称／无结果、内置／用户安装来源、OpenClaw六种状态、网格／列表、两peer详情原字段与不同控件、同Renderer重载后正常重入。每阶段读原生目录／Session／routing及新增write审计，禁止技能mutation、市场、剪贴板与外部应用；Matcha候选不冒称已加载。[正式场景](../src/scenarios/licensed/skills-directory.spec.ts)／[本块基线](../.cache/e2e-skills-directory-20261124/baseline.json)／[范围](../.cache/e2e-skills-directory-20261124/acceptance-boundary.json)
- 完整静态98场景／135lint／64边／17结构通过，**只说明静态，尚未业务通过**。下轮仍同run选技能目录＋原三项；按实际源码／工件／输入SHA核匹配后复用最新完整已编译app（Host b7e1c639…），不重复编译未变字节、不抢Profile／报告。连接器保留自有资源未触碰，生产update白名单／导入owner0／Matcha工具／看板历史28／29仍open，全页未完成。[最终静态](../.cache/e2e-skills-directory-20261124/check-e2e-final.log)

## 2026-11-24：连接器阻塞后原三项独立复验通过（3通过）

- 复用逐SHA仍匹配当前生产源码的最新完整app-current（Host b7e1c639…），同一licensed／Electron／worker原三项独立run1 **3通过／runner exit0／worker errors=[]**：模型菜单9.6秒、混合paste2.9秒、看板31.7秒，整轮71.1秒；17份双peer用量投影与页面原Promise完整29／3／29响应精确相符，111字节中文UTF-8附件全文SHA与原草稿／暂存恢复独立通过，默认personal/gpt-6-luna无fallback，0模型消息。不打开连接器页、不status／probe／重试或清理其保留资源；**不把本轮与失败连接器拼成四项通过**。[原始输出](../.cache/e2e-usage-post-connectors-20261123/run1-command.log)／[独立业务复算](../.cache/e2e-usage-post-connectors-20261123/business-regression-run1.json)／[合并验收](../.cache/e2e-usage-post-connectors-20261123/verification-complete-run1.json)
- 8899源码／960工件／2346运行输入、四实际加载SHA及冻结测试／核验器前后稳定。Electron19848／launcher4800正常exit0signal=null、Host scope0／graceful、Job0无强停、峰2.319GiB，原三个owned进程实际不存在、Profile解锁、9报告逐SHA归档。仅复用源码与工件仍匹配的已编译完整应用，不称再次全量编译；看板28／29历史问题、连接器update路由、导入owner0及Matcha工具问题仍open，全页未完成。[源码工件与退出](../.cache/e2e-usage-post-connectors-20261123/execution-after-run1.json)／[实际资源释放](../.cache/e2e-usage-post-connectors-20261123/run1-resource-release.json)／[报告保全](../.cache/e2e-usage-post-connectors-20261123/run1-report-archive.json)

## 2026-11-23：连接器编辑真实失败，确认生产update路由未登记；独立回归另行复验

- 新源码匹配完整app-current（Host b7e1c639…）同一licensed／Electron／worker run1 **1通过／1失败／2未运行／runner exit1**，整轮86.6秒：模型菜单9.1秒通过，连接器46.0秒失败，paste与看板未运行。公开Authorization canary拒绝、唯一upsert／created／written／revision1／applied1、初始重载及取消编辑原fact／0mutation通过；保存编辑正常发出一次POST `/api/external-connectors/update`，原日志／trace在15:53:10.791Z记录HTTP502／UNAVAILABLE，随后113次公开审计无admitted update。不得把已有创建或静态通过当编辑与启停成功。[原始输出](../.cache/e2e-connectors-edit-20261123/run1-command.log)／[原始业务观察](../.cache/e2e-connectors-edit-20261123/run1/shared-electron-0/external-connectors.json)／[独立失败归因](../.cache/e2e-connectors-edit-20261123/failure-attribution-run1.json)
- 源码与实际纯函数独立执行一致：Renderer使用update专属路由，Main已有handler与Rust owner，但 [route-boundary](../../electron/api/route-boundary.ts#L560-L570) 未登记update；`getHostApiRequestDependency('POST',…,'ipc')=null`／mainOwned=false，IPC在dispatch前拒绝。upsert／remove实际返回runtime／true。**这是生产接线缺口；未改生产、白名单、期望、超时或通过另一入口替代编辑。**本次自有连接器 `e2e-connectors-fd2771ce-cfc7-4b6e-9e30-bba4466b5ead` 保留，update-pending未重发／盲删，原端点已释放且0网络连接；该阻塞只影响连接器编辑后续禁用／重启用／probe／delete，不拦其他页面。
- 8899源码／960工件／2346运行输入、四加载SHA及冻结核验器稳定；Electron51752／launcher51140正常exit0signal=null，Host scope0／graceful、Job0无强停、峰2.279GiB，原三个owned进程实际不存在、Profile解锁、15报告逐SHA归档，资源释放独立通过；退出通过不覆盖业务失败。下一轮原三项独立实跑，历史导入／Matcha工具／看板28／29仍open，全页未完成，无commit／push。[执行与退出](../.cache/e2e-connectors-edit-20261123/execution-after-run1.json)／[实际资源释放](../.cache/e2e-connectors-edit-20261123/run1-resource-release.json)／[报告保全](../.cache/e2e-connectors-edit-20261123/run1-report-archive.json)

## 2026-11-23：连接器自有HTTP编辑与启停已补，静态通过，待同次真实验收

- 沿原external-connectors场景与唯一Fixture-owned ExternalConnectors扩展：保留公开密钥canary拒绝／创建／unsupported探测／零网络／精确删除，补取消编辑无mutation、同ID保存名称／描述／自有loopback路径、禁用重载、重新启用重载及编辑器回填。每次update在点击前冻结原Call Log集合与明确期望，只接受唯一新call、同ID终态、递增revision／appliedRevision和精确公开fact；unknown不重发或盲清理，关闭编辑器核集合0，不更改生产或继承资源。[正式场景](../src/scenarios/licensed/external-connectors.spec.ts)／[本块基线](../.cache/e2e-connectors-edit-20261123/baseline.json)／[验收边界](../.cache/e2e-connectors-edit-20261123/acceptance-boundary.json)
- 完整静态通过97场景／135lint／64边／17结构。实际生产仅Organization tools.rs两处说明字节变化，已按正式入口重编Host dev／jobs1，组装新独立完整app-current（Host b7e1c639…），其余桌面／SDK／CLI／AppServer／OpenClaw逐SHA匹配后复用，不冒称重复全量构建；8899源码／960工件／2346运行输入已冻结。**尚未真实通过，下一轮同run选四项含原三项；不将无真实秘密的私有字段默认状态写成秘密保留、HTTP已连接或原生会话执行通过。**历史导入／Matcha工具／看板28／29仍open，全页未完成。[最终静态](../.cache/e2e-connectors-edit-20261123/check-e2e-final.log)／[新完整应用组装](../.cache/e2e-connectors-edit-20261123/build-current/assembly.json)

## 2026-11-23：双peer原生插件目录、列表详情与原三项同次通过（4通过）

- run2使用与当前生产源码匹配的新完整app-current（Host55bcffd2…），同一licensed Profile／Electron／worker **4通过／runner exit0／worker errors=[]**：模型菜单9.5秒、插件56.6秒、混合paste2.7秒、看板31.6秒，整轮126.9秒。15份插件投影独立逐字段复算一致：OpenClaw四项完整身份／版本／启用状态／描述／配套技能／pills、首尾空格大写ID搜索、类型与启用筛选、列表原生details展开／收起、双peer来回与同Renderer正常本地重入。Matcha实际默认Agent范围目录0条，sessionState=not_observed，仅核空目录／筛选／视图／scope隔离，不冒称正向插件开关、安装卸载或执行。用户两张真实截图显示World Tools展开及Matcha空目录，与本轮事实一致。[原始命令](../.cache/e2e-native-plugin-peers-20261123/run2-command.log)／[15份独立业务投影](../.cache/e2e-native-plugin-peers-20261123/business-plugins-run2.json)／[合并验收](../.cache/e2e-native-plugin-peers-20261123/verification-complete-run2.json)
- 双peer完整目录／Session／routing／OpenClaw执行状态与mutation audit全程保持，0插件mutation／模型；原三项17份用量投影、同次原Promise完整29／3／29响应、111字节UTF-8附件全文SHA及草稿／暂存恢复独立通过。8899源码／960工件／2346运行输入、四实际加载SHA和冻结测试／核验器无漂移；Electron40160／launcher45220正常exit0signal=null，Host scope0／graceful、Job0无强停，峰2.351GiB。原三个owned进程实际释放，40160被结束后新conhost复用，按创建时间区分且未终止；Profile解锁、9报告逐SHA归档，共享资源空闲。[原三项复算](../.cache/e2e-native-plugin-peers-20261123/business-regression-run2.json)／[执行与工件](../.cache/e2e-native-plugin-peers-20261123/execution-after-run2.json)／[实际退出与PID复用](../.cache/e2e-native-plugin-peers-20261123/run2-resource-release.json)／[报告保全](../.cache/e2e-native-plugin-peers-20261123/run2-report-archive.json)
- 首轮语言owner误判及全部失败证据保留；修后完整静态通过（97场景／135lint／64边／17结构），只改E2E读取真实Settings语言，不修改产品。**本块和原三项通过不等于全页面完成；导入owner0、Matcha工具合同及看板历史28／29冷启动差异仍open**，Debugger下通过不关闭历史问题，不合并为Team图工具动态验证，无commit或push。[修后静态](../.cache/e2e-native-plugin-peers-20261123/check-e2e-language-owner.log)

## 2026-11-23：插件双peer首轮语言前提误判，原失败与正常退出分别保留

- 正式重编SDK／完整桌面（exit0／Job0／峰4.019GiB）与Host dev／j1（exit0／Job0／峰7.347GiB），新独立app-current的Host SHA55bcffd2…；8899源码／960工件／2346运行输入及四加载SHA稳定。插件＋原三项run1 **1通过／1失败／2未运行／runner exit1**，整轮58.9秒：模型菜单9.1秒通过，插件15.8秒在首OpenClaw全网格观察失败，paste／usage未运行。未把模型菜单或静态通过当整组验收。[新构建组装](../.cache/e2e-native-plugin-peers-20261123/build-current/assembly.json)／[首轮原始输出](../.cache/e2e-native-plugin-peers-20261123/run1-command.log)
- 首份真实卡片为中文，测试却读未被产品使用的i18nextLng并fallback到en，结果把“内置”／中文配套技能／“4个插件”与英文资源比较。独立按真实中文资源重算4张完整卡片、计数与DOM均精确；双peer目录／Session／routing／audit、最终事实不变。追通现有Settings持久owner及App同步i18n，**只将新NativePlugins Ability的语言读取改为matchaclaw-settings.state.language**，不修改实际语言、产品、Profile或精确断言。首轮及启动冻结核验器保持原样，下一轮同选四项。[直接语言差异及复算](../.cache/e2e-native-plugin-peers-20261123/failure-attribution-run1.json)／[单行测试修正](../.cache/e2e-native-plugin-peers-20261123/language-owner-correction/formal-correction.diff)／[旧核验器保全](../.cache/e2e-native-plugin-peers-20261123/run1-frozen-verifiers-preserved.json)
- Electron43876／launcher14740正常exit0signal=null，Host scope0／graceful、Job0无强停，原三个owned进程实际不存在，Profile解锁、13报告逐SHA归档，真实资源释放通过；**正常恢复／退出不覆盖首轮失败，后续插件阶段及原三项整组仍待复验**。实际Matcha目录0条，不冒称正向Matcha插件功能；0mutation／模型，历史导入／工具／看板问题保留。[执行与退出](../.cache/e2e-native-plugin-peers-20261123/execution-after-run1.json)／[实际资源释放](../.cache/e2e-native-plugin-peers-20261123/run1-resource-release.json)／[报告归档](../.cache/e2e-native-plugin-peers-20261123/run1-report-archive.json)

## 2026-11-23：原生插件页补双peer目录与列表详情，正式静态通过，待新工件实跑

- 沿既有native-plugins场景扩展Matcha默认Agent scope目录，不把OpenClaw execution／runtime shape套给Matcha；新持久NativePlugins Ability仅由原唯一Fixture注入，Interaction复用原owner，不新建应用或Profile。原OpenClaw唯一world-tools身份／版本／开关状态、类型／启用筛选保留，补全部卡片的名称／ID／版本／完整描述／配套技能／pills、首尾空格大写搜索、原生details展开／收起、Matcha真实目录及启用／禁用／空查询、双peer来回及同Renderer正常本地重入；每阶段精确核双目录、OpenClaw执行状态、Session目录、routing和0新增mutation。[正式场景](../src/scenarios/licensed/native-plugins.spec.ts)／[本块改前基线](../.cache/e2e-native-plugin-peers-20261123/baseline.json)／[完整增量](../.cache/e2e-native-plugin-peers-20261123/formal-final.diff)／[独立验收边界](../.cache/e2e-native-plugin-peers-20261123/acceptance-boundary.json)
- 首静态因Question计算索引被现有分层门禁拒绝，仅改成字面量分支，最终完整静态通过（97场景文件／135lint／64边／17结构），diff检查及10份Python核验／构建脚本语法通过；准备快照shell反斜线SyntaxError原样记录，改Path.as_posix后完成，无应用或构建副作用。**目前仅静态，不称双peer插件业务已通过；实际Matcha若为空，仅证明空目录／筛选／scope隔离，不冒称正向插件查询／开关或安装卸载。**[首失败](../.cache/e2e-native-plugin-peers-20261123/check-e2e-initial.log)／[最终静态](../.cache/e2e-native-plugin-peers-20261123/check-e2e-launch-final.log)／[准备结果](../.cache/e2e-native-plugin-peers-20261123/prepared-final.json)
- 14:59Z实际SHA确认Organization tools.rs与application/team_mcp.rs两项生产变化，旧完整app不再匹配，未启动旧字节验收。本侧已冻结新独立build-current，待原owner集中cargo自然释放后按正式入口重编Host／SDK／完整桌面，再同run选择插件＋原模型菜单／混合paste／用量看板四项；不抢target、Profile或reports，不改生产或预算。导入owner0、Matcha工具及看板28／29历史问题保留，全页仍未完成。[实际构建差异](../.cache/e2e-native-plugin-peers-20261123/current-production-build-state.json)／[新构建边界](../.cache/e2e-native-plugin-peers-20261123/build-current/build-boundary.json)

## 2026-11-23：双运行时Agent目录与原三项同次通过（4通过）

- run3同一源码匹配的最新完整app-current／licensed Profile／Electron／worker，**4通过／runner exit0／worker errors=[]**：Agent目录27.4秒、模型菜单9.5秒、混合paste2.8秒、看板32.0秒，整轮102.1秒。双peer完整身份／名称、首尾空格及大写ID查询、名称查询、空结果清除、网格／紧凑列表、页内切模板Tab返回保留筛选、同Renderer重载后正常本地重入及默认空查询／网格，共18份投影独立复算一致；原目录／会话／routing／display／头像及Call Log不变，0mutation／模型消息。用户提供的两张真实截图分别显示Matcha单卡网格与OpenClaw双Agent列表；不将Read图片空返回冒称工具视觉验收。[正式场景](../src/scenarios/licensed/agent-directory.spec.ts)／[原始命令](../.cache/e2e-agent-directory-20261123/run3-command.log)／[18份独立业务投影](../.cache/e2e-agent-directory-20261123/business-directory-run3.json)
- 原三项17份双peer用量投影、同次原Promise完整29／3／29响应、111字节UTF-8附件全文SHA及草稿／暂存恢复独立通过，默认personal/gpt-6-luna无fallback。8898源码／960工件／2346运行输入、四实际加载SHA及冻结测试／核验器稳定；Electron8780／launcher63452正常exit0signal=null、Host scope0／graceful、Job0无强停，峰2.143GiB，原三个owned进程实际不存在，9报告逐SHA归档。[原三项独立复算](../.cache/e2e-agent-directory-20261123/business-regression-run3.json)／[源码工件与退出](../.cache/e2e-agent-directory-20261123/execution-after-run3.json)／[本轮进程核验](../.cache/e2e-agent-directory-20261123/run3-resource-release.json)
- 首次收口时14:38:46Z已有另一轮runner、14:38:51Z有新licensed Electron，均晚于本轮14:34:22Z结束；全局空闲检查正确失败，未操作未知实例或锁。原execution／release／regression的false原样保留；14:41:52Z新独立检查确认Profile／共享reports／相关进程已空闲，再合并**本轮**原始业务、原进程退出与完整SHA证据，confirmed verifiedPassed=true，没有重跑应用或并入他方业务成绩。前两轮原失败保留。[首次占用](../.cache/e2e-agent-directory-20261123/resource-fence-released-run3.json)／[后续空闲实核](../.cache/e2e-agent-directory-20261123/resource-fence-released-run3-confirmed.json)／[独立确认](../.cache/e2e-agent-directory-20261123/verification-confirmed-run3.json)
- **仅目录浏览与原三项，不代表全页面完成。**导入owner=0及7个未执行分支、Matcha工具合同、看板历史28／29冷启动差异继续open；此次Debugger下通过不关闭历史问题。无产品修改、commit或push；97场景文件及静态通过数不作全量业务验收。

## 2026-11-23：Agent目录正式场景补齐，前两轮测试前提与提交竞态失败保留

- 新增agent-directory分层场景，复用唯一Fixture-owned Subagents与原生目录／display／会话／routing／头像／Call Log只读核验；正常UI检验双peer全部身份和名称、大小写及首尾空格ID搜索、名称、空结果清除、网格／紧凑列表和原现场恢复，不创建或执行Agent。首静态仅因HTMLCollection没有DOM.Iterable失败，改Array.from后完整静态通过（97场景文件／135lint／64边／17结构）；未放宽规则或改产品。[正式场景](../src/scenarios/licensed/agent-directory.spec.ts)／[改前基线](../.cache/e2e-agent-directory-20261123/baseline.json)／[首次类型失败](../.cache/e2e-agent-directory-20261123/check-e2e-initial.log)
- run1同一源码匹配的最新完整app／licensed／Electron／worker，0通过／1失败／3未运行；四份OpenClaw列表／搜索投影精确通过，重载后原URL仍有search／view，但真实页面为登录与正常“本地进入”，测试漏本地进入而等待runtime45秒。生产本地进入明确导航回Chat；因此不宣称跨登录保留筛选，改为页内切模板Tab返回保留筛选，重载后按正常入口重新进入并核默认空查询／网格。首轮107.0秒／runner1，最终原生事实恢复、正常退出及实际OS释放通过，12报告保全。[run1原始输出](../.cache/e2e-agent-directory-20261123/run1-command.log)／[原trace归因](../.cache/e2e-agent-directory-20261123/failure-attribution-run1.json)／[本地重入修正边界](../.cache/e2e-agent-directory-20261123/local-entry-correction/correction-boundary.json)
- run2仍0通过／1失败／3未运行，整轮41.1秒／runner1；只完成一份全网格投影，正常列表点击后立即断言读到aria-pressed=false，同trace在11.447毫秒后已变true，尚未执行Tab返回或重载。仅将本块视图切换后的即时断言改成原默认5秒Wait.until精确值，不加sleep、二次点击、重试或预算；双peer身份／计数／原生完整事实标准保持。两轮8898源码／960工件／2346运行输入与四加载SHA稳定、0mutation／模型；最终目录／会话／routing／display／头像恢复，Electron／Host／Job正常退出及原owned进程实际释放、各12报告逐SHA归档。**本块尚未真实通过；不能以局部投影或清理通过覆盖失败，原三项在这两轮均未运行。**[run2原始输出](../.cache/e2e-agent-directory-20261123/run2-command.log)／[毫秒级原始读值与归因](../.cache/e2e-agent-directory-20261123/failure-attribution-run2.json)／[run1退出](../.cache/e2e-agent-directory-20261123/run1-resource-release.json)／[run2退出](../.cache/e2e-agent-directory-20261123/run2-resource-release.json)

## 2026-11-23：导入阻塞后原三项独立复验通过（3通过）

- 不再让已确认无owner的导入首例挡住独立回归；复用仍逐SHA匹配当前生产源码的正式最新完整app-current（Host7069bfa7…），同一licensed Profile／Electron／worker实跑原三项，**3通过／runner exit0／worker errors=[]**：模型菜单9.8秒、混合paste2.8秒、看板36.0秒，整轮76.6秒。17份双peer用量投影独立复算，实际页面原Promise收到29／3／29条且与独立完整payload相同；OpenClaw7d四条841663 tokens、全部29条12891294 tokens，Matcha全部3条83503 tokens。111字节中文附件全文SHA、多行草稿和原暂存恢复独立通过，默认personal/gpt-6-luna无fallback，0模型消息。[原始命令](../.cache/e2e-usage-post-import-20261123/run1-command.log)／[独立业务复算](../.cache/e2e-usage-post-import-20261123/business-regression-run1.json)／[合并验收](../.cache/e2e-usage-post-import-20261123/verification-complete-run1.json)
- 8894源码／960工件／2346运行输入及启动冻结的测试／核验器前后稳定，四实际加载SHA、1.0.8身份及同应用／Profile通过；Electron29796／launcher56112正常exit0signal=null，Host scope0／graceful、Job0无强停，峰2.313GiB。原三个owned进程实际退出、Profile解锁、9报告逐SHA归档，共享资源释放。仅复用hash仍匹配的正式已编译完整app，不称重复全量编译。**本轮不关闭历史28／29冷启动差异，Debugger会改变时序；不与两轮失败导入拼成通过，7个导入分支及全页覆盖仍未完成。**[执行与退出](../.cache/e2e-usage-post-import-20261123/execution-after-run1.json)／[实际资源释放](../.cache/e2e-usage-post-import-20261123/run1-resource-release.json)／[报告保全](../.cache/e2e-usage-post-import-20261123/run1-report-archive.json)

## 2026-11-23：导入第二轮确认原生窗口无主窗归属，业务仍失败

- 预备观察器真实就绪后才正常点击导入，仍在首个OpenClaw schema文件失败，**0通过／1失败／3未运行**，整轮73.9秒／runner exit1。此次直接抓到同一Electron PID64476、精确本地化标题、可见#32770窗口HWND61872968，但GW_OWNER=0，未形成到主窗10361832的owner链；原安全选择器因此拒绝，未输入路径或确认。不能再将“Owned picker did not open”理解为没有原生窗口，也不以增加等待或同PID放行刷绿。生产readSelectedTextFile未传BrowserWindow owner与观察一致，本侧未修改生产；7个校验分支仍未执行，正向导入／导出亦未覆盖。[原生窗口直接记录](../.cache/e2e-agent-import-ready-20261123/run1/shared-electron-0/native-picker-42eed410-e3a8-475f-a268-7e2b099d40aa.json)／[第二轮原始输出](../.cache/e2e-agent-import-ready-20261123/run1-command.log)／[独立失败归因与边界](../.cache/e2e-agent-import-ready-20261123/failure-attribution-run1.json)
- 按当前生产源码正式重编Host、SDK及完整桌面，独立app-current内Host SHA7069bfa7…；8894源码／960工件／2346运行输入前后稳定，四实际加载SHA及1.0.8身份一致。四自有输入结构与字节正确，最终双peer目录／会话／routing、全部既有人设／display／头像精确恢复，0新增Agent mutation／模型，默认luna无fallback。Electron64476／launcher35500正常exit0signal=null，Host scope0／graceful、Job0无强停；原三个owned进程实际退出、Profile解锁、12报告逐SHA归档。**恢复及正常退出通过不覆盖导入业务失败。**[原生事实独立核验](../.cache/e2e-agent-import-ready-20261123/business-import-rejections-run1.json)／[源码工件与退出](../.cache/e2e-agent-import-ready-20261123/execution-after-run1.json)／[实际资源释放](../.cache/e2e-agent-import-ready-20261123/run1-resource-release.json)／[报告保全](../.cache/e2e-agent-import-ready-20261123/run1-report-archive.json)
- 两轮原模型菜单／混合paste／看板三项均被首例失败挡住，不能算已复验；导入保留明确归属前提阻塞，原三项另开独立选集，不与失败导入拼接为通过。看板历史28／29差异、Matcha工具合同及全页缺口继续open，不改生产、不降低owner门槛、不暖缓存或救援重载。[原三项独立复验边界](../.cache/e2e-usage-post-import-20261123/acceptance-boundary.json)

## 2026-11-23：Agent导入首轮原生窗口发现失败，预备观察修正待新版实跑

- 同一最新完整app／licensed Profile／Electron／worker运行导入拒绝＋原三项，首例32.5秒失败，后三项因maxFailures未运行；整轮63.1秒／runner exit1／worker error保留。首次OpenClaw schema文件仅记录选择尝试，原生picker在dialog-discovery报owned:none，7个校验分支均无成功观察；不把transport返回ok或selected记录当实际导入。原trace的readSelectedTextFile仅2580ms便返回，未保存canceled／正文或HWND，不能仅由缺BrowserWindow参数推定根因；用户与本次截图为恢复后的Chat，不是原生窗口证据。[首轮原始输出](../.cache/e2e-agent-import-rejections-20261123/run1-command.log)／[失败事实与未决归因](../.cache/e2e-agent-import-rejections-20261123/failure-attribution-run1.json)／[原trace安全时序](../.cache/e2e-agent-import-rejections-20261123/trace-native-picker-safe-timeline-run1.json)
- 四份自有JSON的字节／SHA／结构与完整本地化错误准备正确；独立回读双peer原目录／会话／routing、全部既有人设／display／头像均恢复，0新增mutation／模型。8894源码／960工件／2346运行输入前后稳定，四实际加载SHA／1.0.8身份一致；Electron14384／launcher8928 exit0signal=null、Host scope0／graceful、Job0无强停，原三个owned进程实际退出、Profile解锁、12报告逐SHA归档。正常恢复和退出不覆盖整轮失败。[原生事实独立核验](../.cache/e2e-agent-import-rejections-20261123/business-import-rejections-run1.json)／[执行核验](../.cache/e2e-agent-import-rejections-20261123/execution-after-run1.json)／[正常资源释放](../.cache/e2e-agent-import-rejections-20261123/run1-resource-release.json)／[报告保全](../.cache/e2e-agent-import-rejections-20261123/run1-report-archive.json)
- 仅修E2E：原UseElectron picker完成Main身份与脚本就绪后才回调正常UI导入点击，原控制输入／owner链／pid／创建时间／路径／标题／class检查不变；精确本PID同标题候选仅记录owner，不对未归属窗口发输入。没有更换Fixture／生命周期owner、放宽选择或改生产。完整静态96场景／135lint／64边／17结构通过，真实PowerShell解析及C#观察器编译通过；这些不算业务验收。生产另有3份Rust实际变化，旧失败app保持原样，另目录新冻并完成Host编译（SHA7069bfa7…／exit0／Job0／源码无漂移），当前串行SDK／完整桌面构建；下轮仍同选四项，不重试相同旧前提。[测试修正增量](../.cache/e2e-agent-import-rejections-20261123/picker-arm-correction/formal-picker-correction.diff)／[修后静态](../.cache/e2e-agent-import-rejections-20261123/picker-arm-correction/check-e2e.log)／[原生脚本检查](../.cache/e2e-agent-import-rejections-20261123/picker-arm-correction/native-script-check.log)／[新块边界](../.cache/e2e-agent-import-ready-20261123/continuation-boundary.json)／[新Host核验](../.cache/e2e-agent-import-ready-20261123/build-current/host-final-observation.json)

## 2026-11-23：双运行时Agent导入拒绝场景已补，真实验收待新工件

- 新增正式agent-import-rejections场景，复用唯一Fixture-owned Subagents与UseElectron原生文件选择owner；四个本次生成的完整JSON分别触发schema／version／空名称／Matcha技能导入拒绝，前3项双peer各选一次，共7次正常UI导入。按实际四语言资源读取picker标题和完整错误，计划逐次核0新增mutation、双peer目录／会话／routing、全部既有Agent四人设／display／头像精确不变；自有输入保留在本轮证据目录，不删除既有资源、不调用模型。最终完整静态通过（96场景文件／135lint／64边／17结构）、diff检查及独立核验脚本语法通过；**尚未启动真实应用，不称7次拒绝、正向导入／导出或全页通过。**[正式场景](../src/scenarios/licensed/agent-import-rejections.spec.ts)／[最终静态](../.cache/e2e-agent-import-rejections-20261123/check-e2e-final.log)／[准备快照](../.cache/e2e-agent-import-rejections-20261123/prepared-final.json)／[验收边界](../.cache/e2e-agent-import-rejections-20261123/acceptance-boundary.json)
- 下一次同run继续选原模型菜单／混合paste／用量看板三项。初次源快照仍匹配旧app，随后实际SHA观察到Organization node_continuation.rs变动，旧完整app现已失效；生产owner另有进行中的Team／Sessions修改，本侧未启动旧app或抢占check target，已约定自然完成的一次冻结通知并准备沿既有构建／组装机制重编受影响owner至新独立完整app。通知不代替源码与资源实核；历史模板六项成绩独立保全，不与将来的新源码成绩拼接。[实际源码漂移](../.cache/e2e-agent-import-rejections-20261123/current-production-source-state.json)
- 只读续查8份专用Profile的Main及OpenClaw当前／轮转日志：原失败页面10:30:34.990Z对应原生sessions.usage成功耗时760ms，随后同时间窗读取481／139／130ms；这些记录没有原生响应正文、cacheStatus或usage-cost-cache字段，不能补证当时是partial／refreshing，更不能宣称看板已修。13:06Z实际源码差异已扩至Main／Host／Chat／Teams等30项，当时另有cargo／rustc活动；本侧未抢target、启动旧app或修改生产。导入7分支仍待新工件实跑。[原日志脱敏核验](../.cache/e2e-agent-import-rejections-20261123/usage-existing-native-log-attribution.json)／[本次源码与进程快照](../.cache/e2e-agent-import-rejections-20261123/resume-source-and-build-state-3.json)
- 构建准备首次因本地辅助脚本相对import多退一层而exit1，cargo未启动／Job0无强停；保留原日志与脚本，只修辅助入口，随后实际导入正式build plan成功（不再以node --check代替模块解析）。Host dev／jobs1在8GiB／1200秒整树硬限内编译成功、exit0／Job0无强停，峰7.347GiB；但13:19Z完成后实际SHA核出Host organization.rs、start_gate_send_hook.rs、start_gate_control.rs三文件漂移，明确usableForCurrentSource=false，不组装或启动该字节验收。完整冻结／原输出保留，target释放给源码owner最终集中check后已独立核实空闲，按三份实际变更重新冻结并增量编译Host。最终Host exit0／Job0无强停、源码前后无漂移，SHA d8d140ef…，正在串行构建SDK与完整桌面，尚未启动应用，不计业务通过。本侧未改生产。[最终Host与源码核验](../.cache/e2e-agent-import-rejections-20261123/build-current/host-final-observation.json)／[准备失败与纠正](../.cache/e2e-agent-import-rejections-20261123/build-current/host-preparation-failure-attribution.json)／[实际入口解析](../.cache/e2e-agent-import-rejections-20261123/build-current/host-entry-check.log)／[构建完成与真实漂移](../.cache/e2e-agent-import-rejections-20261123/build-current/host-build-attempt1-observation.json)／[实际资源释放](../.cache/e2e-agent-import-rejections-20261123/resource-fence-host-attempt1-finished.json)

## 2026-11-23：Matcha模板实际应用与原三项、生命周期及头像同次通过（6通过）

- 正常UI确认加载真实accessibility-auditor模板，创建本次原生UUID Agent、中文名称更新及四份完整人设写入；初开／重开／同Renderer重载共12次文件选择，公开正文与磁盘UTF-8全文SHA、只读DOM、四selector、基本资料与精确runtime-scoped模板头像均独立复算一致。四文件分别11569／3565／383／90字节；create／rename／delete三个admitted同次结果与四个同步files.set成功审计分别核对，不向retained-results索要不存在的文件结果。精确删除本次Agent及托管workspace，双peer原目录／会话／routing、display及头像存储恢复；已查看本次重载正文及删除后仅剩原Matcha的真实截图。**仅此一个Matcha模板实际应用，不称全部144模板、OpenClaw模板应用、导入导出或模板指令执行通过。**[正式场景](../src/scenarios/licensed/matcha-agent-template.spec.ts)／[模板全文与原生事实独立复算](../.cache/e2e-matcha-agent-template-20261123/business-template-run1.json)／[合并验收](../.cache/e2e-matcha-agent-template-20261123/verification-complete-run1.json)
- 同一匹配当前生产源码的最新完整app-current／licensed Profile／Electron／worker实跑6项，整轮191.3秒／runner exit0／worker errors=[]：模型菜单10.6秒、Matcha头像32.6秒、基本资料24.3秒、模板31.8秒、混合paste2.8秒、看板50.8秒。共享清理收口到唯一Matcha生命周期，删除前核原same-call终态；旧工具失败的真实create回执及六个拒绝分支隔离回放通过，工具业务503不改写。首回放因VM跨Realm对象原型被deepStrictEqual误判，保留原脚本与归因，仅JSON标准化请求DTO后精确比较；未因此重跑应用。共9次admitted mutation＋4次同步文件写入，0模型／工具执行。原三项17份用量投影与页面原Promise 29／3／29完整响应、111字节中文附件全文及原草稿／暂存恢复全部独立通过。[原始命令](../.cache/e2e-matcha-agent-template-20261123/run1-command.log)／[原三项复算](../.cache/e2e-matcha-agent-template-20261123/business-regression-run1.json)／[生命周期回归](../.cache/e2e-matcha-agent-template-20261123/business-lifecycle-regression-run1.json)／[头像回归](../.cache/e2e-matcha-agent-template-20261123/business-matcha-agent-avatar-corrected-run1.json)／[工具清理回放](../.cache/e2e-matcha-agent-template-20261123/tools-cleanup-replay.json)
- 最终完整静态通过（95场景文件／135lint／64边／17结构）；8894源码／960工件／2348运行输入和本次测试输入前后稳定，四实际加载SHA及1.0.8身份一致。生产未变，按hash复用正式已编译完整app，不称重复全量编译。Electron15716／launcher23468 exit0signal=null、Host scope0／graceful、Job0无强停，峰2.173GiB／最低可用0.669GiB；原三个owned进程实际退出、Profile解锁、9报告逐SHA归档，共享资源释放。**全页仍未完成；Matcha工具合同／逐工具控件、看板历史28／29启动差异、模板加载更多指针路径保持open，未改生产、commit或push。**[最终静态](../.cache/e2e-matcha-agent-template-20261123/check-e2e-launch-final.log)／[执行与退出](../.cache/e2e-matcha-agent-template-20261123/execution-after-run1.json)／[实际资源释放](../.cache/e2e-matcha-agent-template-20261123/run1-resource-release.json)／[报告保全](../.cache/e2e-matcha-agent-template-20261123/run1-report-archive.json)

## 2026-11-23：双运行时头像持久化与原三项同次通过（5通过）

- 同一与当前生产源码匹配的最新完整app-current／licensed Profile／Electron／worker实跑5项：OpenClaw头像51.2秒、模型菜单10.5秒、Matcha头像32.3秒、混合paste3.0秒、用量看板36.1秒，整轮162.6秒／runner exit0／worker errors=[]。两peer头像各7阶段、各60个真实解码选项及精确seed/style、卡片／预览／重开／同Renderer重载全部独立复算一致；各2个同次成功create/delete回执、Matcha托管workspace删除、display／四文件／原目录会话routing及所有头像存储恢复，未提交其他原生配置或模型消息。原OpenClaw完整skill/tool不变回归保留；Matcha工具合同故障仍open，不称其tool payload已通过。[五项原始命令](../.cache/e2e-matcha-agent-avatar-20261123/run1-command.log)／[Matcha头像独立复算](../.cache/e2e-matcha-agent-avatar-20261123/business-matcha-agent-avatar-corrected-run1.json)／[OpenClaw头像复算](../.cache/e2e-matcha-agent-avatar-20261123/business-openclaw-avatar-corrected-run1.json)／[合并验收](../.cache/e2e-matcha-agent-avatar-20261123/verification-complete-run1.json)
- 首次独立核验脚本误把canonical存储键当未标记DTO，漏type=runtime-scope／runtime-endpoint，两peer全部scope相等判断false；原失败输出和启动冻结脚本原样保留。读真实builder后另存修正版，完整精确比较带标签scope，原图像／文件／配置／回执断言不变，仅回放同次证据，无应用重跑。用户提供的两张真实重载图与选中项一致。[核验器误判归因](../.cache/e2e-matcha-agent-avatar-20261123/avatar-verifier-attribution-run1.json)
- 原三项17份用量投影与页面同次原Promise的29／3／29完整响应均精确一致，111字节中文附件全文SHA／多行草稿／原暂存恢复独立通过。8892源码／960工件／2348运行输入及449测试／治理输入稳定，四实际加载SHA与1.0.8身份一致；Electron23032／launcher49312 exit0signal=null，Host scope0／graceful、Job0无强停／峰2.389GiB，Profile解锁、9报告逐SHA归档，原owned进程实际退出。完整静态两次通过（94场景文件／135lint／64边／17结构）；另次已退出application-plugin的14份报告单独保全，不并入本次成绩。**仅此头像功能块和原三项通过；看板历史28／29冷启动差异、Matcha工具profile／逐工具控件、模板应用／导入导出仍未完成，全页未完成。**[原三项复算](../.cache/e2e-matcha-agent-avatar-20261123/business-regression-run1.json)／[执行与退出](../.cache/e2e-matcha-agent-avatar-20261123/execution-after-run1.json)／[资源释放](../.cache/e2e-matcha-agent-avatar-20261123/run1-resource-release.json)／[原报告保全](../.cache/e2e-matcha-agent-avatar-20261123/run1-report-archive.json)／[其他专项报告保全](../.cache/e2e-matcha-agent-avatar-20261123/independent-plugin-report-preservation.json)

## 2026-11-23：Matcha头像保存／重开／重载正式场景已补，待真实验收

- 复用原OpenClaw头像Task／Question／图像解码和原生Matcha创建／精确deleteFiles生命周期，仅窄加runtime及avatar旅程目的，不新建Fixture或资源owner。计划核三风格、换批非首项、精确seed/style、重开／同Renderer重载、卡片与预览解码一致、基本资料／display／四文件与双peer原现场保持，仅两个create/delete原生命令。原OpenClaw头像完整skill/tool断言保留并同run回归；Matcha工具读取仍被生产合同拦住，**不称其tool payload已核验或工具故障已修复**，此块不执行工具／模型。首轮完整静态通过（94场景文件／135lint／64边／17结构）；真实应用未跑，不称头像持久化或全页完成。[新正式场景](../src/scenarios/licensed/matcha-agent-avatar.spec.ts)／[边界](../.cache/e2e-matcha-agent-avatar-20261123/acceptance-boundary.json)／[首静态](../.cache/e2e-matcha-agent-avatar-20261123/check-e2e-initial.log)

## 2026-11-23：Matcha工具读取在Electron公共合同失败（2通过／1失败／2未运行）

- 同一最新完整app-current／licensed Profile／Electron／worker实跑五项：模型菜单9.7秒、原Matcha基本资料生命周期24.7秒通过；工具场景61.8秒失败，混合paste与用量看板因maxFailures未运行，整轮126.1秒／runner exit1，worker error与两条原始错误保留。原生命周期四阶段／4个同次原生命令及模型路由独立复算通过；工具旅程只有create／delete，未进入工具保存、重开或重载，不称profile持久化通过。[原始命令](../.cache/e2e-matcha-agent-tools-20261123/run1-command.log)／[分项独立核验](../.cache/e2e-matcha-agent-tools-20261123/independent-components-run1.json)／[生命周期复算](../.cache/e2e-matcha-agent-tools-20261123/business-lifecycle-regression-run1.json)
- 原有落盘日志同trace证明Rust返回200／toolConfiguration，Electron判contract=invalid，Renderer收到503，真实trace中的默认继承开关disabled且显示unavailable。源码双方与未修改Main校验器的隔离回放确认：22个原生工具source=native被原样投影，但公共校验只接受core/plugin；仅在回放输入改source为core便全部接受，optionType=group本身不触发此次合同拒绝。原始Host完整body未捕获，回放明确不是该次实际payload；逐工具控件不生成仍是独立生产缺口。**不改生产或放宽validator、不加等待、不重复同条件刷绿，工具保存被当前生产合同阻塞；原看板28／29问题继续open。**[同trace失败链](../.cache/e2e-matcha-agent-tools-20261123/tools-failure-attribution-run1.json)／[原校验器回放](../.cache/e2e-matcha-agent-tools-20261123/contract-source-replay-run1.json)
- 自有工具Agent原生create／delete同次回执均成功，sealedPurge=completed、failedCount／purgeFailedCount均0，实际workspace已不存在，双peer目录／会话／routing／display／头像全部恢复；额外cleanup错误仅commandsMatch=false，测试把未执行的两次tool set当成必需命令。现仅修E2E清理为“删除前已核同次终态的精确calls/results＋唯一成功delete”，业务成功旅程仍要求两次保存及完整持久化回读；未知／新增／变化回执拒绝。原失败不改写，真实事实与三组负向回放通过；修后完整静态通过（93场景文件／135lint／64边／17结构），新E2E改动尚未重跑应用。[清理修正回放](../.cache/e2e-matcha-agent-tools-20261123/cleanup-correction-replay.json)／[修后完整静态](../.cache/e2e-matcha-agent-tools-20261123/check-e2e-cleanup-correction.log)
- 8891源码／960工件／2348运行输入前后无漂移，四实际加载SHA、1.0.8身份及专用Profile一致；Electron24124／launcher39332 exit0signal=null，Host scope0／graceful、Job0无强停／峰2.386GiB，16报告逐SHA独立归档，原三个owned PID已实际退出。首次释放检查失败是11:00:19Z另起licensed实例与新共享报告，不是本轮进程残留；未触碰未知实例／锁／报告，5a与67均确认不是其占用。资源正常不覆盖整轮失败，**全页仍未完成，附件与看板此次未复验。**[执行与退出](../.cache/e2e-matcha-agent-tools-20261123/execution-after-run1.json)／[原报告归档](../.cache/e2e-matcha-agent-tools-20261123/run1-report-archive.json)／[首次共享资源检查](../.cache/e2e-matcha-agent-tools-20261123/run1-resource-release.json)／[本轮owned资源最终核验](../.cache/e2e-matcha-agent-tools-20261123/run1-owned-resources-confirmed.json)

## 2026-11-23：Matcha原生工具profile持久化正式场景已补，真实验收待跑

- 复用已有Matcha原生UUID创建／同次回执／deleteFiles删除owner，仅窄加tools旅程及公开配置读取的endpoint参数；正常UI保存显式空native工具列表，重开／同Renderer重载后核完整tool view，再恢复默认继承并重载，仅删除本次Agent及托管workspace。四文件／basic／头像／双peer目录与routing保持，cleanup先核原same-call终态，不重发未知mutation，不碰权限／Hooks／沙箱或执行工具／模型。完整静态两次通过（93场景文件／135lint／64边／17结构）；独立业务、原生命周期及原三项oracle已准备，首次辅助脚本生成SyntaxError保留并纠正。**当前仅静态，不称工具配置或全页通过。**[正式场景](../src/scenarios/licensed/matcha-agent-tools.spec.ts)／[最终静态](../.cache/e2e-matcha-agent-tools-20261123/check-e2e-final.log)／[测试输入](../.cache/e2e-matcha-agent-tools-20261123/test-inputs-prepared-final.json)／[核验器准备](../.cache/e2e-matcha-agent-tools-20261123/verification-prepared.json)
- 源码追通另发现原生ToolOption没有group_key而公开投影因此标optionType=group，Matcha编辑页仅显示optionType=tool，逐工具include／deny控件不会生成；不改生产、不伪造控件，先验实际存在的profile／inherit动作，该逐工具缺口单列open，不能称完整Tools页覆盖。现有最新完整app的生产源／960工件／2348运行输入仍逐SHA匹配，仅E2E变化，复用已正式编译工件、不无谓重编；准备同run加入原Matcha基本资料与model／paste／usage，旧看板28／29失败未修不洗绿。[验收边界与生产缺口](../.cache/e2e-matcha-agent-tools-20261123/acceptance-boundary.json)／[完整应用匹配](../.cache/e2e-matcha-agent-tools-20261123/current-app-reuse-check.json)

## 2026-11-23：OpenClaw名称简介独立验真，看板再现28／29差异（4通过／1失败）

- 同一新完整app-current／licensed Profile／Electron／worker实跑5项：基本资料40.9秒、模型菜单9.4秒、原技能工具配置53.6秒、混合paste2.9秒通过；看板99.1秒失败（原始比较与独立恢复均保留45秒），整轮233.3秒、runner exit1，maxFailures worker error保留。基本资料4个同次原生命令／完整配置、三次精确字段与四文件、cleanup原回执、头像与双peer原现场独立核验通过；原配置6命令／3完整回读、模型路由及111字节附件全文SHA／草稿恢复也独立通过。按案例拆出的业务证据不改启动时冻结oracle，整轮executionVerified／verifiedPassed始终false，不拼成成功run。已查看重载后改名与多行简介截图。[5项原始命令](../.cache/e2e-agent-basic-20261123/run1-command.log)／[分项独立复算](../.cache/e2e-agent-basic-20261123/independent-components-run1.json)／[基本资料原生事实](../.cache/e2e-agent-basic-20261123/business-basic-independent-run1.json)
- 首次完整捕获失败页面的原Promise成功响应：28条、7d3条／391565 tokens；之后170次公开读取全部成功且为同一29条、7d4条／841663 tokens。精确多出既有session e49cf4cf…、450098 tokens，其余28条完全一致；页面实际3行／总量／输入／输出／cache均与其收到的28条一致，仅一次页面fetch，不是已证实的UI加总错误。OpenClaw源码允许rollup未新鲜时返回null并后台刷新，Rust投影丢弃null且未消费cacheStatus，页面非空响应不再重取；但本次raw cacheStatus未落盘，原生缓存具体原因仍未确认，不把源码路径当运行证明。**旧看板失败继续open，原三项整组未通过；无产品修改、暖缓存、救援reload或重跑刷绿。**[完整失败payload与差量](../.cache/e2e-agent-basic-20261123/usage-failure-attribution-run1.json)／[源码与权限边界](../.cache/e2e-agent-basic-20261123/usage-contract-boundary-run1.json)
- 十份生产输入冻结后正式重编Host dev/j1（2分50秒、峰7.350GiB）及SDK1.8／完整桌面（峰3.877GiB），均exit0／Job0无强停；新Host SHA27d8eaa0…组装入新独立app，旧app及shared native dist不覆盖，未变CLI／AppServer／OpenClaw按hash复用。8889源码／960工件／2348运行输入及437测试／治理输入稳定、四实际加载SHA及1.0.8身份一致。Electron26896／launcher61652 exit0signal=null、Host scope0／graceful、Job0无强停／峰2.270GiB；16报告逐SHA保全，Profile解锁并实核原进程退出。首个PID-only释放检查撞到同PID新Python而失败，保留后按创建时间纠正，未杀进程。资源释放不覆盖业务失败；已交接专用Profile供另一专项，成绩独立。**仅OpenClaw基本资料分项完成，不代表Matcha头像／原生工具、模板应用／导入导出或全页完成。**[新构建组装](../.cache/e2e-agent-basic-20261123/build-current/assembly.json)／[执行与退出](../.cache/e2e-agent-basic-20261123/execution-after-run1.json)／[报告保全](../.cache/e2e-agent-basic-20261123/run1-report-archive.json)／[最终资源核验](../.cache/e2e-agent-basic-20261123/run1-resource-release-confirmed.json)

## 2026-11-23：OpenClaw名称简介编辑持久化已补，等待专用Profile交接实跑

- 新增agent-basic正式场景，复用既有独立Agent创建／精确删除与Subagents同次回执owner，仅窄加basic旅程目的，不另造资源生命周期。正常UI保存改名／多行简介，重开及同Renderer重载核精确字段；逐阶段display配置／四人设文件／头像及完整技能工具payload不变，配置文档revision按真实owner变化另记。未知／pending保存结果拒绝重发或删除，清理先核原同次结果，再仅按已确认UUID读当前名称；原错误和独立清理错误均保留。[正式场景](../src/scenarios/licensed/agent-basic.spec.ts)／[最终增量](../.cache/e2e-agent-basic-20261123/basic-final-surgical.diff)／[原生合同边界](../.cache/e2e-agent-basic-20261123/native-contract-boundary.json)
- 首两次完整静态通过后，窄补cleanup同次回执持久归档及独立final核验正常进入，最终完整静态再次通过（92场景文件／135lint／64边／17结构），四份独立核验脚本语法通过，437份测试／治理输入已保存。准备同轮跑基本资料／模型菜单／原6命令技能工具配置回归，共10次Agent mutation、0模型消息。当前licensed已由另次营销验收按原UseElectron owner实际独占（锁及运行中专用Electron已核实），本侧未启动应用或preflight，不抢锁、不拼对方成绩。生产owner随后通知新一轮Sessions／Teams质量收口，旧app-current仅保历史成绩；待源码稳定／target释放及Profile实际退出后，按真实差异重编受影响组件至新独立完整app，再新核源码／工件／报告实跑。**此块仅静态，基本资料持久化尚未真实通过；全页未完成。**[最终静态](../.cache/e2e-agent-basic-20261123/check-e2e-cleanup-evidence.log)／[已准备输入](../.cache/e2e-agent-basic-20261123/test-inputs-cleanup-evidence-final.json)／[最新增量](../.cache/e2e-agent-basic-20261123/basic-cleanup-evidence-final.diff)／[需重编边界](../.cache/e2e-agent-basic-20261123/current-build-invalidation.json)／[验收边界](../.cache/e2e-agent-basic-20261123/acceptance-boundary.json)

## 2026-11-23：Matcha Agent正向生命周期与用量看板原三项同次通过

- 正式matcha-agent-lifecycle经正常UI创建独立原生UUID Agent，保存名称／多行简介，编辑重开与同Renderer重载后保持；显式勾选deleteFiles仅删除本次确认Agent及托管workspace。创建／保存／重载／删除四阶段、4个同次成功原生命令及结果、display配置／四文件／workspace和双peer原目录／会话／routing均独立复算通过，头像存储最终恢复。已查看重载编辑页及删除后仅剩原默认Agent的真实截图。0模型消息，默认personal/gpt-6-luna无fallback，不执行留空的Agent原生默认模型。[原生业务复算](../.cache/e2e-matcha-agent-lifecycle-20261123/business-after-run2.json)／[四项合并验收](../.cache/e2e-matcha-agent-lifecycle-20261123/verification-complete-run2.json)
- 保留旧app拒绝启动与两次构建准备错误；生产65份已知输入冻结后，按正式入口串行重编Host（289秒／8GiB／jobs1）及SDK／完整E2E桌面，均exit0／Job0无强停。Host峰7.350GiB、最低可用0.201GiB仅为资源事实；新Host SHA26a89cc9…组装入独立app-current，旧app与shared native dist不覆盖；未变CLI／AppServer／OpenClaw按hash复用，SDK生成物另核，架构文档不误作编译输入。[构建与组装](../.cache/e2e-matcha-agent-lifecycle-20261123/build-current/assembly.json)／[输入边界澄清](../.cache/e2e-matcha-agent-lifecycle-20261123/build-input-scope-clarification.json)
- run2同一最新完整app、licensed Profile／Electron／worker **4通过／runner exit0／worker errors=[]**：模型菜单9.8秒、Matcha生命周期25.3秒、混合paste2.9秒、看板34.0秒，整轮108.7秒。原三项17份用量投影与页面同次响应29／3／29、111字节附件全文SHA／多行草稿及原现场恢复独立复算通过。8887项源码／960工件／2348运行输入和435测试／治理输入无漂移，四加载SHA及1.0.8身份一致；Electron60768／launcher4360 exit0signal=null、Host scope0／graceful、Job0无强停，峰2.159GiB；Profile解锁、9报告逐SHA归档，共享资源已交接。**仅此生命周期和原三项，不代表Matcha头像／原生工具、模板应用／导入导出或全页完成；Debugger下通过不关闭旧看板28／29冷启动差异，模板指针加载更多失败继续保留。**[原始命令](../.cache/e2e-matcha-agent-lifecycle-20261123/run2-command.log)／[原三项独立复算](../.cache/e2e-matcha-agent-lifecycle-20261123/business-regression-run2.json)／[执行与退出](../.cache/e2e-matcha-agent-lifecycle-20261123/execution-after-run2.json)／[报告保全](../.cache/e2e-matcha-agent-lifecycle-20261123/run2-report-archive.json)／[资源释放](../.cache/e2e-matcha-agent-lifecycle-20261123/run2-resource-release.json)

## 2026-11-23：Matcha Agent正向生命周期已补，生产源码变动拦住真实验收

- 新增matcha-agent-lifecycle正式场景及现有Subagents内原生核验：正常UI创建唯一名称、以同次结果确认原生UUID及托管workspace，保存改名／多行简介，编辑重开／同Renderer重载，再显式勾选deleteFiles仅删除本次Agent。逐阶段核4个原生命令、display配置／四文件、双peer目录／会话／routing、workspace存在／删除及头像存储恢复；不调用模型、不改默认模型或生产。独立复算器已完成，仅核语法，不冒称业务通过。[正式场景](../src/scenarios/licensed/matcha-agent-lifecycle.spec.ts)／[准备输入](../.cache/e2e-matcha-agent-lifecycle-20261123/test-inputs-prepared-final.json)／[独立复算器](../.cache/e2e-matcha-agent-lifecycle-20261123/verify-business.py)
- 首静态因未使用Text导入失败，移除后完整静态通过（91场景文件／135lint／64边／17结构），最终再次通过；运行前逐SHA保全另次application-plugin的7份报告，不计为本侧成绩。run1仅preflight，实际发现Organization 6份生产源码已变化，拒绝启动旧app，未启动Electron或提交Agent mutation；09:10Z核查已扩至Host／Main／Renderer的53份输入。原责任会话确认将集中check Organization／Sessions／Host，实际构建占用以进程和通知为准；已约定一次源码冻结／target释放通知。本侧尚未启动构建或应用，保留旧工件和失败preflight；已准备按正式入口重编SDK／完整桌面与Host、组装新独立app-current，并以run2同次运行Matcha生命周期及原模型菜单／混合paste／用量看板三项。五个脚本语法通过，paste全文字节与17份用量投影oracle已对既有真实证据回放通过，只证明核验器机制，不算新版业务验收。**当前仅静态与源码交付，Matcha正向生命周期尚未通过，不与已完成的OpenClaw头像／人设成绩拼接；全页仍未完成。**[最终静态](../.cache/e2e-matcha-agent-lifecycle-20261123/check-e2e-current-final.log)／[拒绝启动记录](../.cache/e2e-matcha-agent-lifecycle-20261123/preflight-run1.json)／[待冻结事实](../.cache/e2e-matcha-agent-lifecycle-20261123/waiting-source-freeze.json)／[四项验收边界](../.cache/e2e-matcha-agent-lifecycle-20261123/prepared-four-test-acceptance.json)／[仅核验器历史回放](../.cache/e2e-matcha-agent-lifecycle-20261123/verifier-historical-replay.json)

## 2026-11-23：独立Agent编辑头像持久化及原配置回归同次通过

- 新增agent-avatar正式场景，复用原临时Agent创建／精确删除、同次原生回执与UI恢复，仅以purpose区分现有配置旅程和头像旅程，避免复制资源owner；各场景证据独立命名，不互相覆盖。新Agent仅选授权luna，编辑页12项头像，pixelArt／bottts／botttsNeutral三风格、换批及非首项选择，经正常保存、重开和同Renderer重载验证本地持久seed／style；五组60张选项真实解码，完整选项序号／渲染模式、编辑预览与卡片同seed/style图像一致。头像旅程仅create／delete两个原生命令，逐阶段display／skill／tool完整配置、四文件及其他Agent／会话／routing不变；只删除本次Agent，所有runtime-scoped头像存储恢复基线。未以跨reload随机SVG字节相同作为条件；0模型消息，无生产／Fixture改动。**仅OpenClaw新Agent头像，不含Matcha头像／正向生命周期或基本资料编辑；全页仍未完成，旧看板28／29及模板指针加载更多失败保持。**[正式场景](../src/scenarios/licensed/agent-avatar.spec.ts)／[头像独立复算](../.cache/e2e-agent-avatar-20261123/business-after-run1.json)／[配置回归独立复算](../.cache/e2e-agent-avatar-20261123/business-configuration-regression-run1.json)／[合并验收](../.cache/e2e-agent-avatar-20261123/verification-after-run1.json)
- 完整静态通过（90场景文件／135lint／64边／17结构）；同一与当前生产源码匹配的最新完整app、licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**：头像48.6秒、模型菜单9.8秒、原配置场景52.9秒，整轮138.4秒；回归原6命令、3完整配置读回及继承恢复均独立重算通过，两个新Agent各自精确删除，不清继承Agent。8886项源码／960工件／2150运行输入前后无漂移，四加载SHA及1.0.8身份一致；Electron33376／launcher18160 exit0signal=null、Host scope0／graceful、Job0无强停，峰2.411GiB，Profile解锁、8报告逐SHA归档，共享reports释放。匹配工件按hash复用，不称重新全量编译；已查看重载后选中头像及保存后的真实Agent卡片截图。[最终静态](../.cache/e2e-agent-avatar-20261123/check-e2e-launch.log)／[启动前提](../.cache/e2e-agent-avatar-20261123/preflight-run1.json)／[原始命令](../.cache/e2e-agent-avatar-20261123/run1-command.log)／[执行与退出](../.cache/e2e-agent-avatar-20261123/execution-after-run1.json)／[报告保全](../.cache/e2e-agent-avatar-20261123/run1-report-archive.json)

## 2026-11-23：双运行时Agent人设四文件只读查看、重开与重载通过

- 新增agent-persona正式场景，复用Fixture-owned Subagents与既有正常导航／Renderer reload；OpenClaw只读选择专用Profile中已有真实正文的普通Agent，Matcha读取真实默认Agent，不创建、修改或删除任何Agent／文件，不调用模型。四文件逐项切换，初开／关闭重开／同Renderer重载共24份观察独立核全文、真实DOM textContent、四项顺序与唯一选中、无编辑控件、原生metadata／正文及双peer Agent／会话目录／routing保持。OpenClaw三份正文原生9007／876／714字节、MEMORY.md缺失，Matcha四份真实缺失；页面按现有trim语义显示正文或本地化“(空)”，不伪称已有空文件或Matcha非空正文已覆盖。基本资料跨Tab／重开／重载保持，原runtime／搜索／视图／Tab／侧栏恢复，已查看真实正文与缺失截图。**仅人设只读查看，不含正文编辑、模板应用或Matcha正向生命周期；全页仍未完成，旧看板28／29和模板指针加载更多失败不关闭。**[正式场景](../src/scenarios/licensed/agent-persona.spec.ts)／[独立全文复算](../.cache/e2e-agent-persona-20261123/business-after-run2.json)／[合并验收](../.cache/e2e-agent-persona-20261123/verification-after-run2.json)
- 首静态Question动态属性访问被分层门禁拒绝，改为既有Question.as读取后完整静态通过（89场景文件／135lint／64边／17结构）。run1两个默认Agent的四文件均真实missing，被“必须有非空正文”前提拒绝，未打开viewer、模型菜单未运行；原始失败、worker error及12报告保留。只读发现既有OpenClaw Agent有正文后修正目标选择，全文验收线不变；独立最终核验不再依赖prepare成功返回的notes。run2同一匹配当前生产源码的最新完整app、licensed Profile／Electron／worker **2通过／runner exit0／worker errors=[]**：人设47.6秒、模型菜单9.4秒，整轮84.3秒。8884项源码／960工件／2150运行输入前后无漂移，四加载SHA及1.0.8身份一致；Electron37548／launcher10668 exit0signal=null、Host scope0／graceful、Job0无强停，峰2.299GiB，Profile解锁、8报告逐SHA归档，共享reports释放。匹配工件按hash复用，不称重新全量编译；另次已退出application-plugin两例7报告原样保全，不并入本次成绩。[原失败](../.cache/e2e-agent-persona-20261123/run1-command.log)／[失败归属](../.cache/e2e-agent-persona-20261123/failure-attribution-run1.json)／[最终静态](../.cache/e2e-agent-persona-20261123/check-e2e-final-cleanup.log)／[实跑前提](../.cache/e2e-agent-persona-20261123/preflight-run2.json)／[原始命令](../.cache/e2e-agent-persona-20261123/run2-command.log)／[执行与退出](../.cache/e2e-agent-persona-20261123/execution-after-run2.json)／[报告保全](../.cache/e2e-agent-persona-20261123/run2-report-archive.json)

## 2026-11-23：最新Host完整应用再次通过用量看板原三项

- 本轮不改测试或产品，在包含最新Host SHA43bcbb3b…的同一完整app及专用licensed Profile／Electron／worker复验原三项，**3通过／runner exit0／worker errors=[]**：模型菜单9.4秒、混合paste2.7秒、看板32.2秒，整轮71.7秒。17份原生／UI投影独立复算精确一致，实际页面原Promise响应29／3／29分别与独立完整payload相同；OpenClaw7d四条841663 tokens，全部返回29条12891294 tokens；Matcha3条83503 tokens。保留原精确Question及45秒预算，无用量写入或模型调用。混合paste完整111字节中文文件SHA、多行草稿、原暂存文件及正常移除独立重算恢复。[原始命令](../.cache/e2e-usage-latest-20261123/run1-command.log)／[独立业务复算](../.cache/e2e-usage-latest-20261123/business-after-run1.json)／[合并验收](../.cache/e2e-usage-latest-20261123/verification-after-run1.json)
- 8882项源码／960工件／2150运行输入前后无漂移，四加载SHA及1.0.8身份一致；Electron59560／launcher28480 exit0signal=null、Host scope0／graceful、Job0无强停，峰2.314GiB，Profile解锁，9报告逐SHA归档，共享reports释放。按hash复用匹配完整app，不称重复全量编译。**Debugger会影响时序，此次首次已收到29条不证明旧28／29启动差异修复；本轮无真实unknown／truncation／error分支，不冒称覆盖，全页仍未完成。**[实跑前提](../.cache/e2e-usage-latest-20261123/preflight-run1.json)／[执行与退出](../.cache/e2e-usage-latest-20261123/execution-after-run1.json)／[报告保全](../.cache/e2e-usage-latest-20261123/run1-report-archive.json)

## 2026-11-23：OpenClaw Agent创建、技能工具持久化与精确删除同次通过

- 复用既有subagents配置场景、Fixture-owned Subagents／UseChat及创建／删除Task；新Agent明确选公开routing对应的唯一luna项，不再取模型列表首项。真实创建UUID Agent、单项既有Skill与minimal工具配置保存、同Renderer重载、恢复继承并再次重载，最后正常UI精确删除。5阶段原生目录与6个同次Call ID／command／endpoint／agentId／成功结果独立复算，三份完整技能工具读回确认重载保持及继承恢复；两peer原Agent／会话目录及routing最终完全恢复。未确认创建仅凭同次结果核实身份后才允许清理，删除核卡片集合0，UI恢复及最终原生核验各自独立留错。0模型消息、无生产或Fixture修改；既有其他Agent原样保留，不清继承残留。**仅OpenClaw正向配置生命周期，不代表Matcha、人设编辑、模板加载、导入导出或技能工具执行通过，全页未完成，旧看板28／29差异仍open。**[正式场景](../src/scenarios/licensed/subagents.spec.ts#L39)／[独立业务核验](../.cache/e2e-agent-configuration-20261123/business-after-run2.json)／[合并验收](../.cache/e2e-agent-configuration-20261123/verification-after-run2.json)
- 首静态因results缺显式数组类型exit2保留；窄补回执类型后完整静态通过（88场景文件／135lint／64边／17结构）。run1因Git Bash／cmd多层引号拆分grep而exit255，未发现或执行场景、未启动Electron、未占Profile；保留原命令，改用既有file:39精确选择，不改业务用例。run2同一匹配当前源码的最新完整app、licensed Profile／Electron／worker **2通过／runner exit0／worker errors=[]**：模型菜单9.8秒、Agent配置56.2秒，整轮105.2秒。8882项源码／960工件／2150运行输入前后不变，四加载SHA及1.0.8身份一致；Electron28624／launcher11556 exit0signal=null、Host scope0／graceful、Job0无强停，峰2.139GiB，Profile解锁、8报告逐SHA归档，共享reports释放。复用本日模板块已重编且核准的完整app，不称重新全量编译；复用preflight首份agentMutationsPlanned误留0已单独更正为6，未用该元数据冒称只读。[最终静态](../.cache/e2e-agent-configuration-20261123/check-e2e-launch.log)／[未启动失败](../.cache/e2e-agent-configuration-20261123/launch-failure-run1.json)／[实跑前提](../.cache/e2e-agent-configuration-20261123/preflight-run2.json)／[原始命令](../.cache/e2e-agent-configuration-20261123/run2-command.log)／[执行与退出](../.cache/e2e-agent-configuration-20261123/execution-after-run2.json)／[报告保全](../.cache/e2e-agent-configuration-20261123/run2-report-archive.json)

## 2026-11-23：Agent模板库完整目录与双运行时预览同次通过

- 新增agent-templates正式场景，复用Fixture已有Subagents及分层Page／Question／Interaction／Task；全144模板逐项有序核对本地化名称、分类和完整摘要，真实滚动加载、网格／列表、实际分类、精确ID／无结果／清空搜索，OpenClaw与Matcha各预览取消后重开。7份目录与4份精确detail预览由独立脚本复算，两个原生Agent目录、会话目录与routing逐阶段不变；0Agent mutation、0模型消息，OpenClaw显式选既有luna，Matcha保留原生默认。已查看真实卡片与双peer预览截图，原Tab／runtime／筛选／视图／侧栏恢复。**仅目录浏览与一个真实模板的双peer预览，不含确认加载、新Agent、文件正文或导入导出；加载更多按钮指针路径仍未通过，全页未完成，旧看板28／29差异保持。**[正式场景](../src/scenarios/licensed/agent-templates.spec.ts)／[独立业务复算](../.cache/e2e-agent-templates-20261123/business-after-run4.json)／[合并验收](../.cache/e2e-agent-templates-20261123/verification-after-run4.json)
- 两轮真实失败保留：run2第二次点击移动的加载更多按钮超原45秒；原trace精确计数9→45及卡片拦截／按钮脱离证明自动加载与点击竞争，仅Interaction改滚动已加载末卡，不forceclick、不延时。run3已加载144卡且名称／分类全对，但摘要全读空；原DOM有正文，432次父main存在性检查在SDK250ms处超时，未到摘要定位；只将Page／Question的可选摘要改用集合Text.ofAll，完整精确oracle不变，不改生产或依赖。首版增量snapshot节点计数不能代表总DOM，引用修正后的queryCount归因；前两轮模型菜单均因maxFailures未运行，正常退出不覆盖业务失败。[run2失败](../.cache/e2e-agent-templates-20261123/run2-command.log)／[精确加载归因](../.cache/e2e-agent-templates-20261123/lazy-load-attribution-exact-counts-run2.json)／[run3失败](../.cache/e2e-agent-templates-20261123/run3-command.log)／[摘要读取归因](../.cache/e2e-agent-templates-20261123/summary-read-attribution-run3.json)
- 旧app因Team上游生产变化被preflight拒绝；7文件冻结后按正式native plan以jobs1／8GiB重编Host235秒exit0，新Host SHA43bcbb3b…组装入本块独立完整app，旧app／shared dist未覆盖，其余未变编译件按hash复用；构建峰7.349GiB、最低可用0.139GiB仅资源事实，不称宽裕或Team业务通过。最终静态通过（88场景文件／135lint／64边／17结构），run4同一最新完整app、licensed Profile／Electron／worker **2通过／runner exit0／worker errors=[]**：模板91.0秒、模型菜单9.4秒，整轮127.1秒。8882项源码／960工件／2150运行输入前后稳定，四加载SHA及1.0.8身份一致；Electron50712／launcher60292 exit0signal=null、Host scope0／graceful、Job0无强停，峰2.716GiB，Profile解锁、8报告逐SHA归档，共享reports释放。原静态nullable失败与只读进程查询的regex失败保留，纠正后才计检查结果。[Host构建](../.cache/e2e-agent-templates-20261123/build-host.log)／[组装](../.cache/e2e-agent-templates-20261123/assembly.json)／[最终静态](../.cache/e2e-agent-templates-20261123/check-e2e-summary-correction.log)／[实跑前提](../.cache/e2e-agent-templates-20261123/preflight-run4.json)／[原命令](../.cache/e2e-agent-templates-20261123/run4-command.log)／[执行退出核验](../.cache/e2e-agent-templates-20261123/execution-after-run4.json)／[报告保全](../.cache/e2e-agent-templates-20261123/run4-report-archive.json)

## 2026-11-23：双运行时Agent创建草稿与模型菜单同次通过

- 新增agent-drafts正式场景，复用Fixture已有Subagents、AgentPage及同层Interaction／Question，不改生产或Fixture。OpenClaw与Matcha各真实校验空白／重名禁用、唯一名称及多行简介、只读工作区、15头像的三风格／换批／非首项选择；OpenClaw验证模型留空禁用并选用既有luna，Matcha保留原生默认。正常取消核对dialog集合0，重开名称／简介／头像风格／批次与模型初值恢复。14份观察、210个头像解码及src哈希由独立脚本复算；两peer完整原生Agent目录（2／1个）、会话目录与routing逐阶段保持，无Agent mutation或模型消息。已查看两peer真实截图，页面runtime／搜索／视图／侧栏恢复。**仅覆盖创建草稿，不称Agent实际创建、编辑保存、人设／技能／工具、模板或导入导出已通过；全页尚未完成，旧看板28／29启动差异仍保留。**[新场景](../src/scenarios/licensed/agent-drafts.spec.ts)／[独立业务核验](../.cache/e2e-agent-drafts-20261123/business-after-run2.json)／[模型与测试输入核验](../.cache/e2e-agent-drafts-20261123/model-and-test-input-verification-run2.json)／[合并验收](../.cache/e2e-agent-drafts-20261123/verification-after-run2.json)
- 完整静态通过（87场景文件／135lint／64边／17结构）。首个preflight后另一application-plugin run占用Profile，启动前复核拒绝，本侧未启动、删锁或杀进程；其正常结束并自行解锁后，按精确startTime／argv／exit将21份共享报告逐SHA原样保全，不并入本轮。重新preflight后首次应用运行命名run2，使用与当前生产源码匹配的最新完整app-run2、同一licensed Profile／Electron／worker **2通过／runner exit0／worker errors=[]**：Agent草稿32.0秒、模型菜单9.7秒，整轮68.4秒。8879项源码／960工件／2150运行输入前后无漂移，四加载hash与1.0.8身份一致；Electron31464／launcher59572 exit0signal=null，Host scope0／graceful、Job0无强停、峰2.319GiB，Profile锁释放，8份报告逐SHA归档，共享reports释放。独立模型核验首尝试误将before附带的UI恢复元数据与仅native after整对象比较而失败；按既有producer精确比较routing／catalogs后通过，未改变业务验收或重跑应用。[静态](../.cache/e2e-agent-drafts-20261123/check-e2e-launch.log)／[前提](../.cache/e2e-agent-drafts-20261123/preflight-run2.json)／[原始命令](../.cache/e2e-agent-drafts-20261123/run2-command.log)／[执行与退出核验](../.cache/e2e-agent-drafts-20261123/execution-after-run2.json)／[报告保全](../.cache/e2e-agent-drafts-20261123/run2-report-archive.json)／[其他run独立保全](../.cache/e2e-agent-drafts-20261123/other-run-report-preservation.json)

## 2026-11-23：双运行时真实会话用量明细与原三项同次通过

- 新增usage-details正式场景，复用UsageHistory、同次原Promise观察、既有正常本地导航及双peer原选择恢复；沿原合同解码入口窄扩session-timeseries读取，不新增Fixture或生产改动。实际展开OpenClaw会话6点、Matcha会话1点，逐点时间／total／input／output／cache与公开原生timeseries及页面同次IPC响应一致；正常收起核集合0，再重开相同会话，实际每个peer仅一次页面timeseries请求，返回原runtime无遗留展开。6份明细观察及两场景26份用量投影均独立复算通过。证据逐例UUID隔离，观察器移除自身状态／断点并detach，不覆盖前例；已查看双peer真实展开截图。未调用模型、未写usage，原精确统计Question及45秒预算保持。**未覆盖真实空／未知／截断／错误分支；先前启动28／29快照差异仍未关闭，不以Debugger下的通过代替冷启动修复。**[新场景](../src/scenarios/licensed/usage-details.spec.ts)／[独立业务复算](../.cache/e2e-usage-details-20261123/business-after-run1.json)／[合并验收](../.cache/e2e-usage-details-20261123/verification-after-run1.json)
- 完整静态通过（86场景文件／135lint／64边／17结构）；同一最新完整app-run2、licensed Profile／Electron／worker **4通过／runner exit0／worker errors=[]**：模型菜单10.1秒、混合paste3.0秒、会话明细25.9秒、原用量看板32.9秒，整轮100.7秒。8877项源码／960工件／2150运行输入前后无漂移，四加载hash及1.0.8身份正确，四例同pid30864；Electron30864／launcher21292 exit0signal=null，Host scope0／graceful、Job0无强停、峰2.373GiB，Profile锁释放，9报告逐SHA归档、共享reports释放。专用Profile原现场恢复，默认luna无fallback。全页尚未完成，其他页面及历史失败不并入本次成绩。[静态](../.cache/e2e-usage-details-20261123/check-e2e-final.log)／[前提](../.cache/e2e-usage-details-20261123/preflight-run1.json)／[原始命令](../.cache/e2e-usage-details-20261123/run1-command.log)／[执行与退出核验](../.cache/e2e-usage-details-20261123/execution-after-run1.json)／[报告保全](../.cache/e2e-usage-details-20261123/run1-report-archive.json)

## 2026-11-23：看板原三项复验通过，首次补齐页面同次响应证据

- 仅在UsageHistory Ability增加实际preload原Promise观察：给原Promise挂只读then，不替换return／桥、不重放或阻塞响应；Debugger暂停会影响时序，显式限制。原精确Question及45秒预算SHA／内容保持，不改生产或暖缓存。同一最新完整app、licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**：模型菜单9.6秒、混合paste2.8秒、看板36.1秒，整轮76.1秒。17份UI／独立原生投影全部复算一致，三份实际页面recent响应（OpenClaw29、Matcha3、返回OpenClaw29）与对应独立读取完整payload一致；OpenClaw7d4条、841663 tokens。观察器正常detach，原runtime／筛选与附件现场恢复，模型0调用。[同次完整响应](../.cache/e2e-usage-response-20261123/run1/shared-electron-0/dashboard-page-responses.json)／[独立业务复算](../.cache/e2e-usage-response-20261123/business-after-run1.json)／[合并验收](../.cache/e2e-usage-response-20261123/verification-after-run1.json)
- 完整静态通过（85场景文件／135lint／64边／17结构），8876项源码／960工件／2150运行输入无漂移，四加载hash及1.0.8身份正确，三例同pid33864；Electron33864／launcher21012 exit0signal=null，Host scope0／graceful、Job0无强停、峰2.289GiB，Profile解锁，9报告逐SHA归档、共享reports释放。**本轮首次页面即收到29条，先前28／29启动差异未复现；观察通过不证明原失败已修复或上游当时partial，历史失败继续保留。**未知原因／截断分支本轮无真实数据，未冒称覆盖；全页尚未完成。[静态](../.cache/e2e-usage-response-20261123/check-e2e-observer.log)／[前提](../.cache/e2e-usage-response-20261123/preflight-run1.json)／[原始命令](../.cache/e2e-usage-response-20261123/run1-command.log)／[执行及退出核验](../.cache/e2e-usage-response-20261123/execution-after-run1.json)／[报告保全](../.cache/e2e-usage-response-20261123/run1-report-archive.json)

## 2026-11-23：Matcha非空任务生命周期、只读筛选与模型菜单同次通过

- 在既有TasksLifecycle owner窄扩固定Matcha会话的UUID任务所有权，复用当前Task Center导航、状态／日期控件、详情与删除确认，不增加Fixture或生产改动。页面没有新建／完成入口，创建、转执行中、完成仅用既有公开API准备数据，不称UI创建；三个同次原生applied回执及公开读回精确核对。页面实测pending／in_progress／completed详情ID、正文及状态、五状态实际包含／排除、7d／30d当前记录包含、自定义同日包含／未来日排除、清除、同Renderer重载，最后经UI仅删除已确认的精确自有任务；完整三个会话的原任务／待办、目录与routing恢复。共20份非空生命周期投影及15份只读筛选投影独立复算一致，4次任务mutation、0模型消息，默认luna无fallback。已查看执行中与完成详情截图。**不覆盖7d／30d历史切点排除、非空依赖、Team／OpenClaw正向生命周期、TodoWrite或未见虚拟行；看板28／29快照失败保持，全页仍未完成。**[新场景](../src/scenarios/licensed/matcha-task-lifecycle.spec.ts)／[业务独立复算](../.cache/e2e-matcha-tasks-20261123/business-after-run2.json)／[合并验收](../.cache/e2e-matcha-tasks-20261123/verification-after-run2.json)
- 完整静态通过（85场景文件／135lint／64边／17结构）；首次静态命令缺Git Bash参数保护，仅启动cmd交互后exit0，未执行检查，不计为通过；纠正命令后真实门禁通过。首次preflight发现其他会话共享报告，拒绝启动。原样保全已结束的营销单例报告9文件，不并入本轮成绩；归档fence两次因旧startTime变化及命令语法拒绝执行，均未移动文件，最终核无活跃runner／Profile锁后按精确argv与时间逐SHA归档。实际首次应用运行命名run2（run1仅失败preflight），同一最新完整app-run2、licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**：模型菜单9.7秒、非空生命周期52.6秒、只读筛选29.5秒，整轮124.6秒。[最终静态](../.cache/e2e-matcha-tasks-20261123/check-e2e-launch.log)／[实跑前提](../.cache/e2e-matcha-tasks-20261123/preflight-run2.json)／[原始结果](../.cache/e2e-matcha-tasks-20261123/run2-results.json)／[原始命令](../.cache/e2e-matcha-tasks-20261123/run2-command.log)
- 8876项源码／960工件／2150项运行输入前后无漂移，四加载hash与应用1.0.8一致，三例同pid21012；Electron21012／launcher36576 exit0signal=null，Host scope0／graceful、Job0无强停、峰2.650GiB。Profile解锁，8报告逐SHA归档且共享reports释放。按hash复用与当前生产源码完全匹配的最新完整app，不重复编译；受控junction不等于node_modules全量冻结。[执行及退出核验](../.cache/e2e-matcha-tasks-20261123/execution-after-run2.json)／[本轮报告保全](../.cache/e2e-matcha-tasks-20261123/run2-report-archive.json)／[先前营销报告保全](../.cache/e2e-matcha-tasks-20261123/inherited-reports-archive.json)

## 2026-11-23：任务筛选空态、模型菜单及访问管理同次通过

- 保留首轮目录合同误判及第二轮模型菜单重载竞态。第二轮访问管理53.8秒通过，模型菜单13.6秒读到“选择模型”而失败，任务筛选因maxFailures未运行，整轮95.6秒／runner exit1；trace先读缺失aria-busy，874毫秒后原Agent目录才加载完成。仅将原5秒只读等待收口为“精确luna标题且非忙”，保留紧随的精确断言，不加超时、sleep、选择或救援重载。修后完整静态通过（84场景文件／135lint／64边／17结构）。[第二轮结果](../.cache/e2e-task-filters-20261123/run2-results.json)／[原始时序](../.cache/e2e-task-filters-20261123/model-picker-attribution-run2.json)／[归因与修正](../.cache/e2e-task-filters-20261123/model-readiness-correction-run2.json)／[最终静态](../.cache/e2e-task-filters-20261123/check-e2e-model-readiness.log)
- 同一最新完整app、licensed Profile／Electron／worker `run3` **3通过／runner exit0／worker errors=[]**：访问管理51.3秒、模型菜单10.4秒、任务筛选32.3秒，整轮121.4秒。固定Matcha默认Agent的3个真实会话全部公开读取成功；五状态、7d／30d／all／custom、日期输入、清除和同Renderer重载共15份UI观察、三次原生边界复读均独立复算一致，完整task／todo、目录与routing保持，默认luna无fallback。**实际task=0／todo=0，只证明控件与精确零计数、空态及恢复，不证明非空排除、状态分布或时间窗口差异；未覆盖Team scope、OpenClaw历史409、任务创建／完成／删除。**访问管理24份观察原生facts保持，不提交任务或授权mutation、不调用模型。已查看日期及重载截图。[原始结果](../.cache/e2e-task-filters-20261123/run3-results.json)／[独立业务复算](../.cache/e2e-task-filters-20261123/business-after-run3.json)／[合并验收与限制](../.cache/e2e-task-filters-20261123/verification-after-run3.json)
- 8874项源码、960工件、2150项运行输入前后无漂移，四加载hash与应用1.0.8一致，三例同pid10668，Serenity步骤204／252／144全成功。Electron10668／launcher27996 exit0signal=null，Host scope0／graceful、Job0无强停、峰2.539GiB，Profile解锁；9报告逐SHA归档，共享reports释放。按hash复用匹配的最新完整app，不无谓重编；前两轮各13报告独立保留，不以第三轮改写，看板28／29快照失败仍未关闭，全页覆盖尚未完成。[运行前提](../.cache/e2e-task-filters-20261123/preflight-run3.json)／[完整工件与退出核验](../.cache/e2e-task-filters-20261123/execution-after-run3.json)／[命令](../.cache/e2e-task-filters-20261123/run3-command.log)／[报告保全](../.cache/e2e-task-filters-20261123/run3-report-archive.json)

## 2026-11-23：任务筛选首轮被测试目录合同误判拦住（2通过／1失败）

- 补充固定Matcha默认Agent全部既有会话的只读筛选场景，复用唯一TasksLifecycle与既有Page，无新Fixture、生产改动或任务写入。完整静态通过（84场景文件／135lint／64边／17结构）；首轮Page的Answerable联合类型错误exit2保留，仅收窄为实际RegExp参数。同一最新完整app、licensed Profile／Electron／worker实跑 **2通过／1失败／runner exit1**：访问管理53.2秒、模型菜单9.6秒通过，任务筛选10.2秒在首次目录读取后失败，整轮104.7秒，maxFailures worker error保留；未发tasks.list、create、update或模型消息，不称筛选业务已验证。[原始结果](../.cache/e2e-task-filters-20261123/run1-results.json)／[完整静态](../.cache/e2e-task-filters-20261123/check-e2e-page-types.log)
- 原始trace `gtjg@8833` 返回HTTP200且精确顶层仅 `{sessions}`、3条；测试错误要求ready=true。Rust真实producer也只输出sessions，Electron原样转交；Renderer的旧类型声明含ready／refreshing不是wire事实。仅改测试要求成功HTTP200后的精确sessions-only响应，保留真实runtime readiness与每条完整identity校验；不改生产、不加等待或fallback，待原三例同选集复验。[原始返回](../.cache/e2e-task-filters-20261123/catalog-response-attribution-run1.json)／[合同归因](../.cache/e2e-task-filters-20261123/catalog-contract-correction-run1.json)
- 8874项源码、960工件、2150项运行输入前后无漂移，四加载hash与1.0.8身份一致，三例同pid42716；Electron42716／launcher53176 exit0signal=null，Host scope0／graceful、Job0无强停、峰2.527GiB，Profile锁释放，13报告逐SHA归档、共享reports释放。资源通过不覆盖整轮失败；OpenClaw历史tasks.list 409与看板28／29快照差异继续单独保留。[工件与退出核验](../.cache/e2e-task-filters-20261123/execution-after-run1.json)／[命令](../.cache/e2e-task-filters-20261123/run1-command.log)／[报告保全](../.cache/e2e-task-filters-20261123/run1-report-archive.json)

## 2026-11-23：模型页两例及模型菜单通过，看板快照差异失败（3通过／1失败）

- 同一最新完整app-run2、licensed Profile／Electron／worker实跑四例：模型菜单9.7秒、空API key拒绝6.0秒、统一Ollama账号与Chat模型20.8秒通过；看板98.4秒失败（首次精确比较与独立恢复各保留原45秒预算），整轮162.5秒、runner exit1，maxFailures worker error保留，**整轮 verifiedPassed=false**。模型页真实保存、编辑重开、重复ID拒绝、取消、同Renderer重载和精确删除均完成；两份证据的完整公开账号／模型／routing及同次Call ID由独立脚本重算一致，默认 `personal/gpt-6-luna` 无fallback、凭据只核hasKey=false，未调用模型。[原始结果](../.cache/e2e-provider-form-20261123/run1-results.json)／[独立核验](../.cache/e2e-provider-form-20261123/verification-after-run1.json)
- 账号创建的本地persisted=confirmed／commit=committed，但同次Call状态unknown、native applied=unknown／observed=unavailable；模型保存及删除的native confirmed／matches另行记录，不能回填创建时的原生未知，也不将本地保存称为双peer全部应用成功。重复拒绝与取消无新增mutation，最后原目录与routing完整恢复。[测试原始证据目录](../.cache/e2e-provider-form-20261123/run1/shared-electron-0/)
- 看板现有落盘日志仅一次非空28条成功响应，之后没有页面重取；测试177次公开读取均HTTP200且为同一29条快照。7d页面3条／541956 tokens，后续原生4条／841663 tokens，差299707恰为同一新增记录；这证明页面快照与后续读取不一致，尚未捕获页面那次完整IPC返回或上游cacheStatus，不能仅据此断定统计计算错误或完整根因。保留原始与恢复失败，不加超时、不改断言、不暖缓存重跑、不改产品。[原始trace归因](../.cache/e2e-provider-form-20261123/usage-failure-attribution-run1.json)／[差异与源码边界](../.cache/e2e-provider-form-20261123/usage-product-boundary-run1.json)
- 最终 `check:e2e`通过（83场景文件／135lint／64边／17结构）。8870项源码、960工件、2150项桌面／SDK／OpenClaw运行输入前后无漂移，四加载hash与1.0.8身份一致，四例同pid31500；Electron31500／launcher33404 exit0signal=null，Host scope0／graceful，Job0无强停、峰2.315GiB，Profile锁释放。17报告逐SHA归档，共享reports释放；资源释放不改变整轮失败。[最终静态](../.cache/e2e-provider-form-20261123/check-e2e-before-real-run.log)／[运行前提](../.cache/e2e-provider-form-20261123/preflight-run1.json)／[命令](../.cache/e2e-provider-form-20261123/run1-command.log)／[报告保全](../.cache/e2e-provider-form-20261123/run1-report-archive.json)／[独立资源释放](../.cache/e2e-provider-form-20261123/run1-resource-release.json)

## 2026-11-23：模型页重载持久化补齐及Wiki正文后续边界（真实验收待资源交接）

- 在统一弹窗原两例上增加同Renderer重载、正常本地进入后重开精确自有账号，核单一模型ID及Chat选中态；以独立 `reloaded-model` 原生观察留证，继续只观察同次已提交mutation，不重发保存。最终 `check:e2e`通过（83场景文件／135lint／64边／17结构），尚未启动真实应用，不能称持久化已通过。[最终输入与静态](../.cache/e2e-provider-form-20261123/test-inputs-final.json)
- 后续Wiki正文源码核对确认存在不调用模型的手工编辑保存；但当前公开路由没有删库／注销登记／恢复current=null，不能通过删磁盘或私改登记伪造完整恢复。新建后保留专用测试库的前提尚未确认，本轮未建库、未改Wiki测试或生产；该缺口不覆盖已完成首页取消验收，也不冒称正文生命周期通过。[后续边界](../.cache/e2e-provider-form-20261123/wiki-followup-boundary.json)

## 2026-11-23：模型页统一弹窗适配（静态通过，专用Profile占用中待实跑）

- 既有两例不再查找卡片内保存／撤销，改用当前添加／编辑统一弹窗：空API key精确错误、password及公开DTO边界保留；Ollama账号与显式Chat模型一次保存，按本次新增Call Log绑定同一UUID及账号revision1、分别确认账号／模型本地commit；编辑重开、重复ID本地拒绝、取消后单模型保持，再由正常UI精确删除自有账号。完整公开账号／模型／routing逐阶段保留，拒绝与取消不得新增mutation，默认 `personal/gpt-6-luna` 无fallback不变；不输入凭据、不发现模型、不调用模型，native applied／observed与本地commit分开记录，不把本地保存称为双peer原生应用成功。未改生产或Fixture。[本块基线](../.cache/e2e-provider-form-20261123/baseline.json)／[六层输入](../.cache/e2e-provider-form-20261123/test-inputs-prepared.json)
- 首次静态因复数dialog的first结果被推断为QuestionAdapter，后续集合读取类型错误而exit2；仅Page改为同一selector的独立单元素／集合声明，未放宽分层。最终 `check:e2e` 通过（83场景文件／135lint／64边／17结构）、diff检查通过。另一轮插件验收实际独占licensed Profile，本侧未启动应用，真实两例及回归仍待资源交接与源码／工件preflight；此条不算页面通过或全量覆盖。[首轮静态失败](../.cache/e2e-provider-form-20261123/check-e2e-unified-form.log)／[最终静态](../.cache/e2e-provider-form-20261123/check-e2e-final.log)

## 2026-11-23：访问管理五分区浏览及取消闭环与两项回归通过

- 首轮精确label包含说明的定位失败保留；仅Page两处改现有 `aria-describedby`，静态通过（83场景文件／135lint／64边／17结构），不改产品或等待预算。同一最新完整app、licensed Profile／Electron／worker `run2` **3通过／runner exit0／worker errors=[]**：访问管理45.8秒、模型菜单9.2秒、看板28.6秒，整轮111.6秒。五分区目录／选中态、四列表无结果搜索／清空、真实资源／成员／角色详情与关闭、刷新、本机名称／角色／登记草稿取消、邀请人数0与129拒绝及128允许后取消、连接草稿取消、同Renderer重载均通过；实际2共享／0客户端／36成员／3角色，24份原生／UI观察由独立脚本重算，完整Access facts、客户端／邀请／能力、网络配置与secret presence全部不变。默认luna保持；未提交任何授权／共享／配对／网络命令或调用模型，未覆盖这些正向生命周期、跨机能力执行或四语Access验收。[原始结果](../.cache/e2e-access-browse-20261123/run2-results.json)／[独立完整核验](../.cache/e2e-access-browse-20261123/verification-after-run2.json)
- 8870项源码／960工件及2130项桌面／SDK输入前后无漂移，四加载hash和1.0.8身份一致，三例同pid26820，Serenity步骤252／144／145全部成功。Electron26820／launcher13472 exit0signal=null，Host scope0／graceful，Job0无强停，峰2.180GiB、Profile锁释放；8报告文件逐SHA归档，共享reports释放。复用已核匹配最新SDK／桌面／Host的app-run2，不重复构建；首轮1失败／2未运行不被本轮或cleanup改写。[修后静态](../.cache/e2e-access-browse-20261123/check-e2e-described-field.log)／[复验前提](../.cache/e2e-access-browse-20261123/preflight-run2.json)／[命令](../.cache/e2e-access-browse-20261123/run2-command.log)／[报告保全](../.cache/e2e-access-browse-20261123/run2-report-archive.json)

## 2026-11-23：用量看板双运行时与原三项复验通过

- 保留首轮快照失败及中间编译101，不改产品、不增加原45秒比较预算；测试只读重取原生快照后，同一licensed Profile／Electron／worker `run2` **3通过／runner exit0／worker errors=[]**：模型菜单10.0秒、混合paste2.9秒、看板35.1秒，整轮81.0秒。双peer切换、7d／30d／返回记录、model／day分组、OpenClaw实际第2页及返回、原选择恢复均完成；17份原生／UI观察独立复算一致。OpenClaw29条reported，全返回总13281653 tokens；Matcha3条observed，全返回83503 tokens，7d无已知记录时不画零汇总，保留“不代表消耗为零”语义。本轮unknownEntries空、hasMore=false、nativeOutcomeUnknown=false，**没有真实未知原因行或截断提示出现，不能称这些分支已实测**；未展开会话详情，不写usage、不调用模型。[第二轮结果](../.cache/e2e-dashboard-usage-20261123/run2-results.json)／[原生命中与独立复算](../.cache/e2e-dashboard-usage-20261123/verification-after-run2.json)
- 最终冻结后按正式入口重编SDK1.8／完整桌面及Host dev/j1，桌面2115输入无漂移，Host221秒exit0／Job0；独立app-run2含960工件、20个OpenClaw bundle、15个SDK工件及10junction，旧app／中间工件保全，不覆盖日常dist。运行前另有已结束插件两例21报告文件逐SHA保全；运行前／后8870项源码与全部运行工件无漂移，四加载hash及1.0.8身份一致，三例同pid8852。Electron8852／launcher31800 exit0signal=null，Host scope0／graceful、Job0无强停，峰2.069GiB、Profile锁释放；报告逐SHA归档，共享reports释放。[最终桌面构建](../.cache/e2e-dashboard-usage-20261123/desktop-build-run2-settled.json)／[最终Host构建](../.cache/e2e-dashboard-usage-20261123/build-host-run2-settled.log)／[应用核验](../.cache/e2e-dashboard-usage-20261123/assembly-run2.json)／[命令](../.cache/e2e-dashboard-usage-20261123/run2-command.log)／[报告保全](../.cache/e2e-dashboard-usage-20261123/run2-report-archive.json)

## 2026-11-23：访问管理首轮邀请字段定位失败（1失败／2未运行，已保全）

- 同一最新完整app、licensed Profile／Electron／worker真实执行，已完成四目录搜索／清空、资源／成员／角色详情、本机名称／角色／登记草稿取消，21份原生观察逐项不变；在邀请表单精确 `Invitation name` 角色定位超45秒，尚未执行人数、连接及重载，两项回归因maxFailures未运行。原始trace与当前源码均显示label还包含说明，不能用仅标题精确匹配；只将Page两输入改用现有 `aria-describedby` 稳定属性，保留原45秒预算和全部断言，修后静态通过，完整同选集待复验。runner exit1／worker error如实保留；Electron30604／launcher16460 exit0signal=null，Host scope0／graceful、Job0无强停、锁释放，8870源码／960工件与运行输入无漂移，12报告逐SHA归档，不以cleanup成功洗绿。[原始失败](../.cache/e2e-access-browse-20261123/run1-command.log)／[字段归因](../.cache/e2e-access-browse-20261123/invitation-field-attribution-run1.json)／[完整核验](../.cache/e2e-access-browse-20261123/verification-after-run1.json)／[修后静态](../.cache/e2e-access-browse-20261123/check-e2e-described-field.log)

## 2026-11-23：访问管理正式页面首块已补（静态通过，真实应用待验）

- 新增 `licensed/access-management.spec.ts` 与分层Page／Question／Interaction／Task，唯一Fixture注入AccessManagement。计划从正常导航核五分区、原生目录身份／数量、无结果搜索与清空、首项详情及关闭，检查本机名／角色／登记／邀请人数0与129拒绝及128允许／连接的本地草稿取消，并同Renderer重载；三份公开GET逐阶段完整比较，不提交权限、共享、配对或网络命令，不调用模型。`check:e2e`通过（83场景文件／135lint／64边／17结构），仅为静态结果；真实运行尚未执行，不称共享授权／撤销、能力执行或整页完成。[静态](../.cache/e2e-access-browse-20261123/check-e2e-owned-row.log)／[本块基线](../.cache/e2e-access-browse-20261123/baseline.json)
- 逐页只读核对确认全量尚未覆盖：访问管理此前无正式场景；Wiki工作区正文保存、任务筛选及正向生命周期、当前团队入口正向建队仍缺真实闭环；Provider旧用例仍是旧表单。PNG预览失败、外部渠道沙箱及模型执行等边界继续保留，不以场景数或历史工件成绩代替当前逐页验收。

## 2026-11-23：用量看板复验构建拦住未冻结Provider输入（原始失败保留）

- SDK1.8常量实际进入Main，不能仅重编Host复用旧桌面。按正式入口重编SDK／完整E2E桌面exit0，但构建期间README变化且随后Main媒体校验再改，已保全中间桌面，不用于最终验收；Host编译在DashScope的3处 `remote_video` 调用缺少新 `Kind` 参数，exit101／Job0／无强停，未组装或启动第二轮应用。本侧未改生产，精确错误交回该owner；再次收到最终冻结后逐项核实际SHA，接续重建，结果另记，不覆盖本次失败。[Host原始错误](../.cache/e2e-dashboard-usage-20261123/build-host-run2-final.log)／[源码漂移及失败核验](../.cache/e2e-dashboard-usage-20261123/failed-final-build-run2.json)

## 2026-11-23：用量看板首轮固定了启动期快照（2通过／1失败，复验待跑）

- 将旧数组用例适配当前 `{entries, coverage}`，沿现有Page／Question／Interaction／Task／Scenario重写并由唯一Fixture注入UsageHistory资源能力；计划验证双peer切换、7d／30d／返回记录、model／day分组、真实可用分页及明确未知／截断，不写usage、不发送模型消息、不改产品。静态通过（82场景文件／135lint／64边／17结构），首次动态索引和后续Interaction调用类型错误各自保留，仅修测试，不放宽治理。Organization文案两文件变化后按正式native plan重编Host120秒、exit0／Job0，组装新独立app仅Host exe改变；其他959工件、20bundle及10junction核准，旧app／shared dist保持。[静态](../.cache/e2e-dashboard-usage-20261123/check-e2e-renderer-format.log)／[Host构建](../.cache/e2e-dashboard-usage-20261123/build-host.log)／[应用核验](../.cache/e2e-dashboard-usage-20261123/assembly.json)
- 同一licensed Profile／Electron／worker首轮 **2通过／1失败／runner exit1**：模型菜单9.3秒、混合paste2.8秒通过，看板54.9秒在首次7d统计比较失败，整轮103.6秒，尚未执行双peer旅程。现有落盘日志显示生产UI首次reported空快照后按原策略重读，第二次29条；原始trace中测试首次公开read HTTP200仅5条旧日期记录，清理时HTTP200为29条，页面7d三条／总541956、input157669、output415、cache383872与后者独立计算一致。上游OpenClaw真实bundle的usage缓存按fresh状态决定缓存，启动期可返回partial；测试却固定首次5条等45秒，不是已证实的统计产品错误。只改测试在原45秒内只读重取当前快照并精确比较，不增加预算、不重试写入，仍待完整同选集复验。[首轮结果](../.cache/e2e-dashboard-usage-20261123/run1-results.json)／[首次及清理原生响应](../.cache/e2e-dashboard-usage-20261123/run1-native-read-attribution.json)／[完整失败核验](../.cache/e2e-dashboard-usage-20261123/verification-after-run1.json)
- 8862项源码／960工件／20bundle前后无漂移，四加载hash及1.0.8身份一致，三例同pid30956；Electron30956／launcher14772 exit0signal=null，Host scope0／graceful、Job0无强停、峰2.061GiB、锁释放；14报告文件SHA保全，共享reports释放。worker error保留maxFailures消息，清理与两项回归不覆盖看板失败；不声称分页、Matcha未知记录、82文件全量或Team MCP建图已验。[命令及失败](../.cache/e2e-dashboard-usage-20261123/run1-command.log)／[报告保全](../.cache/e2e-dashboard-usage-20261123/run1-report-archive.json)

## 2026-11-23：文本附件混合粘贴与拖放、模型菜单同次通过

- 新增 `licensed/text-attachment-paste.spec.ts`，在唯一UseChat内窄扩ClipboardEvent／File／DataTransfer投递，复用既有Task的完整UTF-8字节、真实chip／loading／error、正常Remove与独立现场恢复；无新Fixture、Ability或产品改动。混合payload含一项text/plain文字及一项111字节中文文件，真实输入框handler的defaultPrevented=true／dispatch=false；原生暂存完整SHA与外部重算相同，原多行草稿在暂存及移除后精确保留，原三文件逐项字节／SHA保持。两份独立owned记录均由正常UI只释放自有暂存，原空草稿／选择／消息／双peer目录与默认luna恢复。仅覆盖真实生产handler的DOM粘贴事件，不称物理Ctrl+V、系统剪贴板或OS picker验收；全程不读取／改写系统剪贴板、不发送、不调用模型，PNG sharp历史失败未修。[完整独立核验](../.cache/e2e-attachment-paste-20261123/verification-after-run1.json)
- 首次preflight发现Organization生产正在变化，拒绝旧app启动并保留结果；六个Host生产文件冻结后，按正式native build plan完成Windows x64 dev/j1 Host构建165秒，exit0／Job0无强停；仅将新Host组装进新独立完整app，未变桌面／CLI／AppServer／OpenClaw按hash复用，旧app与shared dist未覆盖。新app960项仅Host exe改变，20个OpenClaw bundle及10个受控junction核准；构建峰7.346GiB、最低可用0.514GiB仅为构建资源记录，不称运行性能成绩。[旧包拒绝记录](../.cache/e2e-attachment-paste-20261123/preflight-run1.json)／[Host构建](../.cache/e2e-attachment-paste-20261123/build-host.log)／[完整应用](../.cache/e2e-attachment-paste-20261123/assembly.json)／[实跑前提](../.cache/e2e-attachment-paste-20261123/preflight-run1-ready.json)
- `check:e2e`通过（82场景文件／135lint／64边／17结构），diff检查通过；同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，混合粘贴2.8秒、拖放2.8秒、模型菜单10.0秒、整轮59.8秒。8861项源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash及应用1.0.8身份一致，三例同pid40208；Serenity步骤37／143／37项全通过。Electron40208／launcher26500 exit0signal=null，Host scope0／graceful，Job0无强停、峰2.048GiB，Profile锁释放；8文件报告归档SHA一致，共享reports释放。受控junction不等于node_modules全量冻结；不外推82场景文件全量、已发送附件、暂存竞态、context组或Team MCP建图／并发／重送／恢复验收。[最终静态](../.cache/e2e-attachment-paste-20261123/check-e2e-raw-draft.log)／[原始结果](../.cache/e2e-attachment-paste-20261123/run1-results.json)／[原始命令](../.cache/e2e-attachment-paste-20261123/run1-command.log)／[报告归档](../.cache/e2e-attachment-paste-20261123/run1-report-archive.json)

## 2026-11-23：最新原生应用的正式会话权限保存与两项回归同次通过

- 新增 `licensed/session-permission.spec.ts` 及Task／Interaction，复用唯一SessionLifecycle的独占创建、完整identity与native ID绑定、侧栏改名／打开／精确删除和原视图恢复；在原owner内增加权限原生读取、单次UI提交归属及未知结果禁止重放／盲删，窄扩现有Page定位，无新Fixture或Ability。真实菜单将本例从继承默认切为read-only，再恢复继承；两次菜单重开及Renderer重载后的5次原生mode／pending=false／checked菜单精确核对全通过，初始及最终mode=null、defaultMode=full，未直接选择full，未改Agent默认或全局security。完整items事实包／modelState／runTimings不变，正文空且无run；本例由应用内删除，原空草稿／组展开／双peer目录与routing恢复。只验空闲OpenClaw配置保存，不证明实际工具授权执行或Matcha权限写入。[完整核验](../.cache/e2e-session-permission-20261123/verification-after-run1.json)
- Organization与AppServer生产输入已变化，按正式native build plan串行重建Windows x64 dev/j1：Host165秒、AppServer102秒，均exit0／Job0无强停；只将两份新exe组装至新独立app，旧app与shared dist不覆盖，未变桌面／CLI／OpenClaw按hash复用。Host峰7.346GiB、最低可用0.067GiB仅作构建资源记录，不称运行性能成绩。辅助脚本首次相对import错误、组装首次cmd junction引号失败均保留，分别纠正正式入口和用Node原生fs完成10个受控junction；已复制960文件逐项核准后才继续，无工件或生产漂移。运行前另有已结束的插件两例报告，21文件逐SHA保全后释放共享输出，不混入本轮成绩。[Host构建](../.cache/e2e-session-permission-20261123/build-host-canonical-plan.log)／[AppServer构建](../.cache/e2e-session-permission-20261123/build-app-server.log)／[完整应用与构建核验](../.cache/e2e-session-permission-20261123/assembly.json)／[前轮报告保全](../.cache/e2e-session-permission-20261123/prior-plugin-report-archive.json)
- `check:e2e`通过（81场景文件／135lint／64边／17结构），diff检查通过；同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，新例30.7秒、模型菜单9.5秒、双peer权限菜单12.1秒、整轮81.2秒。8860项源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash及1.0.8身份一致，三例同pid46820；Serenity步骤226／143／188项全通过。Electron46820／launcher30640 exit0signal=null，Host scope0／graceful，Job0无强停、峰2.233GiB，Profile锁释放；8文件报告归档SHA一致，共享reports释放。默认luna未变，全程不发送、不调用模型；新原生工件不代替Team MCP建图／并发／重送／恢复验收，不外推81场景文件全量或物理重启，历史产品失败保留。[静态](../.cache/e2e-session-permission-20261123/check-e2e.log)／[就绪前提](../.cache/e2e-session-permission-20261123/preflight-run1-ready.json)／[原始结果](../.cache/e2e-session-permission-20261123/run1-results.json)／[原始命令](../.cache/e2e-session-permission-20261123/run1-command.log)／[报告归档](../.cache/e2e-session-permission-20261123/run1-report-archive.json)

## 2026-11-23：OpenClaw 正式会话思考强度保存与两项回归同次通过

- 新增 `licensed/session-thinking.spec.ts` 及分层Task／Interaction／Question，复用唯一SessionLifecycle的独占创建／完整identity与native ID绑定、当前侧栏改名／打开／删除及双peer原视图恢复，只在原owner内增加原生thinking读取与本次UI提交归属；无新Fixture、Ability或产品改动。真实键盘Home将medium改为off、End再改为ultra，两次菜单重开与两次Renderer重载后都读到同一原生持久值，7次原生profile／真实slider精确核对全部通过，完整items事实包、modelState与runTimings保持，正文为空且无run；现有落盘日志对应两次confirmed且stale=false。仅覆盖空闲OpenClaw正式会话配置保存，不外推模型实际推理强度、物理重启持久化或Matcha正式会话。[完整独立核验](../.cache/e2e-session-thinking-20261123/verification-after-run1.json)
- 初次静态因Question动态成员索引被规则拒绝，只改为字面量读取，不放宽治理；随后 `check:e2e`通过（80场景文件／135lint／64边／17结构），diff检查通过。产品输入与已验完整app匹配，核960工件／20个OpenClaw bundle后复用，不重复构建。同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，新例30.5秒、模型菜单9.1秒、双peer草稿思考强度25.0秒、整轮94.3秒；原始Serenity步骤254／143／192项全通过。全程不发送、不调用模型，默认`personal/gpt-6-luna`与routing未变；本例会话由应用内精确删除，原空草稿／侧栏展开／双peer目录恢复。[初次静态失败](../.cache/e2e-session-thinking-20261123/check-e2e.log)／[修后静态](../.cache/e2e-session-thinking-20261123/check-e2e-literal-question.log)／[运行前提](../.cache/e2e-session-thinking-20261123/preflight-run1.json)／[原始结果](../.cache/e2e-session-thinking-20261123/run1-results.json)／[原始命令](../.cache/e2e-session-thinking-20261123/run1-command.log)
- 8856项源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash与应用1.0.8一致，三例同pid18664；Electron18664／launcher55164 exit0signal=null，Host scope0／graceful，Job0无强停、峰2.336GiB，Profile锁释放。7文件报告归档前后SHA一致，共享reports释放；生产输入短时冻结于核验后解除，后续Organization生产修改不在本轮成绩范围。构建后快照与受控junction不等于node_modules全量冻结，也不代表80场景文件全量真实通过，历史产品失败保留。[报告归档](../.cache/e2e-session-thinking-20261123/run1-report-archive.json)

## 2026-11-23：OpenClaw 改名、发送与历史恢复、停止、应用内删除同次通过

- 仅修测试等待顺序：先用原8秒只读核对精确删除identity离开原生目录，再用原5秒等待弹窗集合归零；共用popup清理先等pending结束，再重读弹窗决定是否取消，不点击disabled按钮。不改产品、不增加原等待预算、不重发mutation。`check:e2e`通过（79场景文件／135lint／64边／17结构），diff检查通过；源码与完整app匹配，复用未变的960工件及20个OpenClaw bundle，不重复构建。[修后静态](../.cache/e2e-openclaw-lifecycle-20261123/check-e2e-deletion-order.log)／[第二轮前提](../.cache/e2e-openclaw-lifecycle-20261123/preflight-run2.json)
- 同一licensed Profile／Electron／worker `run2` **3通过／runner exit0／worker errors=[]**，生命周期28.8秒、模型菜单9.2秒、确认取消6.9秒、整轮71.3秒。完整identity与真实native ID绑定，实际侧栏改名、第一次UI发送精确marker并native completed、Renderer重载后相同items事实与modelState、第二次UI发送后精确run的cancelled事件和同epoch覆盖inactive view、应用内确认删除及重载后目录absence全部通过。两次发送前composer与native selected均为`personal/gpt-6-luna`、routing无fallback；原空草稿／侧栏展开／双peer目录与routing恢复。[第二轮原始结果](../.cache/e2e-openclaw-lifecycle-20261123/run2-results.json)／[原始命令](../.cache/e2e-openclaw-lifecycle-20261123/run2-command.log)／[完整独立核验](../.cache/e2e-openclaw-lifecycle-20261123/verification-after-run2.json)
- 8852项源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash与应用1.0.8一致，三例同pid26276；原始Serenity步骤155／143／116项全通过。Electron26276／launcher27412 exit0signal=null，Host scope0／graceful，Job0无强停，峰2.128GiB、Profile锁释放；8文件报告归档前后SHA一致、共享reports释放。首轮失败独立保留；公开创建仅作fixture，不称UI创建覆盖，两次UI发送不是上游HTTP调用数，selected不是actual-model telemetry，取消不证明物理join；本轮不覆盖79场景文件全量及历史产品失败。[报告保全](../.cache/e2e-openclaw-lifecycle-20261123/run2-report-archive.json)

## 2026-11-23：OpenClaw 生命周期首轮在删除等待顺序失败（历史，run2已通过）

- 适配旧生命周期六个测试文件到当前Agent侧栏，复用应用内改名／删除确认和双peer原视图恢复；公开创建仅作独占fixture。`check:e2e`通过（79场景文件／135lint／64边／17结构）；同一licensed Profile／Electron／worker **2通过／1失败／runner exit1**，模型菜单9.2秒、确认取消7.2秒通过，生命周期约72秒失败。完整identity与真实native ID已绑定，应用内改名、luna首次发送精确marker、Renderer重载后相同items事实与modelState、第二次UI发送后精确cancelled事件及同epoch覆盖inactive view均经原始回执独立核验；UI删除完整验收仍失败，不以清理通过替代。[完整首轮核验](../.cache/e2e-openclaw-lifecycle-20261123/verification-after-run1.json)／[原始结果](../.cache/e2e-openclaw-lifecycle-20261123/run1-results.json)
- trace中删除仅点击一次，随后5秒关框等待得到dialogs=1；原生同次` sessions.delete `成功耗时5419ms，之后目录刷新1255ms。finally又点击pending期间disabled的Cancel，弹窗随后消失但点击仍等待至45秒超时，两错完整保留。同run cleanup公开目录HTTP200、100条中该完整identity已无匹配，原空草稿／双peer目录与routing恢复；这不回填UI删除成功。只将原8秒原生absence核对移到原5秒关框等待之前，共用popup清理先等aria-busy集合归零再重读是否仍需取消；不增加原等待预算、不forceclick、不重发delete／abort／prompt，不改产品。[失败命令与两错](../.cache/e2e-openclaw-lifecycle-20261123/run1-command.log)／[修前静态](../.cache/e2e-openclaw-lifecycle-20261123/check-e2e-exact-absence.log)
- 8852项源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash与应用1.0.8一致，三例同pid26992；Electron26992／launcher13252 exit0signal=null，Host scope0／graceful，Job0无强停，峰2.080GiB、Profile锁释放。worker error为maxFailures提前停止消息；15文件报告归档SHA一致、共享reports释放。两次UI发送不等于上游HTTP调用数，selected luna不是actual-model telemetry；取消不证明物理子进程join，历史产品失败仍保留。[首轮报告保全](../.cache/e2e-openclaw-lifecycle-20261123/run1-report-archive.json)

## 2026-11-23：附件跨运行时草稿隔离与两项回归同次通过

- 新增 `licensed/attachment-scope.spec.ts` 与Task，复用既有双peer空草稿准备／原视图恢复、文本附件drop／字节绑定／精确清理；只将原私有OpenPeerDraft导出复用，窄扩UseChat的只读作用域观测，将相同5秒释放等待收回原owner私有方法。文本证据改为每例唯一文件，防本轮两个附件场景互相覆盖；无新Fixture、Ability或产品改动。真实Matcha草稿暂存完成后，经侧栏四次OpenClaw→Matcha→OpenClaw→Matcha往返；每次均确认本例原生暂存已释放、全部原文件SHA保持、另一peer无附件、返回不复活且原多行文字精确保留，双peer原生目录与默认luna未变，最后清除自有正文并恢复原空草稿／组展开／侧栏。全程不发送、不调用模型，不覆盖暂存未完成竞态、draft→session handoff、context组、OS picker或PNG预览产品失败。[完整核验与逐阶段事实](../.cache/e2e-attachment-scope-20261123/verification-after-run1.json)
- `check:e2e`通过（79场景文件／135lint／64边／17结构），diff检查通过。产品输入、960工件及20个OpenClaw bundle与前轮一致，复用匹配完整app，不重复构建。同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，新隔离例9.4秒、模型菜单8.9秒、正常文本移除2.7秒、整轮47.2秒；两份独立owned记录各自111字节UTF-8的SHA通过外部重算，正常UI移除回归通过。原始Serenity步骤109／143／37项全部通过。[静态](../.cache/e2e-attachment-scope-20261123/check-e2e.log)／[运行前提](../.cache/e2e-attachment-scope-20261123/preflight-run1.json)／[原始结果](../.cache/e2e-attachment-scope-20261123/run1-results.json)／[原始命令](../.cache/e2e-attachment-scope-20261123/run1-command.log)
- 8852项当前源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash与1.0.8身份一致，三例同pid40656；Electron40656／launcher50540 exit0signal=null，Host scope0／graceful，Job0无强停、峰2.093GiB，Profile锁释放。8文件报告归档前后SHA一致，共享reports释放；构建后指纹与受控junction不是node_modules全量冻结，也不代表79场景文件全部真实通过，历史失败继续独立保留。[报告归档](../.cache/e2e-attachment-scope-20261123/run1-report-archive.json)

## 2026-11-23：文本附件暂存、草稿保留与精确移除同次通过

- 新增 `licensed/text-attachment.spec.ts` 及分层Page／Question／Interaction／Task，窄扩唯一UseChat，复用原生暂存文件枚举、原现场记录与恢复；无新Fixture或资源owner，不改生产。通过真实composer的File／DataTransfer drop事件进入buffer暂存，核唯一中文文件名、无loading／error、非图片不提供预览、完整111字节UTF-8内容（中文／emoji／LF／CRLF）的SHA一致；正常UI移除后只释放本例暂存，原三文件逐项字节／SHA保持，原多行草稿、消息数、选择、双peer目录和默认luna均未变，最后输入恢复。全程不发送、不调用模型；不覆盖OS文件选择器／物理拖拽、粘贴、path文件、图片预览或已发送附件，历史PNG的sharp打包失败仍未修。附件原生选择器未绑定主窗口，现有安全picker驱动要求明确owner，未为测试放宽该边界。[附件原始事实](../.cache/e2e-text-attachment-20261123/run1/shared-electron-0/text-attachment.json)
- `check:e2e`通过（78场景文件／135lint／64边／17结构），diff检查通过。产品输入及完整app未变，核960工件／20个OpenClaw bundle后复用，不重复构建。同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，新例2.7秒、模型菜单9.3秒、会话搜索4.4秒、整轮44.0秒；原始Serenity步骤37／143／55项全部通过。[静态](../.cache/e2e-text-attachment-20261123/check-e2e.log)／[运行前提](../.cache/e2e-text-attachment-20261123/preflight-run1.json)／[原始逐项结果](../.cache/e2e-text-attachment-20261123/run1-results.json)／[原始命令](../.cache/e2e-text-attachment-20261123/run1-command.log)
- 8850项当前源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash及1.0.8身份一致，三例同pid11732；Electron11732／launcher55260 exit0signal=null，Host scope0／graceful，Job0无强停、峰2.091GiB，Profile锁释放。9文件报告归档前后SHA一致，共享reports释放；构建后指纹及受控junction不等于node_modules全量冻结，也不代表78场景文件全量真实验收。[完整核验](../.cache/e2e-text-attachment-20261123/verification-after-run1.json)／[报告归档](../.cache/e2e-text-attachment-20261123/run1-report-archive.json)

## 2026-11-23：会话改名、重载持久化与应用内删除同次通过

- 只修测试对助手正文的读取边界，精确equals仍保留；同一三项选集 `run3` **3通过／runner exit0／worker errors=[]**，新会话管理14.3秒、模型菜单9.1秒、确认取消7.0秒、整轮56.9秒。真实Matcha新草稿→一次发送→native completed→应用内改名（去首尾空格）→Renderer重载→同identity标题和原消息保留→再次打开改名框核持久值并取消→应用内确认精确删除均通过；删除前安全初始焦点在取消，提交后弹窗集合为0、原生目录确认该完整identity消失。[原始结果](../.cache/e2e-session-management-20261123/run3-results.json)／[原始命令](../.cache/e2e-session-management-20261123/run3-command.log)
- 发送前composer与routing仅配置 `personal/gpt-6-luna`、无fallback，原生持久selected一致；改名前、保存后及重载后的完整消息／窗口／原生runTiming／selected model digest完全相同。原空草稿、组展开、侧栏及双peer原目录／routing恢复；不触碰既有会话，不以本例替代OpenClaw发送／停止或批量删除。助手历史runId和actual-model telemetry未提供，不补造归属；每轮一次composer发送不等于一次上游HTTP调用。
- `check:e2e`通过（77场景文件／135lint／64边／17结构），diff检查通过。8845项当前源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash及1.0.8身份一致，三例同pid7800；原始Serenity步骤153／143／116项全部通过。Electron7800／launcher50596 exit0signal=null，Host scope0／graceful，Job0无强停、峰2.540GiB，Profile锁释放；9文件报告归档SHA一致，共享reports释放。前两轮失败独立保留，不代表77场景文件全量实测，也不覆盖历史产品失败。[修后静态](../.cache/e2e-session-management-20261123/check-e2e-assistant-body.log)／[完整核验](../.cache/e2e-session-management-20261123/verification-after-run3.json)／[报告归档](../.cache/e2e-session-management-20261123/run3-report-archive.json)

## 2026-11-23：会话改名与重载持久化通过，第二轮正文定位包含完成状态（历史，run3已通过）

- token普通标题修正后，同一三项选集 `run2` **2通过／1失败／runner exit1**：模型菜单9.0秒、确认取消7.1秒通过；新例13.8秒已完成唯一发送、UI改名trim、原生label回读、Renderer重载后同identity／标题／原消息digest保持，以及再次打开改名框原值检查。随后精确助手正文断言读了整个assistant-turn，得到正确marker再加“已完成，耗时3秒”，尚未执行UI删除。原生正文独立回读为精确marker，不能将整行状态文字认作模型多回复。[第二轮原始结果](../.cache/e2e-session-management-20261123/run2-results.json)／[原始命令](../.cache/e2e-session-management-20261123/run2-command.log)
- 真实渲染链由 `AssistantMessageBody` 的 `[data-chat-body-mode="settled"]` 持有正文，`AssistantTurnShell` 另外呈现完成时间；只把共用Page／Question读取收窄到正文区域，保留精确equals，不改成includes或改产品。两轮均仅finally精确删除owned会话、原视图和原生目录／routing恢复；删除业务仍待第三轮。[修后静态](../.cache/e2e-session-management-20261123/check-e2e-assistant-body.log)
- 8845项源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash和1.0.8身份一致；三例同pid31116，Electron31116／launcher38328 exit0signal=null，Host scope0／graceful，Job0无强停、峰2.553GiB，Profile锁释放。Serenity新例135步骤中134成功／1断言失败，其他143／116步骤通过；14报告文件SHA一致归档，共享reports释放。worker error保留maxFailures消息，两项回归及cleanup不覆盖失败。[完整第二轮核验](../.cache/e2e-session-management-20261123/verification-after-run2.json)／[报告归档](../.cache/e2e-session-management-20261123/run2-report-archive.json)

## 2026-11-23：会话管理首轮被自动标题普通单词误判拦住（历史，run3已通过）

- 新增 `licensed/session-management.spec.ts` 与Task，复用已验Matcha新草稿／单次发送／完整identity绑定、公开历史、原视图恢复和现有改名／删除确认控件；只窄扩既有UseMatchaHistory／Interaction／Question／Page，不新增Ability／Fixture。不碰已有会话、不改生产，计划实际改名trim、Renderer重载持久化、同历史校验和应用内精确删除，保留原OpenClaw生命周期场景，不把本例当它已覆盖。
- 初次及精确Agent row收口后 `check:e2e`通过（77场景文件／135lint／64边／17结构）。同一licensed Profile／Electron／worker `run1` **2通过／1失败／runner exit1**，模型菜单9.0秒、原确认取消7.0秒通过；新例7.8秒在completed后的catalog读取被 `assertPublic` 拒绝，尚未改名、重载或UI删除。native terminal为completed；finally只删除本例确认identity，原空draft／目录／routing恢复。worker error保留maxFailures消息。[静态](../.cache/e2e-session-management-20261123/check-e2e-owned-row.log)／[原始结果](../.cache/e2e-session-management-20261123/run1-results.json)／[原始日志](../.cache/e2e-session-management-20261123/run1-command.log)
- 同次trace `bqig@1862` 的HTTP200目录中，本例 `displayName/label` 为 `Match requested response token`；通用全文正则把普通英语token误当私密值，而非identity串线或路径／凭据泄露。仅把token全文拒绝改为值赋予形态，保留私密字段名及其他原有路径／内部标记，并补拒Bearer／私钥形态；真实标题不被定名或重试规避。实际函数3项合法标题通过、10项私密字段／赋值／路径／Bearer／私钥拒绝；首轮辅助边界检查因shell吞Windows反斜杠失败，改用字符码构造相同Windows路径后通过，不改产品或拒绝预期。[实际断言边界检查](../.cache/e2e-session-management-20261123/redaction-boundary-check.log)／[修后完整静态](../.cache/e2e-session-management-20261123/check-e2e-token-title.log)
- 8845项源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash与应用1.0.8一致，三例同pid30452；Electron30452／launcher32456 exit0、signal=null，Host scope0／graceful，Job0无强停、峰2.145GiB、Profile锁释放。14文件报告SHA一致归档、共享reports释放；正常清理和两项回归不覆盖新例失败。[完整首轮核验](../.cache/e2e-session-management-20261123/verification-after-run1.json)／[报告归档](../.cache/e2e-session-management-20261123/run1-report-archive.json)

## 2026-11-23：Matcha 真实发送、Markdown 导出与原生重启恢复同次通过

- 仅在唯一测试Electron owner显式设置公开 `acceptDownloads: true`；首轮下载监听已先于真实点击，Playwright 1.64的Electron默认仍保留原生下载行为。修后不改产品、不加重试或预算，同一三项选集完整复验。`check:e2e`通过（76场景文件／135lint／64层间边／17结构），diff检查通过；生产输入和960工件／20个OpenClaw bundle未变，复用同一完整app，不重复构建。[修后静态](../.cache/e2e-matcha-history-20261123/check-e2e-download.log)／[复验前提](../.cache/e2e-matcha-history-20261123/preflight-run2.json)
- `run2`同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，模型菜单9.0秒、公开创建与精确删除2.2秒、UI历史闭环10.7秒、整轮48.5秒。真实侧栏新建草稿→一次显式发送→native completed→精确用户消息／助手marker→空草稿往返后侧栏重开→真实Markdown下载及内容校验→仅原生AppServer重启→同一持久历史读取均通过。重启前后消息完整事实、窗口、原生runTiming及selected model的digest一致；两项owned会话精确删除，原空草稿／展开状态／目录／routing恢复。[原始结果](../.cache/e2e-matcha-history-20261123/run2-results.json)／[原始命令](../.cache/e2e-matcha-history-20261123/run2-command.log)
- 发送前实际composer及routing仅配置 `personal/gpt-6-luna`、无fallback，原生持久selected一致；原生runId通过timing精确连接user messageId，助手历史runId仍为null，不补造助手run归属或actual-model telemetry。一次composer发送不等于一次上游模型HTTP调用；AppServer重启后核公开持久历史，不外推整个Electron重启恢复。保留items的bounded_history／event_only及整体缺口，不把完整窗口冒称整体完整。
- 8843项当前源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash与应用1.0.8一致，三例同pid49724；Serenity原始步骤143／30／81项全部通过。Electron49724／launcher50540 exit0、signal=null，Host scope0／graceful，守卫Job0无强停、峰2.447GiB，Profile锁释放；8文件报告归档SHA一致，共享reports释放。首轮失败与历史附件预览产品失败分别保留，不代表76场景文件全部真实通过。[完整核验](../.cache/e2e-matcha-history-20261123/verification-after-run2.json)／[报告归档](../.cache/e2e-matcha-history-20261123/run2-report-archive.json)

## 2026-11-23：Matcha 真实发送及历史读取通过，Markdown 下载首轮失败（历史，run2已通过）

- 复用既有公开创建／UI历史两例，按当前侧栏重写入口、精确身份定位和原空草稿／展开状态恢复；不恢复旧switchboard。发送前两次核实际composer为 `personal/gpt-6-luna`、routing无fallback且未变，只点击一次发送。完整检查通过（76场景文件／135lint／64层间边／17结构）；首轮类型窄化错误仅补 `typeof`，原静态失败保留。[修后静态](../.cache/e2e-matcha-history-20261123/check-e2e-text-type.log)
- 同一licensed Profile／Electron／worker **2通过／1失败／runner exit1**：模型菜单9.7秒、公开创建与精确删除2.3秒通过；UI历史24.5秒在真实导出点击后等待download超时15秒。此前唯一UI发送已native completed，runTiming.inputMessageId精确连到唯一用户消息，终态助手正文与随机marker一致，侧栏重开后正文通过；原生重启尚未执行，不能称完整闭环成功。两项自有会话均精确删除，原空草稿／目录／routing恢复。worker error保留maxFailures消息。[原始结果](../.cache/e2e-matcha-history-20261123/run1-results.json)／[命令日志](../.cache/e2e-matcha-history-20261123/run1-command.log)
- 同次trace证明下载监听先于真实按钮点击；已安装Playwright 1.64 Electron默认 `internal-browser-default`，不会配置Browser下载事件，测试启动遗漏显式 `acceptDownloads: true`。仅补测试唯一Electron owner的公开启动参数，保留真实Blob下载／Markdown内容断言，不改产品、不加重试或预算。此归因等待原选集复验，首轮失败独立保留。
- 公开合同的助手历史runId为null，仅声明run→用户ID关联和同会话助手事实，不从正文补造run归属；原生modelState只能证明selected为luna，不称actual-model telemetry。items保留bounded_history／event_only及整体缺口，不把完整窗口冒称整体完整。原脱敏正则未放宽，目录仅对身份及本例owned完整条目应用history私密文本断言，既有他例自然语言标题不作为本例正文。
- 8843项源码／960工件／20个真实OpenClaw bundle前后无漂移，四加载hash／应用1.0.8一致、三例同pid29088。Electron29088／launcher25772 exit0signal=null，Host scope0／graceful、Job0无强停，峰2.454GiB，Profile锁释放；13文件报告归档SHA一致。正常清理不能覆盖本轮失败。[完整首轮核验](../.cache/e2e-matcha-history-20261123/verification-after-run1.json)／[报告归档](../.cache/e2e-matcha-history-20261123/run1-report-archive.json)

## 2026-11-23：斜杠技能选择与两项聊天回归同次通过

- 仅补测试输入前真实点击与焦点等待，保留原技能集合／正文／焦点／原生事实断言；修后 `check:e2e`通过（76场景文件／135lint／64层间边／17结构），diff检查通过。产品输入及完整app未变，核960工件和真实OpenClaw20 bundle后复用，不重复构建。[修后静态](../.cache/e2e-slash-skills-20261123/check-e2e-input-focus.log)／[复验前提](../.cache/e2e-slash-skills-20261123/preflight-run2.json)
- `run2`同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，斜杠技能6.3秒、模型菜单9.0秒、历史消息5.3秒、整轮46.5秒。实际建议与原生enabled／eligible技能逐项一致（app-plugin-create、openclaw-maintenance）；大小写搜索、无结果、Escape保留文本、Tab／鼠标仅选择不发送、已选项排除及移除后可重选均通过，10次精确观察全部通过，原空草稿及侧栏恢复。既有消息复用5次检查、模型默认luna与目录保持；不安装、启用或执行技能，不调用模型，不外推OpenClaw技能配置或技能执行成功。[原始逐项结果](../.cache/e2e-slash-skills-20261123/run2-results.json)／[原始命令](../.cache/e2e-slash-skills-20261123/run2-command.log)
- 8843项当前源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash及应用1.0.8身份一致，三例同pid59548；Serenity原始步骤95／143／65项全部通过。Electron59548／launcher56668 exit0、signal=null，Host scope0／graceful，守卫Job0无强停、峰2.156GiB，Profile锁释放；报告8文件归档SHA一致，共享reports释放。首轮失败独立保留，不覆盖历史附件预览产品失败，也不代表76文件全量实测。[完整核验](../.cache/e2e-slash-skills-20261123/verification-after-run2.json)／[报告归档](../.cache/e2e-slash-skills-20261123/run2-report-archive.json)

## 2026-11-23：斜杠技能选择首轮输入前焦点失败（历史，run2已通过）

- 新增 `licensed/slash-skills.spec.ts` 及分层Page／Question／Interaction／Task，窄扩唯一UseChat。计划按公开原生Matcha技能目录核全部建议、大小写搜索、无结果、Escape保留文本、Tab／鼠标仅选择、不重复以及移除后可重选；仅使用既有enabled／eligible技能，不安装、启用、执行或发送。完整技能目录、双peer目录、routing及原空草稿必须保持。
- 初次静态因误用字符串includes断言数组而失败，只改为已安装SDK的contain；随后 `check:e2e`通过（76场景文件／135lint／64层间边／17结构），原静态失败保留。`run1`同一licensed Profile／Electron／worker **2通过／1失败／runner exit1**：模型菜单9.1秒、历史消息5.3秒通过，斜杠技能3.4秒在输入前观测失败；尚未打开斜杠列表。worker errors保留maxFailures提前停止消息。[修后静态](../.cache/e2e-slash-skills-20261123/check-e2e-contain.log)／[首轮原始结果](../.cache/e2e-slash-skills-20261123/run1-results.json)
- 同次观测initial正文空、建议空、nativeFactsUnchanged=true，唯一已记录差异为focused=false；测试在侧栏新建草稿后未点击输入框，却直接要求输入焦点。清理点击／清空后focused=true、全部精确检查及原草稿恢复通过。仅补真实点击输入框并等待焦点，再保留原完整断言，选技能业务本身尚待验，不改产品或放宽预算。[原始观测](../.cache/e2e-slash-skills-20261123/run1/shared-electron-0/slash-skills.json)
- 8843项当前源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash及应用1.0.8身份一致；Electron33652／launcher26536 exit0、signal=null，Host scope0／graceful，守卫Job0无强停、峰2.086GiB，Profile锁释放。首轮报告13文件独立归档SHA一致，共享reports已释放，失败不由清理或两项回归成绩覆盖。[首轮完整核验](../.cache/e2e-slash-skills-20261123/verification-after-run1.json)／[报告保全](../.cache/e2e-slash-skills-20261123/run1-report-archive.json)

## 2026-11-23：历史消息填入与模型菜单、会话搜索同次通过

- 仅修测试对原生 `incomplete.facts` 的读取，保留完整fact包与缺口标记前后比较，不改产品或降低正文／选区／焦点／历史不变断言；修后 `check:e2e`通过（75场景文件／135lint／64层间边／17结构），diff检查通过。[修后静态](../.cache/e2e-message-reuse-20261123/check-e2e-native-facts.log)／[复验前提](../.cache/e2e-message-reuse-20261123/preflight-run2.json)
- `run2`同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，历史消息5.3秒、模型菜单8.9秒、会话搜索4.2秒、整轮44.6秒。3次真实“填入输入框”均精确恢复同一55字符正文，替换自有编辑、重复不叠加，焦点在输入框、光标位于末尾；共5次正文／历史／目录／routing检查通过，原空草稿与侧栏恢复。搜索5次精确集合及原视图恢复、默认luna不变。只验既有普通Matcha短纯文本，不发送、不调用模型，不覆盖长正文、标签上下文或附件；不把原生缺口标记说成完整历史。[逐项原始结果](../.cache/e2e-message-reuse-20261123/run2-results.json)／[原始命令](../.cache/e2e-message-reuse-20261123/run2-command.log)
- 8838项当前源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash及应用1.0.8身份一致，三例同pid6188；Serenity原始步骤65／143／55项全部通过。Electron6188／launcher33460 exit0、signal=null，Host scope0／graceful，守卫Job0无强停、峰2.153GiB，Profile锁释放；报告9文件归档SHA一致，共享reports释放。首轮失败独立保留，不覆盖历史附件预览产品失败，也不代表75文件全量通过。[完整核验](../.cache/e2e-message-reuse-20261123/verification-after-run2.json)／[报告归档](../.cache/e2e-message-reuse-20261123/run2-report-archive.json)

## 2026-11-23：历史消息填入首轮测试回执解析失败（历史，run2已通过）

- 新增 `licensed/message-reuse.spec.ts` 及分层Page／Question／Interaction／Task，窄扩唯一UseChat。计划从专用Profile既有普通Matcha会话读取一条短纯文本，经真实“填入输入框”验证空输入填入、自有编辑替换、重复不叠加及焦点／末尾光标；不发送或调用模型，不创建会话，结束恢复原空草稿及侧栏。不覆盖长正文、标签上下文或附件。
- 初次 `check:e2e`通过（75场景文件／135lint／64层间边／17结构）。同一licensed Profile／Electron／worker `run1` **1通过／1失败／1未运行／runner exit1**：模型菜单8.8秒通过，历史消息2.6秒在读取回执时失败，搜索因maxFailures未运行；worker errors保留提前停止消息。失败发生在打开历史和点击复用之前，不能算产品复用失败或成功。[静态日志](../.cache/e2e-message-reuse-20261123/check-e2e.log)／[首轮原始结果](../.cache/e2e-message-reuse-20261123/run1-results.json)
- 同次trace返回HTTP200、最新窗口、requestPending=false、activeRunId=null／completed；items与runtime按公开合同为 `incomplete.facts` 并保留bounded_history／event_only／partial_runtime缺口。测试错误地只读取complete；仅按既有产品读取语义解析实际facts，同时保存原完整fact包比较前后不变，并增加终态／issue检查，不将缺口冒称完整、不改生产。原失败保留，修后同三项待复验。
- 8838项当前源码／960工件／20个OpenClaw bundle前后无漂移；加载hash及应用1.0.8身份一致。原空草稿和目录恢复通过；Electron31492／launcher54424 exit0、signal=null，Host scope0／graceful，守卫Job0无强停、峰2.096GiB，Profile锁释放。首轮报告13文件独立归档，SHA一致，共享reports已释放；清理通过不覆盖整轮失败。[首轮完整核验](../.cache/e2e-message-reuse-20261123/verification-after-run1.json)／[报告保全](../.cache/e2e-message-reuse-20261123/run1-report-archive.json)

## 2026-11-23：思考强度草稿与两项聊天回归同次通过

- 新增 `licensed/thinking-drafts.spec.ts` 及分层Page／Question／Interaction／Task，窄扩唯一UseChat，复用模型菜单、空草稿恢复及原生目录／routing读取。按公开只读thinking profile核实际滑杆上下界、档位文字及键盘焦点；OpenClaw 7档（off至ultra）、默认medium，Matcha 5档（low至max）另含恢复默认。Home／End真实选档、菜单重开／双peer往返隔离、Renderer重载回原生默认均通过，共11次精确观察，完整native profile／目录／默认luna未变。不发送、不调用模型或native thinking.set；不覆盖正式会话配置生效或模型推理质量。
- `check:e2e`通过（74场景文件／135lint／64层间边／17结构），diff检查通过；首两次静态分别发现新代码无用import和未先判别公开回执union，均只修测试，原日志保留。产品源码与已验完整app未变，核960工件及真实OpenClaw20 bundle后复用，不重复构建。同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，思考强度23.8秒、目标草稿7.7秒、模型菜单8.8秒、整轮67.1秒；Goal9次检查和原输入／侧栏恢复通过。[静态日志](../.cache/e2e-thinking-drafts-20261123/check-e2e-reply-union.log)／[运行前核对](../.cache/e2e-thinking-drafts-20261123/preflight-run1-ready.json)／[原始结果](../.cache/e2e-thinking-drafts-20261123/run1-results.json)
- 8833项当前源码／960工件／20个OpenClaw bundle前后无漂移，四加载hash及应用1.0.8身份一致，三例同pid59884；Serenity原始步骤192／143／116项全部通过。Electron59884／launcher32648 exit0、signal=null，Host scope0／graceful，守卫Job0无强停、峰2.128GiB、锁释放；报告已归档并释放共享目录。运行前发现另一次已结束的插件两项报告，独立保留21文件并核归档前后SHA及正常退出，不混入本轮成绩。[完整核验](../.cache/e2e-thinking-drafts-20261123/verification-after-run1.json)／[报告归档](../.cache/e2e-thinking-drafts-20261123/run1-report-archive.json)／[前轮插件报告保全](../.cache/e2e-thinking-drafts-20261123/prior-reports-archive.json)

## 2026-11-23：目标草稿与两项聊天回归同次通过

- 复用已冻结的新完整独立app，核对交接958编译工件及两清单共960项、真实开发布局 `node_modules/openclaw/dist` 的20个bundle与10个受控junction；无生产漂移，交接后仅增加验证文档。交接为构建后快照，不冒称构建前封存或node_modules全量冻结。首次辅助preflight误查打包暂存 `build/openclaw`，拒绝结果保留，按实际bootstrap入口修正后才启动应用，未为此重编。[修正后运行前核对](../.cache/e2e-goal-draft-20261123/preflight-run1-corrected.json)
- 同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，目标草稿7.5秒、双运行时草稿9.6秒、模型菜单9.5秒、整轮53.1秒。目标草稿9次正文／真实模式／目录及routing精确检查、菜单取消重开、空正文禁发送、已选中斜杠Enter仅进入目标模式、Escape保留斜杠正文均通过；双peer12次正文／选区观察通过，原草稿、侧栏显隐及默认luna恢复。不发模型消息，不覆盖native目标提交成功或Team建图。[原始日志](../.cache/e2e-goal-draft-20261123/run1-command.log)／[原始逐项结果](../.cache/e2e-goal-draft-20261123/run1-results.json)
- 8828项当前源码／960工件／20个OpenClaw bundle运行前后无漂移，四加载hash与应用1.0.8身份一致，三例同pid57596。原始Serenity步骤129／143／116项全部通过；Electron57596／launcher44200 exit0、signal=null，Host scope0／graceful，守卫Job0无强停，峰2.098GiB、锁释放。报告已归档独占目录并释放共享reports。首次辅助核验误从HTML目录找原始events而报false，原结果保留；纠正为本轮 `run1/serenity` 后全项通过，未重跑或放宽业务断言。[完整核验](../.cache/e2e-goal-draft-20261123/verification-after-run1-corrected.json)／[原辅助核验](../.cache/e2e-goal-draft-20261123/verification-after-run1.json)／[报告归档](../.cache/e2e-goal-draft-20261123/run1-report-archive.json)

## 2026-11-23：Team MCP 私有调用上下文（实现及构建通过，模型建图待验）

- 六工具模型参数已去除内部身份／操作键；Host 从真实 role-session receipt 和本次设计／节点输入绑定归属，OpenClaw 与 Matcha 原生执行器经请求级 meta 交原 Organization owner。旧显式 HTTP API、模型读过的 graphVersion 和原保存／审批／证据事务保留；未新增测试、probe、日志注入或配置开关。
- Windows x64 Host 生产 check、Host／AppServer dev build、Matcha CLI 正式 build、专用 E2E 桌面 build 通过；CLI 全类型与限定 lint 通过，最终依赖 DAG 检查通过。Host check 首次 3GiB、Host build 首次 6GiB、CLI build 首次 3GiB 均触及整树硬限；按实际占用调整后成功，原失败日志保留。Host 最终单编译任务峰 7.326GiB、最低可用物理内存 0.015GiB，不视为运行性能成绩。平台九项 MCP 协议断言通过；首次 Cargo 根退出后仍有子进程而守卫 timeout124，直接运行同一已构建测试可执行文件再次九项通过／Job0。
- 用独立完整 app 与原专用 licensed Profile 运行既有 `licensed/team-boundaries.spec.ts`，**3通过／runner exit0／worker errors=[]**，48.8秒；截图已查看，正常回到 Chat。Electron pid52800／launcher44448 exit0、signal=null，资源守卫 Job0、无强停，Profile 锁释放。只覆盖非法 TeamSkill UI 与 Electron／Rust 拒绝边界，不覆盖本轮模型建图保存、迟到调用、双 Run、重送或重启恢复。[原始结果](../../.scratch/team-mcp-native-20261123-GX9KvJ/test-results/results.json)／[原始运行日志](../../.scratch/team-mcp-native-20261123-GX9KvJ/team-boundaries.log)／[加载工件](../../.scratch/team-mcp-native-20261123-GX9KvJ/test-results/shared-electron-0/artifacts.json)
- 本轮加载 Host SHA256 `00faeab8b981900c90ca27f9c3eec8f255f6ac9b9343e7c0681b65bdb1d584d8`；日常应用与 shared native dist 未覆盖。最终 OpenClaw 正式补丁重跑 clean、20个目标 bundle 语法通过；最后 source-claim producer 编辑晚于上述无模型运行，不把该成绩拼为最终恢复链证明。构建后复用快照记录8623项源码／958项实际工件及20个 OpenClaw bundle，不冒称构建前封存或 linked resources 全量冻结。[构建后快照](../../.scratch/team-mcp-native-20261123-GX9KvJ/snapshot.json)／[Host构建](../../.scratch/team-mcp-native-20261123-GX9KvJ/host-build.log)／[E2E静态检查](../../.scratch/team-mcp-native-20261123-GX9KvJ/check-e2e.log)
- 后续质量核查修正两处源码可证的接入缺口：Matcha 正常配置已有内置 MCP 时，按 Host preset 与最终 enabled stdio command/args 精确识别，不再依赖本次新插入；OpenClaw Node 的 Delivery correlation 核原始 admitted input `binding.requestId`，`nativeRunId` 仍是实际队列／恢复 attempt，Matcha 仍核真实 nativeRunId。Organization 准入／四类非图事务归同一 `store/team_mcp`，返回 typed outcome，应用层映射原 JSON，owner 按 typed 成功发布原 wake；MCP generation 的 Active／未删除 Team 条件归共用 design guard，由原保存事务重核，移除原会话创建分支重复条件。未新增测试、probe 或另一 owner。
- 修正后 Windows x64 Host 生产 `cargo check -p runtime-host --lib -j1` **通过**（46.20秒，6GiB硬限，峰1.742GiB）；AppServer 最终生产 `cargo check --bin matcha-app-server -j1` **通过**（3.66秒，3GiB硬限，峰0.806GiB），均 exit0／Job0／无强停。新事务模块格式及局部 diff 空白检查通过；首次格式检查仅发现一处换行，修后通过。**本次只做生产 check，未重新 build／复制 app 工件，前述 app SHA／快照与无模型 E2E 仍对应修正前版本**；真实模型建图、并发／迟到／重送、Matcha 预设识别实跑与 OpenClaw 排队／重启恢复均未验证，不宣称原故障闭环完成。[Host修正后检查](../../.scratch/team-mcp-native-20261123-GX9KvJ/host-quality-check.log)／[AppServer最终检查](../../.scratch/team-mcp-native-20261123-GX9KvJ/app-server-quality-check-final.log)
- 按用户要求收掉可证明冗余的校验：Design 入口只留 Leader 身份核验，实际读取／写事务核 epoch/generation；设计保存同一事务只核一次资格，MCP 仍在 ledger 重放前拒绝失效 scope，Renderer 与版本冲突的原有顺序保留。Node 复用原 execution_run 已取得的 Delivery 借用，删除重复 current attempt／Activity／Delivery 查找和已覆盖的身份比较，native correlation 与事务内 fence 保留；审批／决策的设计失效仍映射原 typed 错误。六个 Organization 生产文件本轮净删40行，不改双 peer、模型 schema 或公开 HTTP 合同；既有 flow 文档同步。Windows x64 Host 生产 check **通过**（25.52秒，6GiB硬限，峰1.726GiB，exit0／Job0／无强停），crate DAG、定点 rustfmt 与局部 diff 检查通过；日志仍有未改模块的既有 warning。本次未新增测试／probe、未 build 或实跑，前述应用成绩不证明本轮清理后的业务行为。[清理差异](../../.scratch/team-mcp-native-20261123-GX9KvJ/redundancy-cleanup.diff)／[冻结源码指纹](../../.scratch/team-mcp-native-20261123-GX9KvJ/redundancy-cleanup-sha256.json)／[Host清理后检查](../../.scratch/team-mcp-native-20261123-GX9KvJ/host-redundancy-check.log)
- 六项 Team 工具及字段描述已按调用场景、业务输入和结果处理整改，删除内部身份／传输实现说明，保留会话选择、端口动作、返工及自动审核规则，并补充局部 add_node/add_edge 示例。纠正设计图／会话创建 `success=true` 与运行正文 `success=true + outcome=applied/replayed` 的成功判据；决策／证据未知时不再要求调用不存在的回执查询。六项主描述共4251→2696字符（不含字段描述，不等于token或性能数据）。`defaults.json` 仅删设计正文的一句内部身份说明，已有保存的自定义值不覆盖。描述以外代码/schema基线归一对照一致，prompt键／占位符保持；rustfmt、限定diff、crate DAG及最终Organization生产check通过（4.64秒，3GiB硬限，峰0.942GiB，exit0／Job0／无强停，既有warning保留）。首轮检查完成后补充了一处action业务说明，最终检查单独重跑；中间合同核对命令曾因正则转义失败，修正核对命令后通过，未改产品放宽检查。本次未新增测试／probe、未build或调用模型，模型选工具／建图效果未实测，其他会话的页面成绩不代替该验证。[文案差异](../../.scratch/team-mcp-native-20261123-GX9KvJ/tool-description.diff)／[合同与指纹核对](../../.scratch/team-mcp-native-20261123-GX9KvJ/tool-description-verification.json)／[最终检查](../../.scratch/team-mcp-native-20261123-GX9KvJ/tool-description-check-final.log)
- 六工具文案最终收口：主描述保留用途／流程／结果，各操作与字段承载各自条件，去掉同工具内会话创建、完整替换、视图、正文更新影响等重复说明；跨工具保留独立使用所需信息。新增节点示例改为含版本、会话选择及 start→analysis→end 连线的完整 JSON 参数对象，但仍是有明确假设的局部修改，未实跑。对本轮独立基线核对，描述外代码／schema、六工具名称及 defaults 均不变；定点 rustfmt／diff 与 Windows x64 Organization 生产 check 通过（5.79秒，3GiB硬限，峰0.953GiB，exit0／Job0／无强停，既有 warning 保留），检查前后源码指纹一致。合同核对命令首次因正则转义失败，改为字符串定位后通过，未改产品放宽检查。前条字符数与检查对应首轮文案，不代表本次最终快照；本次未新增测试／probe、未调用模型或启动应用，模型效果仍未实测。[最终收口差异](../../.scratch/team-mcp-native-20261123-GX9KvJ/tool-description-final-pass.diff)／[合同与冻结指纹](../../.scratch/team-mcp-native-20261123-GX9KvJ/tool-description-final-pass-verification.json)／[生产检查](../../.scratch/team-mcp-native-20261123-GX9KvJ/tool-description-final-pass-check.log)

## 2026-11-23：目标草稿菜单／斜杠与取消（静态通过，真实应用待验）

- 新增 `licensed/goal-draft.spec.ts` 及分层Page／Question／Interaction／Task，窄扩唯一UseChat，复用既有空草稿恢复与双peer公开目录／默认routing读取，不新增Fixture／资源owner。只测OpenClaw草稿：真实更多菜单进入、空正文禁发送、带正文取消并重开、斜杠选项选中时Enter只进入目标模式、Escape关闭建议保留斜杠正文。
- 目标模式通过真实取消按钮集合、四语言placeholder与焦点断言，不以传入布尔值冒充观测；正文、空消息区、完整双peer目录与默认luna均须保持。finally独立处理自有模式／精确正文、原空草稿与侧栏显隐，未知正文不清，原失败与每项清理失败同时保留。不发送或创建原生目标、不调用模型；回执中的零提交仅表示场景动作，不冒称独立native请求计数，也不覆盖目标启动／编辑／清除成功链。
- `check:e2e`通过（73场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过，资源守卫exit0／Job0无强停，峰0.857GiB。当前另一会话仍占用原生构建并准备Teams专用Profile验收；未抢target／Profile，不使用旧完整app冒充最新，待完整生产输入冻结、工件与Profile释放后实测。[静态原始日志](../.cache/e2e-goal-draft-20261123/check-e2e.log)／[开发前基线](../.cache/e2e-goal-draft-20261123/baseline.json)

## 2026-11-23：冻结完整应用六项全部通过（之后的生产修改不在本轮范围）

- 仅适配现有团队边界测试的真实会话栏入口、列表读取及原tab／显隐恢复，修后 `check:e2e`通过（72场景文件／135lint／64层间边／17结构）及diff检查通过。`run2`同一licensed Profile／Electron／worker **6通过／runner exit0／worker errors=[]**，草稿10.3秒、模型10.1秒、权限12.1秒、无效包真实picker10.9秒、Electron／Rust拒绝边界各1.3秒，整轮74.7秒。首轮旧导航失败独立保留，不覆盖。[原始命令](../.cache/e2e-chat-drafts-20261123/run2-command.log)／[逐项JSON](../.cache/e2e-chat-drafts-20261123/run2-results.json)
- 草稿12次精确检查通过，真实Shift+Enter不发送、双peer正文与反向选区往返保持；权限8次真实菜单观察及取消／重开／重载通过，原空草稿、目录、默认luna及公开security保持。团队无效包经真实原生目录选择→invalid提示→禁创建→取消，原团队列表相同且Agent tab恢复；两层固定拒绝DTO均精确且无路径／正文泄露。无模型消息、不选权限、不创建删除团队；不证明Manual介绍／TEAM.md成功链。
- 首次退出后核验（2026-11-23 00:26:23＋08:00）8778源码／959工件无漂移，四加载hash及应用身份1.0.8一致。六例附件同pid25732／同Profile／同app；Electron25732／launcher12328 exit0／signal=null，Host scope0／graceful，Job0无强停、锁释放。自有包的awaited删除步骤成功，独立临时目录枚举无同前缀残留；成功trace不保留，未记录run2精确临时路径，不冒称逐路径回读。[冻结运行完整核验](../.cache/e2e-chat-drafts-20261123/frozen-run2-verification.json)
- 核验辅助脚本最初将逐例会话附件与启动session.json整对象比较，误把仅启动回执含有的Renderer URL当缺失；原错误核验保留，按真实fixture字段修正比较，未重跑应用或修改测试预期。再次读取源码时已出现3处新生产修改（Organization lib／新增tool_context／Sessions send）；保留随后漂移记录，本轮通过仅覆盖上述冻结时间点，不称当前工作树仍与工件匹配，不追逐中间态重编。[首次无漂移但附件结构误判](../.cache/e2e-chat-drafts-20261123/verification-attempt-run2-schema-mismatch.json)／[后续源码漂移](../.cache/e2e-chat-drafts-20261123/verification-after-run2.json)

## 2026-11-23：最新完整应用六项首轮3通过／1测试入口失败／2未运行

- 完整Teams生产输入冻结、原生target释放后，按canonical native plan的Windows x64 dev／jobs2编译Host，3分24秒完成；Cargo／资源守卫exit0、Job0无强停，8778输入无漂移。Host峰7.341GiB、最低可用内存0.268GiB，保留既有warnings；新Host SHA256 `13d40ccc230a46cae59274aa6c9f9b0241c856026491070fb844b33c53c6ac79`。[Host原始日志](../.cache/e2e-chat-drafts-20261123/build-host.log)／[构建核验](../.cache/e2e-chat-drafts-20261123/host-build-verification.json)
- 串行运行正式 `build:vite:e2e` 更新Renderer／Main／preload，exit0、Job0无强停，峰4.036GiB；同冻结生产输入无漂移。未变AppServer／CLI按原源码及工件SHA核对后复用，组装新独立完整app，959工件；旧app和shared dist不覆盖，不操作日常实例。受控junction资源不是全node_modules冻结。[桌面原始日志](../.cache/e2e-chat-drafts-20261123/build-desktop.log)／[桌面核验](../.cache/e2e-chat-drafts-20261123/desktop-build-verification.json)／[组装](../.cache/e2e-chat-drafts-20261123/assembly.json)
- 最终 `check:e2e`通过（72场景文件／135lint／64层间边／17结构），diff检查通过。`run1`同一licensed Profile／Electron／worker **3通过／1失败／2未运行／runner exit1**，草稿9.9秒、模型9.1秒、权限11.8秒通过；团队无效包例47.8秒失败，另外两例因maxFailures未运行，整轮112.3秒。worker errors仅提前停止消息，不另算产品异常。[最终静态](../.cache/e2e-chat-drafts-20261123/check-e2e.log)／[首轮原始JSON](../.cache/e2e-chat-drafts-20261123/run1-results.json)
- 唯一失败是旧TeamBoundary测试仍找已删除的 `aside nav a[href="#/teams"]`；同次DOM及当前源码为会话栏“团队”tab→同栏创建按钮，原生picker未打开，公开invalid脱敏回执已通过，不能算产品invalid链失败。仅适配Page／Task的当前真实入口与列表读取，并在finally独立恢复原tab／列表显隐；不恢复生产旧路由，不放宽预期或预算。修后静态及diff检查通过，同六项待复验。[修后静态](../.cache/e2e-chat-drafts-20261123/check-e2e-current-team-entry.log)／[复验输入](../.cache/e2e-chat-drafts-20261123/preflight-run2.json)
- 首轮8778源码／959工件无漂移，四加载hash及应用身份1.0.8一致；草稿12次及权限8次精确观察通过、原输入和目录恢复。Electron2284／launcher50180 exit0／signal=null，Host scope0／graceful、Job0无强停、锁释放，自有无效包目录已不存在。整轮仍为失败，不以三项通过或清理通过覆盖；另一会话Org lib tests测试库编译exit101、未执行用例继续保留，边界成绩不外推Manual成功链。[完整首轮核验](../.cache/e2e-chat-drafts-20261123/verification-after-run1.json)

## 2026-11-22：双运行时文本草稿与选区（静态通过，等待产品代码冻结后实测）

- 新增 `licensed/chat-drafts.spec.ts` 及Question／Interaction／Task，复用既有Chat／模型／布局Page和唯一UseChat，无新Fixture／资源owner。开始先确认两个peer草稿均为空；分别输入唯一正文，真实Shift+Enter换行、键盘反向选中末尾，重复OpenClaw↔Matcha往返，核各自正文／选区／焦点、双peer完整目录及默认luna保持。
- finally逐项清除仅属于本例的精确正文，未知草稿不覆盖；每项恢复错误和原失败同时保留，最后回原空草稿与列表显隐。不发送、不调用模型、不读写产品内部store；只验同Renderer内草稿切换，不宣称跨重载持久化。
- `check:e2e`通过（72场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。另一会话正在完整修改Teams，原生target将由其集中check；未使用旧工件开跑新场景，待完整生产源码冻结并释放target后，统一更新匹配的专用应用，再跑草稿、权限菜单、模型菜单三项。[静态日志](../.cache/e2e-chat-drafts-20261122/check-e2e-selection.log)／[改动边界与待验前提](../.cache/e2e-chat-drafts-20261122/implementation.json)
- 冻结UI已只读核对TeamSkill入口仍保留；既有团队边界例仅自有无效包审查／取消与Electron／Rust拒绝回执，不创建或删除团队。将原Task／cleanup单元素 `isVisible=false` 关闭检查窄改为弹窗集合count0，防重复定位异常被当作已关闭；`check:e2e`及diff检查再次通过，未改生产或验收预期。待最终Host check／Org tests释放target后，同实例六项运行（草稿、权限、模型各一项＋团队边界三项），结果不外推Manual成功创建链。[加强关闭检查的静态日志](../.cache/e2e-chat-drafts-20261122/check-e2e-team-boundary-close.log)

## 2026-11-22：聊天权限菜单三项通过，核验时源码已继续变化（尚不算最新代码完整验收）

- 新增 `licensed/chat-permissions.spec.ts` 及分层Page／Question／Interaction／Task，窄扩UseChat并复用原空草稿UI恢复，无新Fixture／资源owner。两个peer分别打开原生权限菜单，核OpenClaw5项／Matcha6项真实语义及说明、无预选、Home／End真实焦点，Escape关闭／焦点回原按钮，重开及Renderer重载后再次核相同选项。
- 全程不选择权限选项、不提交权限写入、不发送消息；双peer原目录、原消息数、公开security DTO保持，最后回原空草稿与列表显隐。不把菜单选项展示当权限生效／native enforcement验收；该块只验证草稿菜单和无副作用取消。
- `check:e2e`通过（71场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。正式 `run1` 同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，权限菜单13.0秒、模型菜单10.2秒、快捷短语9.8秒、整轮62.0秒。8次菜单观察、Home／End焦点及Escape取消、重载重开和原草稿恢复均通过；7次短语检查及原空列表恢复、默认luna保持。[静态日志](../.cache/e2e-chat-permissions-20261122/check-e2e.log)／[运行前提](../.cache/e2e-chat-permissions-20261122/preflight-run1.json)／[原始JSON](../.cache/e2e-chat-permissions-20261122/run1-results.json)
- 959工件无漂移、四加载hash及应用身份1.0.8一致；Electron48276／launcher24460 exit0／signal=null，Host scope0／graceful，Job0无强停，Profile锁释放。但对8773源码做运行后核验时，发现另一会话正在追加6处组织／materialization变更；mtime均晚于本轮退出，不能用mtime独立证明修改实际发生时间，也不能把本轮称为最新源码完整验收。保留 `verifiedPassed=false` 与完整差异，待对方完整修改冻结后统一更新Host复验，不追逐中间态。[核验及源码漂移](../.cache/e2e-chat-permissions-20261122/verification-after-run1.json)

## 2026-11-22：快捷短语与模型菜单、搜索同次通过

- 仅修测试的重载原草稿恢复和插入按钮定位，第三轮 `check:e2e`通过（70场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。正式 `run3` 同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，快捷短语9.2秒、模型菜单9.3秒、搜索4.4秒、整轮53.4秒。前两轮失败与清理结果分别保留，不覆盖附件产品失败。[精确定位静态](../.cache/e2e-quick-phrases-20261122/check-e2e-exact-apply.log)／[第三轮原始JSON](../.cache/e2e-quick-phrases-20261122/run3-results.json)
- 空白禁保存、取消不落盘、首尾去空格、两条短语双向排序、重载原id／顺序保持、真实键盘选中文字替换、关闭后焦点回输入均通过；7次落盘／原目录／消息／视图精确检查全部通过，原空短语列表及输入恢复。搜索5次结果精确匹配，模型默认luna与原目录保持。不发消息、不调用模型，不用API写入或localStorage恢复旁路。
- 8768源码／959工件无漂移、四加载hash及应用身份1.0.8一致；Electron53816／launcher54492 exit0／signal=null，Host scope0／graceful，Job0无强停、Profile锁释放。[完整核验与原始步骤](../.cache/e2e-quick-phrases-20261122/verification-after-run3.json)

## 2026-11-22：快捷短语前两轮测试恢复／定位失败（历史，第三轮已通过）

- 新增 `licensed/quick-phrases.spec.ts` 及分层Page／Question／Interaction／Task，窄扩UseChat，无新Fixture／owner。真实“更多操作 → 快捷短语”进入，验证空白禁保存、取消不落盘、首尾去空格、两条唯一短语双向排序、重载后原id与顺序、通过键盘选中文本后插入及正常删除自有短语。
- 专用Profile原列表和输入必须为空，不覆盖既有短语；仅正常UI写入，localStorage仅读，完整双peer目录／原消息数与选中保持，不发送消息、不调用模型。结束恢复语义空列表；若原存储key不存在，产品正常删除后可能留下 `[]`，不伪称底层key字节原样恢复，不用直接删key旁路。
- 首轮 `check:e2e`通过（70场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。真实 `run1` **1通过／1失败／1未运行／runner exit1**：模型菜单9.7秒通过，短语8.7秒失败，搜索未运行，整轮46.8秒。4次原短语精确观察通过，重载后两条id／顺序仍正确；失败只来自原视图严格比较，finally的同一恢复断言也失败，AggregateError保留两者。[首轮原始JSON](../.cache/e2e-quick-phrases-20261122/run1-results.json)
- 同次trace的直接evaluate结果：重载前Matcha空草稿active=true，重载后普通默认OpenClaw/main空草稿active=true；expanded／mode／search／composer均相同，双peer目录和消息数始终未变，finally自有短语已删空。测试未先回原草稿，不是短语持久化失败；选中文本插入尚未执行。将模型菜单既有空草稿UI恢复提为同owner私有复用方法，重载后及cleanup使用，再保留原完整断言；不改产品、不放宽预期或预算。[直接视图差异](../.cache/e2e-quick-phrases-20261122/run1-view-diagnosis.json)
- 首轮8768源码／959工件无漂移、四加载hash与应用1.0.8身份一致；Electron17664／launcher38160 exit0／signal=null，Host scope0／graceful，Job0无强停、Profile锁释放。旧失败独立保留，修后 `check:e2e`通过。[首轮完整核验](../.cache/e2e-quick-phrases-20261122/verification-after-run1.json)／[修后静态](../.cache/e2e-quick-phrases-20261122/check-e2e-draft-restoration.log)
- `run2` **1通过／1失败／1未运行／runner exit1**：模型菜单9.5秒通过，短语9.4秒，整轮53.4秒。重载回原草稿和5次短语／目录／消息精确检查均通过；插入前测试的 `button.min-w-0` 因通用Button也含该样式匹配4个元素，strict mode直接拒绝，未点击错误按钮。仅改Page为精确短语行的唯一直接子button，不用first()、不改预期／产品；finally原空短语列表、输入与目录完整恢复。[第二轮完整核验](../.cache/e2e-quick-phrases-20261122/verification-after-run2.json)
- 第二轮8768源码／959工件无漂移，四加载与应用1.0.8身份一致；Electron60120／launcher39256 exit0／signal=null，Host scope0／graceful，Job0无强停、Profile锁释放。第三轮待验，前两轮失败及独立附件产品失败都保留。

## 2026-11-22：未发送图片附件预览首轮失败（产品解码依赖打包问题，未修改产品）

- 新增 `licensed/attachment-removal.spec.ts` 及分层Page／Question／Interaction／Task，窄扩现有UseChat，复用真实PNG drop、原Fixture及双peer公开目录读取。计划验证草稿保留、预览解码／关闭／Escape、正常移除与唯一暂存文件释放；不发送、不下载、不调用释放IPC代替UI、不删除磁盘文件，不覆盖OS picker或已发送历史媒体。
- 开始前发现其他会话两处冻结组织源码变化，保留旧app2和阻断记录；按canonical native plan的dev／jobs2只重编Host，1分44秒完成，Cargo／资源守卫exit0，Job0无强停，8758源码无漂移。构建峰值7.345GiB、最低可用内存0.053GiB，既有编译警告原样保留。新Host SHA256 `5e85db986c406e0e0f8455b6a3d3c9176c45b21f1f73fc5e67e7361def131716`；未变桌面／AppServer／CLI按完整旧指纹复用，组装独立新app，仅Host不同，不投递shared dist或日常实例。[构建核验](../.cache/e2e-attachment-removal-20261122/build-verification.json)／[独立应用组装](../.cache/e2e-attachment-removal-20261122/assembly.json)
- `check:e2e`通过（69场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。真实 `run1` **0通过／1失败／2未运行／runner exit1**，附件17.9秒、整轮52.9秒；模型菜单和搜索因maxFailures未运行，保留该worker error。PNG暂存IPC14ms成功，但15秒内无预览按钮；原trace有附件普通图片图标与Remove按钮，没有Preview。finally正常移除并恢复原3文件、草稿与双peer目录，不覆盖主失败。[静态日志](../.cache/e2e-attachment-removal-20261122/check-e2e.log)／[首轮原始JSON](../.cache/e2e-attachment-removal-20261122/run1-results.json)
- 输入PNG的全部CRC与zlib数据有效，既有sharp0.34.5对同一字节真实解码为1×1成功。当前Main的sharp chunk内动态native require全部调用Rollup生成的 `te(e){throw new Error('Could not dynamically require …')}`；staging捕获解码异常返回preview=null，Renderer因此不生成Preview按钮。原运行未输出被捕获异常的值，归因来自真实UI／IPC、同输入真实decoder及当前bundle加载器的直接证据，不冒称拿到异常原文。未改产品、依赖、构建配置、断言或等待预算，未重试洗绿。[PNG与decoder核对](../.cache/e2e-attachment-removal-20261122/run1-sharp-diagnosis.json)／[原始失败DOM](../.cache/e2e-attachment-removal-20261122/run1-attachment-dom.json)
- 8763源码／959工件整轮无漂移、四加载hash一致，应用身份1.0.8匹配；Electron9912／launcher57284 exit0／signal=null，Host scope0／graceful，Job0无强停、Profile锁释放。预览及主流程移除验证尚未完成，清理成功不代表业务验收。[完整失败核验](../.cache/e2e-attachment-removal-20261122/verification-after-run1.json)

## 2026-11-22：会话改名／删除取消与搜索、模型菜单同次通过

- 新增 `licensed/session-cancellation.spec.ts` 及Page／Question／Interaction／Task，仅窄扩UseChat选取一个标题唯一且可编辑的既有会话，复用搜索的双peer原生目录、完整已加载行集合及原视图恢复。真实菜单打开改名，空白标题禁保存，编辑后分别取消与Escape，再打开核原名；删除确认初始焦点在取消，分别取消与Escape，核弹窗集合0、焦点回原动作按钮，5次完整目录与当前输入／选择不变。
- 全程不提交改名或删除、不创建或切换会话、不发送消息，无公开写API。仅取消已有确认，不借本例整改旧switchboard生命周期测试；保留原失败和清理错误。
- `check:e2e`通过（68场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。产品源码与完整app2未变，正式 `run1` 同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，取消7.1秒、搜索4.5秒、模型菜单9.2秒、整轮48.2秒。五次取消后的目录／输入／选中及焦点检查与两次删除安全初始焦点均通过；原展开与列表状态恢复。共享session-search.json随后由搜索例写入，取消例成绩以各自原始Serenity步骤事件为证，不冒用最终JSON。[静态日志](../.cache/e2e-session-cancellation-20261122/check-e2e.log)／[原始JSON](../.cache/e2e-session-cancellation-20261122/run1-results.json)
- 8758源码／959工件整轮无漂移、四加载hash一致，真实应用身份与清单1.0.8一致；Electron2408／launcher30768 exit0／signal=null，Host scope0／graceful、Job0无强停、Profile锁释放。[完整核验与五次取消步骤](../.cache/e2e-session-cancellation-20261122/verification-after-run1.json)

## 2026-11-22：会话搜索与模型菜单、数据位置同次通过

- 新增 `licensed/session-search.spec.ts` 及分层Page／Question／Interaction／Task，窄扩UseChat；双peer公开目录读取提为模型菜单与搜索共用的唯一方法，无新Fixture／Ability。仅展开既有Agent组，从实际已加载会话标题取得大小写／首尾空格输入，核完整UI结果集合、无结果提示、清空与纯空格恢复、Escape关闭／焦点归还、按钮关闭与重开清空。
- 不创建、改名、选择或删除会话，不发送消息、不调用模型；每次核双peer公开目录、原输入及当前选中行不变，最后恢复原组展开、Agent／团队模式和列表显隐。过滤会卸载无匹配组，恢复时走真实展开控件，不写内部state；不将已加载列表当未分页全量，不覆盖团队搜索。
- `check:e2e`通过（67场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。产品源码与完整app2未变，正式 `run1` 同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，搜索4.6秒、模型菜单9.4秒、数据位置11.7秒、整轮60.3秒。5次过滤集合精确匹配：标题1项、无结果0项、清空／纯空格／重开均恢复原103项已加载行；原视图、输入及双peer原生目录保持，模型默认仍为luna。[静态日志](../.cache/e2e-session-search-20261122/check-e2e.log)／[原始JSON](../.cache/e2e-session-search-20261122/run1-results.json)
- 8753源码／959工件整轮无漂移、四加载hash一致，真实应用身份与清单1.0.8一致；Electron43516／launcher16056 exit0／signal=null，Host scope0／graceful、Job0无强停、Profile锁释放。[完整核验与逐次过滤事实](../.cache/e2e-session-search-20261122/verification-after-run1.json)

## 2026-11-22：数据位置页面与两项工作区回归同次通过

- 新增 `licensed/storage-locations.spec.ts` 与分层Page／Question／Interaction／Task，仅在UseElectron窄增只读存储观测，不新增Ability／Fixture。经正常设置入口进入数据位置，四条目录显示与公开 `app:storage-status`、专用Profile的独立预期布局逐项精确相等；核四个真实目录存在且非链接、打开按钮数量／可用状态，往返Chat和同Renderer重载后再次核对。
- 既有E2E初始化固定existing布局，本例只验专用Profile的desktop／host／openClaw／matchaAgent四路径，不冒充日常统一root分支、首次配置或迁移验收。不点击外部文件夹、不改storage配置、不创建目录、不调用模型。
- `check:e2e`通过（66场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。产品源码与完整app2未变，正式 `run1` 同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，数据位置10.7秒、键盘14.4秒、页签12.1秒、整轮66.9秒。3次真实存储回执及页面显示一致，草稿、工作区和原2插件恢复，自有源无残留。[静态日志](../.cache/e2e-storage-locations-20261122/check-e2e.log)／[原始JSON](../.cache/e2e-storage-locations-20261122/run1-results.json)
- 8748源码／959工件整轮无漂移、四加载hash一致，真实应用身份与清单1.0.8一致；Electron41528／launcher45692 exit0／signal=null，Host scope0／graceful、Job0无强停、Profile锁释放。[完整核验与原始存储回执](../.cache/e2e-storage-locations-20261122/verification-after-run1.json)

## 2026-11-22：工作区键盘切页与草稿保留同次验收通过

- 新增 `licensed/workspace-keyboard.spec.ts` 与Task，仅窄扩原WorkspaceTabs Page／Question，复用已验ApplicationPlugin Ability、真实包导入／保活观测／精确卸载及工作区恢复链，不新建Fixture或资源owner。正常填入唯一未发送多行草稿，页签移至主区后用Home／End及左右键循环切换Chat和应用，核选中态、真实键盘焦点、原iframe／Count1、返回Chat时的精确草稿及原用户消息数量。
- 原输入必须为空，不替换已有草稿；finally仅清除精确属于本例的文本，未知草稿不清。没有Enter发送／点击发送、不调用模型或公开写API；不外推多页排序、拖放或原生菜单。
- `check:e2e`通过（65场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。产品源码与完整app2未变，正式 `run1` 同一licensed Profile／Electron／worker **2通过／runner exit0／worker errors=[]**，键盘15.0秒、页签保活12.1秒、整轮64.2秒。原Serenity事件保留8次选择／焦点检查成功，4次回Chat均精确保留草稿及原消息数；键盘9次／页签7次原iframe和Count1观察均通过，草稿清空、工作区原显隐和原2插件完整恢复，自有源无残留。[静态日志](../.cache/e2e-workspace-keyboard-20261122/check-e2e.log)／[原始JSON](../.cache/e2e-workspace-keyboard-20261122/run1-results.json)／[键盘原始步骤事件](../.cache/e2e-workspace-keyboard-20261122/run1/serenity/b869ee2fef426979667d-f6aeafca12072c816de0-da39a3ee5e-0-0/events.ndjson)
- 8743源码／959工件整轮无漂移、四加载hash一致，真实应用身份与清单1.0.8一致；Electron58912／launcher39904 exit0／signal=null，Host scope0／graceful、Job0无强停、Profile锁释放。该两项选集成绩不代表全量65场景文件已实测。[完整核验](../.cache/e2e-workspace-keyboard-20261122/verification-after-run1.json)

## 2026-11-22：工作区页签保活与三项插件回归同次通过

- 仅在恢复Task等待正常“收起工作区／打开右侧栏”显隐终态，再执行原空页／非全屏／原显隐完整断言；未改产品、等待预算或验收预期。`check:e2e`通过（64场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。[修后静态日志](../.cache/e2e-workspace-tabs-20261122/check-e2e-restore-wait.log)
- 产品源码与完整app2未变，正式 `run2` 同一licensed Profile／Electron／worker **4通过／runner exit0／worker errors=[]**，工作区11.6秒、整轮81.8秒。左右移动、全屏／恢复、收起／重开共7次观察均是原iframe且Count1，完整catalog及revision不变；主流程恢复检查通过，四例各自正常卸载后原2插件完整恢复、自有源目录无残留。首轮失败独立保留，不以finally成功洗绿。[复验输入](../.cache/e2e-workspace-tabs-20261122/preflight-run2.json)／[原始JSON](../.cache/e2e-workspace-tabs-20261122/run2-results.json)
- 8741源码／959工件整轮无漂移、四加载hash一致，运行中的应用身份与清单1.0.8一致；Electron10716／launcher45416 exit0／signal=null，Host scope0／graceful、Job0无强停、Profile锁释放。不调用模型，不外推拖放或大规模页签。[完整核验与逐次保活事实](../.cache/e2e-workspace-tabs-20261122/verification-after-run2.json)

## 2026-11-22：工作区页签首轮恢复检查提前失败（历史，后续run2已通过）

- 新增 `licensed/workspace-tabs.spec.ts` 及分层Page／Question／Interaction／Task，复用唯一ApplicationPlugin Ability和canonical pack／安装／清理链，无新Fixture。原工作区须为空且非全屏，不替换已有页面；唯一包声明both＋workspace，通过正常导入与“打开应用”进入Chat侧区，真实Alt+Shift+左右键移动页签、全屏／恢复、收起／重开，核同一iframe节点与Count1不重置、完整catalog与revision不变，正常关闭自有页签、恢复原空工作区显隐并卸载包。
- 不调用内部controller、不写store、不注入iframe状态，不以Tab存在或应用ready冒充保活；仅读DOM节点身份、真实计数与公开安装事实。不测拖放或大规模页签、不调用模型。
- `check:e2e`通过（64场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。正式 `run1` **3通过／1失败／runner exit1**，保留maxFailures全局错误；三项插件回归通过，工作区7次Count1／原iframe保活及catalog不变检查通过，主流程最后即时恢复检查失败，整轮94.3秒。[静态日志](../.cache/e2e-workspace-tabs-20261122/check-e2e.log)／[首轮原始JSON](../.cache/e2e-workspace-tabs-20261122/run1-results.json)
- 同次trace在90935.297ms的恢复检查入口仍是展开的640px侧区；90965.868ms才收到原生收宽IPC完成，90970.309ms快照已隐藏侧区、显示“打开右侧栏”。记录未包含ElementHandle求值返回，归因来自相邻DOM快照、IPC时序与真实异步收起链，不伪称读到返回值。finally随后恢复成功，最终JSON为restored=true，**不覆盖主流程失败**；仅在Task等待正常显隐终态，再保留原空页／非全屏／原显隐完整断言，不改产品或增加sleep。[完整失败核验与时序](../.cache/e2e-workspace-tabs-20261122/verification-after-run1.json)
- 8741源码／959工件整轮无漂移、四加载hash一致，真实应用版本1.0.8。四例各自原2插件完整恢复、自有源目录无残留；Electron8904／launcher13424 exit0／signal=null，Host scope0／graceful、Job0无强停、Profile锁释放。清理与退出成功不代替场景通过，修后尚未复验。

## 2026-11-22：应用插件无效包与取消场景及两项既有回归通过

- 在既有ApplicationPlugin Ability／Task／Interaction／Question内窄扩，新增 `licensed/application-plugin-cancellation.spec.ts`，无新Fixture或资源owner。真实上传32字节无效ZIP，核缺失目录的实际错误与无确认页；唯一合法包首次导入取消，核未安装；正式导入后分别取消停用和卸载，核完整catalog及revision精确不变、原应用仍可交互，最终正常卸载自有包并恢复其他插件及UI。
- 复用唯一完整catalog读取与canonical pack命令，不走API写入、不覆盖其他插件；未知mutation仍禁止重发及盲恢复。内存坏包无磁盘残留，合法ZIP沿原owner验证与释放。不覆盖原生OS文件选择器或Agent制作链，不调用模型。
- `check:e2e`通过（63场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。产品源码及完整app2未变，正式 `run1` 同一licensed Profile／Electron／worker **3通过／runner exit0／worker errors=[]**，新场景12.5秒、基础生命周期12.8秒、更新恢复20.0秒、整轮73.4秒。5次完整catalog及revision不变检查通过（拒绝／导入取消均revision59；正式导入后取消停用／取消卸载／运行应用均revision60），3例各自正常卸载后原2插件完整恢复。[静态日志](../.cache/e2e-app-cancellation-20261122/check-e2e.log)／[输入指纹](../.cache/e2e-app-cancellation-20261122/preflight-run1.json)／[原始JSON](../.cache/e2e-app-cancellation-20261122/run1-results.json)
- 8736源码／959工件无漂移，四加载hash一致，运行中的应用版本为清单 `1.0.8`；Electron10428／launcher28236 exit0／signal=null，Host scope0／graceful、Job0无强停、Profile锁释放。[完整核验与清理回执](../.cache/e2e-app-cancellation-20261122/verification-after-run1.json)

## 2026-11-22：用户头像与外观设置同次验收通过

- 新增 `licensed/avatar.spec.ts` 及Task／Interaction／Question，窄扩既有Appearance Ability与Page，无新增Fixture／资源owner。专用Profile原头像必须为空，不替换既有图片；非图片及损坏图片显示真实错误且不保存，宽图上传后核128×128尺寸与三个独立像素均为中心绿色，PNG精确持久值经重载保留，正常清除后重载仍为空，其他偏好与runtime settings不变。
- 使用真实HTML文件输入与产品FileReader／解码／裁剪／保存链，不修改store或localStorage；**不覆盖原生OS文件选择器**。fixture是内存中唯一用途的三色SVG及无效正文，无磁盘源待清理；finally只清除已确认属于本例的图片，未知图片保留失败。不上传外网、不调用模型。
- `check:e2e`通过（62场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。产品源码及完整app2未变，复用更新版本run2已验的同一应用。正式 `run1` **2通过／runner exit0／worker errors=[]**，头像13.4秒、外观7.4秒、整轮49.1秒；9次头像观察均无其他设置变化，两次有图的SHA及三像素一致，原空头像与原主题／语言恢复。[静态日志](../.cache/e2e-avatar-20261122/check-e2e.log)／[输入指纹](../.cache/e2e-avatar-20261122/preflight-run1.json)／[原始JSON](../.cache/e2e-avatar-20261122/run1-results.json)
- 8735源码／959工件无漂移，四加载hash一致，运行中的应用版本为清单 `1.0.8`；Electron38984／launcher59520 exit0／signal=null，Host scope0／graceful、Job0无强停、Profile锁释放。[完整核验与头像事实](../.cache/e2e-avatar-20261122/verification-after-run1.json)

## 2026-11-22：更新版本与偏好验收通过，启动身份修正后7项回归通过

- 根因是E2E把Main文件直接传给Electron，默认入口不读取应用清单，`app.getVersion()`因此保留Electron版本。仅修测试：构建清单保留原name/version/main和CommonJS边界，以应用目录启动；原资源owner启动时核真实app路径／名称／版本，逐例继续核同一身份。更新页独立以构建清单为期望，不再仅比对同源IPC；产品接口与更新保护未改。
- `check:e2e`通过（61场景文件／135lint／64层间边／17结构）、构建脚本语法及 `git diff --check -- e2e`通过。产品源码及原957编译工件未变，复制到独立app2，只在新清单增加原生产main字段，原run1应用未改；将两份package.json纳入指纹后共959工件。[静态日志](../.cache/e2e-update-preferences-20261122-ymcru637/check-e2e-launch-identity.log)／[独立复验输入](../.cache/e2e-update-preferences-20261122-ymcru637/preflight-run2.json)
- 正式 `run2` **7通过／runner exit0／worker errors=[]**，整轮106.3秒，同一licensed Profile／Electron／worker。更新页版本／开关重载与恢复、账号往返、真实许可、三主题四语言、应用插件基础生命周期及更新恢复、两peer默认luna菜单均通过。真实appVersion与清单均为 `1.0.8`，Electron自身仍为 `44.10.0`，应用路径与名称正确；7次更新偏好观察全部精确一致，原偏好与原2插件完整恢复。[原始JSON](../.cache/e2e-update-preferences-20261122-ymcru637/run2-results.json)／[更新偏好与独立版本](../.cache/e2e-update-preferences-20261122-ymcru637/run2/shared-electron-0/update-preferences.json)
- 8731源码／959工件无漂移，四加载hash一致；Electron59724／launcher58824 exit0／signal=null，Host scope0／graceful、Job0无强停、Profile锁释放。未手动检查／下载／安装更新、调用模型；既有E2E handler不证明生产updater，自动检查IPC仍可能发生。本轮是7项选集，不代表全量用例通过。[完整核验](../.cache/e2e-update-preferences-20261122-ymcru637/verification-after-run2.json)

## 2026-11-22：更新偏好首轮通过，产品版本验收未闭合

- 新增 `licensed/update-preferences.spec.ts` 及分层实现，唯一Fixture注入UpdatePreferences Ability。正常导航、自动检查关闭／开启各自重载、原值恢复及再重载已真实运行；7次持久偏好观察及其他Renderer偏好／public runtime settings不变均通过。`run1` **1通过／runner exit0／worker errors=[]**，业务17.0秒／整轮43.3秒。[原始JSON](../.cache/e2e-update-preferences-20261122-ymcru637/run1-results.json)
- 独立核对发现页面与 `app:version` IPC均为 `44.10.0`，而本轮完整应用清单为 `1.0.8`；两通道最终同源于 `app.getVersion()`，首轮断言不足，**不认产品版本验收通过**。Electron实际默认入口仅在目录下找到package.json时设置应用版本，现有测试传Main文件路径，未读取应用清单；正在修E2E启动身份，不改产品版本接口。
- `check:e2e`通过（61场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。8728源码／957完整工件无漂移，四加载hash一致；Electron58592／launcher6992 exit0，Host scope0／graceful、Job0无强停、Profile锁释放。[输入指纹](../.cache/e2e-update-preferences-20261122-ymcru637/preflight-run1.json)／[完整核验与版本差异](../.cache/e2e-update-preferences-20261122-ymcru637/verification-after-run1.json)
- 未提交手动检查、下载／安装／切换通道或模型消息。自动检查生命周期仍可能调用既有E2E `update:check` handler，不声称没有该IPC；既有handler禁用真实更新，本块不验生产updater／网络检查。

## 2026-11-22：高级设置开发模式与诊断控件在专用实例验收通过

- 新增 `licensed/advanced-settings.spec.ts` 及Page／Question／Task／Interaction，复用UseElectron，无新增Ability／Fixture。经正常开关验证开发模式隐藏／展示、启用和禁用后各自重载保留；诊断查看器开合、四时间窗口、历史过滤、四排序项／升降序选中态、最小样本0→5／1000→999／空→5的真实blur归一化，最后恢复原开发模式并离开页面丢弃临时viewer状态。
- 不打开外部控制台、不加载／复制token、不复制CLI命令、不清空／注入telemetry、不调用模型；不以控件选中态冒充统计计算正确。`check:e2e`通过（60场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过；产品与957完整工件未变，复用已验最新独立app。[静态日志](../.cache/e2e-advanced-settings-20261122-1iaa4bdy/check-e2e.log)／[输入指纹](../.cache/e2e-advanced-settings-20261122-1iaa4bdy/preflight-run1.json)
- 正式 `run1` **1通过／runner exit0／worker errors=[]**，业务12.3秒／整轮37.0秒；全部控件旅程、原开发模式恢复及8次公开runtime settings不变核对通过。8722源码／957工件无漂移，四加载hash一致；Electron7228／launcher20512 exit0／signal=null，Host scope0／graceful、Job0无强停、Profile锁释放。[独占原始JSON](../.cache/e2e-advanced-settings-20261122-1iaa4bdy/run1-results.json)／[完整核验与原始步骤事件](../.cache/e2e-advanced-settings-20261122-1iaa4bdy/verification-after-run1.json)

## 2026-11-22：网络搜索设置草稿与校验完整旅程验收通过

- 仅修测试读取：从非空baseline整体映射 `proxyUrl ?? ''`，不在nullable Question上使用会跳过null的 `.as()`；产品和判据未改。最终 `check:e2e`通过（59场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。[修后静态日志](../.cache/e2e-search-settings-20261122-zw6642no/check-e2e-null-mapping.log)
- `run2` **1通过／runner exit0／worker errors=[]**，业务14.6秒／整轮39.4秒。搜索空结果、添加取消、唯一引擎仅入草稿、详情改动关闭／重开不保留、撤销、两peer展示、结果数0／11与超时0／121禁保存、非法代理禁保存、reload全部通过。原Serenity事件保留8次canonical config／revision／appliedRevision／其他settings精确相等检查成功；通过轮按原框架不保存trace，未伪称有原始成功API body。未保存配置、启动／重启／停止服务、查询外网或调用模型；未准备live catalog，不外推完整引擎目录筛选／分页。[独占原始JSON](../.cache/e2e-search-settings-20261122-zw6642no/run2-results.json)
- 正常撤销和reload后回Chat；8717源码／957工件无漂移，四加载hash一致，Electron42604／launcher15156 exit0／signal=null，Host scope0／graceful、Job0无强停、Profile锁释放。[完整核验与原始步骤事件](../.cache/e2e-search-settings-20261122-zw6642no/verification-after-run2.json)

## 2026-11-22：网络搜索设置首轮测试空值转换失败（历史，后续run2已通过）

- 新增 `licensed/search-settings.spec.ts` 及Page／Question／Task／Interaction，复用UseElectron，无新增Ability或Fixture。真实搜索空结果、添加取消、唯一临时引擎仅入页面草稿、详情编辑关闭后重开不保留、撤销、两peer接入页、结果数0／11与超时0／121及非法代理校验、reload；通过公开GET核canonical config、revision／appliedRevision及其他runtime settings不变。
- 不点击保存、服务prepare／restart／stop或verify，不启动搜索服务、不查询外网、不调用模型。首次静态报nullable Question回调缺显式参数类型，补类型后 `check:e2e`通过（59场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。产品源码与957完整工件未变，复用当前已验独立app。[输入指纹](../.cache/e2e-search-settings-20261122-zw6642no/preflight-run1.json)
- 正式 `run1` **0通过／1失败／runner exit1**，保留maxFailures全局错误。搜索／添加取消／草稿详情取消／撤销和两peer展示已通过；Advanced初始代理基线断言失败，尚未执行数字／代理校验。原trace公开GET显示 `proxyUrl:null`、控件为空字符串；Serenity `QuestionStatement.as`在null时直接返回undefined、不调用映射，属测试读取错误。改为从非空baseline整体映射空值，不改产品、不改期望。[原始JSON](../.cache/e2e-search-settings-20261122-zw6642no/run1-results.json)
- finally reload并回Chat成功，3次同轮公开搜索回读的config及revision0／appliedRevision0完全相同；8717源码／957工件无漂移、四加载hash一致，Electron26804／launcher35284 exit0，Host scope0／graceful、Job0无强停、Profile锁释放。修后尚未实测，不以清理成功代替完整旅程。[完整失败核验](../.cache/e2e-search-settings-20261122-zw6642no/verification-after-run1.json)

## 2026-11-22：浏览器四模式与代理设置同次验收通过

- 新增 `licensed/browser-settings.spec.ts` 及分层Page／Question／Task／Interaction，逐项经真实控件选择iab／native／off／relay，核独立说明与仅relay显示扩展安装入口，每项同Renderer重载验证持久化，最后仅恢复原模式，其他五字段须不变。不启动外部Chrome、不碰剪贴板、不调用模型。
- 原代理测试的六字段校验／唯一settings.replace CallLog确认／未知结果禁止重发与盲恢复提取到单一SettingsDesired Ability，由唯一Fixture注入供浏览器和代理复用；原代理资源与业务断言保留，四模式DTO补齐iab。首次静态因Serenity定位API不接受动态RegExp类型失败，按实际API改为静态role定位、只读文本匹配与原模式分支，未放宽治理；最终 `check:e2e`通过（58场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。[静态日志](../.cache/e2e-browser-settings-20261122-_h6_vjoa/check-e2e.log)
- 产品源码及957工件与已验外观run2一致，复用同一最新完整独立app。正式 `run1` **2通过／runner exit0／worker errors=[]**，浏览器71.958秒、代理53.425秒、整轮156.6秒；同一licensed Profile／Electron／worker。浏览器原模式iab，开始不重复保存，随后native／off／relay及恢复iab共4次唯一确认（revision90→93）；四模式UI及逐项reload通过。代理启用／禁用／恢复3次确认（revision94→96），原六字段完整恢复。[输入指纹](../.cache/e2e-browser-settings-20261122-_h6_vjoa/preflight-run1.json)／[独占原始JSON](../.cache/e2e-browser-settings-20261122-_h6_vjoa/run1-results.json)
- 8712源码／957工件整轮无漂移，四加载hash一致；Electron4704／launcher35084 exit0／signal=null，Host scope0／graceful、Job0无强停、Profile锁释放，守卫峰1.875GiB、最低磁盘56.873GiB。不外推Agent真实浏览器调用、外部扩展安装或代理转发；保存沿产品既有流程重应用未改变的launchAtStartup=false，不称完全无OS effect。[完整核验](../.cache/e2e-browser-settings-20261122-_h6_vjoa/verification-after-run1.json)

## 2026-11-22：外观设置完整旅程在专用实例验收通过

- 仅补reload后通过正常设置按钮重新进入General；未改产品、等待预算或断言。最终 `check:e2e`通过（57场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过；产品源码和全部工件未变，复用已核最新桌面与native的独立完整app。[修后静态日志](../.cache/e2e-appearance-20261122-7qxcv72p/check-e2e-navigation-fix.log)
- `run2` **1通过／runner exit0／worker errors=[]**，业务7.2秒／整轮34.2秒：浅色／深色／跟随系统、四语言真实标题与选中态、主题class与surface、持久偏好、同Renderer重载后保留全部通过；正常控件恢复原system／中文并回Chat，其他Renderer偏好及公开runtime settings始终相同。未操作头像／开机启动／GPU，未发送模型请求；跟随系统仅核当前系统偏好，不宣称已验证OS主题动态切换。[独占原始JSON](../.cache/e2e-appearance-20261122-7qxcv72p/run2-results.json)／[逐次观察](../.cache/e2e-appearance-20261122-7qxcv72p/run2/shared-electron-0/appearance.json)
- 8706源码／957工件整轮无漂移，四加载hash一致；Electron58592／launcher3904 exit0／signal=null，Host scope0／graceful、Job0无强停、Profile锁释放。[完整核验](../.cache/e2e-appearance-20261122-7qxcv72p/verification-after-run2.json)

## 2026-11-22：外观设置首轮重载导航失败（历史，后续run2已通过）

- 新增 `licensed/appearance.spec.ts` 及分层实现，仅在原Fixture注入Appearance Ability。经正常设置导航切换浅色／深色／跟随系统、English／日本語／Русский／中文，核真实页面文案、主题class与surface、持久偏好及同Renderer重载后的保留，最后通过正常控件恢复原语言／主题并回Chat；其他Renderer偏好和公开runtime settings须不变。localStorage只读，不导入业务store，不操作头像／开机启动／GPU重启，不发送模型请求。
- 原静态 `check:e2e`通过（57场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。核对最新桌面源码后复用其完整构建输出，与本侧源码未变且已验的native组装独立完整app；未直接使用另一会话中不同的AppServer／CLI。[工作区基线](../.cache/e2e-appearance-20261122-7qxcv72p/worktree-before.txt)／[工件与复用依据](../.cache/e2e-appearance-20261122-7qxcv72p/artifacts-before-run1.json)／[静态日志](../.cache/e2e-appearance-20261122-7qxcv72p/check-e2e.log)
- 正式 `run1` **0通过／1失败／runner exit1**，保留maxFailures全局错误。三主题、四语言及其他设置不变均已通过；重载后“本地进入”实际落在Chat（同次trace `#/`，失败快照为聊天页），测试漏点设置按钮，等待设置页5秒失败；不称重载保留已验证。finally经正常控件恢复原system／中文并回Chat成功。仅补本块reload流程的正常设置入口，不改产品、不延长等待或放宽断言。[独占原始JSON](../.cache/e2e-appearance-20261122-7qxcv72p/run1-results.json)
- 8706源码／957工件整轮无漂移，四加载hash一致；Electron49212／launcher8696 exit0／signal=null，Host scope0／graceful，Job0无强停、Profile锁释放。原失败和恢复证据独立保留，修后尚未复验。[完整核验](../.cache/e2e-appearance-20261122-7qxcv72p/verification-after-run1.json)

## 2026-11-22：修正版两项复验通过，运行后源码核对再次发现漂移

- 独立保存8494源码基线，核对当时 `final-frozen-inputs.json` 的10项输入后重编桌面，exit0／Job0；组装完整独立app2，957工件及复用native SHA均已核。[构建与工件](../.cache/e2e-model-default-20261122-2daisuug/artifacts-before-run2.json)
- 同一licensed Profile／Electron／worker的 `run2` **2通过／runner exit0／worker errors=[]**，拖栏6.060秒、模型菜单8.635秒、整轮45.3秒。真实拖宽／回拖、manual偏好、关闭恢复与原输入节点通过；双运行时默认 `personal/gpt-6-luna`、菜单搜索／空结果／取消及重载通过，未发送模型请求。[独占原始JSON](../.cache/e2e-model-default-20261122-2daisuug/run2-results.json)
- 工件整轮无漂移、四加载hash一致，Electron55232／launcher13196 exit0／signal=null，Host scope0／graceful、Job0无强停、锁释放。但运行后源码核对发现 `useChatWindowDockController.ts` 已不同于构建时的 `fded8b3c…`；**只认该次冻结工件的局部成绩，不称当前最新源码验收**。当前不自动反复构建；既有场景仍不覆盖窗口外扩预算反例、Sheets性能或范围外旧单测。[完整核验与漂移](../.cache/e2e-model-default-20261122-2daisuug/verification-after-run2.json)

## 2026-11-22：双运行时模型菜单与拖栏同次通过（中间布局版本，非布局最终验收）

- 用户截图显示测试实例当前模型仍为 `workbuddy-ai/glm-5.3-flash`。在最新完整 app3 的固定 licensed Profile 内经正常“模型分配”表单单次保存聊天主模型 `personal/gpt-6-luna`，无回退模型，其余能力路由不变；公共 routing revision3→4，Renderer重载后公开路由及当前输入框标签均相同。未读取／修改凭据，未发送模型请求；这是环境准备，不冒充正式场景通过。Electron44204／launcher33244 exit0，Host scope0／graceful、Job0无强停、锁释放，8489源码／957工件无漂移。[准备回执](../.cache/e2e-model-default-20261122-2daisuug/setup1-result.json)／[运行核对](../.cache/e2e-model-default-20261122-2daisuug/setup1-verification.json)
- 新增正式 `licensed/chat-model.spec.ts` 及 Page／Question／Task／Interaction，窄扩既有 UseChat，不增加 Ability 或 Fixture：真实会话列表分别打开两 peer 空草稿，核默认模型、菜单大小写搜索／清空／空结果／Escape取消／重新打开，重载后再核默认；双端公开会话列表回执与默认路由不变，恢复原空草稿、Agent展开状态及列表显隐。只浏览不切选、不发送；`check:e2e`通过（56场景文件／135lint／64层间边／17结构），`git diff --check -- e2e`通过。[最终静态日志](../.cache/e2e-model-default-20261122-2daisuug/check-e2e-default-precondition.log)
- 按布局会话当时冻结源码重编桌面 exit0／Job0，复用源码未变且SHA已核的native，组装独立完整app；同一licensed Profile／Electron／worker的 `run1` **2通过／runner exit0／worker errors=[]**，拖栏5.58秒、模型菜单8.59秒、整轮45.3秒。8494源码／957工件整轮无漂移，四项加载hash一致；Electron8944／launcher48564 exit0／signal=null，Host scope0／graceful、Job0无强停，Profile锁释放，测试未发送模型请求。[实际工件](../.cache/e2e-model-default-20261122-2daisuug/artifacts-before-run1.json)／[独占原始JSON](../.cache/e2e-model-default-20261122-2daisuug/run1-results.json)／[完整核验](../.cache/e2e-model-default-20261122-2daisuug/verification-after-run1.json)
- 运行结束后，布局会话撤回该次冻结：另发现普通窗口右栏自动收起后外扩200px的预算归属反例，正在修正；本轮既有拖宽／拖回场景未覆盖该反例。因此保留为该中间版上的真实局部成绩，**不称布局最终验收，也不外推后续源码或Sheets性能**。会话列表回执为OpenClaw100项／Matcha3项，不将回执数量当作未分页全量目录证明。
- 后续构建前检查因专用Profile当时被锁定而失败，未写出新源码基线，但shell仍继续编译并exit0；该批工件不用于验收，原失败日志保留。没有抢占／删除锁；锁随后正常释放。此后controller又发生真实源码变化，因此当前尚无修正版的有效构建与实测，不把中间版2pass外推。[构建前提失败](../.cache/e2e-model-default-20261122-2daisuug/build2-preflight-failure.json)／[原始构建日志](../.cache/e2e-model-default-20261122-2daisuug/desktop-build2-preflight-failed.log)

## 2026-11-22：拖栏真实尺寸回读在最新完整应用复验通过

- 生产会话移除仅用于自身 grid 的继承变量 `--chat-side-panel-width` 后，本块 Ability 不再读取内部 CSS 实现变量，统一从侧区 header 的真实 `getBoundingClientRect().width` 核宽度；面板关闭记0。真实拖动、360px主区、manual例外、原输入节点和恢复判据不变；不为测试要求产品保留变量。[改前基线](../.cache/e2e-chat-layout-20261122-2zhsimgl/geometry-readback-before.json)
- 按当前 ChatShell 源码重新构建桌面 exit0／Job0，完整独立 app3 复用源码未变且 SHA 已核的 Host／AppServer／CLI。`run3` **1通过／runner exit0／worker errors=[]**，业务5.7秒／整轮37.1秒；真实拖宽1376px时会话列完全收起、主区360px，同次拖回320px恢复，手动收起例外、自动收起后关闭面板、原输入节点与偏好保持全部通过，无消息发送或模型调用。[本轮工件](../.cache/e2e-chat-layout-20261122-2zhsimgl/artifacts-before-run3.json)／[独占原始JSON](../.cache/e2e-chat-layout-20261122-2zhsimgl/run3-results.json)／[独占HTML](../.cache/e2e-chat-layout-20261122-2zhsimgl/run3-html-report/index.html)
- 恢复原1096px宿主、关闭面板真实宽度0、列表显示和偏好`1`，恢复结果true；8489源码／957工件无漂移，四项实际加载hash一致。Electron34316／launcher39248 exit0／signal=null，Host scope activeProcesses0、shutdown graceful，Job0无强停，Profile锁释放；守卫峰1.691GiB、最低磁盘59.895GiB。[逐阶段布局](../.cache/e2e-chat-layout-20261122-2zhsimgl/run3/shared-electron-0/chat-layout.json)／[完整核验](../.cache/e2e-chat-layout-20261122-2zhsimgl/verification-after-run3.json)
- `check:e2e`通过（55场景文件／135lint／64层间边／17结构），不代表全部场景均已实测。本轮仅验冻结版本的拖栏功能，不加载Sheets、不测帧率，不替代其他会话的性能或单测结果；下方旧run1／run2成绩和失败历史原样保留。

## 2026-11-22：聊天拖栏自动收放与手动偏好旅程验收通过

- 使用最新布局9文件的最终交付源码重编桌面，构建 exit0／Job0；native 源码未变，复用已核 SHA 的本轮 Host／AppServer／CLI。首轮仅测试按钮名过时，按当前 TitleBar 的“展开／收起会话列表”修正本块 Page 后，产品和全部工件未变，复用同一最新完整隔离 app 复验。[构建与工件](../.cache/e2e-chat-layout-20261122-2zhsimgl/artifacts-before-run1.json)／[复验输入](../.cache/e2e-chat-layout-20261122-2zhsimgl/preflight-run2.json)
- `run2` **1通过／runner exit0／worker errors=[]**，业务5.8秒／整轮30.9秒：同次按住拖宽至1376px，会话列完全收起且主区360px；同次拖回320px自动恢复。手动收起后同样拖宽／拖回，列表仍收起且存储偏好保持`0`。关闭自动收起的宽面板后会话列恢复；原输入节点始终保留，无消息发送或模型调用。[独占原始JSON](../.cache/e2e-chat-layout-20261122-2zhsimgl/run2-results.json)／[独占HTML](../.cache/e2e-chat-layout-20261122-2zhsimgl/run2-html-report/index.html)
- 恢复原宿主1096px、面板关闭时计算宽度524px和列表显示状态，恢复结果为true；初始显隐存储值为null（默认显示），正常按钮操作后为`1`（显式显示），恢复的是同一显示偏好语义，不声称存储字节完全不变。原生窗口正常退出：Electron58760／launcher54248 exit0／signal=null，Host scope activeProcesses0、shutdown graceful、Job0无强停，Profile锁正常释放。[布局逐阶段事实](../.cache/e2e-chat-layout-20261122-2zhsimgl/run2/shared-electron-0/chat-layout.json)
- 8489源码／957工件整轮无漂移，四项实际加载hash一致；守卫峰1.715GiB、最低磁盘60.712GiB。最终`check:e2e`通过（55场景文件／135lint／64层间边／17结构），不代表全部场景均已实测。本块不加载Sheets、不测帧率，也不以功能通过替代卡顿性能验收；首轮失败保留如下。[完整核验](../.cache/e2e-chat-layout-20261122-2zhsimgl/verification-after-run2.json)

## 2026-11-22：聊天拖栏自动收放首轮定位失败（历史，后续 run2 已通过）

- 首轮 `run1` **0通过／1失败／runner exit1**：同次指针拖宽／拖回已通过（主区360px、右栏1376px时列表完全收起，回320px后恢复；原输入节点和手动偏好不变），随后手动收起阶段误复用 AccountPage 的旧“收起侧边栏”按钮名，真实 TitleBar 已为“收起会话列表”，locator 等待45秒失败。finally 恢复原1096px宿主、524px面板计算宽度、显隐和原输入节点成功；没有通过断言掩盖未执行的manual／关闭阶段。[首轮独占JSON](../.cache/e2e-chat-layout-20261122-2zhsimgl/run1-results.json)
- 8489源码／957工件整轮无漂移，四项实际加载hash一致；Electron45304／launcher31920 exit0／signal=null，Host scope activeProcesses0、shutdown graceful、Job0无强停；Profile锁正常释放。仅在本块Page使用现行会话列表按钮名，未改产品或扩大公共旧测试整改；`check:e2e`55场景再次通过。源码只变E2E定位，最新产品与全工件仍一致，复用该完整app执行 `run2`。[原轮完整核验](../.cache/e2e-chat-layout-20261122-2zhsimgl/verification-after-run1.json)／[复验输入](../.cache/e2e-chat-layout-20261122-2zhsimgl/preflight-run2.json)

## 2026-11-22：聊天拖栏自动收放场景已补（历史静态交付）

- 新增 `licensed/chat-layout.spec.ts` 与按层实现，只由原 Fixture 注入资源 Ability。经正常按钮进入右侧工作区，真实鼠标在同一次按住手势内拖宽／拖回，核会话列自动隐藏／恢复、主区至少360px、原输入节点不重建、自动收放不改手动偏好；另验原手动收起不因回拖展开、关闭宽面板清除临时收起。仅读 DOM／偏好，布局 mutation 走控件和真实指针；不导入产品内部 store、不写 localStorage，不发消息或调用模型。保存并恢复原宽度／显隐，输入观察句柄单独释放。
- `check:e2e` 通过（55场景文件／135lint／64层间边／17结构），`git diff --check -- e2e` 通过。**尚未真实运行**：布局生产会话明确正在继续 ChatWorkspace／Host／controller／ChatShell 的性能改动，待实际停笔后纳入最新桌面构建再跑；不以同伴日常窗口实测或插件2pass代替本块验收，也不将功能断言当帧率／卡顿性能证明。[独立工作区基线](../.cache/e2e-chat-layout-20261122-2zhsimgl/worktree-before.json)／[当前输入指纹](../.cache/e2e-chat-layout-20261122-2zhsimgl/source-draft.json)

## 2026-11-22：应用插件更新／恢复与基础生命周期同次验收通过

- 菜单关闭使用正常 Escape，并先核菜单已打开／卸载项可操作、恢复选项为0，再核关闭后菜单集合0；不隐藏遮罩、不强制点击、不改生产代码。最新桌面纳入实际新增布局3文件后重编 exit0／Job0；native 源码未变，复用已核 SHA 的本轮 Host／AppServer／CLI，完整应用位于独立 app2。[构建工件](../.cache/e2e-app-versions-20261122-qtvhsm6j/artifacts-before-run2.json)
- `run2` 在同一 licensed Profile／Electron／worker **2通过／runner exit0／worker errors=[]**，整轮56.4秒：基础生命周期13.9秒；新增更新／恢复17.3秒，更新取消保持1.0.0、确认更新运行1.1.0并reload再交互、恢复取消保持1.1.0、确认恢复完整原版回执、恢复入口消失、reload运行1.0.0、最终精确卸载均通过。两例分别核原2插件完整记录恢复，自有source零残留，无模型调用。[独占原始JSON](../.cache/e2e-app-versions-20261122-qtvhsm6j/run2-results.json)／[独占HTML](../.cache/e2e-app-versions-20261122-qtvhsm6j/run2-html-report/index.html)
- 8483源码与957实际工件整轮无漂移；Main／preload／Renderer／Host加载指纹一致。Electron21676／launcher53684 exit0／signal=null，Host scope activeProcesses0、shutdown graceful，Job0／无强停／峰1.741GiB／最低磁盘61.597GiB，锁正常释放。覆盖的是此次冻结版本，不外推其他会话后续布局需求或后台／网络／模型能力。[运行后核验及逐次版本回执](../.cache/e2e-app-versions-20261122-qtvhsm6j/verification-after-run2.json)
- 最终 `check:e2e` 通过（54场景文件／135lint／64层间边／17结构）；首轮失败、独立精确清理和复验前源码漂移记录保留如下，不拼接为成功轮次。

## 2026-11-22：应用插件更新／恢复首轮菜单收尾失败（历史，后续 run2 已通过）

- 在原应用插件分层实现内增加第二项更新／恢复旅程：真实 ZIP 1.0.0→1.1.0、更新取消保留原版、确认更新及新版 iframe 交互／reload、恢复取消保留新版、确认单向恢复原版、回执核对 previous 的完整 manifest／digest／origin／installedAt；只创建本次唯一 ID 包，不改生产代码，不调用模型。完整其他插件记录必须不变。
- 最新桌面重编 exit0，native 源码无变化，复用已核 SHA 的本轮 Host／AppServer／CLI；独立完整 app 的957工件与8483源码整轮无漂移。使用 Playwright 现有 `PLAYWRIGHT_JSON_OUTPUT_FILE`／`PLAYWRIGHT_HTML_OUTPUT_DIR`，保留独占原始报告，未改框架、配置或规则。[工件](../.cache/e2e-app-versions-20261122-qtvhsm6j/artifacts-before-run1.json)
- `run1` **1通过／1失败／runner exit1**，基础生命周期14.5秒通过；第二项更新、两种取消、新版运行／reload及恢复原版的公开回执均已成功，但最后再次点击菜单触发器关闭 Radix modal 菜单被遮罩拦截、45秒超时，菜单未关连带阻断卸载／UI清理。保留 maxFailures 全局错误及全部清理错误，不称更新场景通过。Electron42488／launcher43792 exit0，Host scope activeProcesses0／shutdown graceful，Job0、无强停。[原始JSON](../.cache/e2e-app-versions-20261122-qtvhsm6j/run1-results.json)／[完整失败核对](../.cache/e2e-app-versions-20261122-qtvhsm6j/verification-after-run1.json)
- 测试改用正常 Escape 关闭菜单并核菜单集合0，进入页面／恢复前也处理仍开菜单；未用 force click、隐藏遮罩或放宽等待。`check:e2e` 再次通过（54场景文件／135lint／64层间边／17结构）。从该次原 trace 解码公开完整目录，绑定遗留包 id／digest／原2插件列表，在另一独占清理实例经正常 UI 精确卸载，核原插件完整恢复后仅删除该自有源目录；无 API 写入、无私改 catalog，清理实例 exit0。[清理回执](../.cache/e2e-app-versions-20261122-qtvhsm6j/retained-cleanup-result.json)
- 复验前发现另3个桌面源码文件真实变化，当前锁已释放、自有源无残留；需纳入最新桌面重编后再验，不复用旧 Renderer。[复验前漂移](../.cache/e2e-app-versions-20261122-qtvhsm6j/source-drift-before-run2.json)

## 2026-11-22：释放空间后，Wiki 与应用插件最新工件同次验收通过

- 用户释放空间后续做：E盘63.7GiB、专用 Profile 无锁。按 E2E CI 的 Windows x64 dev／jobs2 编译最新 Host，`cargo build --locked --offline` exit0／Job0／无强停；实际 Host SHA256 `a211c5986485b0822637ec5bef5951435a0f4e37ce14561bb71163aa78904b9d`，不是旧 dist。桌面重新构建 exit0，AppServer 复用已核当前源码的交付 SHA256 `23bd09e67e40d0fe0fc719dddc1c8167ddb6f5ef17c827e8e3ace4e233f2cd5d`；CLI 源码未变，复用本轮原构建。全部组装在独立完整应用，未覆盖日常 dist。[构建与工件](../.cache/e2e-resume-20261122-xmi6ol3z/artifacts-before.json)
- 同一专用 licensed Profile／Electron／worker 实测 **2通过／runner exit0／worker errors=[]**，整轮63.8秒：应用插件15.3秒，真实 ZIP 上传／确认导入、独立 iframe 点击计数、关闭页签、停用确认／重新启用、reload 再交互、精确卸载；原2个插件完整记录不变，自有源目录无残留。Wiki12.3秒，首页、搜索／空结果、刷新、必填目录校验、模板切换／取消与reload，完整登记／current不变。无模型调用；不外推应用插件更新／回滚或 Wiki 建库／编辑／删除生命周期。
- 8483份源码与957个实际应用工件前后无漂移；Main／preload／Renderer／Host 实际加载指纹一致。Electron17124／launcher24632 exit0／signal=null，Host scope activeProcesses0、shutdown graceful；守卫Job0、无强停、峰1.802GiB、最低磁盘62.983GiB，测试锁正常释放。[原轮核验](../.cache/e2e-resume-20261122-xmi6ol3z/verification-after-run1.json)／[原生退出](../.cache/e2e-resume-20261122-xmi6ol3z/run1/shared-electron-0/exit.json)
- 原 JSON reporter 文件在本轮结束后被另一次 `playwright test --grep` 启动清理，未冒用后来报告；已独立归档本轮原始 HTML 内嵌的两场景结果（expected2／unexpected0／errors=[]），并提取原始 report.json 与每例详情，不拼接成绩。[本轮原始HTML](../.cache/e2e-resume-20261122-xmi6ol3z/run1-html-report/index.html)／[原始汇总](../.cache/e2e-resume-20261122-xmi6ol3z/run1-html-summary.json)
- `check:e2e` 通过（54场景文件／135lint／64层间边／17结构），`git diff --check -- e2e` 通过；下方保留此前缺工件与源码漂移记录，不删除历史失败。

## 2026-11-22：应用插件生命周期场景已补（静态通过，最新 Host 工件未交付）

- 新增 `licensed/application-plugin.spec.ts` 与按层实现；持久 Ability 仅在原 Fixture 注入，复用公开目录和原 ZIP pack 命令，不导入产品内部实现。场景只创建唯一 ID、无 backend／网络／模型的本地计数器应用，通过真实上传表单检查并确认导入、打开 iframe 点击、关闭页签、确认停用／启用、reload 后再次交互、精确卸载；完整其他插件记录必须始终不变，清理失败与原失败同时保留，未知提交不重发或盲反转。
- 最终 `check:e2e` 通过（54场景文件／135lint／64层间边／17结构），`git diff --check -- e2e` 通过。**该场景尚未真实运行**。storage 修正源码已停笔，生产会话报告最新 Host `cargo check --bin runtime-host` exit0／Job0，但隔离可执行构建两次触及磁盘预算，未产出最新 Host；新版 AppServer 已交付。当前因缺可运行的最新 Host 暂停，不使用旧工件、不降低守卫、不重复构建，也不扩写更多未验场景；Wiki 最新源码复验同为 pending。[工件缺口与待验状态](../.cache/e2e-loop-20261122-j5ci_95b/latest-native-delivery-blocker.json)

## 2026-11-22：Wiki 首页与新建取消场景（首轮通过，源码漂移待复验）

- 新增 `licensed/wiki-library.spec.ts` 及 Page／Question／Task／Interaction，复用既有 Fixture／UseElectron，无新增 Ability。通过真实导航核公开资料库列表、搜索／空结果、刷新、新建必填目录校验、模板切换与取消、同 Renderer reload；公开项目完整元数据和 current 前后相同，未提交 `project.*` mutation。未调用模型、未创建资料库；当前无公开项目注销／清空 current 合同，不私改登记文件，不宣称建库／编辑／删除生命周期已覆盖。
- 最终静态 `check:e2e` 通过（53场景文件／135lint／64层间边／17结构）；首次使用不存在的 Expectation `.or` 导致 TS2339，按实际 API 改为只读 Question，保留失败日志。桌面按最新 storage 改动重新编译 exit0／Job0，native 源码未变，复用本轮已构建的 Host／App Server／CLI，未覆盖日常 dist。
- `wiki-run1` **1通过／runner exit0／worker errors=[]**，11.9秒业务／整轮36.5秒；Electron36348／launcher45468 exit0／signal=null，Job0、无强停、峰1.672GiB、最低磁盘1.349GiB，Profile锁正常释放，六工件无漂移。但8475份源码中 `electron/main/storage/desktop-relocation.ts` 被另一会话更新，**该轮不称最新源码验收**；保留报告并重编复验。[原轮核对与 C 盘报告位置](../.cache/e2e-loop-20261122-j5ci_95b/verification-after-wiki-run1.json)

## 2026-11-22：原生插件页浏览场景最新工件验收通过

- 用户明确批准后，确认 runner2196 及该专用应用均退出，仅归档移除本次中断残锁；未授权自动抢占其他锁。证据改写 C 盘独占临时目录，专用 Profile 不变，最新桌面重新构建 exit0。`plugins-run2` 因测试将 Badge 错定位为 `span` 超时，按真实组件 `div` 修正，未改产品或延长超时。[残锁归档](../.cache/e2e-loop-20261122-j5ci_95b/authorized-lock-removal.json)／[保留失败](../.cache/e2e-loop-20261122-j5ci_95b/verification-after-plugins-run2.json)
- 最终 `plugins-run3` **1通过／runner exit0／worker errors=[]**，12.2秒业务步骤／整轮36.6秒；公开目录全部名称与数量、唯一 `world-tools` 身份/版本/启用状态、搜索、类型/状态筛选与空结果、视图切换、reload、完整目录未变及 UI 恢复均执行。8469 源码和六工件无漂移；Electron49660／launcher18812 exit0／signal=null，Job0、无强停、峰1.996GiB、最低磁盘1.421GiB，Profile锁正常释放；不代表插件开关或安装生命周期通过。[运行后核对及 C 盘报告位置](../.cache/e2e-loop-20261122-j5ci_95b/verification-after-plugins-run3.json)
- 最终 `check:e2e` 通过（52场景文件／135lint／64层间边／17结构），`git diff --check -- e2e` 通过；以下保留首次中断经过，不拼接为成功轮次。

- 新增 `licensed/native-plugins.spec.ts` 及 Page／Question／Task／Interaction，复用现有 Fixture 和 UseElectron：工作台选择 OpenClaw，公开目录与卡片核对，搜索 `world-tools`、类型/启用状态筛选、空结果、网格/列表、reload 后目录与状态回读、恢复自有 UI 修改。只浏览，不安装／卸载／切换插件，不调用模型。首次静态检查发现括号语法错误，修正后 `check:e2e` 通过（52场景／135lint／64层间边／17结构）；`git diff --check -- e2e` 通过。
- 重新构建最新桌面 exit0／Job0，8469 份源码与六工件前后无漂移。`plugins-run1` 在执行中因磁盘从1.099GiB降至0.983GiB触发原守卫，**exit125／forcedTermination=true／Job0**，无完整场景结果和原生退出回执，不能宣称通过；全局 `test-results/results.json` 仍是之前技能 run5，未冒用为本块成绩。[实际工件](../.cache/e2e-loop-20261122-j5ci_95b/plugins-run1/shared-electron-0/artifacts.json)／[中断核对](../.cache/e2e-loop-20261122-j5ci_95b/verification-after-plugins-run1.json)
- 精确进程查询已确认本次 runner2196、守卫root45860及专用应用均退出；专用 `.owner.lock` 仍保留 `{runnerPid:2196}`，按“不自动抢残锁”规则暂停。只释放本会话曾写入默认 cache 的旧 Host 重复副本，相同 SHA 原件保留，磁盘恢复至1.459GiB；未清理日常数据、Profile或他人工件，未放宽磁盘门槛。[缓存清理](../.cache/e2e-loop-20261122-j5ci_95b/owned-cached-host-cleanup.json)

## 2026-11-22：用户批准重建专用组织库，本地技能三项最新工件验收通过

- 最终 `run5` 同一最新编译实例内 **3 通过／runner exit0／worker errors=[]**，82／1024 文件成功旅程及 1025 拒绝全部执行；新增安装前表单完整路径与自有源目录精确比对。8464 份源码和七项工件前后无漂移；Electron21836／launcher50764 exit0／signal=null，Job0、无强停、峰1.769GiB、最低磁盘1.127GiB，Profile锁释放且无自有source残留，新组织库 schema3／integrity=ok。[最终结果](../.cache/e2e-loop-20261122-j5ci_95b/run5-reports/test-results/results.json)／[运行后核对](../.cache/e2e-loop-20261122-j5ci_95b/verification-after-run5.json)
- 最新桌面重新构建 exit0；构建后仅首配页原样 CSS 更新，按原 `writeBundle` 的逐字复制语义刷新相同工件资源后冻结指纹，未修改运行代码。`run4` 曾因同一关闭过程中的空控件集合失败，报告保留。修正统一落在确认后的只读观察块：句柄仍存活的任何失败继续抛出；只有该句柄已销毁且原应用身份仍匹配才继续，后续表单完整路径仍必须相同。最终 `check:e2e` 通过（51场景／135lint／64层间边／17结构），`git diff --check -- e2e` 通过。[保留失败](../.cache/e2e-loop-20261122-j5ci_95b/run4-reports/test-results/results.json)／[最终工件](../.cache/e2e-loop-20261122-j5ci_95b/artifacts-before-run4.json)

- 用户明确批准仅重建专用 Profile 的组织数据库。确认专用应用已退出、持有排他锁后，将 schema1／0 条记录的原 `state.sqlite` 与 sidecar 移入同 Profile 的 `organization-backups/pre-rebuild-w33a1wp4/`，逐文件 SHA 核对，未改许可证、设备身份、私有认证、Provider 与模型路由配置；不接触日常整合目录。首次归档因本地只读 SQLite 句柄未显式关闭而 WinError32、未移走数据库，关闭句柄后完成备份。应用自行创建 schema3／initialized1／integrity=ok。[重建回执](../.cache/e2e-loop-20261122-j5ci_95b/organization-rebuild.json)
- `run2` 使用重新编译的当前桌面及本轮 Host／App Server／CLI：82 文件完整旅程通过；1024 在原生选择器确认后、UIA `FindAll` 与窗口销毁竞态时失败，1025 未运行，整轮 exit1。只在现有 Ability 的该次查询处处理“句柄已销毁且原应用身份仍匹配”，不放宽仍存活窗口的检查；路径写入／回读、精确 owner、按钮确认及后续表单回读保持。[原失败](../.cache/e2e-loop-20261122-j5ci_95b/run2-reports/test-results/results.json)／[新库核对](../.cache/e2e-loop-20261122-j5ci_95b/verification-after-run2.json)
- `run3` 同一专用 Profile／一个 Electron／worker／retries0，**3 通过／runner exit0／worker errors=[]**：82 与1024文件真实目录导入、自动启用、同 Renderer 重载后 `SKILL.md` 精确回读、UI 精确卸载；1025 可见拒绝、无 import call、无安装残留。自有 source 全部清理，未调用模型。[原始结果](../.cache/e2e-loop-20261122-j5ci_95b/run3-reports/test-results/results.json)
- `run3` Electron43528／launcher45000 exit0／signal=null；Job0、无强停，峰值1.812GiB，最低磁盘1.202GiB；六工件无漂移、Profile锁释放、新库正常。测试交互修正后的 `check:e2e` 通过（51场景／135lint／64层间边／17结构）。但运行前后发现其他会话更新 `electron/main/storage/index.ts`、`vite.config.ts`，**保留源码漂移，不能宣称最新工作区完整验收**；正纳入新增首启资源重编桌面后复验。[退出](../.cache/e2e-loop-20261122-j5ci_95b/run3/shared-electron-0/exit.json)／[漂移核对](../.cache/e2e-loop-20261122-j5ci_95b/verification-after-run3.json)
- 用户截图与失败后页面快照可见 `personal/gpt-6-luna` 已选中；这不证明 Host默认路由或真实模型调用。当前技能块不需要模型，未发送生成请求。完整资源文件的逐字节回环不在本块断言范围。

## 2026-11-22：按当前源码重编完整 E2E 实例（仍被专用旧库阻断）

- 本轮先留存 8457 份源码指纹，串行构建 Windows x64 dev Host、App Server、CLI 与 E2E 桌面，全部 exit0／Job0；未覆盖日常 dist。Host 构建峰值 7.366GiB／10GiB 硬限，最低可用内存 0.561GiB，资源余量偏低。CLI 使用原 Vite／post-build 构建步骤、仅将输出定向独立应用；桌面复用 `e2e/scripts/build-app.mjs`。[源码基线](../.cache/e2e-loop-20261122-j5ci_95b/source-before.json)／[六项工件](../.cache/e2e-loop-20261122-j5ci_95b/artifacts-before.json)
- 正式运行三项本地技能选集，实际加载 Host SHA256 `5e2c6511055e040e6f57330cc94e9c108763317f136de8e296e4fb9e0f565f9d`，来自本轮完整隔离应用。结果 **0 通过／1 启动失败／2 未运行，runner exit1／1 个 outside-test error**：仍在 Fixture 等待就绪时停止，未进入任何技能 UI 步骤。[实际加载工件](../.cache/e2e-loop-20261122-j5ci_95b/run1/shared-electron-0/artifacts.json)／[原始结果](../.cache/e2e-loop-20261122-j5ci_95b/run1-reports/test-results/results.json)
- 直接日志为 `organization state requires explicit offline migration before startup`。仅专用 `e2e/.profiles/licensed/user-data/runtime-host/organization/state.sqlite` 只读确认 schema=1，当前 store 明确拒绝 v1；不外推到日常实例。未删除／迁移测试库，未读取日常账号或模型秘密；`gpt-6-luna` 尚未设置或调用，因为 Host 未就绪。[启动日志](../.cache/e2e-loop-20261122-j5ci_95b/run1/shared-electron-0/electron.log)
- Electron 49176／launcher 55800 exit0、signal=null；守卫 exit1／Job0／无强停、峰值 1.075GiB，Profile 锁已释放。8457 源码和六项工件前后无漂移；静态 `check:e2e` 仍通过（51 场景文件／135 lint／64 层间边／17 结构样例）。在启动前提未闭合前不扩写未验用例、不重复同样运行；旧组织库的保留／重建需用户决定。[退出](../.cache/e2e-loop-20261122-j5ci_95b/run1/shared-electron-0/exit.json)／[运行后核对](../.cache/e2e-loop-20261122-j5ci_95b/verification-after.json)

## 2026-11-21：本地技能导入首块用例（真实验收被启动阻断）

- 新增 `licensed/local-skills.spec.ts` 三项正式场景：82／1024 文件经真实目录选择导入、启用、重载后回读同一 `SKILL.md` 并精确卸载；1025 文件显示失败、不提交安装且列表无残留。动作走 UI，公开 Skills／CallLog 仅核对结果，复用单一 Fixture、Electron、持久 licensed Profile 和原生 picker；不代表全部资源文件已逐字节验证。
- 最终 `pnpm run check:e2e` 通过：51 份场景文件，ESLint／TypeScript、135 个 lint 样例、64 条层间边与 17 个结构样例均通过；`git diff --check` 通过。静态门禁不代表三项 UI 旅程通过。
- Windows x64 Host 与桌面工件构建成功；Host 构建峰值 7.223GiB／10GiB 硬限，最低可用内存 0.551GiB，不能据此称资源表现良好。第二轮实际加载独立应用中的新 Host SHA256 `7ef903dcd4d66f52dec08040cd0ef5067ca184ba0a177905654140fe32db827f`，未替换日常 dist。[实际工件](../.cache/local-skills-evidence-w30RvX/run2/shared-electron-0/artifacts.json)
- 两轮均在共享 Fixture 等待 OpenClaw／会话目录时失败：各 **0 通过／1 失败／2 未运行，runner exit1／1 个 outside-test error**；第一例 0ms，未执行任何技能业务步骤。第二轮日志直接报 `organization state requires explicit offline migration before startup`，导致 Host 不可用；未删库、手工迁移、换 Profile 或放宽就绪条件。[第二轮结果](../.cache/local-skills-evidence-w30RvX/run2-reports/test-results/results.json)／[启动日志](../.cache/local-skills-evidence-w30RvX/run2/shared-electron-0/electron.log)
- 首轮误用默认缓存入口，实际 Host 为仓库 dist 的 `85c8e8203e89bddb508292bcae884942d68d5ad05b2e9c1295fc4841c38761aa`，不是本轮新工件；报告独立保留，不与第二轮拼成绩。[首轮结果](../.cache/local-skills-evidence-w30RvX/run1-reports/results.json)／[首轮工件](../.cache/local-skills-evidence-w30RvX/run1/shared-electron-0/artifacts.json)
- 第二轮 Electron 45496／launcher 43064 exit0、signal=null；守卫 exit1、Job0、无强停，峰值 1.064GiB。4587 份源码及独立应用四工件前后无漂移，Profile 锁已释放；正常退出不代替业务通过。页面定位、原生 picker 标题及三项完整旅程仍未验证，生产启动／schema 修复不在本轮范围。[退出记录](../.cache/local-skills-evidence-w30RvX/run2/shared-electron-0/exit.json)／[指纹核对](../.cache/local-skills-evidence-w30RvX/verification-after.json)

## 2026-11-07：邀请自动入网与名称统一

- 未新增测试源码；沿既有 UseElectron、专用 licensed Profile 和真实 UI 的有限 inline 验收同次7项通过：四语短窗、异网预览/取消零写、确认自动配置启动并配对、途中改名、邀请复用网络、已配对保持当前网及reload。整轮停止trace，不截邀请码；最终无动画截图已查看。Electron52824/launcher49704 exit0，Job60124 active0、无强杀/清理错误，原Access/网络secret等值/设置恢复、锁释放已核。[完整记录](../../.scratch/automatic-network-20261107-xpe4fola/validation.md)
- 独立 unlicensed Electron 中自有异网中继加三个正式native客户端同次13项通过，不冒充四完整GUI；含首次自动建网/加入、版本拒绝、hash绑定、丢确认重试、切网/已配对例外及旧配置升级。双端类型、限定lint、四语键、check:e2e（48scenarios/135lint/64edges/17structure）及cache构建通过；24source/5artifact无漂移。[native日志](../../.scratch/automatic-network-20261107-xpe4fola/native-reviewed-branches.log)／[UI日志](../../.scratch/automatic-network-20261107-xpe4fola/ui-converged-name.log)
- 额外全局Main API boundary检查仍因范围外`electron/main/index.ts → ../api/ipc/graphics-ipc`依赖方向失败，未放宽或接管；前序carrier失败全部保留。未连接公共bootstrap，跨机/NAT、其他平台、百人负载、真实业务invoke/result与性能基准未验，不沿用历史成绩。

## 2026-11-06：TeamRun 多会话接线后的既有团队边界验证

- 未改测试，运行既有 `licensed/team-boundaries.spec.ts`：**3 pass／runner exit0／worker errors=[]**，46.9秒；同一专用 licensed Profile／Electron／worker。非法 TeamSkill UI、Electron target 与 Rust 私有字段拒绝通过；截图已查看，结束返回 Chat，不代表新增会话流程通过。[原始结果](../../.scratch/team-role-sessions-20261105-xWJYZt/test-results/results.json)
- 独立桌面构建与最终 Windows x64 Host build 通过，实际加载 Host SHA256 `2ffbe7eede203373166579375f91c60c1b49a9f0338b8e43202284be2492c82e`。未覆盖日常 dist；Electron exit0，6GiB整树硬限、峰1.616GiB、Job0、无强停，Profile锁正常释放。[工件](../../.scratch/team-role-sessions-20261105-xWJYZt/test-results/shared-electron-0/artifacts.json)／[运行日志](../../.scratch/team-role-sessions-20261105-xWJYZt/team-boundaries.log)
- `check:e2e` 通过。新建会话、节点保存、恢复及清理的真实闭环未运行；既有生命周期场景所需审核 TeamSkill 未提供。Teams store 13通过/21失败、Rust测试编译失败分别保留，不用边界三例代替功能验收。[完整结果与限制](../../.scratch/team-role-sessions-20261105-xWJYZt/validation.md)

## 2026-11-05：OpenClaw 诊断日志链实机验证（导出未达）

- 使用既有 diagnostics-archive 与 runtime-lifecycle 两场景，同一专用 licensed Profile／Electron／worker，未改测试。整轮 **exit1／0 pass／1 fail／1未执行**：fixture 等待 Gateway 和公开 session catalog 180秒未就绪，首场景0ms，未点击导出，无本轮新归档。原始 maxFailures worker error 保留。[运行日志](../../.scratch/openclaw-logs-real-e2e-20261105.log)／[核验回执](../../.scratch/openclaw-logs-real-e2e-receipt-20261105.json)
- 新 journal 实际追加20行／2975字节，含时间、Gateway PID、stderr、真实退出码78；明确保留“数据库schema20，当前OpenClaw2026.9.3只支持16”，私有数据库路径已脱敏。本轮只证明启动失败诊断落盘，不证明诊断包正文、文件夹按钮、轮转或故障恢复通过。
- 实际加载Host SHA256 `83c85017da927f51bbccb8e69b0bfb0e95194406b11e9abd01c1c67aa68d5934`，六份日志冻结源码前后匹配。6GiB整树硬限，峰1.273GiB、Job最终0、无强杀；Electron exit0／signal null，Profile锁正常释放。未降级／清空数据库、未切换OpenClaw工件、未放宽fixture，不扩展调查启动前关闭问题；与其他会话Access独立run不合并成绩。[完整台账](../../.scratch/openclaw-logs-verification-20261105.md)

更新至 2026-10-27。环境：Windows 10 x64、Node 24.15.0、Electron 44.3.0、Playwright 1.64.0、Serenity/JS 3.49.0。

## 2026-11-01：统一工作区工件与 licensed Chat 基础进入

- 工作区迁移后的完整 Renderer noEmit、定向 no-fix ESLint 均 exit0；后者共6条非阻断 warning（Files原有2条hooks、workspace/App内部组件与builder共4条Fast Refresh），未为warning机械拆文件。`check:e2e` exit0：44 scenario files、135 lint cases／64 layer edges／17 structure cases。四语言工作区18个key齐全。[集中台账](../../.scratch/workspace-tabs-20261101/verification.json)
- 标准 desktop E2E build exit0，1879项输入前后hash无漂移，361项桌面工件已记录。6GiB整树Job硬限、16GiB磁盘底线；峰值3.821GiB，jobActive=0、无强制终止。未更改SDK源码、依赖或锁文件；SDK dist／tgz仅由标准构建重建。[工件核对](../../.scratch/workspace-tabs-20261101/build-integrity.json)
- 仅执行既有 `chat.spec.ts` 首例「应用真实启动后可进入完整可用的 Chat」：**1 pass／整轮exit0／worker errors=[]**，总77.50秒，单一专用licensed Profile／Electron／worker。原生许可granted／valid／cache，Electron退出0，整树峰值2.138GiB、无强停且jobActive=0；361项工件无漂移，Profile锁正常释放，截图已查看。未发送消息、调用模型、改测试或接入第二driver。[原始结果](../../.scratch/workspace-tabs-20261101/licensed-entry/receipt.json)／[运行日志](../../.scratch/workspace-tabs-20261101/licensed-chat-entry.log)
- **此轮仅证明真实Chat可进入，不证明新工作区业务已验收。** 多App／多网页、同URL多开、切页保活、收起／关闭guard、preview更新、native显隐及全屏composer仍未实机验证。既有8文件回归为11 pass／8 fail，另4 suites加载失败；删除旧controller/helpers和fixture缺workspace造成的失败保留，3条旧layout断言也未通过。没有恢复兼容入口或改测试洗绿，不沿用r6／r9成绩。

## 2026-11-01：IAB r10 集中检查（尚无本轮运行）

- Main/Worker 最后 noEmit exit0，Main API boundary通过；自有IAB nofix lint 0error／41warning，61个IAB文件空白/冲突检查通过。E2E静态门禁exit0，44 scenario files、135 lint cases／64 layer edges／17 structure cases通过。Renderer r10 noEmit通过后，另一个会话继续统一workspace展示，不能当最终源码成绩。[执行账本](../../.scratch/iab-port-20261101/alignment-r10.md)
- 既有6文件回归exit1：5文件／67项通过，Chat runtime-surface suite加载时因fixture缺workspace注册报`Plugin files requires workspace`，没有执行该suite的5项。未改测试或生产fallback，不沿用r9的72项通过。
- 当前尚无r10标准desktop build／真实应用run／IAB业务成绩。licensed旧导航失败与退出旧夹具失败保留，不盲重跑、不绕许可、不抢锁、不使用日常Profile；本轮未新增测试或probe。

## 2026-11-01：IAB r9 冻结工件与既有 licensed 入口

- 最终 Electron／Renderer noEmit、Main API boundary、check:e2e、6 文件 72 项 Chat/dock/Relay 既有回归通过；nofix lint 为 0 error／39 warning。标准 desktop E2E build exit0，2052 项真实输入前后 hash 一致，Worker／React 浮层／preload／guard 工件齐全。构建整树硬限6GiB，峰值3882.80MiB，最低物理可用0.31GiB，不据此声称性能改善。[执行账本](../../.scratch/iab-port-20261101/alignment-r9.md)
- 单独执行现有 licensed-license.spec.ts，仍为一个专用 Profile／Electron／worker。真实许可 granted/cache，storedKey／usableCache／valid 均 true；fixture 完成本地进入和 session catalog 等待。场景在 StartAtSignIn 的 AccountEntryIsVisible 等待45秒失败，0 pass／1 fail、runner exit1、总119.41秒；results.json另有 maxFailures 停止记录1项。失败截图已查看，为新聊天壳及展开的 Agent 筛选菜单，背景 aria-hidden；旧账号／侧栏 role 入口未匹配。未执行后续设置或 IAB 动作，不称 IAB 业务通过，也不归因为缺许可。[原始证据](../../.scratch/iab-port-20261101/licensed-r9-evidence/receipt.json)
- 实际 Electron44.10.0／Chromium152.0.7977.169；Electron exit0／signal null，OpenClaw 和 App Server graceful0，Host scope activeProcesses0，应用 shutdown graceful。加载的 Main／preload／Renderer／Host 指纹匹配该次构建，运行后361工件与2052源码无漂移。Profile锁由原owner正常释放，Profile数据保留；运行峰值2391.54MiB。[运行日志](../../.scratch/iab-port-20261101/licensed-r9-final.log)
- 未新增或修改测试／probe／日志／许可旁路，未复制日常 Profile，未调整断言洗绿。旧退出单测仍6 pass／3 fail／3 unhandled，缺 prepareQuit/cancelQuit 的旧夹具问题保留；本次正常退出不证明下载准备失败恢复、活跃 Worker/CDP drain 或双runtime IAB业务已验收。全部三类报告完整复制至 licensed-r9-evidence/，原件仍留 e2e。

## 2026-10-28：World 单连接存储启用正式归档

- 正式场景：[world-storage.spec.ts](../src/scenarios/licensed/world-storage.spec.ts)。正常侧栏／存储页输入连接，复用八层及唯一 worker fixture；不导入生产实现、不后台写 World、不使用管理员首配、不逐例重启。首 run 真空库初始化并保安全 baseline，后继独立 run 在输入前核自动恢复；两分支均验证六目录完整分页及重复连接的 World／Storage／Release／完整授权摘要不变。DSN 来自专用 Profile 的 CurrentUser DPAPI 文件，输入期间暂停 trace，清空控件后恢复。
- 完整 `pnpm run check:e2e` **exit0**：42 scenario files、ESLint／tsc、135 lint 正反例／64 层间边／17 结构例通过；仅保留现有 Node engine warning。证据：[formal-e2e-check-final.log](../../.scratch/world-storage-enable-20261028/formal-e2e-check-final.log)。未改检查器、依赖或生产代码。
- 新专用 `world_e2e_storage_063676f17aa5`，自有 loopback PG51914，非 superuser runtime role；未手迁 schema。首轮在 UI 提交前因新测试内嵌 SQL 字符串转义错误失败，修正测试后独立只读确认库仍空；失败报告保留于 `formal-e2e-fresh-failed/`，不洗绿、不重发不明写入。
- `formal-e2e-fresh-r2`：**场景 1 pass／整轮 exit1／worker errors=2**，case18.1秒、总85.44秒。UI 自动建立 `local/personal-f7ef73c7-9916-4c92-82bf-eb27fa0457ce`，Storage `66df2eba-0dfe-4769-bc5b-0a2a670a50c5`，Release `13c18c81-82da-4902-9401-a95d75ea1848`；DB active／ready、generation／revision1、principal／grant／policy／retention各1，六目录读取及重复连接完整授权摘要不变，journal清理。业务断言通过；公共 teardown 的 Electron exit1 原样保留，不称整轮通过。[日志](../../.scratch/world-storage-enable-20261028/formal-e2e-fresh-r2.log)／[原报告](../../.scratch/world-storage-enable-20261028/formal-e2e-fresh-r2/results.json)
- `formal-e2e-restored`：**场景 1 pass／整轮 exit1／worker errors=2**，case12.9秒、总78.43秒。使用第二个 Electron 进程（Main9244，前次Main16972），不输入先恢复上述 World／Storage／Release及原完整授权事实，再重复连接验证不变；source manifest 前后无变化。公共 teardown 同为 Electron exit1，仅记录、不扩展调查或修复。[日志](../../.scratch/world-storage-enable-20261028/formal-e2e-restored.log)／[原报告](../../.scratch/world-storage-enable-20261028/formal-e2e-restored/results.json)／[源码指纹](../../.scratch/world-storage-enable-20261028/formal-e2e-source-final.json)
- 两次均保6GiB整树硬限／420秒预算，guard未强清、jobActive=0、Profile锁已正常释放；峰值1.68／1.745GiB。Main／preload／Renderer沿前次缓存，当前被投递 Host SHA256 为 `d2aae453e1a083f0b613396557c7af2d11a5bf61110012c2b4cf0a0cd69a56b9`，不同于早先手动验收的 `97d5cb50…`，两批结果不混为同工件。原始 artifacts.json／session.json／exit.json 分别保留于 `test-results-world-storage-fresh-r2/shared-electron-0/` 与 `test-results-world-storage-restored/shared-electron-0/`。
- OpenClaw 未就绪时提前关闭由用户明确排除，不作为此次业务回归阻塞，也未放宽公共退出断言。本文不证明正常退出已修复、正常退出后的重启闭环或完整 World 业务通过；备份 SQL42702仍为前次已确认、未修复的独立问题。

## 2026-10-27：订单增量授权入口与 r12 工件

- Access 单一路径已改为 Main prepare ticket、应用内完整预览、原 WorldConfirmation、Main commit；Main 保原件/admission/document/expiry/单次提交，原生picker保留。E2E exact三资源 Manage+Publish 原件有到期时间，提交前落盘原identity custody，未知不重发。此处是实现交付，尚未真实授权。
- JS `build-all-1793093388878906900` exit0/60.16秒，源/正式/native不变；完整静态 `static-all-1793093727800680700` exit0/18.55秒/输入稳定。后继evaluation三叶冻结后另行重验。
- integration `1793093727992779400` **exit1**：lint、Renderer/Electron tsc、E2E检查通过，228/229 unit通过；唯一失败为旧175exports名单与当前181项差六个hostAppPlugin exports，未改断言洗绿。
- r8投递因Host源漂移拒绝，artifact=null。r9构建触16GiB磁盘底线失败；仅无损压缩自有已结束工件，不删证据或放宽底线。r10失败于共用target覆盖SDK无hash产物；精确失效16B旧成功标志，并隔离未来Oracle target，未改生产features。
- `world-e2e-host-20261027-r11-current`同次构建 Host/pack/oracle成功，guard/terminal均0、源稳定、无强清/owned=[]；Host SHA `4ba55d276078c83085f17c0fed77dbbbaf308b89bdab24c7f60eb20458c4fcfc`。新投递 `world-e2e-desktop-20261027-r12-access` success=true、guard和8终端均0，source/formal/producer变化[]，依赖/tools/frozen/live不变。CLI/app-server源码仍未证、PDB CodeView未证、toolchainByteClosureProved=false，不称全栈新构建或订单通过。

## 2026-10-27：订单精确授权真实通过，激活失败保留

- 冻结后完整 `static-all-1793095191428609900`：exit0/16.55秒、输入稳定、无强清/owned=[]。r12定向 `licensed-current-targets-1793095250608078500`：**0 pass/1 fail/exit1**，65.75秒、输入稳定、maxFailures worker error保留，无强清/owned=[]/锁false；OpenClaw29216/ed19c139 graceful exit0不覆盖业务失败。
- exact三资源授权真实UI一次确认并confirmed：原commit `commit:order-activation:20261027:5403335b-959d-4b78-860e-aa0102e8ceed`，authorization fence epoch1、committedAt `2026-10-27T10:01:46.536385000Z`、revisions/outboxIds=[]。完整原件及dispatch custody保留，不重复grant。
- 单次新activate已越过admission，operation `operation-48d0f491cf15e55005893bf3861f3cfa586ae03337b839e96fb026a107ca7026`终态failed，公开 `world.package.failed / verify / package.io_read`、diagnostic `31ef266d-a2d5-42da-a9cc-7008c09bf001`、commit=null/effects=[]；本次note未记录失败后head，不能称headAfter=null。约3.4秒即失败、余26.58秒，无cancel/deadline、drained资源0。Task/branch/5997未达，未重发；当前检查Platform Windows长路径往返责任。

## 2026-10-27：Platform 长路径回归，原业务待复验

- 原342字符执行目录的NT创建可成功，但普通完整路径进入CreateFileW/CreateDirectoryW缺verbatim编码；r12 Host无PE manifest。最小根修复用原wide_path，保ACL/no-reparse/identity和包布局，不缩短Profile或绕授权。
- 修改前 `platform-check-all-1793096449390063500`：2 pass/1 fail、cargo101。修改后 `platform-check-all-1793096711258317000`：3 pass/0 fail、cargo0，真实私有目录创建→写→重开→读→子目录通过、输入稳定。两轮均有owned vctip.exe残留，guard87/forcedTermination=true/整轮passed=false，不能报整轮通过。修复尚未构建投递及原activation复验，5997未达。

## 2026-10-27：长路径修复构建与投递失败分账

- r13同次Host/pack/oracle构建terminal/guard0、无强清/owned=[]、source稳定`ec4c681f…bae90b6`；新Host SHA `e385459b915d08aedd855883920f9661bdf9f12d78bf8cb30bc7d84e3fe27e7e`。两Platform源码纳入真实freeze，PDB身份未证、CLI/app-server未重建。
- 跨run激活custody与三步execution失败留证冻结后，完整 `static-all-1793098594724368300` exit0/17.05秒、输入稳定、无强清/owned=[]。r14/r15投递因16GiB磁盘底线强停/exit1，不能启动为成功工件。第三轮Platform `1793098141092980100` cargo0但owned settle触disk-reserve、guard87，整轮失败。后续仅无损压缩已核自有已结束工件和本地编译缓存，SHA/bytes相等、不删证据、不降底线；仍须真实activation与5997复验。

## 2026-10-27：r16修复投递与平台回归通过

- r16投递result.success=true/failure=null、8终端/guard0、无强清/owned=[]；source/formal/producer变化[]、dependencies/tools/frozen/live均不变。新独立桌面含r13长路径修复Host，CLI/app-server仍复用未证源码，PDB身份未证，未改正式工件。
- `platform-check-all-1793098997385513900` 真实3 pass/0 fail、cargo/guard0、1.51秒、输入稳定、无强清/remainingOwnedProcesses=[]/owned=[]/锁false。本轮为cargo Fresh，不将旧VCTIP/disk失败改绿。
- r16订单 `licensed-current-targets-1793099051782915800`：**0 pass/1 fail/exit1**、110.92秒、输入稳定、maxFailures worker error保留，无强清/owned=[]/锁false，OpenClaw32824/871c2dc2 graceful0。新activation `operation-97f86a28bda4156dcefc3ae6bac2daedaefebdb51280e932fad401935ea6afe3` completed/full、head generation1/revision1；新Task原trace cisf@699/701证 `operation-248f77be772ffb95cb9b8ca9ac5ccaf3e49b65e293e386db1b9a6e6377e11f71` completed/full/no failure/effects=[]，cisf@710完整Task回读。随后业务范围getByLabel无匹配超时，DOM/截图实际combobox存在；未提交propose/validate，5997未达。两已完成操作不重发；缺execution note因失败路径只set未Log，原trace仍有完整公开回执。

## 2026-10-27：订单阶段门与选择控件修正

- 仅 E2E 原生 select 改用精确 combobox 名称；生产 Field、正则、超时、断言不变。Task／proposal／validate 各凭原 full receipt 独立推进，Proposed 检基线锁、Validated 后检目标锁，不能把 Task 存在或目标锁分支缺失当作可重提依据。
- 从原 trace 精确回执与未发生 proposal 点击的现场恢复 Task custody，原 SHA/bytes 不变；每次新写点击前同步保管，unknown 保留不重发。finally 实际 Log execution note，补齐原只set未进入报告的问题。
- 完整 `static-all-1793101415334097500` exit0/17.05秒、35 scenarios、135lint/64边/17结构通过、输入稳定、无强清/owned=[]/锁false。
- r16 setup `licensed-current-targets-1793101475934322400` **1 pass/exit0**、60.73秒、workerErrors=[]/输入稳定，无强清/owned=[]/锁false，OpenClaw20680/28e7cb66 graceful0。原Task/activation无重发；propose `operation-bb65714240e4dd4ab102d5f5ec7a500666884b7da19ca428691e1784dde93632`、validate `operation-6804a5a4177948d115abb7f045a628a694cf0d0aec64a310010a1d6aff7a0b88` 均completed/full/no failure/effects=[]。真实change `change-4c6bc4307890146754d99237b4ef7304d35c4e84f49460e9ae6febfc35501532` r2/validated，branch `branch-055ff1236ff5606feb3369378f2ba82de62defedcff1228d9f8cbc7b0af5cd7e` r3、目标锁exact，公开context完整核原Task/Strategy、epochs2/7；原Function/Strategy及active release不变，审核页截图已目视。仅证明真实非空提案/编译验证，不冒5997/四臂/发布。

- 跨运行只读复验 `licensed-current-targets-1793101847229438400` **1 pass/exit0**、54.21秒、workerErrors=[]/输入稳定，无强清/owned=[]/锁false，OpenClaw41824/76f25901 graceful0。三个原setup operation结果fresh exact、custody仍仅原三项，无重复提交；不冒完整suite通过。

## 2026-10-27：四臂真实前提失败保留

- r16四臂 `licensed-current-targets-1793101631451012200` **0 pass/1 fail/exit1**、52.20秒、输入稳定、maxFailures worker error保留，无强清/owned=[]/锁false，OpenClaw28136/03f371f2 graceful0。真实Task/branch/context已核；完整materials目录匹配Train-only Value SourceVersion为0，精确blob `sha256:296608598081023969767712633ae0c06e9ffea3670f1803e108db3f767992da`／43B。phase=blocked-before-write、custody=[]，未上传/登记tests/冻结Suite/执行，最终截图已目视。5997仍未证，不把前置通过冒四臂通过。
- 正式materials工件缺发行签名且同Host SHA要求与128MiB展开/加载上限不相容；不伪造publisher、不放宽安全/资源契约、不直写SourceVersion。此为当前实际执行阻碍，不是测试定位或旧长路径问题。

## 2026-10-27：65例完整发现及两模式独立实跑

- `discovery-all-1793102373877605300` exit0/7.52秒，licensed65/current-pages12/unlicensed2、errors=[]，输入稳定、无强清/owned=[]。原runner完整licensed期望64按实际发现校准为65；没有改场景或跳过项。
- r16 `unlicensed-all-1793103076737761500` **2/2 pass、exit0**，25.58秒、workerErrors=[]、输入稳定、无强清/owned=[]/锁false、native=no_process。仅未授权模式完整通过。
- r16 `licensed-all-1793103159939502100` **1 pass/1 fail/63未运行、exit1**，57.75秒、输入稳定、maxFailures worker error保留，无强清/owned=[]/锁false，OpenClaw41056/8e91d13e graceful0。第2例缺合法专用飞书沙箱，在control写入前停止；不伪造credentials或借日常账号。completeSuitePassed=false，不以旧选集拼成全套。
- 材料链前提校正：没有内置official-only根，当前缺正常UI公钥管理和CLI签名输入；两个入口修复中，尚未实际登记root。新公钥仍是World签名信任根，不是key/digest配对限定。JSON原blob经pinned read解码Value，parser支持原43B JSON，不需要新增旧SourcePayload producer；整个Import仍须真实模型提取。release正常profile尚未证明≤128MiB，原资源与验签/sameHost限制不变。

## 2026-10-27：公钥草稿单例及当前集成

- 原UI同一trust draft/CAS与SDK外部公开签名路径已补齐，未改后端DTO/authority/验签/sameHost/128MiB上限；当前未实际新增root。新单例仅草稿、非法/重复拒绝、完整预览、应用内取消、刷新消草稿及公开全量policy/revision exact不变，真实UI尚待新独立工件。
- `static-all-1793104950583485400` **exit0/19.56秒**，完整 `pnpm run check:e2e`、输入稳定、无强清/owned=[]。`integration-all-1793104950780984100` **exit0/79.70秒**，两端tsc、229单测和E2E lint/tsc/135lint/64层间边/17结构例通过；保留PackageManagement两条原ref cleanup告警。integration只封E2E输入，不证明全产品输入前后稳定。
- discovery `1793104950969491000` 实际66/旧期望65而 **exit1**保留；原runner按新增单例同步两处期望，`1793105097044219200` **exit0/7.52秒**，licensed66/current-pages12/unlicensed2、errors=[]、输入稳定、无强清/owned=[]。
- JS `build-all-1793104924376374500` **exit0/65.68秒**，源码/正式native保护前后稳定、入口完整、无强清/owned=[]；既有构建告警保留。release Host r17在编译前cargo101，原因是SDK锁中Ed25519多版本歧义，guard1但无强清/owned=[]、输入稳定；精确指定已有2.2.0后完整locked/offline metadata0，新封存r18正在原资源边界内构建，体积和实际功能尚未证。

## 2026-10-27：按用户要求只跑订单一项

- 飞书与订单无因果关系，仅是全套独立失败项；本次只选择 `licensed/world-order-evaluation.spec.ts:10`，不是全套，也不是5997实际执行。
- r18 release触16GiB磁盘底线，guard exit1/forcedTermination=true/owned=[]，没有成功新Host工件；不降底线或自动重试。只对明确自有已停止缓存/封存工件作无损压缩，bytes/SHA前后不变，无删除。
- 首次单项 `licensed-current-targets-1793108527789311300` **0 pass/1 fail/exit1**，遗漏已有修复Host回执环境参数，在activate点击前失败；输入稳定、无强清/owned=[]，原失败与worker maxFailures错误保留。
- 补齐原r13回执参数后 `licensed-current-targets-1793109313668035400` **1/1 pass、exit0**，case9.5秒/整轮57.23秒、workerErrors=[]、输入稳定、无强清/owned=[]/锁false；OpenClaw40144/bb15ea89 graceful0。此次仅fresh精确回读原三个已confirmed操作、validated change与r3 branch，不重提交、不称新增业务结果；5997和四臂仍未通过。

## 2026-10-27：1 GiB 新工件与订单实际计算单项

- 真人明确授权包尺寸放开至1GiB。SDK producer、ZIP transport/单文件/总展开、Host physical blob/artifact加载及Renderer page/store guard统一1,073,741,824B；共享物理blob容量随现有BeginUpload提高，不新增用途DTO或第二通道。验签、授权、sameHost、sandbox、分块/单请求限制与Job/磁盘底线未改，没有实际新增信任根。
- JS `build-all-1793113599443597400` **exit0/61.66秒**，源码与正式/native保护前后稳定；integration `1793113599619974100` **exit0/77.19秒**，两端tsc、229/229单测及E2E lint/tsc/enforcement通过，保留三条既有ref cleanup告警。完整 `static-all-1793114801944287200` **exit0/17.05秒**，check:e2e及135lint/64边/17结构通过、输入稳定，均无强清/owned=[]。
- r19同次Host/pack/oracle dev构建 **success=true/cargo0/guard0**，源码/冻结/正式输入稳定；Host497,635,840B，SHA256 `4fd209b1fc57edb9b40780db6396f7937b3220e7dae288bf99d4c9d60b8cd0c6`。8GiB整树/16GiB磁盘原守卫下无强清/owned=[]，不改写r18资源失败。
- 新独立 `world-e2e-desktop-20261027-r20-package-1g` 投递 **success=true/guard0**，源/正式/producer变化[]，依赖/tools/frozen/live均未变；CLI/app-server仍为既有预编译。本次仅选择 `licensed/world-order-evaluation.spec.ts:27` 实际计算评测，不再以`:10`前置通过冒5997；投递和静态检查不代表实际计算已通过。
- 单项 `licensed-current-targets-1793115442466787300` **0 pass/1 fail/exit1**，case7.1秒/整轮62.23秒。进入真实World并读取原Task/branch/Oracle后，完整公开材料目录匹配原43B Train-only JSON SourceVersion仍为0，精确失败在 `world-order-evaluation.ability.ts:192`。原note为blocked-before-write、registered/train/holdout=0、suite/report/operation/run=null、custody=[]；没有上传/登记/评测，5997未计算，1GiB包上传边界也未触达，不报容量实跑已通过。输入稳定、无强清/owned=[]/锁false、maxFailures worker错误保留；Main40744退出0，OpenClaw41676/c30c0294 graceful0，cleanup无另错。退出前返回模型页空画布，不把该截图当业务执行结果。

## 2026-10-28：材料包 producer 的真实失败

- 原受管world-pack入口导出当前r19 Host schema：`1793116716930316600` **exit0/0.53秒**。后继生产CLI materials打包 `1793116757041314200` **exit1/0.51秒**，497,635,840B Host已通过放宽后的producer读取，但错误为 `materials schema bundle does not name its exact canonical method`；不是上传成功，也不是5997执行失败。
- 原schema的声明digest与按schemars关键字顺序独立重算exact；SDK旧schema_blob按普通Value键序列化改变字节顺序。仅package.rs一行改回同款schemars::Schema编码，保声明摘要/严格校验/契约内容，无fallback，不改protocol全局摘要。r21同批Host/pack/oracle构建在原8GiB/16GiB守卫内启动；未实际签名、信任、安装或导入，后继结果另记。

## 2026-10-28：材料包根修复验与测试签名授权

- 真人在独立确认中选择“授权专用测试签名”：仅专用 E2E 的 local/personal 新增本地测试签名根，allowProcess/allowNative 均 false，只允许本次材料包 exact packageDigest 的 process 执行；私钥不输出、不外传，日常 Profile 不变。这是新增根的明确授权，不从1GiB容量授权推导。
- r21 `world-e2e-host-20261028-r21-material-schema` **success=true/cargo0/guard0**；源码 T0/final 相同（seal `3d414fc53c52dd59e1a282d62327cdf918f1aea356171f6055223f93a74a4e8c`），changedInputs=[]、formal/frozen稳定，无强清/owned=[]。同次Host497,664,000B/SHA256 `7711c1cc597765422e70d5eb53a07d2749e6034924c3f080bcd284b25cbbe005`，原8GiB/16GiB资源守卫保留。
- 同Host schema `world-pack-all-1793118021795046400` **exit0**；修后真实生产CLI材料包 `1793118075288709200` **exit0/32.57秒**，逐成员CRC/size/digest、同Host EXE严格相等。unsigned ZIP498,119,444B，packageDigest `sha256:aa84c67056f63be77c4d07cdcf3006f00b07139688192877f7ff077104584e86`；原canonical method错误已在真实producer复验消失，不降低consumer摘要校验。此时仍不是安装、资料导入或5997。
- 已直接观察旧JS回执的三处Main源码漂移，未绕source gate。原runner新 `build-all-1793118075462526800` **exit0/63.18秒**，sourceInputsUnchanged/formalAndNativeArtifactsUnchanged/outputEntryPointsPresent均true，无强清/owned=[]；新独立r22投递及真实UI结果另记，不覆盖r20。
- 外签阶段 `world-pack-all-1793118192313638700` **exit0/32.07秒**，同批生产SDK严格验证真实Ed25519签名后归档；signed ZIP498,119,998B、原manifest/packageDigest不变、transportDigest `sha256:4d0e81a7582adc8e210f607c54bd36a9ca6be9f6d536132eac3e62ab7d002ebd`。私钥只在签名进程内存中生成使用，从未export或落盘；公钥/签名封套单独保留。guard通过、无强清/owned=[]。此时尚未改trust、安装或导入，不能说consumer通过。

- 新独立 `world-e2e-desktop-20261028-r22-material-schema` **success=true/failure=null/guard0**，changedSource/changedFormal/changedProducerInputs均[]，dependencies/tools/frozen/live未变，无强清/owned=[]。Main/preload/Renderer来自本轮新JS，Host/pack/oracle来自r21；CLI/app-server仍复用既有预编译，不冒全栈源码新构建。真实UI测试仍需独立结果。

- 安装／导入E2E新增两例，原93B业务场景保留；订单评测原请求增加append-only/fsync证据，既存custody只读原ID后阻止重发，不冒跨run续跑。全部writer冻结后，完整 `static-all-1793119525918785500` **exit0/16.05秒**，38 scenario文件、135真实lint/64层间边/17结构，输入稳定、无强清/owned=[]；Node engine warning原样保留。discovery `1793119551201841600` **exit0/11.53秒**，实际licensed68/current-pages12/unlicensed2，errors=[]，输入稳定。仅静态/发现通过，真实setup单项已另起，不报业务成功。
- r22真实材料包setup `licensed-current-targets-1793119559940172500` **0 pass/1 fail/exit1**，case11.6秒/整轮62.74秒。原custody已证测试签名根与exact process摘要的策略替换 `operation-80197909e61c80f3b6bc35aa54def4f9bd7f74c07052d1b219b8d1446739cd18` completed/full、revision3且confirmed；两root通配许可仍false。随后正常选择原498,119,998B包并点击提交，Renderer crashed（-36861），安装仅原attempt、无operation ID，不认定安装成功或未发送，不重发。末trace快照仍“准备资料 · 0 / 498,119,998 字节”；现有源码在begin_upload前整包arrayBuffer/digest，已定位实际大分配风险，但崩溃码/峰值不能单独证明OOM。截图Target crashed、原AggregateError与custody采集失败一并保留。原Job2GiB未放宽，peakJob2,474,217,472B、输入稳定、无强清/owned=[]/锁false；OpenClaw16252/58fac6df graceful0、nativeShutdownProved=true。43B Import与订单计算均未运行。

## 2026-10-28：大文件摘要根修与 r23 新工件

- 共用 uploadSealed 不再执行整包 file.arrayBuffer()；新增 digestFile 使用已锁定 @noble/hashes 1.8.0，按128KiB增量SHA-256，原begin/chunk/seal/install、摘要格式、签名和权限不变。根manifest/lock仅提升既有精确版本，本地只补该包缺失junction，未执行root install/add或重链其他依赖。旧498MB预摘要大分配已消除，但尚未真实复验Renderer崩溃，不宣称OOM归因或上传修复完成。
- 直接提取实际TS函数的内联检查 exit0：原498,119,998B包与独立Node流式SHA均为 `sha256:4d0e81a7582adc8e210f607c54bd36a9ca6be9f6d536132eac3e62ab7d002ebd`；3801次读取、最大131072B、10个边界长度通过，整包读取被禁止。耗时4603ms，仅摘要算法证据，不是产品执行。
- JS `build-all-1793121143537652000` **exit0/59.66秒**，sourceInputsUnchanged/formalAndNativeArtifactsUnchanged/outputEntryPointsPresent均true，无强清/owned=[]。integration `1793121143748051200` **exit0/75.18秒**，Renderer/Electron tsc、8 suites/229 tests及E2E质量通过；三条既有ref cleanup告警保留，不冒业务验收。
- r23 `world-e2e-desktop-20261028-r23-streaming-digest` **success=true/failure=null/guard0**，三终端0、changedSource/changedFormal/changedProducerInputs均[]，dependencies/tools/frozen/live不变，无强清/owned=[]。新JS+r21同批Host/pack/oracle，CLI/app-server仍既有预编译；未覆盖r22或正式工件，尚未启动产品验证。
- setup原失败先fsync blocked再读DOM alerts，采集失败仍AggregateError保原错。冻结后完整 `static-all-1793121445390214300` **exit0/16.05秒**，check:e2e通过、输入稳定、无强清/owned=[]/锁false。旧失败缺blocked不追补伪装。
- 原install attempt无ID继续unknown。串行上传须先完成begin/3801块/seal，但console执行不等于事件已持久化，缺后继console不证明未发送；公开query/operation无按request/package反查历史回执入口。仅安排正常本地进入后的原trust回执、完整策略/库存/World基线只读核对，不重发安装。43B Import及5997仍未完成。

## 2026-10-28：r23 真实现场只读核对

- 复用原world-setup/readback入口，材料模式仅正常本地进入、Host ready、UI打开local/personal，再读原trust status/result、完整policy、分页完整inventory及前后discover。原Task/NoOp与首配写入不执行，stdin空、截图仅workspace，每项公开response独立wx落盘；未新增runner或生产API。
- 新分支冻结后完整 `static-all-1793122531175155400` **exit0/16.05秒**，输入稳定、无强清/owned=[]/锁false。真实 `world-setup-all-1793122587681949300` **exit0/32.11秒**，completed仅只读核对完成，materialReadbackOnly/installUnknownRetained均true；原trust双回执completed/full且完整exact，策略revision3完整exact，库存仅原oracle一项、与before相等、材料matching=[]，World r1/incarnation1/genesis及head保持。截图已目视，设置页ready；没有安装、启用、导入、模型或Source请求。
- 原custody SHA256 `d1047447289a20739c00586c4716f24550e31b725cce59b136753c4295c2bec2` 前后不变。Main32940/launcher37440退出0、无强清/owned=[]/锁false；准备入口非录制模式，未提供完整native shutdown日志证明，不冒整套E2E通过。
- 同包允许多个installId，幂等依赖原requestKey/requestId；当前库存无材料不能排除原accepted/in-flight。原安装缺ID仍unknown，没有重发或新造ID替代，后续新尝试须明确接受专用环境重复风险。43B Import与订单5997尚未完成。

## 2026-10-28：用户要求不续接旧请求

- 对“是否保留旧请求unknown并单次新安装”的问题，真人自定义回答“不保留旧请求”。实施解释为不再续接旧安装、在原全权修复范围内对同一专用环境/同一已签名摘要新尝试一次；不将其改写成旧请求已撤销或已证明未受理，也不声称真人逐字段确认JSON。
- 原失败留作历史事实，不删除证据或改写unknown；显式decision记录绑定原custody SHA、包/transport摘要及已完成现场只读回执。新增一次marker后的安装仍按正常UI/原回执/单次请求验收，无自动重复，不扩信任/权限，不改timeout或资源cap。实现及实跑另记，当前5997仍未完成。

## 2026-10-28：新尝试越过崩溃点，失败于上传超时

- 冻结后完整 `static-all-1793123415977484200` **exit0/16.04秒**，输入稳定。真实单项 `licensed-current-targets-1793123432410781900` **0 passed/1 failed/exit1**，场景180秒超时、整轮230.41秒；UI末态为上传 `105,381,888/498,119,998` 字节，未取得安装 operation。不是订单计算失败，也不把未观察到安装当未受理证明。
- 本次未在原整包摘要处崩溃，已实际收到多个upload chunk HTTP200；约184–206ms/128KiB。峰值Job提交 `1,721,937,920` 字节，未强清、owned=[]、锁false、输入稳定；OpenClaw40296/hash03164c7a同身份start→settle graceful/exit0，nativeShutdownProved=true，不覆盖场景失败。保留maxFailures worker error、原timeout、DOMclosed以及留证/观察器清理AggregateError。
- 原custody现11事件：原8事件逐字节保留，再append一次decision marker、一次新install attempt、先fsync的blocked。当前SHA `11bfa130bcc5cdfbb2f50222b1eef133d7773da6fe9e9187ef34af62affa6f59`；两次install均无原operation ID。单次新尝试已消费，不删除marker、不盲重发、不复用decision授权第二次。
- 既有加载器允许Stored/Deflate；只读流式压缩测量exit0，原包各成员摘要不变、Deflate level6的payload共 `136,805,442` 字节，未写新包。现有吞吐下仍不足以证明3分钟完整安装，暂不改producer/parser/transport。两次文件sync/两次SQL事务只是候选，没有阶段计时不归因；临时计时代码零编辑。43B Import与5997仍未完成。

## 2026-10-28：上传成本的无业务副作用对照

- 同run原trace结构化解析：57条network均file静态资源，资源仅CSS/SVG；未记录原transferId、begin/chunk receipt或World requestId。api-client UUID不是World requestId。769条上传时间窗口hostapi:fetch完成中位190ms/P95 205ms，但无command kind，不能逐条标记upload_chunk；上传前8条明确read耗时32–149ms，不能断所有World请求固定200ms。原trace SHA `1a1634f2fe512e47bff08291424fdd66a0cc5b46b7a3ca0e38c72315f4f2089a`。
- 自有临时目录20次128KiB写入/两次fsync，中位0.090/0.444/0.331ms，文件核验后仅清理该临时目录；未访问App/DB。不是生产ACL/blob/SQL阶段测量，不能据此排除生产fsync或归因COMMIT/TCP。
- 实际protocol rlib的独立调用：`.scratch/world-codec-measure-1793125539685085100` build0/run0，128KiB数组JSON468291B、11次decode中位102.546ms/encode22.915ms。wire/api/ids源码与r21封印相同。仅测量调用方opt-level2的对照 `.scratch/world-codec-optimized-measure-1793125693635682000` build0/run0，同一库未变，decode42.539ms/encode4.403ms；说明debug泛型成本显著，不是完整请求的阶段分解，也不证明订单或安装恢复。首次测量器因缺host proc-macro依赖搜索路径E0463编译失败，没跑测量，失败保留。
- 未改生产parser、安全校验、Cargo profile、chunk、durability、180秒或2GiB，不为验收调参洗绿；无临时uploads.rs diff。原上传缺公开恢复身份、单次新尝试已耗尽，未换ZIP/新decision或再次提交安装。独立事实归档见该run的 `upload-blocker-evidence.json`；安装、43B和5997仍未完成。

## 2026-10-27：r2 桌面回归与后继修复

本节使用 `world-e2e-desktop-20261027-r2-8903-shadow`，JS为 `build-all-1793048903890392300`（exit0、源稳定、346工件逐文件独核相等）；Host/world-pack/oracle仍为a6808f4c同批，CLI/app-server非本轮源码构建。后继Provider dirty和Task Calls解码修复不在r2内，不能称运行了最新全部源码。

- `licensed-current-targets-1793049533622464000`：**1 passed / 1 failed / 4未达 / exit1**。custom空key拒绝通过；local免key账号、无stored key与单模型exact回读已通过，重复模型因产品dirty漏计导致Save/Discard消失，完整case失败。精确自有账号/模型已清理。输入稳定、无强清/owned=[]/锁false，OpenClaw21372/hashf2d74727 graceful0。
- `licensed-current-targets-1793049712955672000`：**3 passed / 1 failed / exit1**。环境status/readiness两例及Cron正常UI创建/刷新/开关/编辑/精确删除通过。Cron以Renderer同一时区冻结当前+2年date/time/ISO，遵守native十年上限；历史422不追溯唯一归因。Agent保存已越过原revision冲突，后继断言遗漏native固定gateway/nodes deny；仅Question改为精确两项，保完整equals及继承恢复，未改安全策略。输入稳定、91.34秒、无强清/owned=[]/锁false，OpenClaw31524/hash4684a61c graceful0。
- `licensed-current-targets-1793050082492977800`：**2 passed / 1 failed / 3未达 / exit1**。Chat就绪与独立Agent workspace预览通过；PNG仅发送一次，新增完整identity核对已过，但首次公开sessions.load非成功，尚未证明历史持久化；未重发。公开turn/代理/Agent未达。输入稳定、81.81秒、无强清/owned=[]/锁false，Main34540退出0，OpenClaw30308/hash6a9693d8 graceful0；maxFailures停止报告仍保留。
- `integration-all-1793049634501655500`：**exit0**，目标lint、Renderer/Electron tsc、环境39+边界2共41unit与E2E检查全部0。边界unit按当前HEAD历史证据同步显式175exports/traceEnabled/9逐名World invoke，仍严格相等，不删生产能力。integration无前后输入封印，不称稳定epoch证明。
- `quality-all-1793050082669821700`：**exit0、输入稳定**，15.04秒，ESLint/tsc/135lint/64边/17结构通过；无强清/owned=[]，锁true来自同期本侧App，不是quality启动或抢锁。分项质量不替代仍被四legacy阻断的完整check。
- 后继源码已冻结Provider重复modelId计dirty及Task Calls严格14字段解码，保原校验/撤销与固定脱敏边界，尚待统一检查、新构建和真实复验。Task读取409、PNG公开历史读取、全量licensed、World非空业务和旧退役均未闭环。

## 2026-10-27：World 新工件与未授权门禁回归

以下各轮均使用独立 `world-e2e-desktop-20261027-a6808f4c-shadow`，同批 Host/world-pack/world-oracle-process 来自 `world-e2e-host-20261027-36a3b70e`；Desktop构建为 `build-all-1793046491236371700`。OpenClaw实副本只应用 owned-stdin-stop；CLI/app-server仍是既有预编译，源码T0未证。不能合并选集冒整套通过；后继环境/Provider/Agent/Cron修复尚未包含在该Desktop内。

- 原NoOp `licensed-current-targets-1793046963980500300`：**1 passed / exit0 / workerErrors=[] / 输入稳定**。同原change由r1/proposed经唯一UI Validate到r2/validated，原reason/Task/模型Source预算0与head保持，刷新全对象exact；56.71秒，无强清/owned=[]/锁false，OpenClaw24620/hashcc93e7e8 graceful/exit0。
- 九例选集 `1793047432610186800`：**2 passed / 1 failed / 6未达 / exit1**。草稿导入通过；独立新提案真正自动导航、Validate及刷新通过，不重提原NoOp。编译草稿例失败于屏外summary的Serenity可见性等待，原trace确认tab active且Playwright visible；不是产品未切tab。OpenClaw36132/hash89a55267 graceful0，不能用正常退出覆盖业务失败。
- 仅删除阻止Click自动滚动的前置isVisible等待与孤立import，保原业务断言和超时。质量 `1793047992219859100` exit0，全ESLint/tsc/135lint/64边/17结构通过。编译草稿真实复验 `1793048028872770800`：**1 passed / exit0 / workerErrors=[] / 输入稳定**，50.18秒，无强清/owned=[]/锁false，OpenClaw38364/hash23f8c932 graceful0。只证明订单Task/Function/Strategy预览、选择确认及撤销，不冒真实非空编译。
- workspace/evaluation选集 `1793047598522151500`：**6 passed / exit0 / workerErrors=[] / 输入稳定**，107.41秒，无强清/owned=[]/锁false，OpenClaw25592/hash53ced05c graceful0。含五轮六目录并发、原Task完整契约、session Operations/不存在key422及禁写门禁；评测本轮实际new-config，经原件picker、八摘要、应用内取消/重选/单次确认、同commit公开配置及离页返回。不是模型Evaluation执行。
- 同shadow未授权全套 `unlicensed-all-1793048254026166500`：**2 passed / exit0 / workerErrors=[] / 输入稳定**，24.08秒，无强清/owned=[]/锁false，Main退出0。OpenClaw settle=no_process是许可阻止启动，不作licensed graceful证明；最终登录页截图已目视。
- 完整check `static-all-1793046951641804800` 仍exit1，仅拒四legacy，不删文件或放行规则。discovery `1793046931290071700` 实际licensed53/current-pages12/unlicensed2。integration `1793047330929508500` 首因旧Chat路径失效；原位纠正两路径后 `1793048078598363600` 在Definitions读取effect同步setState的lint失败，root tsc/unit未达，修复与统一重验另记。
- 十五槽同批产包 `world-e2e-native-pack-20261027-67c8f4d10a92` 已独立核15ZIP/30pack-verify终端全0、摘要一致，未安装/信任/授能/激活，不当F52消费者闭环。非空编译/Train-Holdout/四臂Suite/真实评测发布、P→Q→R、六业务、全量licensed与旧退役仍未完成。精确read/write/manage grant不自动扩大至Execute/Publish。

## 2026-10-27：同提供商新增 GLM 聊天模型

- 真人要求新增完整 ID `workbuddy-ai/glm-5.3-flash` 并设为默认聊天模型。复用原 `.scratch/provider-setup-2026-10-24.py/.ts` 正常 UI 入口、当前 licensed 专用 Profile 与既有 WorkBuddy Local E2E 账户；不读取/提交 Key，不创建提供商，不发模型请求。启动前325份cache与原build manifest独核完全一致，未替换工件。
- 新增轮 `.scratch/provider-setup-2026-10-24-1793033618377008700/`：目标账户下唯一 GLM chat 模型公开回读成功，原 Luna/DeepSeek 模型、全部账户及默认路由不变，`completed=true`；保存仅一次，截图已目视。整轮45.65秒、exit1，原因是既有 Electron close code1；未强清、owned=[]，不把业务配置成功冒整轮正常退出。切默认及有效 main 模型的回读另记下方。
- 切默认轮 `.scratch/provider-setup-2026-10-24-1793033717258375500/`：通过正常模型分配 UI 仅保存 chat primary 一次，公开回读及页面 remount 均为 GLM；其他能力路由、账户及模型目录不变。OpenClaw main 编辑器已显示 GLM，无需另存 main；取消退出编辑器，未发送模型请求。截图已目视。整轮71.24秒、exit1，仅 close code1，未强清/owned=[]；跨启动持久回读另记。
- 跨启动轮 `.scratch/provider-setup-2026-10-24-1793033834107724400/`：启动即回读 GLM chat primary，页面 remount 与 OpenClaw main 编辑器一致，`completed=true`，未再次保存目录、默认或 main；原 Luna/DeepSeek 和其他路由/账户保留，模型请求0，截图已目视。71.22秒、exit1，仅 close code1，未强清/owned=[]，结束 fresh 锁false。仅证明当前 E2E Profile 的持久配置，不证明模型调用成功、限流解除或日常 Profile 已修改；未改产品或 E2E 业务代码。

## 2026-10-27：World 独立环境准备

用户要求将环境一并迁入。已定位非 Profile 管理员首配原件和原 Task 契约；原“缺合法管理员输入”判断已被新证据替代。独立 PG 复用原准备器，正常 UI 保存新连接、导入管理员原件与业务输入，不复制日常 Profile/许可/模型秘密，不把测试接到日常数据库。正式 archive 仅支持 same-storage restore，storage transfer 会切走原 active，因此本轮选择独立首配与原输入重放，不声称复制全部历史账本。准备脚本复用 UseElectron 与原受管 carrier，secret 阶段禁 trace/raw console；共享 picker 仅操作归属自有 Main 精确 HWND 的窗口，重核进程身份及原摘要。分项 quality `.scratch/e2e-acceptance-2026-10-24-quality-all-1793031870823889600/` exit0、14.04秒、输入稳定、无强清/owned=[]；不代表初始化或业务验收通过，实际迁入结果如下。

- 独立 PG 已完成：新 licensed 根、1563 个 runtime 文件与可信 ZIP 逐文件一致、最小 runtime role、SCRAM/loopback、ACL 及精确进程归属通过；回执 `w16-licensed-persistent-pg-20261027-r5.result.json` 与 `w16-licensed-persistent-pg-20261027-independent.json`。未复制日常 DB/schema/凭据，PG 保持运行。
- UI 准备 `.scratch/e2e-acceptance-2026-10-24-world-setup-all-1793032696645313000/` **exit1**：真实许可有效，storageStatus 未配置；设置页截图已目视，存储表单可见，但 `getByLabel('配置用途')` 45 秒未定位。保存/管理员导入/Task 登记均未尝试，模型与 Source 请求0，不能称环境迁入成功。整轮115.87秒、输入稳定、未强清、owned=[]/锁false；Electron close code1 独立保留。
- 最终分项 quality `1793032423144321900` exit0、14.54秒、输入稳定；完整 `check:e2e` `1793032076503113400` exit1，仍拒四份受控 legacy 文件，未删文件或改规则。325 份 cache 工件与原 build manifest 独核一致，未替换 native/cache。
- 修正准备入口定位：包住原生 select 的 label 文本包含全部 option，Playwright exact getByLabel 不只匹配标题；改为精确标题所处 label 下的 select，不改产品、等待时间或断言。quality `1793034285322398400` exit0、14.54秒；完整static `1793034311776807800` exit1、2.51秒，仍仅四legacy，均输入稳定。原专用PG PID/creation/exe/data/loopback fresh独核一致，无重建/启停。
- 同库UI轮 `.scratch/e2e-acceptance-2026-10-24-world-setup-all-1793034338269696000/`：**新连接保存已确认**，Main新生成 initialStorageId `a8520934-542d-40e8-91bf-2f244f197faf`；管理员按钮已点击，但自有原生文件框的 RootElement/Children 精确发现20秒未找到，未选择文件/确认首配，Task未登记。失败截图已目视，初始化按钮仍busy，尚非ready。94.31秒/exit1/输入稳定/无force/owned=[]/锁false，close code1另保留；模型/Source0，不重存已确认连接。
- 历史原始回执 `w16-task-picker-owner-chain-20261025-734db18f0a62.result.json` 及成功选择回执 `w16-task-picker-attempt-20261025-0e2947c16d83.result.json` 已证明 chooser 可跨 Electron PID，但 GW_OWNER 链精确到 Main HWND；不以 RootElement 查询未发现推断窗口未打开。共享 helper 复用该机制，由 Playwright 已持有的 BrowserWindow 取得精确 HWND，原生枚举命中后 FromHandle；保留精确 title、Main/chooser 创建时间与 executable 校验，子控件核实际 chooser PID，不操作任意 Explorer，不使用全局输入。PowerShell AST 与 C# 编译通过（未执行窗口枚举或 UI）；quality `1793035616165638800` exit0/14.54秒，ESLint、tsc、135lint/64边/17结构例通过；完整static `1793035631299831100` exit1/2.01秒仍仅四legacy，均输入稳定/无force/owned=[]/锁false。真实同库复验另记。
- owner-chain 真实轮 `1793035660887108100`：发现与所有权核验已通过，推进到 path-control，但 UIA descendants 未枚举精确文件名控件；未选入文件/确认，连接未重存、模型/Source0。90.8秒/exit1/输入稳定/无force/owned=[]/锁false，close1独立保留。随后仅将文件分支改为既有成功 helper 的 Win32 Edit1148/唯一 Button1：精确路径消息写入并回读，按钮核PID、直接父窗和Open标题后单次 WM_COMMAND；不加入UIA失败后的备用路径，目录分支仍为原ValuePattern。脚本AST/C#编译通过；quality `1793035994492447400` exit0/14.54秒，全ESLint/tsc/135lint/64边/17结构通过；完整static `1793036009637092000` exit1/2.01秒仍四legacy，均稳定/无force/owned=[]/锁false。
- Win32控件同库轮 `1793036017264573000`：已通过精确picker发现、路径写入/回读和单次Open通知，停在 import-confirmation，未找到精确初始化确认框；不能以picker关闭推断产品已接收原件或初始化已提交。74.75秒/exit1/输入稳定/无force/owned=[]/锁false，连接未重存、Task未登记、模型/Source0，close1独立失败。真人同时提供Windows“位置不可用：e2e/.profiles/licensed/Desktop”截图；只读核实该Desktop目录不存在，launch已将USERPROFILE指向专用根但只准备AppData/XDG/tmp等目录。这是已证的隔离环境目录遗漏，不是日常桌面丢失；尚未证明它解释全部确认框问题。后继已在现有launch目录准备列表补建专用空Desktop，真实启动后只读确认存在且为空；不复制真实桌面或改系统配置。quality `1793036487412775400` exit0/15.04秒，全ESLint/tsc/135lint/64边/17结构通过；完整static `1793036503114790300` exit1/2.01秒仍仅四legacy，均稳定/无force/owned=[]/锁false。首配复验 `1793036509970876600` 在进入World前的gateway/public session catalog等待180秒失败；storage保存、管理员导入和Task登记均未尝试，模型/Source0，不能据此判断Desktop弹窗是否已消除。185.09秒/exit1/输入稳定/无force/owned=[]/锁false，ownerClosed=true，exit.json明确Main28692退出0/signal=null，不套用旧close1，也不推断本轮全部native正常退出。截图实为本地进入后的新对话页，未到World。已交还licensed并冻结共享helper/全部E2E指纹输入；无变化输入不重跑，另只读核World准备是否真实依赖peer catalog，其结论不冒gateway已修。
- 依赖查证已闭合：正常World首配await的是Host control，public查询经过World自己的ready/授权，不经OpenClaw session catalog。仅在独立world-setup入口将错层等待替换为既有 `/api/runtime-host/status` 的有界只读等待，必须HTTP200且两个lifecycle均ready（不接受503 fallback中的同名字字段）；保留许可、UI准入、原配置/commit、首配确认、World ready及原Task exact回读，不改公共fixture/peer就绪断言。quality `1793037294289807600` exit0/14.04秒，全ESLint/tsc/135lint/64边/17结构通过；完整static `1793037308895996500` exit1/2.01秒仍四legacy，均稳定/无force/owned=[]/锁false。真实轮 `1793037316727502400` 已通过Host HTTP200+ready、进入World settings和picker，停在import-confirmation精确确认框未发现；49.66秒/exit1/输入稳定/无force/owned=[]/锁false，Main38296 exit1，未重存连接/未登记Task/模型Source0。Desktop缺失不是全部确认框失败的充分解释，不宣称首配已接收。随后仅补既有helper失败时的owned窗口安全观察：exact Main HWND owner链内最多16窗，只记HWND/PID、class类别及title白名单类别，不记原始标题/控件文本/路径/账号树、不增加动作或fallback；AST/C#编译通过。quality `1793037620945946400` exit0/14.03秒，全ESLint/tsc/135lint/64边/17结构通过，完整static `1793037635561096800` exit1/2.01秒仍四legacy，均稳定/无force/owned=[]/锁false；诊断轮 `1793037655296723300` 为49.66秒/exit1/稳定/无force/owned=[]/锁false，Main37496 exit1；安全观察确有owned confirmation。逐行对应实际script line212后，更正此前“未找到确认框”的过粗表述：确认框发现和World/commit/权限摘要全部核验已过，实际失败为确认按钮Count/IsEnabled检查，未点击确认，尚无初始化提交或Task登记。此前731/601轮同名错误不单凭阶段标签推断发现失败。随后仅增加该精确确认框内UIA/Win32按钮类别/id/enabled脱敏对照，不保存raw name，不改变动作；AST/C#编译通过，quality `1793037966528233400` exit0/14.04秒，完整static `1793037981141985000` exit1/2.01秒仍四legacy，均稳定/无force/owned=[]/锁false。按钮诊断 `1793037989849302900`：49.66秒/exit1/稳定/无force/owned=[]/锁false；同一exact confirmation内UIA按钮为none，但Win32有唯一expected enabled按钮与cancel（ID均0），摘要全过，未点击初始化。根因归测试按钮发现机制，不是已证产品未出确认框；仅将确认动作替换为精确native Button文字/唯一HWND、PID和原摘要核验后的单次BM_CLICK，删除该动作旧UIA路径，不增加fallback或全局输入。AST/C#编译和diff check通过；quality `1793038218400302300` exit0/14.04秒，完整static `1793038233006224900` exit1/2.01秒仍四legacy，均稳定/无force/owned=[]/锁false。修复真实轮 `1793038243004875700` 已完成native确认：页面明确原World/commit初始化提交已确认，但状态读取未完成，脚本只等理想成功文案130秒而超时；不再归因picker，不重复首配。179.57秒/exit1/稳定/无force/owned=[]/锁false，Main36040 exit1独立保留，Task未登记，模型Source0。跨启动仅readback轮 `1793038677844886800` 由正常UI打开原世界，heading和public discover精确确认local/personal ready、revision1/incarnation1、scope1，bindingNode/externalUse0；未保存连接/初始化/登记Task，原Task exact未得到，不能称整套准备完成。47.14秒/exit1/稳定/无force/owned=[]/锁false，Main39852 exit1独立保留；两轮截图已目视。后继仅在原准备器增加task续接阶段：打开既有世界，先公开精确读取原Task，只有null才经原UI登记，不重提初始化或连接，不新建owner/脚本。初始确认后读取未完成的产品原因仍另查，不以跨启动ready冒该分支已修或gateway已恢复。
- task续接静态：quality `1793038884353625200` exit0/15.05秒，全src ESLint、tsc（包含world-setup）、135lint/64边/17结构通过；完整static `1793038899741708500` exit1/2.51秒仍精确四legacy。均输入稳定/无force/owned=[]/锁false，未放宽治理。真实task轮 `1793038914753349100`：原Task公开回读为absent后，经正常UI载入原件并单次登记，完整契约（含budget可空字段规范化）exact一致，原ID/revision1及模型Source预算0不变，`completed=true`；无连接或初始化提交。World仍ready/r1/incarnation1/scope1，bindingNode/externalUse0。截图已目视，47.15秒/exit1仅为Main25516 close1，输入稳定/无force/owned=[]/锁false；不是整轮通过，尚未证明Task跨启动回读、完整业务或正常native退出。
- 已有ready新前提后的首例 `1793039042350455300` 实际执行22.1秒：原追踪及Serenity活动确认Function导入、换批、移除和禁用提交断言均过，未提交World命令；例失败在自有草稿退出15秒。源码与追踪交叉核实：移除后页面在底部，Serenity `isVisible` 比Playwright另核viewport命中；canvas标签不在视口，Check走空分支、根本没有发点击。不是产品切tab失败。只将清理条件由标签isVisible改为authoringPanels.count()>0，保正常Click自动滚动和三个卸载断言，不改产品/断言/timeout。整轮89.83秒/exit1/稳定/无force/owned=[]/锁false，Main close1另保留，OpenClaw40692只有shutdown start无settle；截图已目视，不冒该例通过。修复质量 `1793039426806177800` exit0/14.54秒，全ESLint/tsc/135lint/64边/17结构通过；完整static `1793039441670595800` exit1/2.01秒仍四legacy，均稳定/无force/owned=[]/锁false，真实复验另记。

- 修复后真实首例 `1793039498814879100`：**1 passed，6.1秒**，覆盖真实ready世界的Function导入、换批、移除、禁用提交及草稿三项卸载；最终截图已目视，关系画布active且无作者草稿。未提交World业务命令，模型/Source0。整轮73.78秒/exit1，唯一失败边界为worker teardown的Main35988/launcher41016 close1；OpenClaw39388/hash307c2914仅shutdown start，无settle，nativeShutdownProved=false。输入稳定、2GiB整树硬限、峰值1,789,587,456B、carrier未强清/owned=[]/锁false；不以case通过冒整轮或完整World通过。第二例仍缺真实非空active编译基线，未空跑。只读shutdown链已定位到Host等待OpenClaw owner.confirm_shutdown，内部stop确认后再等supervisor shutdown；现有日志不能区分两段，也不能继续套用前序peer drain或认定OpenClaw内部唯一根因。

- 原readback阶段 `1793040061896396400` 跨启动确认完整原Task exact：`manual-noop-prefix-20261025-81b7c54e/r1`、模型/Source预算0，World仍local/personal ready/r1/incarnation1；storage/initial/Task提交标记均false，未重放mutation。设置页截图已目视。46.65秒/exit1，仅strict close1；输入稳定、2GiB整树上限/峰1,103,880,192B、carrier无force/owned=[]/锁false，`completed=true`不冒整轮通过。原Task持久承接现已证明，非空编译基线和完整World仍未验。

## 2026-10-27：独立 NoOp 写链迁入八层 E2E

只扩原World六测试叶，复用Fixture已注入的WorldAuthoring与UseElectron，不加owner或后台mutation。正常UI打开World、选择公开exact回读的原Task，明确确认真实空genesis编译选择，唯一reason的新NoOp单次送审、单次Validate、刷新后同ID完整回读；保留ledger，不发布或删历史，未知不重发。独立核五份World页面/store源码与原cache build source-before逐hash一致。后端当前源码证明此空定义/无Source分支只走结构及依据重核，不调用执行侧Schema/Compiler；不能把真正编译的Execute/匹配包前提误套全部NoOp，也不把NoOp当真实非空业务。

新输入质量 `1793041200770167900` exit0/14.04秒，全src ESLint/tsc/135lint/64边/17结构通过；完整 `pnpm run check:e2e` `1793041200929766800` exit1/2.01秒，仍精确拒四legacy，未删旧文件或改规则。discovery `1793041225937584900` exit0/7.02秒，licensed46/current-pages12/unlicensed2/errors=[]；只为新增独立NoOp例同步原scratch发现数45→46。三轮输入稳定/无force/owned=[]/锁false，均不算真实业务通过；真实单例另记。

真实单例 `1793041265920491900` **失败**：case21.7秒，原Task选择成功后，编译fieldset的Serenity isVisible等待15秒超时；28次底层Playwright isVisible均true，SDK另做viewport命中检查。同轮任务选择后的画面已目视，编译区在视口下方；cleanup正常点击关系画布并完成三项卸载，最终截图已目视。没有送审/Validate点击、World业务mutation或模型/Source调用。整轮89.32秒/exit1，原始等待错误与worker strict close1同时保留；Main36564/launcher40780 code1，OpenClaw41952/hasha475d09d只有shutdown start，nativeShutdownProved=false。154文件manifest与三检查轮一致，规范化SHA256 `f8cd70b013ccb98c43b0d7cc1ce408dbe0dcbef2e0060c48ec7a199f1b05b279`；输入稳定/2GiB硬限峰1,775,988,736B/无force/owned=[]/锁false。仅将两处相同编译区等待改为目标绑定锁isEnabled，保正常UI操作、原15秒和全部业务断言，不改产品或公共fixture；复验另记。

等待修正后的质量 `1793041985722721500` exit0/14.04秒，全src ESLint/tsc/135lint/64边/17结构通过；完整 `pnpm run check:e2e` `1793041985898840000` exit1/2.01秒，仍精确拒上述四legacy，未删文件或改规则。两轮输入稳定、1GiB硬限、无force/owned=[]/锁false；原scratch runner同时将all选集预期数45同步46，与已发现新增NoOp一致，不改变覆盖或成功条件。真实单例由原line48入口另记。

真实复验 `1793042019349989100` **失败**：case52.0秒，已通过原Task、空编译选择与确认，送交审核单次点击完成，随后等待审核页heading45秒超时；Validate未点击。送审后同轮画面已目视，页面回关系画布并显示“已保存”，日志有World命令HTTP200和changed提示，但HTTP200/文案不是exact提交回执，原理由 `E2E independent NoOp f32dee60-6dc5-4ca8-86c1-31c899c3da71` 先仅公开核回，不重复提交。源码链显示hint的invalidate将description清空，World ready条件卸载Definitions/作者组件；作者version递增，结果返回后不再导航，和实测时序一致，原提交仍须回读。整轮118.93秒/exit1，Main39620/launcher39856 close1与原等待错误均保留；OpenClaw41792/hashadd71a8e只有start/nativeShutdownProved=false。输入稳定/2GiB硬限峰1,794,953,216B/无force/owned=[]/锁false；不把可见性修正成功冒NoOp闭环通过。仅原readback准备入口增加精确原reason的可选只读查询及正常UI查看，不登记/提案/Validate/发布。

原提案只读入口质量 `1793042548002846100` exit0/14.04秒，全ESLint/tsc/135lint/64边/17结构；完整static `1793042548180920500` exit1/2.01秒仍精确四legacy。真实readback `1793042620406930300` 跨启动公开changes与exact change**全对象一致**：`change-100cf29ebf3bf59fa41e7977463e6a95160d76661ee940e37532bd1a4d438519/r1/proposed`，仅原reason的no_op、空evidence/cases、genesis依据，证明201轮单次提案已持久。之后正常UI导航审核页时综合刷新出现 `world.commit_indeterminate / recover / store-9000-2`，回执要求按原commit `0d6268a5-8e17-4184-9323-ffca8b39db38` 核对，列表未加载、精确按钮45秒超时；未点击Validate。截图已目视，不能把原提案exact当该新commit已确认。91.79秒/exit1，completed=false，storage/initial/Task提交均false、模型/Source0；Main close1独立保留，输入稳定/2GiB上限峰1,265,618,944B/无force/owned=[]/锁false。当前产品UI导航/综合刷新未闭，不再重跑新NoOp绕过旧提交，亦不以只读准备入口冒八层业务通过。

2026-10-27 只读事务边界复核：综合刷新先discover再并发六目录，共享error不能定位为changes单项失败。当前源码中这些查询与exact change均经事务，且每次新建UUID CommitId；262轮的 `0d6268a5-8e17-4184-9323-ffca8b39db38` 不是201轮提案提交身份。commit_indeterminate也可能在acquire、未决fence、取连接或事务开始阶段产生，不能据此证明已发送COMMIT或推断回滚。普通公面无按commitId回读入口，页面恢复提示不等恢复已执行，OperationKey不可猜或替代。current native source-T0仍未证；仅继续核当轮已有安全诊断，不重启或重提。详[问题09](../../.scratch/world-implementation-2026-10-21/issues/09-authoring-result-unmount-and-review-readback.md)。

262轮现成安全诊断已取得：仅在专用licensed主日志的原UTC启动/退出窗口内提取精确编号，`19:24:01.727Z store-9000-2/commit_indeterminate/recover → store-9000-1/commit_indeterminate/recover`；该窗口仅1条Store诊断，未附postgres/pool/io/timeout原因，内层无独立emit。白名单证据保存在原run `diagnostic-store-9000-2.json`，未复制raw日志、起App或执行SQL/mutation。未观察具体子查询、竞争事务身份及其终态，不冒提交或回滚结论。

Store源码分支进一步收敛：当前transact的pending-fence拒绝直接匹配上述两层无底层cause结构，acquire/连接/事务开始/COMMIT失败的cause形态不同。正常COMMIT调用前也被写入同一indeterminate map，直到成功/可证中止后清除，因此存在并发查询撞正常在途条目的错误拒绝窗口。此为当前源码机制缺陷，不等于已证明262竞争条目当时正常在途；具体竞争身份/终态及native source-T0仍缺。诊断停止于此，不重跑、不前端串行洗绿、不改Store或原Task；原NoOp仍r1/proposed、Validate未执行，完整验收未完成。

## 2026-10-26：World 手工建模用例

按用户要求复用现有 licensed 专用 Profile、单 Electron/worker 与八层框架，新增 `licensed/world-authoring.spec.ts` 两例。只经真实 UI 打开 `local/personal`，验证导入预览/换批/移除，以及已有 Task 下新 Function 可选与非空既有编译基线确认失效；不提交 World 命令、不执行模型或 Source。没有使用日常 Profile、复制许可或改产品放行。上传使用 Ability 的原始 file input，生命周期仍由原 Fixture 拥有。

- cache 复用 `.scratch/e2e-acceptance-2026-10-24-build-all-1793021301024988500/`：主代理独核全部 cache 工件与该 build manifest 一致，World 的 46 份页面/store/Main/type 输入未变；其他会话后继 Chat 文案及新插件化源码不在本轮 cache 内，native source-T0 仍未证，不拼成全应用当前源码验收。
- 首轮 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1793025809507680900/`：许可 `granted/cache/valid=true`；公共 Fixture 的就绪等待在场景执行前结束，整轮 exit1、首例0ms、第二例未达。日志末态 Gateway starting、ready=false、transport disconnected，healthz200/readyz503；Host ready 已耗约18秒，不能仅据45秒总观察断言原生启动故障。Fixture finally 的 close code1 掩盖了原始setup失败，随后仅在测试层保留两类错误，不放宽ready或退出条件。
- 保错后复验 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1793026325136232400/`：实际进入 World 模型与规则页，4.3秒内精确断言失败 `status:null / errors:[世界数据库尚未配置。]`，第二例因maxFailures1未达。失败截图已目视；没有导入定义或提交业务命令。整轮exit1、78.3秒、输入稳定、未被carrier强清、owned=[]/锁释放；原生shutdown仅start、退出code1，不能据清空进程判正常退出。
- 用户明确要求“3分钟超时时间”：启动ready观察改180秒，worker资源预算270秒，覆盖额外App启动与退出余量；业务case仍180秒，提前ready就继续，不固定sleep。与直接业务交互使用的默认45秒区分，未改业务断言或忽略原生退出失败。三分钟轮 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1793026580471270400/` 提前就绪并实际执行首例，仍在4.4秒报同一数据库未配置；79.81秒整轮exit1、第二例未达、输入稳定、owned=[]，退出code1及原生未正常退出仍保留。用户同时指出停留登录页，已证 Fixture 在正常本地进入之前等待runtime；后继调整为 licensed Fixture 先点击真实“本地进入”并等main可见，再等runtime，不写auth状态或绕许可。顺序修正后最终质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1793026823093768400/` exit0/输入稳定，ESLint、tsc、135lint/64层间边/17结构例通过。真实run `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1793026871072682600/` 已先本地进入再等待运行时，首例实际执行5.4秒，截图再次确认进入World模型与规则并报数据库未配置；两例0通过/1失败/1未达，80.8秒整轮exit1、输入稳定、carrier未强清/owned=[]/锁释放。原生shutdown仅start、退出code1仍失败，不将该阻塞冒已验证导入。最终完整static `.scratch/e2e-acceptance-2026-10-24-static-all-1793026893730470200/` exit1仍仅拒四legacy文件；当时profileLockPresent=true是同一时段本侧真实run持锁，不是static启动App或失败遗留锁。最终已释放Profile供另一会话接续，本侧不继续启动或配置数据库。
- 该最终测试源码质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1793026534445718100/` exit0：全src ESLint、tsc、135真实lint样例/64层间边/17结构例通过；14.54秒、输入稳定、未强清、owned=[]。完整 `check:e2e` `.scratch/e2e-acceptance-2026-10-24-static-all-1793026569905587500/` 仍exit1，仅拒四份受控legacy文件，未删旧文件或改规则洗绿，分项质量不冒完整门禁通过。

- 后继要求整套验收后的原入口复验 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1793029915440719600/`：首例5.2秒仍精确报数据库未配置，0通过/1失败/1未达；未上传定义或提交World业务/模型请求。整轮79.79秒/exit1/无carrier强清/owned=[]/结束锁false，退出仍code1且OpenClaw只有start无settle。`testInputsUnchanged=false`，前后manifest独算变化为peer的9个Matcha/Agent测试叶，World六叶及公共fixture未变，不冒稳定验收。完整static `.scratch/e2e-acceptance-2026-10-24-static-all-1793029741426063600/` 2.51秒/exit1/输入稳定，仍拒四legacy路径。用户质疑之前通过为何迁E2E失败，已明确此前normal的NoOp/身份恢复成绩不变，漏承接专用Profile的DB/管理员首配是验收环境遗漏，不是已证功能回归；缺合法准备输入，不复制normal凭据/身份，停止无变化输入的重复运行。Profile已交还。详[环境承接问题](../../.scratch/world-implementation-2026-10-21/issues/08-e2e-world-environment-precondition.md)。

## 2026-10-26：恢复其余专用 Profile 验证

- 用户纠正此前无证据暂停：没有确认任何实际冲突，不能将另一会话的可能性提醒作为持续暂停已授权 E2E 的依据。原暂停记录保留，本侧继续专用 Profile，不操作日常实例或共享 native 工件。
- 恢复后的模板目录/Subagents选集 `b0jal64rh` 在启动前被真实排他锁拒绝：`Dedicated profile is locked; no tests launched`，exit1，无应用或业务提交。随后另一会话明确正在同一专用 Profile 执行 World 并约定释放通知；只串行该资源，不抢锁、不自动删锁，不将锁拒绝算业务失败。前提核对与其他合法工作继续。
- 另一会话独占修改 fixture / UseSessionCapabilities / UseElectron 的启动观察与保错；其结果不计入本侧。后继以实际源码、启动工件与独立回执验收，不沿用旧启动预算的质量指纹。纠偏案例见[协调判断记录](../../.scratch/electron-e2e-governance/issues/12-unproven-profile-conflict-pause.md)。其最后一次复验结束后明确释放 Profile、冻结三测试叶，本侧接续原选集，不参与 World 数据库配置。
- 追加 World 两例后，第一次 discovery `.scratch/e2e-acceptance-2026-10-24-discovery-all-1793026952368667900/` 实际发现44例、errors=[]，因 scratch runner 仍期待42而 exit1；无App启动。仅同步 runner 的 licensed 总数42→44，不改发现配置或减少场景。后继 `.scratch/e2e-acceptance-2026-10-24-discovery-all-1793027030694123300/` **exit0、输入稳定**，licensed44/current-pages12/unlicensed2，8.53秒、未强清、owned=[]；发现不算业务验收。
- 公共启动调整后，本侧独立质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1793027030478400700/` **exit0、输入稳定**：全src ESLint、tsc、135 lint/64层间边/17结构样例通过，16.55秒、整树1GiB硬限、峰值655,699,968B、未强清、owned=[]。完整 `check:e2e` `.scratch/e2e-acceptance-2026-10-24-static-all-1793027030900627200/` 仍 **exit1**，只拒四份受控旧文件，2.52秒、输入稳定；后继链短路，不拼为完整门禁通过。三轮147文件输入manifest实算完全相同。
- 当前cache与该build的325份工件一致；源码抽核738份Chat/Agent/Teams相关文件，仅 `ChatWorkspace.tsx` 与 `ChatOffline.tsx` 后继变化。实际结果绑定上述cache，不宣称覆盖这些后继源码。当前进程没有提供 `TEAM_LIFECYCLE_SKILL_ROOT`，两项可信Team流程缺操作者已审查包前提，不自行造包或安装。渠道控制仍需现成唯一飞书沙箱，图片两例受当前模型不支持图片的既定前提限制，不换模型跑绿。
- 接续两例 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1793027042700182300/`：**1 passed / 1 failed / exit1、输入稳定**。模板目录/未知详情精确拒绝通过；独立 Agent 配置例约1.2分钟失败，finally 的 OpenClaw management selected=false 覆盖原错，自有 Agent 尚未删除，正在只读核同轮事件，不重发创建或保存。Main41280、专用licensed Profile/cache，实际Host SHA-256 `4442f1f5edf1f7e70af73ddf5905fe7960b6f4044b227d89de14856c40933987`，不沿旧2eb6工件成绩。本侧已逐字节独核325份cache工件与既有build `1793021301024988500` manifest完全一致；只证明该桌面构建身份，native source-T0仍未证，不宣称后继所有生产源码已在cache内。147.55秒、峰值1,551,650,816B、未强清/owned=[]/锁释放；OpenClaw PID32/hash93eae42f仅shutdown start，close code1，原生正常退出仍未证。同轮已核原错为工具保存 staleRevision：技能已updated，但工具仍inheritsDefaultTools/null，不能改成成功预期；reload/恢复未达，删除未提交。详见[配置保存问题](../../.scratch/electron-e2e-governance/issues/13-subagent-tool-save-stale-revision.md)。
- 文本会话单例 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1793027267771702500/`：**0 passed / 1 failed / exit1、输入稳定**，51.7秒case；finally 的owned run清理8秒settle超时覆盖原错，正在核同轮公开终态，不重发或盲删。截图真实显示用户短文本而无assistant结果，不以消息出现冒充完成。Main40248、Host与上一轮相同，129.01秒、峰值1,763,647,488B、未强清/owned=[]/锁释放；OpenClaw36456/hashb6eb4292仅shutdown start，退出code1仍失败。同轮核实只有第一轮短文本的一次send；原错为30秒没有final，第二轮/Stop未达。cleanup唯一abort HTTP200/succeeded后，同身份runtime为interrupted/activeRunId=null但仍无assistantTurn，未满足清理终态，不改成成功。尚无模型限流或具体native根因证据，详见[首轮无终态](../../.scratch/electron-e2e-governance/issues/14-session-first-turn-without-final.md)。
- 两个Scenario已沿既有failures/AggregateError保主错及cleanup错误，不改业务动作、结果断言、超时或产品。修后质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1793027561625030700/` **exit0、输入稳定**，全src ESLint/tsc/135 lint/64边/17结构样例通过，15.04秒、峰值669,724,672B、未强清/owned=[]。尚未以真实重跑覆盖这两处保错修改，未知副作用不为验证保错而重放。完整 `check:e2e` 再验 `.scratch/e2e-acceptance-2026-10-24-static-all-1793027756730672500/` exit1，仍只拒四份受控旧文件，2.51秒、输入稳定、未强清/owned=[]；当时另一独立Matcha选集正在运行，profileLockPresent=true不归给该静态检查或当成残锁。该质量/完整静态/Matcha轮的147文件manifest实算一致。
- Matcha history 单例 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1793027718374981500/`：**0 passed / 1 failed / exit1、输入稳定**，48.2秒case。公开创建精确identity成功，但普通UI目录45秒未显示该identity，停在OpenMatchaHistory；文本发送、历史导出、native restart均未执行，不归因模型限流。123.96秒、峰值1,584,250,880B、未强清/owned=[]/锁释放；Main41648、同Host4442工件，OpenClaw41504/hashde5b06f5仍仅shutdown start，退出code1。后继核实测试前置错误：目录正常隐藏无label/消息/activity/run的空会话，打开switchboard并不刷新目录；目录跨runtime聚合，不能归为OpenClaw过滤Matcha。对应三份源码与cache build输入hash完全一致；同轮缺创建后、删除前catalog，不推断native漏列。精确自有会话唯一delete成功，后catalog确认消失。正在六文件内分离公开create边界与真正UI新draft发送旅程，尚未复验；详见[空会话前置问题](../../.scratch/electron-e2e-governance/issues/15-matcha-history-empty-session-ui-precondition.md)。随后Profile交还另一会话做其已协调的模型配置，本侧不代改或计入该成绩。
- 按discovery与当前页面各原始run的file/title/result重新计算：原42例中33个不同case已实际尝试、9个尚未尝试；另增两项World不计本侧进度。剩余为渠道控制、Chat PNG、Ollama正向、环境readiness、Cron手动执行、公开文本+PNG、非法TeamSkill UI及两项可信Team流程。尝试数不是通过数，更不是完整suite；既有产品失败不盲重试，缺外部前提不伪造，旧入口保留。
- 单独补跑readiness `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1793028374011453500/`：**0 passed / 1 failed / exit1、输入稳定**，case385ms；Gateway已ready后，公开环境与ready入口仍503，environmentIsAvailable/hasBooleanValue/matchesPackageExists均false，不是启动等待不足，不改断言。74.77秒、峰值1,757,364,224B、未强清/owned=[]/锁释放；OpenClaw31280/hash2d42b800仅shutdown start，退出code1仍保留。后继只读核对：两次GET URI/方法无漂移，同轮均为IPC成功及固定unavailable错误；当前Electron decoder要求dir，而Rust status投影不含dir，backend即使200也可能被公开层转为503。桌面route与cache输入hash相同，但native source-T0未证，不能称该实跑二进制唯一根因；不补配置、延时或改测试洗绿。详见[环境/readiness不可用](../../.scratch/electron-e2e-governance/issues/16-environment-readiness-public-unavailable.md)。至此原42例34个不同case已尝试、8个尚未尝试；不与旧轮拼作全量通过。

## 2026-10-26：Matcha 两例分离与弹窗关闭判据

- Matcha 六文件已交付：独立无模型的公开create/完整identity/脱敏/精确delete例，另一个从Matcha默认Agent新draft进入、唯一composer发送的历史旅程。发送前记录全identity基线，只读catalog/window以本例唯一prompt绑定新完整identity；真实completed之后才读历史、在UI目录重开、下载Markdown、公开重启native并核同历史。未知结果、歧义或观测溢出不重发、不盲删；主错与observer/UI恢复/资源清理错误保留。不用API预建空会话作UI前提，也不删除旧公开create覆盖。
- Agent四测试叶只修三处弹窗关闭判据：新增、删除和配置保存均在提交前核精确dialog集合count=1，提交后等count=0；原45秒预算、控件定位、OpenClaw选择、Skill/模型、卡片和资源清理策略不变。未修staleRevision或路由变化，不将定位修正当产品恢复。
- 统一质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1793030200634263200/` **exit0、输入稳定**：全src ESLint、tsc、135 lint/64层间边/17结构样例通过，15.04秒、整树1GiB硬限、峰值660,176,896B、未强清/owned=[]。discovery `1793030200811095300` **exit0、输入稳定**：licensed45/current-pages12/unlicensed2，8.03秒；只因原Matcha一例拆为两例同步scratch总数44→45，不改发现配置或减少覆盖。
- 完整 `pnpm run check:e2e` `.scratch/e2e-acceptance-2026-10-24-static-all-1793030201042987000/` 仍 **exit1**，2.52秒、输入稳定，仅拒四份受控legacy文件；后继&&链未达，未删旧入口或放宽规则洗绿。三轮同一147文件manifest，规范化SHA-256 `4b3157f15e73f80a460da40e7db4ae7d085003b35f05d97ccec00b8aa21ef7a4`。分项质量与发现不算业务验收。
- 另一会话已结束具体World窗口并释放Profile，本侧接续两例实际运行；它报告本次World输入漂移保留失败，不计本侧成绩。另已读取其脱敏默认配置回执 `provider-setup-2026-10-24-1793028798552776100/result.json`：全局chat与OpenClaw main回读personal/gpt-6-luna、其他路由/账号/目录不变、模型请求0，退出code1仍失败；该回执不是本侧代改或真实文本通过，也未证明Matcha选用同模型。325份cache工件与既有build manifest独核一致，不替换native，不将旧模型轮与新轮拼为通过。
- 两例真实run `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1793030233821390200/`：**1 passed / 1 failed / exit1、输入稳定**。无模型公开create与精确清理例1.6秒通过；UI例已从Matcha新draft唯一发送，8.1秒观测exact native terminal=failed。已亲看失败截图，assistant明确显示 `Not logged in · Please run /login`；历史导出/native restart未达，不把有用户消息或failed终态当完成，不拷贝登录信息或更换认证跑绿。82.8秒、整树2GiB硬限、峰值2,133,745,664B、未强清/owned=[]/锁释放；Main3380、专用licensed user-data、既有cache及Host4442。OpenClaw27820/hash93ca8685仅shutdown start，退出code1仍失败。该轮147文件输入与上述三轮静态manifest完全相同。后继同轮trace确认唯一UI send，新identity不在baseline，exact prompt绑定后run为failed；失败终态明确后唯一精确delete HTTP200/succeeded，删后list计数0，清理成功。详见[原生登录前提](../../.scratch/electron-e2e-governance/issues/17-matcha-history-native-login-required.md)，不重发。

- 新默认配置后的OpenClaw复验 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1793030374335768300/`：**0 passed / 1 failed / exit1、输入稳定**，case51.0秒；30秒无persisted final/completed，cleanup8秒未settle。Scenario的AggregateError现同时保留两错，不再覆盖原错。已亲看截图：composer显示personal/gpt-6-luna，只有首条user文本无assistant输出；截图不等于native实际模型调用证明。第二轮UI Stop/业务删除未达，未重发。124.98秒、整树2GiB硬限、峰值1,795,862,528B、未强清/owned=[]/fresh锁false；Main7336、同cache325工件及Host4442，147文件输入与统一quality相同。OpenClaw12872/hash2ba939d8仅shutdown start，退出code1仍失败。同轮只读收口：重命名成功，只有一次首轮send，run为57d635b2-dff2-4b59-8768-ed016098a11c；主等待末态started/activeRunId为该run且无assistantTurn，唯一cleanup abort HTTP200/succeeded后末态interrupted/activeRunId=null，仍无assistantTurn，未满足settle条件；未delete，自有会话保留。117次owned load公开选中模型均为personal/gpt-6-luna，但末态errorDetail/issue均null，不能据此归因鉴权、限流或上游执行。详见[首轮无终态的本次复验](../../.scratch/electron-e2e-governance/issues/14-session-first-turn-without-final.md#2026-10-27新默认配置后的独立复验)。结束后仅交还具体Profile给另一会话的World环境准备，不参与其业务或复制任何登录资料。

## 2026-10-27：GLM 默认配置后的独立文本复验

- 已读取另一会话的脱敏跨启动回执 `provider-setup-2026-10-24-1793033834107724400/result.json`：原WorkBuddy Local E2E追加workbuddy-ai/glm-5.3-flash，原Luna/DeepSeek保留；chat primary与OpenClaw main均回读GLM，其他路由/账户未变，模型请求0，配置轮退出code1仍保留。本侧不代改模型/认证，不将配置成功当文本恢复，也不重跑缺登录前提的Matcha旅程。
- 运行前重新读取当前runner，保留另一会话新增的World准备模式及scripts指纹，不执行该模式或读取其私有输入。peer的UseElectron精确picker扩展与本侧测试叶分开；本侧独立质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1793033986893099500/` **exit0、输入稳定**：全src ESLint/tsc/135 lint/64层间边/17结构样例通过，14.04秒、整树1GiB硬限、峰值659,832,832B、未强清/owned=[]。
- 完整 `pnpm run check:e2e` `.scratch/e2e-acceptance-2026-10-24-static-all-1793034078808768200/` 仍 **exit1**，2.51秒、输入稳定，仍只拒四份受控legacy文件。此时profileLockPresent=true属于同时在途的本侧文本run，不是static启动App或遗留锁。质量、完整static及文本run启动时的154文件manifest一致，规范化SHA-256 `ca4a9c10cb5a41687b8203d732caca3095cbba0dd0afebcfbb91c16f4bcec4ab`；尚未由此宣布业务通过。cache325工件仍与既有build完全一致，native source-T0未证，不改超时、结果断言或产品。
- GLM单例 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1793034040604310400/` 已结束：**0 passed / 1 failed / exit1、输入稳定**，case45.0秒；原错已推进到第二轮UI Stop后的10秒cancelled/aborted确认超时，cleanup8秒settle超时亦完整保留。主代理亲看截图，首条exact marker已有assistant回复，第二条长文本在同会话中。同轮只读收口已证首轮唯一run=f653aff8-2146-4da1-b698-6833352fa821，匹配user/严格exact assistant final/completed/null均通过；Renderer reload后canonical与UI两条消息可见断言亦通过。第二轮唯一run=daaeffaa-49b5-4b05-b157-7f26b2179664，唯一UI Stop及abort HTTP200/succeeded；随后public phase曾cancelled/null，再interrupted/null，始终缺第二轮aborted assistantTurn。未重复abort或delete，自有会话保留。失败属于当前Stop组合断言不满足，取消合同正在只读核对，不预断产品或测试责任。详见[停止终态问题](../../.scratch/electron-e2e-governance/issues/18-session-ui-stop-terminal-contract.md)。119.47秒、整树2GiB硬限、峰值1,811,206,144B、未强清/owned=[]/fresh锁false；Main41180、同cache与Host4442，前后154文件manifest及两轮静态均一致。OpenClaw10264/hashb2c835df仅shutdown start，退出code1仍保留。自有identity为agent:main:e2e-session-lifecycle-6305349d-0605-4296-83f3-bffcba6e03e2；不重发或盲删，结束已交还Profile并解除peer脚本冻结，不将新模型配置或局部回复冒完整旅程通过。

## 2026-10-27：停止验收合同修正与独立复验

已核原生 SDK 与 abort handler：首次输出前取消不保证保存助手记录，旧测试强求 aborted assistantTurn 是测试误设。仅改 SessionLifecycle Ability 与 interaction 描述，Stop 要求完整 identity／exact run 的公开 cancelled delta，再核同 epoch、覆盖该事件水位的 inactive view；既有同 run 助手必须全部终态，可以没有助手。单独 interrupted、无 active 或取消接纳回执不能通过。cleanup 复用独立 run terminal 与后继 view，缺证据保留、不重发；订阅在成功或失败时释放，不新建公共能力、projection 或产品路径。保持原超时和 UI 动作，未修产品或推断子任务物理 join；窄只读核对及 diff 格式检查通过。两叶已冻结，旧404轮仍失败、owned会话仍保留，详见[合同证据](../../.scratch/electron-e2e-governance/issues/18-session-ui-stop-terminal-contract.md)。

另一会话结束其 picker 窗口并明确冻结共享输入后，本侧独立质量 `1793036177939339600` **exit0、输入稳定**：全src ESLint、tsc、135 lint/64层间边/17结构样例通过，15.04秒、整树1GiB硬限、峰值680,714,240B、未强清/owned=[]。完整 `pnpm run check:e2e` `1793036188644912000` **exit1、输入稳定**，2.51秒，仍仅拒四份受控legacy文件，后继&&链未运行。启动前cache325工件与原build manifest独核完全一致，fresh锁false；两轮检查与新真实单例 `1793036208498890300` 的154文件启动manifest一致，规范化SHA-256 `27768d3e54763f9c89acde54f219527296552a4c3a082fdf4b7cebe7c8405d94`。该真实单例已结束，结果如下；未调用World/picker，未修改隔离Desktop目录或生产代码。

`1793036208498890300` **0 passed / 1 failed / exit1、输入稳定**，188.71秒、整树2GiB硬限、峰值1,584,435,200B、未强清/owned=[]/fresh锁false。失败位于worker fixture：本地进入后等待180秒，gateway仍为processState=error、gatewayReady=false、transportState=disconnected（同轮electron.log:9054/9060及46579–46595）；就绪门未通过，因此没有继续请求catalog，不能认定catalog自身失败。case耗时0ms，未进入create/send/Stop/delete，故不是新版取消判据失败，也不证明GLM调用失败。Main13944/launcher38972退出0/signal=null；OpenClaw shutdown start/settle均无PID、outcome=no_process，不能冒称本轮native正常运行与graceful已验。两轮检查和本轮真实运行前后共六份154文件manifest完全一致，退出后cache325工件亦完全一致；无截图/业务trace，不以其缺失猜原因。窗口已交还，不盲重试、不恢复旧断言或删除历史保留会话。同轮启动安全摘要已核：Host曾spawned并ready（electron.log:83/90、927–935）；gateway有init.start与init.end/settled（206/216/252、1376/1378/1395），settled不等于ready；早段502与TIMEOUT不足以确定具体native根因。shutdown=no_process只证明清理时无进程，不证明从未启动，也不把另一会话后继准备轮的同类timeout合并为本轮证据。后继仅核初始化及首次失败邻域249行，未取得可归因的安全拒绝stage/code/reason；不扩称全日志没有原因，不猜端口、模型、凭据或Desktop，不在同条件下重跑。补核已排除“renderer init过早导致原生未启动”的假设：App.tsx:162–176与runtime/store.ts:249–274的init仅并行GET，settled不表示native启动成功；相关四文件均匹配cache构建source-before，不据此给测试添加start/restart。启动问题尚未归因，新版取消旅程仍未验收。

## 2026-10-27：取消旅程业务通过，整轮仍因退出失败

另一会话的904轮实际通过公共fixture并进入业务，为启动前提可恢复提供了新证据；本侧不借其World业务成绩，独立重跑本会话旅程一次，未添加start/restart、改模型/认证或放宽ready门。

- 本版独立质量 `1793039212276155600` **exit0、输入稳定**：全src ESLint/tsc及135 lint、64层间边、17结构样例通过，14.54秒、1GiB整树硬限、峰值678,088,704B、未强清/owned=[]。完整check `1793039212461077100` **exit1、输入稳定**，2.01秒，仍只拒四份受控legacy，后继&&链未运行。
- 真实单例 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1793039242822440900/`：**业务1 passed / 0 failed，36.5秒，但整轮exit1**。覆盖重命名、唯一首轮发送及exact final/completed、Renderer reload公开历史/UI持久化、第二轮唯一发送/UI Stop、公开exact cancelled事件与覆盖水位inactive view、应用内精确删除/目录absence及自有清理。原件只读核对已收口：Serenity events.ndjson:109/114为首轮final核对，169/171/173为reload后canonical与UI，189/195为第二Send/唯一Stop，193/197/199为active-run/取消与覆盖view/Stop消失；229/233/235/276为UI确认删除、catalog回读与absence，279/280为cleanup。281保存完整owned identity `agent:main:e2e-session-lifecycle-e63f95f1-cdcf-45d7-98c2-1438a0b6914c` 及completed/persisted/cancelled/deleted四项true。日志37162明确cancelled变化，epoch=1793039248350675、seq/cursor=92/92，后继observe摘要38212为同epoch、94/94；事件identity/run及正文只留hash，未保存完整event/covering load原reply，不能事后逐字段或逐字符独立复核，也不将observe冒充load。业务判据在运行中执行通过，原件保留范围与整run失败分别说明。
- 104.39秒、整树2GiB硬限、峰值1,917,579,264B、输入稳定、未强清/owned=[]/fresh锁false；Main36180/launcher30952退出1/signal=null，worker errors明确来自teardown。OpenClaw11700/hash32665c5a只有shutdown start、无settle，native正常退出未证，整run仍失败，详见[退出问题](../../.scratch/electron-e2e-governance/issues/01-startup-shutdown.md)。本轮不修产品或忽略退出码，不把业务通过冒完整迁移完成。
- 三轮前后六份154文件manifest完全一致，规范化SHA-256 `ccb0eebff6fb0a69d3c5afe2312e87519b093ff05de1a9cf81aedaf5ee7ca8e1`；cache325工件与原build manifest前后完全相同，Host仍4442，native source-T0未证。已目视最终截图：owned会话删除后回到Chat新草稿，未白屏；该截图不单独证明已删除。窗口已释放供另一会话继续自己的World叶，旧404/620失败及保留资源不追溯改写，旧入口仍保留。

## 2026-10-25：按当前页面重新实现（进行中）

用户要求不再沿旧页面继续机械迁移。当前页面源码与真实用户流程为实现依据，旧27 spec / 38 case只保留有效业务要求；以下原迁入运行及总账均为历史，不作为本次重写验收。沿用八层框架、专用Profile、单Electron/worker、真实许可及严格退出判定；页面操作与公开API安全边界分开，产品错误不改成成功预期，缺外部前提不伪造。仅修改测试，不扩产品修复。

六个独占切片已冻结：账号/Chat、模型、Task Center/Cron、Teams、渠道/设置/用量、会话/Agent。持久Ability统一由Fixture注入，原API拒绝及身份安全约束不退役；EnterChat只确保Chat可用，明确新草稿另走StartOpenClawDraft。尚未完成本轮真实应用验收，不沿用旧成绩。

- 首轮统一质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792913312996770600/` exit1：全src ESLint与规则自检通过，tsc精确报Cron Page六处正则不符合By.cssContainingText的字符串类型；只改为同定域、中英同语义XPath，不修改规则或产品。
- 修正后统一质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792913587254982400/` **exit0、输入稳定**：全src ESLint、tsc、135真实lint样例、64层间边、17结构样例通过。14.54秒、整树1GiB硬限、峰值662,245,376B、未强清、owned为空。
- 静态发现 `.scratch/e2e-acceptance-2026-10-24-discovery-all-1792913587422224300/` **exit0、输入稳定**：licensed全部42例、当前页面无模型选集12例、unlicensed全部2例；无discovery errors。这只证明发现范围，不是业务通过；未启动Electron。
- 冻结源码完整 `pnpm run check:e2e` `.scratch/e2e-acceptance-2026-10-24-static-all-1792913650921202700/` 仍 **exit1**，结构规则拒绝四份仍存在的受控旧文件；2.01秒、输入稳定、未强清、owned为空。旧入口待对应真实验收或有据退役，不删文件或放宽规则洗绿；分项质量不能拼成完整门禁通过。
- 专用桌面cache `.scratch/e2e-acceptance-2026-10-24-build-all-1792913663043569000/` **exit0**：既有build:vite:e2e，57.15秒、整树8GiB硬限、峰值4,272,926,720B，源码及formal/native前后指纹不变、入口齐全、未强清、owned为空。复用现有native字节，不冒称拥有全部native的source-T0构建证明。正式Host新stage通知为497,082,368B、SHA-256 `2eb6b39c9ff6c8751f6319a6772757ac1db81c524d7ed2f1996442d3cee97434`；实际运行另核启动工件回执，该通知不等于业务验收。
- 新cache当前页面12例 `.scratch/e2e-acceptance-2026-10-24-licensed-current-pages-1792913779265714000/`：**12 passed / 0 failed / 0 skipped / 0 flaky，但整轮exit1**。同专用licensed Profile/Electron/worker，Main PID23788、Host SHA与上述stage完全一致；112.41秒、整树2GiB硬限、峰值1,523,224,576B、输入稳定。唯一worker错误来自teardown `Owned Electron exited abnormally: code=1 signal=null`；OpenClaw PID8472/hash15fe6419仅shutdown start、无settle，原生正常退出未证。guard未强清、owned空、锁释放不覆盖退出失败。已亲看Chat和模型页截图，不是白屏或仅API通过。
- 质量、discovery、最终完整静态与上述真实run的141文件manifest实算完全相同，排序紧凑JSON SHA-256 `b4a4df84ae3d3c1a0b80b930e6f8984ec3cdb31cf7c5a8732c7cff862c6a53ca`；十二份shared-electron-session附件实算只有一个完整实例身份（Main23788、worker0）。只证明测试输入与共享实例，不拼成完整suite或完整门禁通过。
- 其余19项无模型本地流程首轮 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1792914254899902600/` **0 passed / 1 failed / 18未达、exit1、输入稳定**。独立workspace例在CreatePublicSession收到HTTP200/outcome=invalid，尚未创建Agent或访问workspace；没有重发，正沿测试输入与当前公开创建合同核对。76.8秒、峰值1,378,312,192B、未强清/owned空/锁释放；OpenClaw34040/hash04598425仅shutdown start。该失败与其余未达项分开，后继选集不再重复账号/许可或此创建前提。进一步核对发现fixture原已要求gateway running/gatewayReady/connected，真实gateway-store日志7782也确认healthy；故不能归因未等待连接。错误摘要的outcome=invalid来自测试对未知/缺失字段的默认归类，不是已证原生拒绝，本例trace安全核对已确认：IPC成功、HTTP200、完整owned key与identity匹配、返回native ID非空但不等于输入key后缀，正常成功没有outcome。当前Rust producer与Electron decoder亦一致，证实是测试混淆标识导致误报，不是本次未等连接或已证产品创建拒绝。后继仅修native ID断言与absent/unrecognized诊断，并在workspace finally复用既有精确会话清理；修正后统一质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792914731906725500/` exit0、输入稳定，15.04秒、峰值659,042,304B、未强清/owned空。不以质量通过代替workspace真实链完成，真实复验另记。
- 其余10项边界 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1792914352283018900/` **10 passed / 0 failed / 0 skipped / 0 flaky、输入稳定，但整轮exit1**：诊断导出、空key拒绝、Cron自然入口/旧地址重定向/非法触发、三项Agent目录边界、Task隐私边界、两项TeamSkill公开拒绝完成。104.4秒、峰值1,604,329,472B；唯一worker错误仍是teardown code1，OpenClaw30492/hashc64bbbb8仅shutdown start，未强清/owned空/锁释放不算正常退出。与12例独立记录，不拼为整套通过。
- 其余8项 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1792914522927141600/` **1 passed / 1 failed / 6未达、exit1、输入稳定**。外部HTTP连接器真实UI拒绝Authorization、创建、回读、reload、同call/scope探测unsupported、零连接与精确删除全部通过；运行时安装环境公开入口仍HTTP503，不能当合法空态或就绪，保留产品边界。87.84秒、峰值1,523,277,824B、未强清/owned空/锁释放，OpenClaw38176/hash9f5cf603仅shutdown start。未改产品或将503改预期200。
- 身份断言修正后的5项 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1792914823960884300/` **1 passed / 1 failed / 3未达、exit1、输入稳定**。原workspace例真实通过完整创建→独立Agent→预览AGENTS.md→精确清理，先前创建误报已由真实运行消除；后续Cron创建提交后公开快照未确认，pending=create保留、未盲清或重发，正在按该轮trace核对。225.33秒、峰值1,586,204,672B、未强清/owned空/锁释放，OpenClaw34636/hash7be3e2ff仍仅shutdown start。该Cron失败不能直接归为历史双dialog，尚须当轮证据。
- 安全策略/代理/Task三项分组 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1792915072707478700/` **0 passed / 1 failed / 2未达、exit1、输入稳定**。安全策略已单次保存并观察到同call，未获运行时确认；finally的unknown清理错误覆盖原始失败，正在只读核同轮公开call事实，未重发或恢复未知效果。118.94秒、峰值1,442,856,960B、未强清/owned空/锁释放；OpenClaw31624/hash7cce616b仅shutdown start。代理与Task随后分别单例执行，不再被首个失败截断。
- 上述Cron创建失败的同轮trace已只读收口：仅一次提交、UUID/2099-12-30/12:00:00实际填入；create HTTP202后约517ms results HTTP422/Cron operation was rejected。99次snapshot HTTP200/ready=true、标准顶层jobs均无目标UUID，排除包装或名称匹配失误；但没有实际创建DTO/receipt callId/精确拒绝body，不能再定为日期或原生参数根因。提交后dialog从1变2、最终6；Serenity isVisible将strict-mode异常转false，使测试误判关闭。真实拒绝、重复dialog、测试误判分开记录，未修产品或重试。详见[对话框问题](../../.scratch/electron-e2e-governance/issues/06-scheduled-task-overlapping-dialogs.md)。
- Proxy单例 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1792915462312653800/` **0 passed / 1 failed、exit1、输入稳定**。首次启用提交后没有满足保存确认，finally的unknown错误覆盖原始失败、observedCallId尚未登记；未重发或盲恢复，owned listener按独立finally关闭。117.93秒、峰值1,498,103,808B、未强清/owned空/锁释放，OpenClaw33700/hashc773d278仅shutdown start。已亲看失败截图，设置页面真实可用但OpenClaw为starting；这不推翻fixture请求前已ready，也不能单凭截图判定原生失败原因，正读同轮公开收据与时序。
- Task生命周期单例 `.scratch/e2e-acceptance-2026-10-24-licensed-current-targets-1792915979690588800/` **0 passed / 1 failed、exit1、输入稳定**：4.1秒在创建前tasks.list收到HTTP409，未提交tasks.create、未换identity或安装插件。与历史读取失败一致，但具体来源仍被公开固定错误合并，不能据此下产品/插件根因结论。71.26秒、峰值1,385,005,056B、未强清/owned空/锁释放；OpenClaw33284/hash0e1b6650仅shutdown start。详见[Task前提问题](../../.scratch/electron-e2e-governance/issues/07-task-manager-read-prerequisite.md)。
- 独立unlicensed完整2例 `.scratch/e2e-acceptance-2026-10-24-unlicensed-all-1792913976454818600/` **exit0、workerErrors=[]、输入稳定**，24.08秒、未强清、owned空。该轮实际使用formal Desktop而非本侧cache，必须独立标记；OpenClaw settle为no_process（许可阻止启动），不作为licensed原生退出证明。新cache复验 `.scratch/e2e-acceptance-2026-10-24-unlicensed-all-1792914126142813200/` 同样 **2 passed / exit0 / workerErrors=[] / 输入稳定**；23.58秒、峰值1,122,041,856B、未强清、owned空，许可阻止OpenClaw启动且退出收据no_process。新增Fixture能力在unlicensed构造不再误触发licensed业务前提。

- Security同轮只读已确认：原始主错是`unknown/unknown`，同call先running，约46.452秒后终态unknown、policyReplace/revision1/effectunknown；DTO合法，不是测试字段失配。只修保错，未重发/恢复，具体native源头未证。详见[安全策略未确认](../../.scratch/electron-e2e-governance/issues/10-security-policy-unconfirmed.md)。
- Proxy同轮原错已确认是UI保存成功通知45秒等待超时，ConfirmProxySave尚未执行；成功事件比截止晚约1.73秒，非locator旧文案。尚未取得本次UI receipt正文，故先按写入前12个settings.replace ID差集及精确时间窗做公开回读，同call确认前不恢复，不把旧unknown混为本次。详见[代理确认迟到](../../.scratch/electron-e2e-governance/issues/11-proxy-confirmation-after-test-deadline.md)。

- Proxy同call reconciliation `.scratch/e2e-acceptance-2026-10-24-reconcile-all-1792916940935144100/`：按写前ID差集与精确70ms窗，唯一原call b5016b228f482e8ac995ae09a7577661为succeeded/confirmed/revision13，当前公开六字段精确匹配本例；此后才经UI唯一提交基线恢复，call d04716bb746779c7a3afc0ea1e3aac6b同样succeeded/confirmed，六字段精确恢复。未重发原保存、无模型请求。reload后脚本漏走本地进入，导致UI复验失败；最初先等运行时再点本地进入的顺序也导致登录页长停留，用户再次指出后仅修scratch顺序，后继只读复验不再提交恢复。该轮exit1、160.03秒、输入稳定、未强清/owned空/锁释放，原生退出未证；不以恢复已确认覆盖整轮失败。

- 恢复后只读UI复验 `.scratch/e2e-acceptance-2026-10-24-reconcile-all-1792917497280465300/`：**mutationsSubmitted=0、enteredLocalApp=true、completed=true**；先本地进入，原保存及恢复两精确call仍succeeded/confirmed，公开六字段恢复，真实reload后重新本地进入并打开设置，reloadedUiMatches=true，已亲看带输入遮罩截图。整轮仍exit1、ownerClosed=false，66.22秒、输入稳定、峰值1,707,315,200B、未强清/owned空/锁释放，退出失败不忽略。
- 收到另一会话的多Profile/app-server隔离冲突提醒后，本侧暂停所有新App/E2E启动；无在途或owned残留，不操作日常实例。现有E2E owner传专用HOME/USERPROFILE/XDG及动态app-server端口，但没有原生effective home/port的独立证明，不据父进程环境宣称所有native资源已隔离。剩余13项未运行及旧入口保留，不能称全量闭环。

### 本轮后继测试修正与最终静态快照

- 仅修已证测试问题：Cron三处关闭等待改为全局dialog数量为零，dismiss先拒绝多个dialog，runtime恢复先确认无dialog再导航；不再让Serenity吞strict-mode返回false冒充关闭。Security/Proxy两个Scenario沿已有failures/AggregateError收集原始及逐项清理错误，Proxy listener释放不被UI恢复阻断；不改产品、预算或业务断言，不重发未知mutation。
- 冻结后统一质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792915881534855100/` **exit0、输入稳定**：ESLint/tsc/enforcement全部通过（135 lint、64层间边、17结构样例），15.55秒、整树1GiB硬限、峰值642,973,696B、未强清/owned空。
- 同冻结源码discovery `.scratch/e2e-acceptance-2026-10-24-discovery-all-1792915881716446200/` **exit0、输入稳定**，licensed42/current-pages12/unlicensed2，8.03秒、未启动Electron。完整check:e2e `.scratch/e2e-acceptance-2026-10-24-static-all-1792915881903417900/` **exit1、输入稳定**，仍因四份受控旧文件结构拒绝，2.51秒；后继质量链未执行，不能拼成完整门禁通过。三轮141文件manifest实际完全相同，均未强清/owned空。
- 原始报告按file/title独立计算，Task单例之前实际尝试28个不同licensed case、14个尚未运行；Task单例追加后为29个已尝试、13个尚未运行。该数字仅用于找未达项，不是跨轮合并验收。创建断言修正后的PNG行号为61，旧discovery的57不再用于精确选择。缺可信包/渠道沙箱及真实模型等前提、产品拒绝和unknown保留，不能以尝试数宣布完成。

## 2026-10-25：全量旧 E2E 迁移（历史，未闭环）

- 范围扩大为全部 **27 spec / 38 case**，20 个独占 agent 已实际交付；逐旧 case 的迁移、合并、退役和源码 SHA-256 见 [全量总账](../../.scratch/e2e-full-migration-20261025/inventory.md)。这是实现去向，不是验收成绩。Teams 的 owned-PID 原生目录 picker、非法包 UI 门禁与正常 UI 创建/画布/删除生命周期源码现已补齐，真实 UI 尚未验收；不再以 API 创建替代 UI。旧 created/intake 可停止的错误前提已按当前按钮状态契约退役，保留停止禁用与合法删除断言，不启动模型或声称 cancelled。
- **最终 180 秒配置质量分项已复验通过**：ESLint / TypeScript / enforcement 全部 exit0，135 个真实 lint 样例、64 条层间边、17 个结构样例通过。原件 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792901026748798700/`：整树 1 GiB 硬限，峰值 611,774,464 B、最低可用 18,264,965,120 B；root exit0、14.04 秒、未强清、owned 空。按用户本轮“不要被资源阻碍”取消本 runner 固定可用内存预留门，仍采样实际资源，保留整树硬限及 16 GiB 磁盘门，不动其他进程。之前一次最终配置复验预检拒绝、未执行检查的记录保留于 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792900837726298700/result.json`；调整配置前的分项通过另存 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792899830732347200/`。这些分项不代替完整 check:e2e 或真实业务验收。
- 完整 **`pnpm run check:e2e` 实跑 exit1**：四个仍存在的 Git 受控旧文件被结构规则拒绝，分别是 app-smoke、chat/chat、fixtures/electron、settings-proxy。原件 `.scratch/e2e-acceptance-2026-10-24-static-all-1792899856282404600/`。未移动旧文件或修改检查器洗绿；根旧配置与全部 27 spec 保留。
- 封存 a21 配套工件的 **13 例只读/拒绝选集真实通过：13 passed / 0 failed / 0 skipped / 0 flaky，exit0，workerErrors=[]**。原件 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-readonly-1792901064140164100/`，使用当前 180 秒配置、同一个专用 licensed Profile / Electron / worker，13 个 case 的 session 附件实算只有一个完整实例身份；62.73 秒、整树 2 GiB 硬限、峰值 1,504,448,512 B，未强清、owned 空、锁释放。Main PID5664 / launcher29780 exit0 / signal=null；同 OpenClaw PID29032 / hash3f3da0aa 的 start → settle 为 graceful / exit0 / signal=null。覆盖 Channels、Provider Routing、模板目录、公开生命周期和 exact 启动 marker、Cron 入口与畸形拒绝、会话输入边界及 Agent 目录边界；没有模型请求、安装或配置 mutation。**这是 sealed-a21-not-current 的选集成绩，不是完整 suite 或 current 产品验收。** 之前预检拒绝且未启动的原件仍保留于 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-readonly-1792900024037919600/result.json`，不抹去失败。
- 当前源码已发现环境 DTO 不一致：Rust `platform_runtime/mod.rs::project_installation_status` 只给 packageExists/isBuilt/可选 version，Electron `openclaw.ts::decodeEnvironmentStatus` 却强制 dir，正常值会被拒绝并影响 status/readiness。仅源码闭合、尚未真实复证；未修改产品，也未把 503 改成健康预期。
- 真实前提仍包括配置好的渠道沙箱、可证明隔离的连接器目录、已审查可信 TeamSkill、现有可选 Skill，以及真实模型/原生 guard 与相应费用和工具权限。缺前提不安装、不换模型、不读凭据、不伪造成功；未知 mutation 不重发、不盲清理。整例预算现统一为 180 秒，容纳手动 Cron 的 120 秒原生观察并与旧 Matcha history 的 180 秒预算一致；worker 启动仍独立 90 秒，未降低断言或把 queued 当完成。180 秒配置已通过质量复验并用于上述真实选集；长链预算尚未实际验收。
- 已通过现有 `build:vite:e2e` 构建专属 `e2e/.cache/app`，原件 `.scratch/e2e-acceptance-2026-10-24-build-all-1792902943368484800/`：57.15 秒、root exit0、整树 8 GiB 硬限、未强清、owned 空；源码输入前后完全相同，正式 dist / dist-electron 与实际 Host / CLI / app-server 字节未变。仅 Desktop 为这次 e2e-mode 源码构建，复用本机 native 实际 SHA，不冒称有其 source-T0 构建证明。前一轮 build 子命令 exit0 但三份 chat 翻译在期间变化，整载体 exit1，失败原件 `build-all-1792902744741063400/` 保留；输入短暂冻结后才产生本次通过，不改或撤销其他会话改动。
- **Teams 接线与成功截图等后继修改的稳定快照质量复验已通过**：原件 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792903236886800200/`，ESLint / TypeScript / enforcement 均 exit0，135 lint / 64 层间边 / 17 结构通过，`testInputsUnchanged=true`；14.04 秒、root exit0、峰值 626,245,632 B、未强清、owned 空。前一轮 `quality-all-1792903191223726700/` 虽三个子命令均 exit0，但唯一 Page 在期间由 `canvas.all` 改为 `canvas.elements`，`testInputsUnchanged=false`、整轮 exit1，保留失败，不与后轮拼接。
- 新 e2e-mode 桌面的 **27 例 migration-local 首轮失败：8 passed / 1 failed / 18 未运行，exit1**。原件 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-local-1792903593641771800/`；同专用 licensed Profile / Electron / worker，`testInputsUnchanged=true`，127.97 秒、峰值 1,405,181,952 B、未强清、owned 空、锁释放。账号、两例 Channels、Chat 启动、真实诊断导出和三例 Provider Routing 通过；已亲看 Chat 与诊断截图。失败为 provider-validation 的品牌选择按钮名称不匹配，45 秒超时；trace 原始 DOM 为 `img alt=Custom` + 文本“自定义”，无障碍名包含两者，测试误用 `^(自定义|Custom)$`。仅修正 Page 定位为 `^Custom (自定义|Custom)$`，不改产品、凭据或断言；本轮未提交提供商 mutation。后继修正未被该轮成绩覆盖。
- 该失败轮另有 **Main exit1 / signal=null**；OpenClaw PID11808 / hashc0116e5b 仅记录 shutdown start、无 settle，`nativeShutdownProved=false`，不能声称正常原生退出。workerErrors 包含 maxFailures 提前停止；独立退出归因尚在进行，不以 owned 空或 Main 关闭冒通过。
- 品牌按钮修正后的质量复验 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792903938992847400/` 全 exit0、`testInputsUnchanged=true`，14.04 秒、未强清、owned 空。第二轮 27 例串行 run 原件 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-local-1792903977437428200/`：**9 passed / 1 failed / 17 未运行 / exit1**，原空 key case 真实通过；本地 Ollama UUID 账号 UI 保存显示“请求参数无效，本次保存未执行”，公开目录未确认自有账号。未重发 mutation、未删其他账号、未改模型/凭据。测试 finally 的“资源未确认”错误覆盖原始 UI 等待失败，已仅改 Scenario 用 AggregateError 同时保留两者，清理权限与断言不变。该轮 144.01 秒、`testInputsUnchanged=true`、workerErrors 有 maxFailures，Main 再次 exit1，OpenClaw PID38060 / hashacf55dae 仅 start 无 settle；guard 未强清、owned 空、锁释放。产品保存拒绝已由本轮 trace 和实际缓存工件确认：Renderer 对 Ollama 空输入自动补认证占位字段，仍声明 authMode=local；Main 在 transport 前以认证字段与模式冲突拒绝，未到 Rust/Ollama。不是测试构造请求或 native guard 错误。保留产品失败，不改产品来跑绿，记录于 [本地认证契约问题](../../.scratch/electron-e2e-governance/issues/05-local-provider-auth-contract.md)。
- 首轮退出只读归因已确认：`electron.log:9810–9839` 在 OpenClaw shutdown start 后约 25 秒记录 `forcing/deadline/runtime-host` → `forced/deadline/runtime-host`，cached Main 按产品契约 `app.exit(1)`，不是 E2E 的 35 秒 close 超时。Windows Playwright 记录的 exitCode 是 shell launcher 返回码，cached Main 日志与分支独立支持产品 app.exit(1)，不将 launcher 等同 Main PID。仅能证明优雅关闭超期后强制退出成功，尚不能把 OpenClaw 最后一个 start 直接定为根因；Runtime Host close 还等待 stdio/Job 收敛。未延长 timeout、修改退出映射或忽略非零。
- 不重发已失败的提供商提交；在最新质量 `quality-all-1792904407142713400/` exit0/输入不变后，单独执行前轮未运行的 **17 例 migration-rest**，原件 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-rest-1792904433752438900/`。结果 **3 passed / 1 failed / 13 未运行 / exit1**；模板目录、生命周期状态与 Cron 入口通过，远期 Cron CRUD 例的 finally 匹配到两个“取消”按钮，覆盖了原始失败。trace 进一步证明首个表单已填入本例 UUID，随后出现第二个空创建对话框，遮挡首个表单的“单次”点击并触发原始45秒超时；不能凭最后截图的空值推断首个填入失败。双对话框来源未定，已记录 [重叠对话框问题](../../.scratch/electron-e2e-governance/issues/06-scheduled-task-overlapping-dialogs.md)；只改 Ability 聚合主失败/清理失败，恢复严格限自有 UUID、多 dialog 拒绝取消，不 first/last/force 点击跨过遮挡。修正后稳定质量 `quality-all-1792905469728203600/` 全 exit0、输入不变、14.04秒、未强清、owned空；CRUD本身未复验。124.97 秒、`testInputsUnchanged=true`、workerErrors 有 maxFailures，guard 未强清、owned 空、锁释放；Main仍1，OpenClaw PID10804 / hashc2c04e49 仅start无settle。分组选集不拼作完整27例通过。
- 继续单独运行前轮未达的 **13 例 migration-tail**，原件 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-tail-1792905509481329000/`：**2 passed / 1 failed / 10 未运行 / exit1**，畸形 Cron 拒绝与会话额外字段拒绝通过。独立会话目录例的身份/list/load/window/脱敏断言通过，但 items 完整/空与 completeness 两项为false，正在核对实际公共 DTO，不改预期洗绿。该轮75.79秒、输入不变、workerErrors含maxFailures，guard未强清、owned空、锁释放；OpenClaw PID31636 / hash42e8cdb9仅start无settle、launcher再次1。HTML报告另有长附件路径ENOENT，独立核对，不抹去业务失败。
- session-catalog 只读核对已收口：旧 O027 要求旧 DTO 的 `outcome:complete/messages:Array/window:Object`，并未要求新 `items.complete`、全视图 `completeness:complete` 或空内容；当前双方 SessionView 合同明确允许 incomplete 事实，Rust timeline 也明确以 HTTP200 交付同身份的 incomplete view。当前 reducer 保守标记 bounded_history/partial_runtime 等缺口，本次失败不能据此认定产品bug。迁入测试把成功的有界读取错误强化为全视图完备，需在测试边界准确承接原有效读取断言，同时验证事实与缺口一致，不能伪造complete。本例trace确认精确自有identity仅delete一次、HTTP200/succeeded，后置list不再包含该identity，清理闭环。
- 同轮 HTML报告失败已独立定位：Serenity照片名包含Electron版本及整个Ensure对象描述，Playwright优先把其末尾小数点后的内容当文件扩展，生成289字符单组件/336字符绝对路径。缩报告目录不能解决组件上限；已安装SDK无现成长度配置。拟用Question层的短名称expected保留原深等值，未改reporter/config/node_modules，不以此掩盖业务失败。
- 单独执行随后未达的 **10 例 migration-after-catalog**，原件 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-after-catalog-1792905815877751500/`：**4 passed / 1 failed / 5 未运行 / exit1**。三例Agent目录边界及非法TaskCreate通过；真实TaskCreate在创建前tasks.list返回HTTP409/`Task manager request was rejected`，未提交tasks.create。公开409合并NotFound/Rejected/Protocol，不能推定插件缺失或产品冲突，不换身份/启用插件/洗绿；详见[读取前提问题](../../.scratch/electron-e2e-governance/issues/07-task-manager-read-prerequisite.md)。77.78秒、输入不变、workerErrors含maxFailures，guard未强清、owned空、锁释放；OpenClaw PID31672/hash5f4ccde4仅start无settle、launcher1。本轮不能替代完整suite。
- 最后未达 **5 例 migration-last** 已实际执行，原件 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-last-1792906460089537200/`：**0 passed / 1 failed / 4 未运行 / exit1**。非法TeamSkill公开API的精确invalid断言已越过，随后真实UI的原生目录选择helper失败，未完成非法包UI审核；不能拿API通过代替该case。通用错误没有保留具体拒绝阶段，当前仅给helper补安全固定stage，不输出路径/原始stderr，不扩大PID/控件范围、不用全局输入。脚本离线语法、UIAutomation/Add-Type及条件构造检查通过不等于picker真实成功。72.77秒、输入不变、workerErrors含maxFailures，guard未强清、owned空、锁释放；OpenClaw PID2220/hashe78f70d7仅start无settle、launcher1。其余两例Team拒绝、Dashboard、licensed许可仍未运行。
- 会话目录契约适配与picker安全阶段诊断后，统一质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792907428003007000/` **exit0、输入不变**，ESLint/tsc/enforcement通过，13.53秒、峰值630,571,008 B、未强清、owned空。目录读取保留真实空事实、六项完整空窗与身份/脱敏/精确清理；incomplete要求非空合法缺口且总体至少包含items缺口，不接受unknown/unavailable为成功，不写死本轮缺口组合。Question层短expected仍为完整七项深等值；直接调用已安装SDK验证相等对象通过、单项不符拒绝，估算同命名链组件124<255；这只是SDK/命名检查，不是实际失败报告生成或业务验收。
- 最终源码完整 `pnpm run check:e2e` 再跑仍 **exit1**，原件 `.scratch/e2e-acceptance-2026-10-24-static-all-1792907499118210600/`：相同四份受控旧文件被结构规则拒绝，后续lint/tsc/enforcement因命令链停止未在该整轮执行，不能与质量分项拼成整门禁通过。2.01秒、输入不变、未强清、owned空；旧入口保留，不改规则洗绿。
- picker诊断进一步限为固定stage与固定reason白名单，不记录原始PowerShell异常/路径。最新统一质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792907671788587700/` **exit0、输入不变**，14.04秒、峰值624,885,760 B、未强清、owned空。后续独立复验将使用peer已交付的新正式Host `00e46fb1ea71f401b9a0186fa4cb99e66a094c3bc385d66476800dcbdfd0431c` / 496,632,832 B，主已直接核对实际字节；仅Host变更，Desktop仍为已构建cache，native其他来源限制不变。peer的构建/stage/业务成绩不代替本侧E2E，不与旧759a26运行拼轮。
- 新Host独立 **6 例 migration-recheck** 原件 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-recheck-1792907699376672600/`：**1 passed / 1 failed / 4 未运行 / exit1**。会话目录新契约真实通过，包含原完整身份、实际空items事实、六项空窗、准确缺口、精确delete/后list及防泄漏；不是把未知或不可用改成功。Team原生helper实际失败进一步归到process-identity/script-error，尚未进入dialog-discovery，不先怪控件或换PID。82.8秒、输入不变、workerErrors含maxFailures、guard未强清/owned空/锁释放；OpenClaw PID30584/hashcaa3e89b仍仅start无settle，launcher1。该轮不与旧759a26合成全绿，当前仍未闭环。
- 第二次新Host 6例复验 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-recheck-1792908118851066000/` 仍 **1 passed / 1 failed / 4 未运行 / exit1**，目录再过；picker错误确为 process-identity / ParameterBindingValidationException / 脚本28行（Get-Process PID参数为空）。离线完整脚本对照发现后段控件变量 `$input` 与PowerShell自动输入枚举器冲突，原版同样exit1，仅改名`$pathInput`即identity-condition-ok/exit0；裁剪脚本无法复现，不能用裁剪版通过否定实际失败。已在原Ability改名，归属与控件校验不变，详见[选择器脚本问题](../../.scratch/electron-e2e-governance/issues/08-native-picker-script-input.md)。该轮81.8秒、输入不变、guard未强清/owned空/锁释放；OpenClaw PID26176/hash5bce56fc仍仅start无settle，launcher1。改名后的真实UI尚待复验。
- `$pathInput`根修后质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792908460236586800/` **exit0、输入不变**，ESLint/tsc/enforcement均通过，14.54秒、峰值628,621,312 B、guard未强清/owned空/锁释放。后续真实UI结果单独记录，不以离线身份对照或质量通过代替。
- 改名后的6例复验 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-recheck-1792908551786545100/` 为 **1 passed / 1 failed / 4 未运行 / exit1**：目录通过，picker已越过PID/窗口归属检查，实际止于精确AutomationId1148路径控件不存在。87.33秒、输入不变、未强清/owned空/锁释放；OpenClaw PID28256/hash018657d4仅start无settle，launcher1。这是输入根修推进到下一真实边界，不宣称picker已成功。
- 未达4例独立运行 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-unreached-1792908763713412600/` 中 **4个case断言通过**，但整轮仍 **exit1**：主在运行期间编辑UseElectron数字控件ID诊断，`testInputsUnchanged=false`；另有Electron异常退出workerError，OpenClaw PID1740/hashde7789bc仅start无settle。80.3秒、未强清/owned空/锁释放。该输入漂移是本侧执行错误，不能计作稳定验收，原件保留，待冻结后复跑。
- 数字控件诊断仅输出已确认owned dialog内Edit/ComboBox的纯数字AutomationId，不输出名称/值/路径，也不据此直接操作新控件。该冻结源码质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792908970379337100/` exit0、输入不变、14.54秒、峰值631,468,032 B、未强清/owned空；真实复验单列。
- 第四个新Host复验 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-recheck-1792909087036672100/` 仍 **1 passed / 1 failed / 4 未运行 / exit1**，目录通过、picker路径控件缺失；数字Edit/ComboBox诊断未返回可用ID，未猜测替代控件。87.32秒、输入不变、guard未强清/owned空/锁释放；OpenClaw PID37020/hashd504696f仅start无settle，launcher1。后继仅为同已确认窗口的精确1148控件增加5秒就绪观察，不拓展选择目标；质量 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792909281018052200/` exit0、输入不变、13.53秒，真实结果待下一轮。
- 第五个新Host复验 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-recheck-1792909327413138300/` 已结束：**1 passed / 1 failed / 4 未运行 / exit1**，目录再次通过；同一owned dialog的精确1148控件等待5秒后仍不可用（path-control / script63），就绪等待未解决失败，不继续猜控件或扩大操作权限。91.83秒、`testInputsUnchanged=true`、峰值1,567,666,176 B、未强清/owned空/锁释放；OpenClaw PID2520/hash8d84721e仅start无settle、launcher1，原生正常退出未证。
- 冻结测试源码后重新执行未达4例，原件 `.scratch/e2e-acceptance-2026-10-24-licensed-migration-unreached-1792909795475230900/`：**4 passed / 0 failed / 0 skipped / 0 flaky、输入稳定，但整轮exit1**。Electron/Rust两项TeamSkill拒绝、Dashboard真实用量/合法空态、专用许可均完成断言；唯一worker错误来自teardown异常退出 `code=1 signal=null`，不是maxFailures。OpenClaw PID32704/hash1557a98a仅start无settle、`nativeShutdownProved=false`；72.25秒、峰值1,547,907,072 B、guard未强清/owned空/锁释放。输入漂移欠账已补，但退出错误仍保留，不能称稳定整轮验收或拼作6/27例全绿。
- 测试实例与日常 Profile 的目录、锁和动态端口隔离，可同时运行；目录选择仅操作本测试 Main PID 的确切 dialog，不使用全局输入。这是无模型请求的本地选集，不包含仍缺合法前提的其他业务。
- 最终冻结源码的完整 `pnpm run check:e2e` 原件 `.scratch/e2e-acceptance-2026-10-24-static-all-1792910069057212500/` 仍 **exit1**，结构检查精确拒绝相同四份受控旧文件，后续质量子命令因 `&&` 未在本轮执行。2.01秒、输入稳定、整树1 GiB硬限、峰值355,131,392 B、未强清/owned空/锁释放。独立实算928质量、932目录/picker、979四例及本次完整门禁的137文件manifest前后与跨轮完全一致（排序紧凑JSON SHA-256 `3e1d10174627eec998aff5d3f242e376cb51b7863cd1a08d4d0e93920bc470c1`）；这只证明同一测试快照，不把分项与各独立运行拼成完整门禁通过。
- **尚未完成 current 全量 E2E、未退役旧入口**；38个旧case的current acceptance仍为unverified。目录契约适配已真实通过，未达四例已在冻结输入下完成断言，但退出worker错误仍使整轮失败。剩余边界为原生picker控件、Provider本地认证冲突、Cron重叠对话框、Tasks读取409、产品正常原生退出及其余真实外部前提；不扩产品修复或伪造成功。封存13例、各current分组和下文图片重开均不替代完整42 licensed / 2 unlicensed验收，不拼轮洗绿。

## 2026-10-25：历史图片修复后的正常重开验收

- **原缺图会话真实重开通过**。复用专用 licensed Profile，正常 UI 打开原完整 identity；`identityHash=cc6fe3789301d3a990c0be1b78a70a71fe1a82b8e57aee6496b144f5a4805511` 与旧失败轮一致。`sendClicks=0 / forcedReloads=0 / userTextPresent=true / imageCount=1 / imageDecoded=true / missingPreview=false`；已亲看截图，红色 PNG 与原文字均可见。未重发或请求模型，历史 opaque reference 不读写持久 preview cache。
- 原件 `.scratch/chat-normal-use-2026-10-24-reopen-1792866569787163100/` 的 `result.json / guard.json / session.json / after-app-reopen.png`。整轮 exit0、53.69 秒、正常 close；同 owned OpenClaw `PID34296 / processIdentityHash4707d89e` 的 start → settle 为 `graceful / exit0 / signal=null`。整树 2 GiB 硬限、12 GiB 运行余量保留，峰值 1,362,063,360 B、最低可用 16,778,227,712 B；未强清、owned 空、Profile 锁释放。
- 工件：`media-build-20261025-f4c82e1d9a70` 配套 Host + Vite 与 `media-compose-20261025-a21d870f6b39` 纯组合均 exit0、未强清、owned 空。共同源码 seal `729244bd3828d1fc5eaffd493fa4b5be4961003840f1454c7ff2d264c4fe8f68`，Host SHA-256 `dd19acc8dad833c08d26009772013de79f3090ac1091083585528d8482a075d0`；完整 CLI38d7 与旧2d08原生资源明确作为封存依赖，不宣称 current CLI/app-server 或 World 验收。原件均在 `.scratch/world-implementation-2026-10-21/`。
- 修复沿原生媒体事实 → 无路径稳定引用 → 原 `media.thumbnail` → 原生归属复核与授权 HTTP → 现有图片卡片，不恢复统一 Changed 刷新实验、不伪造 outgoing/relativePath、不建媒体库。现有 3 个媒体/附件测试文件 46 项、Renderer 类型检查、定向 10 文件 lint 均通过。早先 Rust check 的 cargo 自身 exit0，但辅助进程残留被 guard 清理、整轮 exit1，仍保留该失败；随后配套 Host 构建整轮通过。首轮 e7 配套构建因 CLI current-source 门拒绝、未启动 Vite，失败原件亦保留。
- 本次只证明原会话正常关闭后重开恢复图片，不替代完整 licensed suite、`check:e2e`、模型回复完成后切换会话或 reset/跨会话拒绝验收；本轮没有新增测试代码。

## 2026-10-25：撤回后的正常使用验证

用户要求正常操作验证，不强制刷新、不修产品。使用专用 licensed Profile、2d09 新桌面与撤回后 62bc Host（SHA-256 `f87675713281facfa79df9513f488f232622e5942cf2b9a750338becde39be5f`）；配套组合原件 `.scratch/chat-normal-use-compose-2026-10-25-1792858923856985000/`。本次构建按用户明确要求仅移除 16 GiB 启动前内存门槛，8 GiB 进程树硬限与 8 GiB 运行期余量保留；独占 2d09 Vite exit0、源 seal 前后相同、无 owned 遗留，未修改原 guard 或旧失败收据。

- **发送：即时文字与图片解码正常，但 90 秒没有实际回复**，界面仍为“正在思考”。仅点击一次发送，未重发、未强制刷新；尚未到会话切换步骤。原件 `.scratch/chat-normal-use-2026-10-24-send-1792858975740747300/` 的 result / guard / immediate-preview.png / failure.png。不能据此认定模型、provider 或会话历史是根因。
- **正常关闭后重开同一完整 identity：文字保留，图片未显示**。`sendClicks=0 / forcedReloads=0 / userTextPresent=true / imageCount=0 / imageDecoded=false`；已亲看 after-app-reopen.png。原件 `.scratch/chat-normal-use-2026-10-24-reopen-1792859140798858400/`，identity hash 与发送轮完全一致。这是回复未完成后正常退出再重开的观察，不代表“回复完成后切换会话”也已验证，亦不证明图片未落盘或具体责任层。
- 两轮结果均 exit1，业务验证未通过；应用 Main 均 exit0，OpenClaw 两轮各自同一 child 的 start → settle 均 `graceful / exit0 / signal=null`，guard 未强清、owned 空、锁释放。没有恢复已撤回的历史刷新或媒体读取试改，没有修改产品代码。
- 完整 licensed 7 例、unlicensed 2 例与完整 check:e2e 本次未运行；下文旧 suite 结果与撤回前工件均为历史记录，不拼接为当前通过。

## 以下为 2026-10-24 的历史记录

**最新结论：迁移未完成，2d06 完整 licensed 仍失败于 PNG 刷新回读。** 最新完整轮 3 passed / 1 failed / 3 未运行 / exit1；Workspace 与 PNG 即时原文、实际解码显示、防泄漏通过，reload 后重开完整 identity 会话仍缺 `sentText` 45 秒。2d08 PNG 定向也已 0 passed / 1 failed / exit1，统一失效后仍在同点失败；现正核对 fresh history 与 payload，不能称根因闭环或断言 native 未持久化。该轮原生 child graceful / exit0 / signal=null，不代表 suite 通过。2d06 最新完整 unlicensed 2 passed / exit0、独立代理 1 passed / exit0（两次保存通知与真实 reload 回读均过）；此前公开附件 + 许可定向 2 passed。保留旧代理 90 秒失败，不把分轮结果拼成完整 licensed 7 例通过；旧五入口及完整 `check:e2e` 结构阻断仍保留。

2026-10-24 用户要求撤回未完成修复：历史刷新实验已恢复原 reason/phase、`has_message_cursor` 与 owner-release 筛选，移除配套诊断；历史图片读取的 12 个文件相关改动亦已撤回，删除新增 gateway/media.rs 与 session/media.rs。11 个文件 diff 为空，Sessions model 仅保留原有两处非媒体 execution-context 改动；即时图片预览、原生退出与测试修正未动，媒体实验符号残留扫描为空。未证明原刷新逻辑是本次失败原因。下文统一失效与历史媒体读取描述仅为已撤回实验记录，不是当前实现。未重建或重跑，2d07/2d08 工件仍包含撤回前代码，不代表当前源码。撤回记录：`.scratch/history-media-rollback-20261024-1792855632708246800/result.json`。

## 2026-10-24：新工件复验（完整轮与定向分列，仍阻塞）

- 工件为 `.scratch/world-implementation-2026-10-21/e2e-desktop-closure-20261024-2d05-shadow/`，Host SHA-256 `565db375213eec13d610a5e2879ddbbc1f3654586c0be853114267de183558d0`；包含本轮 Renderer / Main / preload 与 `owned-stdin-stop` producer。交付原件为 `.scratch/world-implementation-2026-10-21/e2e-desktop-closure-20261024-2d05.{artifact,result,guard.result}.json`：success=true、exit0、未强清、owned 空；工件成功不替代业务验收。
- 完整 **unlicensed：2 passed / 0 failed / 0 skipped，命令 exit0，workerErrors=[]**。原件 `.scratch/e2e-acceptance-2026-10-24-unlicensed-all-1792837576288553400/` 的 stdout / guard：OpenClaw `no_process`，未强清、owned 空。
- 2d05 完整 **licensed：3 passed / 1 failed / 3 未运行，命令 exit1**。原件 `.scratch/e2e-acceptance-2026-10-24-licensed-all-1792839243546768000/`：账号、完整 Chat、Workspace 通过；Workspace 的正常独立 Agent 创建 → 中文 `AGENTS.md` 预览 → 精确删除均通过，不再把早先工作区准备失败当作最新阻塞。
- 同轮 PNG 刷新前的真实发送、原文、图片实际解码显示与防泄漏均通过；失败在真实 reload 后重开完整 identity 的原会话，`sentText` 45 秒仍不可见。本轮当时未得根因；主会话后续由 native producer 与现有链证明：`phaseMessage` 即使带游标仍只是 invalidation，不交付正文。已在 event_router 去除 `has_message_cursor` 排除，并在 protocol 删除孤立字段；后续 2d04 Host build / stage 成功，但 2d06 真实复验仍在同点失败，已证该单点不足，继续只读重新归因；保留本轮失败，不归因为 decode。`maxFailures=1` 停止，worker error 记录提前停止，后 3 例未运行，不能拼轮宣称完整 7 例通过。
- 同轮原生退出由 guard 记录同一 child **PID5772 / identity hash474b96a6** 的 start → settle，结果 `graceful / exit0 / signal=null`；guard `forcedTermination=false`、owned 空。它证明该 child 本轮自然退出，不抹去旧 forced / exit1，也不把 suite 的 exit1 改称通过。
- 另跑公开附件 + 许可 **2 passed / 0 failed，命令 exit0，workerErrors=[]**，原件 `.scratch/e2e-acceptance-2026-10-24-licensed-public-1792839534674498200/`。OpenClaw 同一 child PID27276 / hashccaf6c58 的 start → settle 为 graceful / exit0 / signal=null，guard 未强清、owned 空；仅定向两例，不是完整 7 例通过。
- 此前代理定向 **0 passed / 1 failed，命令 exit1**，原件 `.scratch/e2e-acceptance-2026-10-24-licensed-proxy-1792839587075523000/`：场景总 90 秒超时；主会话亲核首次保存约 44.6 秒已成功，第二次保存约 74.8 秒才开始，随后被总时限截断，未到 reload。该次运行未确认第二次保存结果，后续回读已核清如下；不自动重发或按历史定向 pass 宣称当前通过。guard 未强清、owned 空；OpenClaw PID12684 / hash491e3911 自然退出 graceful / exit0 / signal=null，不改变本例失败。
- 代理后续正常 UI + 公开只读回读原件 `.scratch/settings-readback-2026-10-24-1792840206203906300/{result,guard}.json`：`mutationsSubmitted=0`、`messageSent=false`、completed / ownerClosed=true、root exit0、未强清、owned 空。UI 为禁用 / 空服务器 / 保存 disabled，gateway running / ready / connected；公开 CallLog 的 settlement revision9 / 10 均 confirmed + succeeded，分别耗时 44.231 / 23.471 秒，第二次保存不再未决。主会话核实首次保存含约 19.5 秒冷启动余量，每次 native 启动约 23 秒；最终 stop 3.16 秒 / graceful0，不是耗尽 30 秒退出预算。保留上述代理 90 秒失败；该次回读不替代完整用例，后续真实 reload 验收另见 2d06 代理通过记录。
- fixture 现仅在 licensed worker `use` 前复用 `waitForSessionCatalog`，启动归 worker 90 秒；case90秒 / save45秒 / 全部断言不放宽，unlicensed 不等 gateway。变更后质量分项原件 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792841884905537100/`：ESLint、tsc、治理自检均 exit0，135 lint / 64 层间边 / 17 结构通过，root18720 exit0、未强清、owned 空；此前 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792839230876211000/` 亦全0。旧三 spec、公共 fixture、根旧配置共五入口仍保留；完整 `check:e2e` 的四个旧受控文件结构拒绝尚未消除，分项全0不替代整门禁。
- 独立 Host 验证载体 2d03 实际 build 失败：主会话核实唯一错误为 World `query/receipt.rs:360` E0308；host-build exit101、`hostStageSucceeded=false`，未产新 Host，后续两项 test 均未执行，不接管 peer World 业务。原件 `.scratch/world-implementation-2026-10-21/e2e-openclaw-validation-20261024-2d03.*` 的 result / guard / source 前后记录：输入 SHA-256 `9c3b7f6cd203dbe7d9990c66baa39ad12d3627d025c7bc34de12a482624825c6` 前后完全相同，changedInputs / changedLeaves 为空、formalUnchanged=true；outer exit1、未强清、owned 空。此失败不能证明上述改源已通过构建或验收。

- 后续 2d04 **Host build exit0（351.376 秒），独立 stage 成功；整载体仍失败**。新 PE 为 496131072 bytes，SHA-256 `25ee0dc8c0df08e413e967ab620022407d19beb39487e36b6498e3a943bd7ee3`；T0 / stage / final source 均为 `a2d05458530f5cd45dc434628548c74c6b1970467b08b6243eb8577190d0138b`，changedInputs / changedLeaves 为空、formalUnchanged=true。后续 lifecycle lib 因缺 test imports / contracts 编译 exit101，tests 实际未运行，`native_lifecycle` compile-only 未执行；guard root13684 exit1、未强清、owned 空。原件 `.scratch/world-implementation-2026-10-21/e2e-openclaw-validation-20261024-2d04.{host-stage,result,guard.result,source-*,artifact}.json`；不以 Host stage 成功覆盖整体失败。
- 2d06 纯复制组合 **success=true / exit0**，仅以该新 Host 替换 2d05 的 Host，其余资源 exact，无重新编译或 patch；guard root31444、未强清、owned 空。原件 `.scratch/world-implementation-2026-10-21/e2e-desktop-closure-20261024-2d06.{result,guard.result,artifact,source-layout-*,receipts-*}.json`。该复制成功不代表后续业务通过。
- **最新 2d06 完整 licensed 已失败：3 passed / 1 failed / 3 未运行，exit1**。原件 `.scratch/e2e-acceptance-2026-10-24-licensed-all-1792843529404362500/`：Workspace 16.6 秒完整通过，PNG 即时原文 / 实际解码 / 防泄漏通过，仍在 reload 重开原完整 identity 会话后等待 `sentText` 45 秒失败。workerErrors 记 maxFailures 提前停止；guard root31592、127.51 秒、未强清、owned 空、锁释放。同 child PID34472 / hashf2ef34dc 的 start → settle 为 graceful / exit0 / signal=null；Message invalidation 单点并未闭环，不抹去本轮失败。不把后续独立通过结果拼作完整 7 例通过。
- **2d06 最新完整 unlicensed：2 passed / 0 failed / 0 skipped，exit0，workerErrors=[]，无 flaky**。原件 `.scratch/e2e-acceptance-2026-10-24-unlicensed-all-1792843694898099500/`：guard root23976、24.08 秒、未强清、owned 空、锁释放；OpenClaw `no_process`。
- **2d06 最新独立代理：1 passed / 0 failed / 0 skipped，exit0，workerErrors=[]，无 flaky**。原件 `.scratch/e2e-acceptance-2026-10-24-licensed-proxy-1792843719148866200/`：两次 save 成功通知与真实 reload 后禁用 / 空 server 均通过，case90秒 / save45秒未放宽；guard root34184、112.49 秒（含 worker 启动）、未强清、owned 空、锁释放。同 child PID18600 / hash8c8ec76d 的 start1792843830925 → settle1792843831149 为 graceful / exit0 / signal=null。保留旧超时失败，仍不替代完整 licensed 失败。
- E2E 已恢复旧 Workspace 隔离 marker 负向断言；最新质量分项原件 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792842552207207500/`：ESLint / tsc / 治理自检全0，135 lint / 64 边 / 17 结构，root14272 exit0、未强清、owned 空；仍非完整 `check:e2e`。

- 2d07 **Host build PID10804 exit0（90 秒）、`native_lifecycle --no-run` PID28868 exit0（51.95 秒）**；后者仅编译，没有执行测试。`libTestsExecuted=false / libTestsSkipped=true`，2d04 既有 169 个 lib 编译错误仍保留，不称全部 Rust tests 通过。T0 / stage / final source 均为 `c5f0718afe1b6339939eb7accd788875ec8c776f363b4d95b303b506ba3a5ecd`，changedInputs / changedLeaves 为空、formalUnchanged=true；独立 Host 496133632 bytes / SHA-256 `d4807637185f1bec9fa61e6cd8cf78148530c41d8331a5fa8833ecebdae5d232`。原件 `.scratch/world-implementation-2026-10-21/e2e-openclaw-validation-20261024-2d07.{result,host-stage,guard.result,artifact}.json`；guard root34008 exit0、未强清、owned 空，峰值 6146215936 bytes、最低可用 11939377152 bytes。
- 2d08 组合 **success=true / exit0**：以 immutable 2d06 复制到新 shadow，仅替换上述 Host，无 build / patch；原件 `.scratch/world-implementation-2026-10-21/e2e-desktop-closure-20261024-2d08.{result,guard.result,artifact}.json`。guard root11772 exit0、未强清、owned 空，峰值 255246336 bytes、最低可用 21419245568 bytes；PNG 定向终态失败如下，2d08 完整 licensed 7 例与 unlicensed 2 例未执行，最新完整 licensed 仍以 2d06 失败为准。
- 主会话源证 `session-change-event.ts:178` 与实际 bundle:95 的 reason 合并会覆盖旧 payload；当前改为已绑定且 accepted 的 Changed 统一 snapshot invalidation，删除 reason 白名单 / owner_release 特判，复用 single-inflight sync，不再补 reason 字符串。纯 metadata 事件可能增加 RPC，2d08 定向已证同点仍失败，不称统一失效足够；原 phaseMessage 单点失败保留。案例 [03：会话历史失效](../../.scratch/electron-e2e-governance/issues/03-session-history-invalidation.md)、[04：OpenClaw lib 测试漂移](../../.scratch/electron-e2e-governance/issues/04-openclaw-lib-test-drift.md)。

- **2d08 PNG 定向实际失败：0 passed / 1 failed / exit1**，原件 `.scratch/e2e-acceptance-2026-10-24-licensed-png-1792845086744173200/` 的 guard / stdout / test-results。即时显示、原文、实际解码与防泄漏通过，仍在 reload 后缺 `sentText` 45 秒；workerErrors 记 maxFailures。guard root8196、110.45 秒、未强清、owned 空、锁释放，峰值 1818767360 bytes、最低可用 19472351232 bytes。同 child PID33680 / hashfd2a062e 的 start1792845192279 → settle1792845196309 为 graceful / exit0 / signal=null。当前重新核对 fresh history 与 payload，未得根因闭环，不推断 native 没有持久化。

此前新工件完整 licensed 的 2 passed 阶段（1792835810569141700 / 1792836133986771300 / 1792836632687833700）与后来 3 passed 失败（1792837765634827400 / 1792838406664784900）均 exit1；原件分别在 `.scratch/e2e-acceptance-2026-10-24-licensed-all-<编号>/`，保留历史，不作最新结果。

## 2026-10-24：剩余链路实施（历史阶段，后续复验见上）

- Workspace 正常 UI 创建不传初始化覆盖值，Rust 缺省为 `MainAgentTemplate`，原生创建成功后执行模板初始化。用自有独立 Agent 验证 AGENTS.md，正文断言取产品中文模板；不补默认 main、不改变 sealed/plain 选择。
- 图片复用原生媒体事实与现有鉴权 assistant-media HTTP，不增加任意文件读取或伪造 outgoing record。已证 `chat.message.get` 可回退 reset archive，且 reset 保留 sessionId，故不将两者当作当前可见归属证明。已冻结现有协议内的有界读取：active history cursor → 按原生序号定点页精确核消息与媒体 → 受限 HTTP bytes → 原 cursor 必须仍返回 delta，前后核 session binding；不改 native 协议、不扫描完整历史。公开引用上限保持 512，实际解码与刷新、安全拒绝路径仍待验收。
- 原 UI 与公开 capability 场景共用的 70-byte PNG 字面量另有真实夹具错误：stdlib 检查得到 IDAT CRC 错误，zlib 解压报 `incorrect data check`。已生成同尺寸、同长度的合法 RGBA PNG 修正夹具，保留图片实际解码与发送防泄漏断言；此项不替代生产历史媒体链修复或真实应用验收。
- 退出复用 owned child stdin 与原生 run-loop 的 stop/drain/close；producer 仅在现有 `scripts/openclaw-bundle-patches.mjs` 增加 owned 停止入口，不依赖 Windows SIGTERM。Rust stop → shutdown/join 的接线仍在实施，强制清理保留真实结果。
- producer 单次轻量验证通过：语法、复制到独占目录的 bundle 应用与二次幂等、64 个固定帧分块/拒绝/清理分支均通过。原件 `.scratch/owned-stdin-stop-check-2026-10-24-1792825725572081700/`，guard root30668 exit0、未强制终止、owned 空。未启动 native，不证明实际自然退出，也未改变正式 bundle 或已运行工件。

### 新源码首轮统一静态

`.scratch/e2e-acceptance-2026-10-24-integration-all-1792827545937336200/`：Root 七个媒体消费叶 ESLint、Renderer tsc、Electron tsc（noEmit、关闭 composite/incremental）以及 E2E ESLint 均 exit0；E2E tsc exit2，报 UseChat 的 NodeList 迭代与 Interaction actor 不提供 `attemptsTo`，共 5 个错误。按首失败停止，治理自检未执行；已交原 writer 修正 API 使用，不修改 tsconfig 或治理规则。本轮 root11012 exit2、wrapper exit1、未强清、owned 空、34.59 秒，未构建或启动应用；不能称静态全通过。

修正两叶后，仅复验变更叶 ESLint、E2E tsc 与此前未执行的治理自检，三项均 exit0（135 lint、64 层间边、17 结构）。原件 `.scratch/e2e-acceptance-2026-10-24-remainder-all-1792828149955552900/`，root27280 exit0、未强清、owned 空、12.03 秒。当前 Root 与新 E2E 静态子项已通过；完整 `check:e2e` 仍待真实验收后退役旧入口再执行，不把分项结果替代整门禁或业务通过。

## 2026-10-24：专用 Profile 配置后的完整复验（仍阻塞）

本轮复用通过正常 UI 配置的专用授权 Profile 与现有仓库应用工件，不构建、不读取日常 Profile、不改产品或成功断言；用户已授权真实模型消息验证。启动前记录 Main / preload / Renderer / Host 四工件身份，原件归档于 `.scratch/e2e-acceptance-2026-10-24-licensed-1792815057270742300/`。

- 完整 `licensed` 7 例：**2 passed / 1 failed / 4 未运行，命令 exit1**。账号、完整 Chat 可用通过；Workspace 例的独立 `sessions.create` 本轮原生返回 `succeeded`，完整公开身份断言也通过，不再把历史创建拒绝或 unknown 当作当前阻塞。
- 当前失败点是 Workspace 的 `AGENTS.md` 不可见。已亲看失败截图及页面快照：OpenClaw / main 已选中，工作区只显示 `IDENTITY.md`。尚未证明是根目录选择、原生文件初始化还是前提问题；保留原断言，不改成预览别的文件或写入假数据来通过。
- `maxFailures=1` 正常停止，UI PNG、公开附件 queued / replay、代理与许可例本轮未运行；报告另有停止运行的 worker error，不能称整轮通过。
- Main 29420 / launcher 28524 exit0，guard root 4804 exit1、未强清、owned 空、Profile 锁已释放。产品日志另记 OpenClaw 子进程 6764 shutdown `forced / exit1`，故不能把 Main 正常退出扩称全部子进程正常退出。
- 旧三份 spec、公共 fixture、根旧配置仍保留，迁移未完成。额外 24 份忽略 spec / 33 个静态声明已单独记录在 [额外旧 E2E 清单](LEGACY_INVENTORY.md)，本轮不执行、迁移或删除。

### 附件定向运行与未授权完整复验

- 定向选择原有 UI PNG、公开附件 capability、授权三例，共享一个 Electron / 专用 Profile：**0 passed / 1 failed / 2 未运行，exit1**。PNG 已拖入并达到 ready，失败发生在发送前：测试打开会话切换弹层后再点 identity 按钮，真实 `chat-switchboard-backdrop` 拦截该点击 45 秒；本轮未发送消息或创建会话。已仅在 E2E Page 增加既有遮罩定位，Task 的两处关闭动作改为正常点击遮罩，不 force、不改产品和断言，尚待修正后实跑。
- 定向 run 原件：`.scratch/e2e-acceptance-2026-10-24-licensed-remaining-1792815482292163800/`。Main 27712 / launcher 8860 exit0，guard root 13448 exit1、未强清、owned 空、锁无；产品日志仍记 OpenClaw 17300 shutdown `forced / exit1`。
- 同一套应用工件执行完整 `unlicensed`：**2 passed / 0 failed / 0 skipped，命令 exit0，worker errors 空**。Main 29208 / launcher 11656 exit0，guard root 26880 exit0、未强清、owned 空；该轮 OpenClaw shutdown 为 `no_process`。临时未授权 Profile 依 owner 正常清理，不借用专用授权。
- 未授权完整通过的原件：`.scratch/e2e-acceptance-2026-10-24-unlicensed-all-1792815601399685600/`；不再把历史未授权 teardown 失败当作本轮结论，亦不据此声称授权业务已通过。

### 遮罩动作修正后的静态检查

`pnpm run check:e2e` 实跑仍 exit1，只因四个受控旧文件尚未退役；没有改规则或删文件洗绿。另行执行新工程 ESLint、tsc、治理自检均 exit0，135 个真实 lint 案例、64 条层间边、17 个结构案例通过。对应原件为 `.scratch/e2e-acceptance-2026-10-24-static-all-1792816008822155700/` 与 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792816064653452600/`；分项通过不替代完整门禁。首次分项包装因临时 runner 将 `quality` 错传给复用的 guard 参数检查而未执行，修正参数后才取得上述通过结果，未调整检查内容。

### 遮罩修正后的附件复验

同一原有三例定向选择再跑，**0 passed / 1 failed / 2 未运行，命令 exit1**。遮罩关闭动作已越过，PNG ready、点击发送、真实会话目录增长、原文 `Describe this image.` 与无目录错误均通过；同次 native create 为 `succeeded`。随后用户消息内 `img[alt="e2e-attachment.png"]` 15 秒仍不可见，已亲看截图确认只有文字，没有图片。模型回复自述无法理解图像，但这不是图片丢失根因的独立证据，不据此换模型、增加 vision provider 或修改断言。公开 capability 与授权例仍未运行，不把多次定向运行拼成完整 suite 通过。

原件：`.scratch/e2e-acceptance-2026-10-24-licensed-remaining-1792816107757282400/`。Main 13632 / launcher 28840 exit0，guard root 7196 exit1、未强清、owned 空、锁无；OpenClaw 4168 shutdown 仍为 `forced / exit1`。本轮应用运行停止，不盲重发消息或重复未知代理保存。

Workspace 只读源码核对显示：目录请求按当前 endpoint / agentId 解析根，独立 create 成功不证明该根执行过完整 bootstrap；交付目录的五个 main-agent 模板均存在，但不能用磁盘存在替代执行证据。保留 AGENTS.md 原预期与未通过状态。代理旧保存 `outcome_unknown` 未经公开回读确认，本轮未重试。

### 公开 capability 与许可定向运行

原有两例同一共享 Electron / 专用授权 Profile 定向执行：**0 passed / 1 failed / 1 未运行，exit1**。公开 capability 例在独立创建阶段返回 HTTP200、`{outcome:"unknown"}`，未到 stage / send / queued / replay；授权例按 maxFailures=1 未运行。此次失败与前述明确 ready 后创建成功分开记录，不能互相替代，也不能归因 harness。

同次 Trace 已定向核对并保留原身份：`agent:main:e2e-attachment-0296a970-8586-4181-bc20-fa3db6ee5b3c`。列表等待约 3.04 秒返回；创建调用约 13.91 秒后返回 unknown。原生日志无该轮 create request/result，Host control ready 在 04:37:42.908Z 才出现，此轮没有 OpenClaw first-control-ready 记录；这些只界定观测边界，尚不能证明 native 是否收到 mutation，禁止重发或宣称已恢复。失败截图仍为登录页面，公开场景没有声明进入本地工作区。

原件：`.scratch/e2e-acceptance-2026-10-24-licensed-public-1792816640644035100/`。Main 29248 / launcher 8952 exit0，guard root 14660 exit1、未强清、owned 空、锁无；OpenClaw 18200 shutdown 为 `forced / exit1`。本轮不继续启动，不把新请求作为未知身份的恢复。

### 公开场景有效就绪门与发送契约核对

先前 `waitForFunction(async …)` 的 Promise 被当前 Playwright 1.64.0 轮询实现当作 truthy，首次异步结果为 false 也不会重试；Ability 又丢弃返回值后记为 ready。因此撤回“旧 catalogReady=true 足以证明原生列表成功”的推断。已改为 Node 侧有截止的循环，每次 `await page.evaluate` 取得真实 boolean，同时确认 gateway running / gatewayReady / connected 与公开 sessions 数组；独立公开 Scenario 复用 EnterChat 声明起点，不加固定 sleep、不重发旧 unknown 身份。

修正后原两例定向运行仍失败，但已越过就绪门、独立 create 完整身份和 PNG staging，失败推进到 baseline：实际 **HTTP200 / outcome=succeeded**，原断言要求 HTTP202 / queued。原件 `.scratch/e2e-acceptance-2026-10-24-licensed-public-1792818974685801300/`：0 passed / 1 failed / 1 未运行，命令 exit1，报告含 maxFailures 停止错误；Main 3300 / launcher 30660 exit0，guard root 3496、未强清、owned 空、锁无。四工件 SHA 与此前完整轮一致；未把新请求当旧 unknown 的恢复。

只读对照确认旧 spec 传公开入口不接受的 `sessions.send`，迁入时已改为公开 `sessions.prompt` / `sessions.sendWithMedia`，却错误继承了 queued 假设。当前 OpenClaw 普通 `chat.send` 先响应 `status=started` 再 dispatch，Integration 映射 succeeded，Sessions / Electron 保留 HTTP200；仅 Queued variant 为 202，runId 不是异步开关。依据 `electron/api/routes/sessions.ts:1547-1624`、`runtime-host/integrations/openclaw/src/session/adapters/runtime.rs:408-428`、`runtime-host/modules/sessions/src/adapters/loopback/send/mod.rs:170-184` 与原生 `openclaw/src/gateway/server-methods/chat-send-handler.ts:501-531`，新 E2E 校正为严格 HTTP200 / succeeded / started / 非空 runId，附件防泄露与 replay 固定错误断言不变。此为公开契约校正，不是产品修复，也不表示模型回答完成；校正后的真实复验另记。

就绪修正后的 ESLint / tsc / 治理自检均 exit0，135 lint / 64 边 / 17 结构通过，原件 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792818767189622200/`；完整 check:e2e 仍因旧入口保留而阻断，不以分项代替。

### 公开附件与许可同 run 通过

按上述当前公开契约校正后，原公开附件与许可两例在同一共享 Electron 中 **2 passed / 0 failed / 0 skipped，命令 exit0，worker errors 空**。真实 gateway / catalog 就绪、独立会话完整身份、staging、文本与 PNG 的 HTTP200 / succeeded / started / 非空 runId 均通过；四项防泄露与同 staged ID / 新 runId 重放的 HTTP500 固定公开错误均通过。该场景验证发送受理与附件 custody，不证明模型理解图片或 UI 消息图片可见，后者仍由 UI PNG 原例验收。

原件 `.scratch/e2e-acceptance-2026-10-24-licensed-public-1792820253790880700/`：Main 30660 / launcher 32120 exit0，guard root 28944、未强清、owned 空、锁无。整个 licensed 7 例仍未通过，旧入口保留；OpenClaw 子进程终态另核，不用 Main0 代替。

### 专用许可独立验收

原许可场景单独执行 **1 passed / 0 failed / 0 skipped，命令 exit0，worker errors 空**，未重新激活。原件 `.scratch/e2e-acceptance-2026-10-24-licensed-license-1792819447777685500/`：Main 11416 / launcher 30440 exit0，guard root 23920、未强清、owned 空、锁无。它补齐此前被 maxFailures 挡住的业务证据，不拼作完整 licensed 7 例通过，亦不将 Main0 扩称 OpenClaw 子进程正常退出。

### 代理旧 unknown 的公开只读回读

通过同一专用 Profile 的正常 UI 进入代理设置，未保存、未复位、未发消息，并用公开 `/api/settings`、gateway status、settings CallLog 核对。UI 与 desired 均为禁用 / 空服务器 / 保存按钮 disabled；gateway 为 running / gatewayReady / connected。公开 CallLog 的旧 revision1 仍如实是 outcome_unknown，但之后已有 revision2–6 的 confirmed；最新 revision6 succeeded，因此不能继续把旧 mutation 当作当前未决状态，也不把该历史记录改称 confirmed。只读结果不单凭 desired 值宣称运行时效果已验证，代理原完整业务仍需另跑。

原件 `.scratch/settings-readback-2026-10-24-1792820096495944200/`，记录 mutationsSubmitted=0、messageSent=false、completed=true；Main 20928 / launcher 17856 exit0，guard root 9084 exit0、未强清、owned 空。截图仅含正常运行状态与遮盖输入的代理界面，未读取 Profile 配置或凭据。回执修正后的 ESLint / tsc / 治理自检再次全0，原件 `.scratch/e2e-acceptance-2026-10-24-quality-all-1792820096667629400/`；该静态检查与只读 App 并行，静态 guard 的 lock=true 属仍在运行的只读 owner，非残留抢锁。

### 代理完整业务定向通过

旧 unknown 已由上述公开事实核清后，运行原代理场景，不重发旧 mutation 或清空 Profile。正常 UI 的启用并保存、禁用并保存、两次成功通知与保存按钮恢复、reload 后禁用 / 空服务器 / 保存 disabled 均通过：**1 passed / 0 failed / 0 skipped，命令 exit0，worker errors 空**。原件 `.scratch/e2e-acceptance-2026-10-24-licensed-proxy-1792820446853122300/`：Main 20476 / launcher 30904 exit0，guard root 31256、未强清、owned 空、锁无。OpenClaw 32240 同 identity 在 41ms 内记录 shutdown forced / exit1，不扩称全部子进程正常退出。

### OpenClaw shutdown 的真实边界

只读核实：fixture `app.close()` 发起正常 Electron quit，Main 关闭 Host stdin，Host owner release 进入 `SupervisorLifecycleHandle::confirm_shutdown()`，直接调用 supervisor.shutdown 而非 stop；Foundation Shutdown 分支直接执行已归属进程 Job cleanup，Windows 调用 `TerminateJobObject(job, 1)`。`forced` 来自 destructive cleanup，1 是实现指定的真实终止码，不是测试工具错误或等待 30 秒后的 timeout。当前 OpenClawGracefulStop 也直接返回 Rejected，不发送原生自然 stop。依据 `runtime-host/integrations/openclaw/src/driver/owner.rs:62-88`、`runtime-host/integrations/openclaw/src/lifecycle/stop.rs:13-40`、`runtime-host/foundation/src/process/supervision/actor/control.rs:170-178,235-250` 与 `runtime-host/foundation/src/process/system/windows/job.rs:57-71`。

公开附件通过轮的 OpenClaw 22656 同样 forced / exit1；Host0、Electron0、outer guard owned 空只证明回收完成，不证明原生 drain / close / child0。自然退出的真实修复 owner 是 OpenClaw lifecycle 集成，不是测试 fixture；此轮只改测试，不改生产，不把强杀策略当验收豁免。

### 最终未授权与完整静态复验

本轮最终 E2E 代码下，完整 unlicensed 再次 **2 passed / 0 failed / 0 skipped，命令 exit0，worker errors 空**。原件 `.scratch/e2e-acceptance-2026-10-24-unlicensed-all-1792820682401838900/`：Main 1468 / launcher 32728 exit0，guard root 24348、未强清、owned 空、锁无，OpenClaw no_process。最终完整 `pnpm run check:e2e` 仍 exit1，仅四个旧受控文件结构拒绝，后续检查被短路；原件 `.scratch/e2e-acceptance-2026-10-24-static-all-1792820682576313700/`，root 31236、未强清、owned 空。分项质量检查全0不替代此完整失败。

### 剩余验收边界与停止条件

- **Workspace（归因纠正）**：真实 UI 只有 IDENTITY.md；启动仅 preseed identity、Windows skipBootstrap=true 与五模板 seed 仅显式 Create MainAgentTemplate 调用均是源码事实，但不足以证明启动缺陷。`runtime-host/modules/sealed-resource/src/store/agent.rs:417-432` 在有 plain source 时不使用 sealed source，盲补 AGENTS 可能改变来源选择；撤回“启动应 full seed”的修法。新例 `e2e/src/scenarios/licensed/chat.spec.ts:38` 的英文 `/You are|workspace/i` 与当前中文 `resources/agent-workspace-templates/main-agent/AGENTS.md` 也不匹配。应先通过正常业务准备有已知 AGENTS 内容的专用工作区，再核真实列表、预览和正文；若有读取缺口，再按明文/密封契约归属。不能测试写假文件、强补默认模板、关闭 skipBootstrap 或把本例标 pass；没有实施该修法。
- **UI 图片**：同次发送有 1 附件 / 70 bytes，但 public userMessage 只有 text。源码已证实正常 OpenClaw `__openclaw.media[].url=media://inbound/...` 可被 sanitizer 保留，而 Rust history 的 safe_native_media_reference 只接受 outgoing / HTTP(S)，会跳过该合法 fact；contentCount=1 不能排除 meta 里有媒体。仍缺本轮同一消息的 mediaCount / kind / contentType / hydrationSuppressed / urlClass 安全摘要，不能唯一归因此次丢图；不需 URL 原值、正文、路径或 base64。最窄协议锚点 `runtime-host/integrations/openclaw/src/session/window/history.rs:783-792,1161-1170` 与 `docs/openclaw-source/src/gateway/chat-display-projection.sanitize.ts:43-63`。另有 Renderer 乐观预览仅接受 blob 的独立不一致，不能用它替代历史链证明；不放开公共 data:/file: 边界。
- **自然退出**：上述 owner release 直接 destructive cleanup，OpenClawGracefulStop 尚未发原生 stop；必须有同一 child 身份的真实 drain / close / exit0，不能只将 forced 改名或忽略 exit1。

Workspace 先核测试前提，其余按真实生产 owner 调查或修复；不为跑绿改产品或契约，也不将本次修法讨论当作生产写入授权。全部本侧运行已终态、无归属残留、专用锁无，四工件 SHA 复核未变，连续资源窗已整体归还；不在相同证据下无限重跑。旧三 spec、fixture、根旧配置及额外 24 份均未删除，完整 licensed 与退役门仍未满足。

## 2026-10-24：修复后首轮真实 E2E（仍阻塞）

使用完整 `s36-shadow-project-160`，Host SHA-256 为 `b8552e053dbc1a5c02ab608b9fcfb2754e216a4553f5266cb1c97a1b57703f46`；不重建、不混用默认缓存工件、不读取日常 Profile。

- 静态：ESLint、tsc、治理自检 exit0；完整 `check:e2e` 仍因旧受控入口保留而 exit1，不放宽规则。
- `licensed`：账号和完整 Chat readiness 共 2 passed；Workspace 例在 Agent 页签定位失败，后 4 例未运行，命令 exit1。截图与 Trace 证明弹层已展开、OpenClaw/main 可见，真实按钮名是精确 `Agent`，而测试查找 `Agents|智能体`。已仅修 Page 该行，尚待复跑；不算 Workspace 通过。Main 38732 / launcher 41448 exit0，guard 未强杀、owned 空。
- `unlicensed`：2 项 UI passed，但 worker teardown 失败，Main 22024 / launcher 35288 exit1，命令 exit1；guard 未强杀、owned 空。日志显示 quit 发生在 Host control-ready 前，后续仍发起 OpenClaw autostart；shutdown 的 `sessionsTerminal=unsettled`，最终 runtime-host deadline forcing/forced。本轮未再见栈溢出；不能用等待 ready、固定 sleep 或忽略退出错误消除该失败。

原件为 `.scratch/world-implementation-2026-10-21/s36-e2e-164-{static,licensed,unlicensed}.guard.*`；两种 suite 完整报告分别归档于同目录 `s36-e2e-164-{licensed,unlicensed}.reports/`。旧入口仍保留，迁移未完成；163 的普通启动/status/正常退出成功不替代本次两种 Profile 的业务和退出验收。

### Agent 定位修正后复跑（166）

仅修 Page 为当前中文 `Agent` / 英文 `Agents` 后，同一完整 160 工件再跑 `licensed`：2 passed / 1 failed / 4 未运行，33.7s，命令 exit1。新定位和 OpenClaw draft 已越过；第三例在真实 `sessions.create` 得到 HTTP200、`outcome=target_rejected`，未创建会话，Workspace 尚未验收。Main 33200 / launcher 20636 exit0，Host graceful，guard 未强杀、owned 空。

定点源码核对确认 E2E 创建输入与现有 `hostSessionNew` 契约一致，key grammar 合法，成功裸 `SessionView` 的身份断言正确；不改参数或放宽成功条件。原日志的 create request 已有 configured model，145ms 后 native create result 为 target_rejected、无 native session ID。产品将 native Gateway rejection 细节归一为无详情拒绝，当前公开回执不足以判定具体原因；不能推断缺凭据或通过添加 UI 等待掩盖。原件为同目录 `s36-e2e-166-licensed.guard.*` 与 `s36-e2e-166-licensed.reports/`。

### 独立代理与许可定向验收（167）

原有两例以 `--grep '专用 Profile|禁用代理'` 运行，仍使用同一完整 160 工件、专用授权 Profile 与最终 Page 定位：0 passed / 1 failed / 1 未运行，72.17s，命令 exit1。代理例在首个保存操作等待成功确认 45s 失败；许可例因 maxFailures=1 未运行。Main 3836 / launcher 10580 exit0，Host 外层报告 graceful，guard 未强杀、owned 空；但产品日志另记 OpenClaw 子进程 29808 的 shutdown receipt 为 forced / exit1，不能把外层正常退出扩称所有子进程均正常退出。

原 Trace 的 frame snapshot `26165.958ms` 保存了真实 `data-type=error` 通知：「保存代理设置失败: Settings desired outcome is unknown; the change may still be applying. Refresh settings before retrying.」。通知随后移除，最终截图没有通知不表示保存成功。该失败不是 success 定位或文案漂移；保留成功断言，不自动重发、不以 saving/disabled 替代完成。专用 Profile 的变更是否应用尚未确认，不能盲目清理或复位，也不能宣称后续禁用和 reload 回读已验证。原件为同目录 `s36-e2e-167-licensed.guard.*` 与 `s36-e2e-167-licensed.reports/`。

## 2026-10-24：preload 观测门修正

后续自然启动 161 的原始日志已经记录 preload `bridge.ready`、Renderer `load.finished`、Host ready 与自然 status 200；但 `getLastWebPreferences()` 没有返回 `preload/preloadURL`，导致 carrier 整轮失败。这推翻了下节静态复核对该 getter 的判断，不是产品 preload 失败，不能为测试修改产品。

E2E Ability 已移除同样的 getter 门槛，保留启动前四工件 SHA 与实际 cwd、精确 Renderer URL；两种 Profile 均从真实页面调用原公开 `hostapi:fetch` 读取安全许可回执，`licensed` 的真实授权校验不变。尚未以修正后的 E2E 证明业务通过，旧入口仍保留；161 原件为 `.scratch/world-implementation-2026-10-21/s36-isolated-startup-161.result.json`，该轮整体仍失败。

## 2026-10-24：隔离工件选择修正（历史静态验证）

已修测试层 `E2E_MAIN` 只换桌面入口、cwd 仍指向仓库根的问题。默认缓存构建继续使用仓库根；其他入口必须为完整工程的 `dist-electron/main/index.js`，其工程根统一用于 Electron cwd 与工具预检。专用 Profile 路径不变，不修改产品 resolver、依赖或正式输出。

Ability 新增启动前 Main/preload/Renderer/Host 的流式 SHA-256 回执，启动后核对实际 cwd 与主窗口 preload；启动前文件身份不等于进程已加载，更不等于 Host ready。此修正不是 Host 栈溢出根因修复，也没有据此声称真实运行通过。

- 全 E2E tsc、ESLint exit0；135 lint / 64 层间边 / 17 structure 自检通过。
- 整树硬限 2 GiB，完整静态检查峰值 526.82 MiB、最低系统余量 17.62 GiB；路径规范化后 tsc/ESLint 再验 exit0，峰值 460.77 MiB、最低余量 17.73 GiB。
- 直接加载真实配置执行断言：默认缓存工程根、155 完整 shadow 工程根、preload/Renderer 路径、Profile 位置不变及非法 Main 布局拒绝均通过；未启动应用。整树限 1 GiB，峰值 45.01 MiB，最低系统余量 17.98 GiB。
- 有界只读复核未发现此次路径选择新增确定缺陷；不把窗口配置的 preload 路径当成功执行证明。保留 launch reject 后未证实退出时的 Profile 锁，禁止自动抢锁。另发现既存日志写失败可能跳过启动清理，记录为独立风险，本轮不顺手修改。
- 未构建、未启动应用；新增 cwd/preload 与工件回执尚待真实运行验证。旧入口仍保留，完整结构门禁仍阻断，迁移仍为 **BLOCKED**。

## 旧 5 例迁移（真实运行基线：实现已迁入，验收阻塞）

四个独占切片并发完成 Chat、公开附件 capability、代理与治理；只修改测试层，没有更改产品、API、许可契约或 native 工件。

| 验证 | 本轮结果 |
|---|---|
| E2E TypeScript、ESLint | 全部通过，0 warnings |
| 治理自检 | 135 项真实 lint 正反例、全部 64 条层间依赖、17 项结构正反例通过 |
| 双模式发现 | `licensed` 7 例 / 5 文件；`unlicensed` 2 例 / 2 文件，不等于业务通过 |
| 隔离 Vite build | exit0，Renderer/Main/preload 输出到 `e2e/.cache/app/`；未构建 Rust |
| `licensed` 真实运行 | **命令 exit1**：账号例 passed；完整 Chat 等待 45 秒失败；后 5 例未运行 |
| 许可回执 | `granted/valid/hasStoredKey/hasUsableCache=true`，`source=cache`，不是许可门禁 |
| `licensed` 应用生命周期 | 两个已运行场景共享 Main PID 41624 与专用 userData，launcher 28408，Electron exit0 |
| `unlicensed` 真实回归 | 两项 UI passed，但 **worker teardown 失败、命令 exit1**；Main 35748、launcher 41508，Electron exit1 |
| 完整 `pnpm run check:e2e` | **结构阶段 exit1**，四个旧受控文件仍在；没有放宽规则或恢复白名单 |
| 旧入口退役 | **未执行**：旧三份 spec、公共 fixture、根旧配置均保留，待真实验收后精确删除 |

### 产品阻塞的直接证据

`licensed` run 的 Host scope PID 39888 在 14:39:43.924Z 以 `3221225725 / 0xC00000FD` 退出，stderr 明确记录 `thread 'main' (28192) has overflowed its stack`；随后 runtime-endpoints 等请求在 ready 阶段 `UNAVAILABLE/status:null`。页面停在“正在准备聊天”，实际没有输入框，Trace 85 次输入框读取均为 false，无 SDK 读取异常。没有增加 sleep、放宽可用判据或把容器可见当成功。

`unlicensed` run 的 UI 结束后，产品约 25 秒进入 `forcing/forced`，reason=deadline、stage=startup；Host stderr 同样有 main stack overflow，Host scope activeProcesses=0，Electron 最终 exit1。UI passed 不能掩盖整次运行失败。栈溢出的具体源码根因未定位，不能由最后一条 TeamRun 日志推断。

稳定证据归档：`.scratch/e2e-migration-host-stack-6b6x4jpf/`（授权 run）及 `.scratch/e2e-migration-unlicensed-x9es1nyd/`（未授权回归），均保留 Playwright/Serenity 报告、session/exit 回执和日志；授权失败另有截图与 Trace。问题记录：`.scratch/electron-e2e-governance/issues/02-host-startup-stack-overflow.md`。后续运行会重建默认报告目录，归档副本不变。

### 旧断言的语义迁移

- smoke 不再等待当前已删除的 Chat heading；验证 workspace、可编辑输入框，并排除登录/许可页。
- 当前“新会话”先准备 draft、首送才创建。Workspace 例验证空 draft 与公开真实 create 的完整 identity，再经 UI 选择 OpenClaw Agent 预览 `AGENTS.md`；保留负向旧 Profile 标记及正文断言。
- PNG 仍真实 drag/drop、ready 后 Send、原文与消息图片、发送后目录增长、前后无托管路径。当前实现支持原生 PNG data URL，不强制已废弃的 blob-only；图片限定 user-message 内精确文件名，未放宽为任意图片。
- 公开 send 使用当前 `sessions.prompt/sessions.sendWithMedia`；create 返回裸 SessionView，校验完整 endpoint/agent/sessionKey。`202/queued/string runId`、四项防泄露、同 staged ID 重放 `500/固定公开错误` 均保留；本轮未到业务调用，不能声称已验证。
- 代理保存不再把 saving 瞬态 disabled 当完成；等待本次成功 toast 与按钮恢复，再断 disabled，并增加 UI reload 回读。真实保存本轮未运行。

### 资源、隔离与剩余范围

本轮 build 整树 Job 硬限 6 GiB，峰值 3990.66 MiB，最低系统余量 12.02 GiB；授权/未授权 run 硬限各 5 GiB，峰值分别 1107.50 / 1104.51 MiB，最低余量 14.84 / 15.36 GiB，均未触发 8 GiB 余量门。仅关闭自己持有的 Electron/Job。隔离 build 前后，本轮记录的日常 Renderer/Main/preload 三工件 hash 相同；不将此结论扩展到其他会话的后续写入。

使用现存 native 工件，已有回执没有实际 Host exe 绝对路径/hash，不据此证明当前 Rust 源码或与其他会话工件一致。未注入真实模型凭据、fake ready/queued 或调用收费模型；不是以缺 key 推断本次失败。CI 默认只运行 `unlicensed` 两例，尚未远端执行，不能称迁移的五例已成为 CI 实测门禁。

**本轮状态：部分完成、阻塞。** 产品启动恢复后须重新验收两种模式及正常退出，再精确删除旧入口、通过完整门禁；本轮未擅自转产品修复。

## 专用持久授权 Profile（迁移前历史验证）

用户提供的授权码已通过真实 UI 正常在线激活，未复制日常 Profile、未修改产品许可逻辑。

- 专用目录：`e2e/.profiles/licensed/`，实际 userData 为其下 `user-data/`；已忽略整个目录，不纳入版本管理。
- 首次激活回执：`state=granted`、`valid=true`、`source=server`、`hasStoredKey=true`、`hasUsableCache=true`。Main PID 30668，正常关闭 exit0。
- 重开同一 Profile 后，登录/注册基础场景及“已授权本地进入 → Lisence 已授权 → 实际打开通用设置 → 返回登录”均通过；Main PID 34880，两例共用同一实例和 userData，Electron exit0，完整命令 exit0。
- 独立 `unlicensed` 临时 Profile 的两例也通过，保留原 blocked、设置禁用、格式错误拒绝及显示/隐藏断言；完整命令 exit0。
- `check:e2e` 通过：3 份场景源码，按模式各选 2 例；结构、ESLint、TypeScript（含激活入口）、135 项 lint 正反例与 8 项结构正反例均通过。
- 激活未录 trace、截图或原始 console；key 仅在 stdin 和进程内存中使用，没有写入源码、命令行、环境变量或报告。持久化仅采用产品自身的授权密文、身份与缓存。
- 激活整树 Job 硬限 5 GiB，峰值 811 MiB，最低系统余量 18.58 GiB；已授权运行峰值 1,111 MiB，最低余量 18.50 GiB；未授权运行峰值 1,114 MiB，最低余量 18.52 GiB。均未触发 8 GiB 余量门。

激活及首次重开证据归档 `.scratch/e2e-licensed-profile-5O4XoE/`；未授权独立运行归档 `.scratch/e2e-unlicensed-profile-Oe0TOm/`。最终复跑 Main PID 27796，许可回执 `source=cache`，两例 passed、worker errors=0、Electron exit0；整树峰值 1,094 MiB，最低余量 18.56 GiB。已检查 306 份交付与证据文件，未发现本次授权码明文；检查不读取专用 Profile 内的许可文件。

这些是本机 ignored 证据。后续测试复用持久 Profile 的原生缓存/续验，不再次提交授权码。最终运行报告仍以退出码和 `test-results/results.json` 的 worker errors 为准。

本轮只修改 E2E 生命周期、准备入口、场景与文档，未重建桌面或 Rust 工件，未修改产品 shutdown。日常 Main/preload 的当前 hash 与早先记录已不同，因此不沿用此前的工件不变证明。下列启动中退出失败是先前实测事实；后续成功不能单独证明该产品问题已修复。

## 初次接入结果（历史）

**初次接入时两项 UI 场景通过，但真实应用退出失败。**

| 验证 | 结果 |
|---|---|
| 冻结锁文件离线安装 | 通过；未升级根 Playwright |
| `pnpm run check:e2e` | 通过：结构、ESLint、TypeScript、135 项真实 lint 正反例、8 项结构正反例；含全部 64 条层间依赖 |
| `pnpm --dir e2e test --list` | 2 例，来自同一场景文件 |
| 隔离 Vite 构建 | 通过；真实 Main/preload/Renderer，输出在 `.cache/app/`，保留生产 CommonJS 边界 |
| 登录/注册往返、空表单不可提交 | 通过 |
| 本地进入后授权门禁、格式错误拒绝、显示/隐藏授权码、返回登录 | 通过；未添加授权旁路 |
| Shared Profile + Shared Electron Instance | 通过：两例实际观察同一 Main PID 15800、同一专用 userData；同应用真实 CDP Browser |
| worker 退出 | **失败**：产品强制清理后 Electron exitCode=1、signal=null，测试命令 exit1 |
| 纯 JS Serenity HTML 与 Playwright 报告 | 已生成，无 Java |
| 失败证据 | 单独运行临时故意失败场景，验证实际截图、日志、Trace ZIP 和 Serenity 截图；临时场景已移除 |

失败证据自检的 Trace ZIP 共 62 项、689,316 字节，PNG 截图 139,144 字节，签名与 ZIP 完整性校验通过。该诊断场景不属于两项业务场景，不计作业务通过或产品回归。

## 真实退出阻塞

UI 结束后调用唯一应用 owner 的正常关闭入口，产品约 25 秒后报告：

```text
host.shutdown.attempt: terminal=false, sessionsTerminal=unsettled
OpenClaw 仍在 process-start / readiness，ready=false
Shutdown: forcing → forced，stage=runtime-host
RuntimeHost: exit1，process scope activeProcesses=0
Electron: exit1，signal=null
```

fixture 等待 35 秒接收产品总 30 秒退出预算内的真实收据，不把非零退出当成功。没有增加固定等待、等待无关 peer ready、mock ready 或修改产品 shutdown 来让结果变绿。只读源码发现已接纳 startup 与 shutdown 的顺序风险，但尚未证明本次唯一根因。

本地结果：`test-results/results.json` 包含两例 passed 及全局 worker error；`test-results/shared-electron-0/` 包含 session、exit 和完整日志。**Serenity 的场景通过数不包含这个 worker teardown 错误，完整运行必须以进程退出码和 Playwright worker errors 为准。** 失败 Profile 保留供诊断。

本地问题记录：`.scratch/electron-e2e-governance/issues/01-startup-shutdown.md`；实际 suite 报告归档 `.scratch/e2e-ui-and-exit-result-ZnxZNk/`，失败证据自检归档 `.scratch/e2e-failure-evidence-geaJiQ/`。这些是本机 ignored 证据，不是提交的仓库文件。

## 资源与隔离

- 最终隔离构建：整树 Windows Job 硬限 6 GiB，峰值 3,933 MiB，系统可用内存最低 14.50 GiB。
- 两例实际运行：整树硬限 5 GiB，峰值 1,110 MiB，系统可用内存最低 19.30 GiB。
- 运行期间持续检查 8 GiB 系统余量；未触发资源终止。未对未知进程执行终止操作。
- 原日常 `dist/index.html`、Main、preload 工件 SHA-256 前后相同。专用 Profile 不读取日常账号、授权码或模型密钥；仅继承 OS/工具环境白名单。
- bundled uv 的隔离环境离线 Python 3.12 探测成功，没有安装 Python。云账号地址通过现有配置指向拒绝连接的 loopback，不伪造服务成功。

## 初次接入时的未覆盖与外部门禁（历史）

- 初次接入时旧 3 spec / 5 case 尚未迁移；最新实现及验收阻塞见本文首节，Chat 附件、capability 防重放、代理保存仍不能算已验证。
- 使用本机现成 Rust Host、App Server、CLI 工件；本轮未重建 Rust，不据此证明所有当前 native 源码。
- 只做 Windows 本地运行；GitHub clean-checkout CI、其他平台和远端分支保护未运行/未配置。
- CI、CODEOWNERS 和管理员需设置的必需检查已接线，未提交、推送或修改 GitHub 设置。启用保护前，不能声称已强制禁止合并。

## 2026-10-27：追加 r3 定向验收与证据边界

历史记录保留；本节将源码/静态、构建投递、真实业务分别记账，不合并旧轮为全套通过。下列run目录均在`.scratch/e2e-acceptance-2026-10-24-`前缀下，Host/desktop receipt在`.scratch/world-implementation-2026-10-21/`。

- **静态/单元**：`integration-all-1793051692938774300` exit0/55.64秒，7项子检查均0：目标lint、Renderer/Electron tsc、115unit（环境39+边界2+Calls transport70+proxy4）及E2E lint/tsc/135lint/64边/17结构。未有testInputs前后封印，不能称稳定epoch或完整`check:e2e`通过；四legacy门禁仍保留。
- **构建/投递**：`build-all-1793051693102570400` exit0/60.68秒，1716源文件前后exact、346 JS工件。`world-e2e-host-20261027-taskread-ab8a25`的result/guard均0，两Rust任务叶operations.rs/adapter.rs与freeze相等，Host/world-pack/world-oracle-process同一次构建、源码封印前后一致。`world-e2e-desktop-20261027-r3-fa6ad9`的result/guard投递0，绑定该Host批次与JS构建，source/formal/producer变化均[]；CLI/app-server仍source-unproven、toolchainByteClosureProved=false、nativeWorldPackagesPending=true。投递不是全栈重建或业务验收。
- **旧代理现场**：`reconcile-all-1793052034838479400` result/guard已确认原两call在revision15/16均succeeded/confirmed，仅一次正常UI restore在revision17确认；六字段基线及reload后UI/public均exact，completed/ownerClosed=true、failures=[]，exit0/43.14秒。输入稳定、无强清/owned=[]/锁false，OpenClaw13448/hashd87f97ae graceful0。此前`reconcile-all-1793051927385787900`入口race失败、mutation0/exit1保留，未重放原保存。
- **r3真实选集** `licensed-current-targets-1793052092440576700`：**2 passed / 1 failed / exit1**，149.57秒。Provider43完整通过免keyOllama账号、模型保存、重复ID拒绝、撤销与精确清理；proxy16完整通过启用/禁用、跨刷新持久回读及原六字段恢复。Team13在native directory picker的dialog-discovery失败（owned:none），仅证明未发现owner链归属本次Main HWND的picker；原trace无全局窗口观察，不能认定全桌面picker未打开，非法包UI拒绝链未通过。worker的maxFailures错误保留；输入稳定、无强清/owned=[]/锁false，OpenClaw17848/hasha580c1c7 graceful0，不以正常退出覆盖失败或称完整suite。
- **Agent失败与清理分开**：r2旧`licensed-current-targets-1793050919450387600`为7 pass/1 fail/exit1，保存技能/工具及public exact已成功；reload丢失本地进入，重开和finally清理失败，原轮自有Agent未删除。后继agent/subagents两个Task补EnterChat已由上述integration质量0覆盖，不称配置整例已修复验收。独立`agent-cleanup-all-1793052822162113900`仅正常UI精确删除原`serenity-workspace-2e5f436a-7d4f-4be5-8270-386f73bd0f87`，createAttempts0/deleteAttempts1，public及reload后absence、其他IDs不变；completed/ownerClosed=true、failures=[]，exit0/45.66秒、输入稳定、无强清/owned=[]/锁false，OpenClaw31428/hash71ddb765 graceful0。只证明旧现场清理，不追溯改变旧失败。
- **PNG后继实跑仍失败**：合法wire三字段修正的`quality-all-1793050825369994900`为exit0/16.04秒/输入稳定、E2E lint/tsc/enforcement全0；真实`licensed-current-targets-1793052894122524100`为**0 passed / 1 failed / 3未达 / exit1**。chat61在4.8秒失败于`UseChat.rememberPngSession:88`的新完整identity持久消息断言，具体原因未定，不凭错误文案认定持久化丢失；公开会话/Agent/Task均因maxFailures未达，worker error保留。整轮54.71秒、输入稳定、无强清/owned=[]/锁false，OpenClaw40176/hashda622feb graceful0，不称PNG通过。Calls严格14字段/70unit已过上述integration，但Task409真因仍待新Host实跑，不写已恢复。
- **完整静态复核**：`static-all-1793052910806947300`的`pnpm run check:e2e`为exit1/2.51秒，stderr精确仍拒`tests/e2e/app-smoke.spec.ts`、`tests/e2e/chat/chat.spec.ts`、`tests/e2e/fixtures/electron.ts`、`tests/e2e/settings-proxy.spec.ts`；未改门禁或删旧文件。输入稳定、无强清/owned=[]；profileLockPresent=true对应同期本侧四例App，不作残锁判断。engine warning不是该结构拒绝的失败根因。
- **未完成范围**：licensed53、unlicensed2与四legacy替代/退役尚未整体收口，历史unlicensed2通过不补当前r3全套成绩；World非空编译、P→Q→R、六业务、F52消费者仍缺合法输入/执行前提。原NoOp已r2/validated，不再Validate，只读回放；无全套完成声明。

## 2026-10-27：后继 Agent 整例通过，Task 诊断明确但业务未恢复

- `licensed-current-targets-1793052987909836900`的guard/stdout/Serenity原件确认：subagents39 **完整passed/49.9秒**，保存技能/工具、reload后UI与public exact、恢复默认继承并再次reload、精确自有清理全部通过；本轮才完成Agent修复验收，旧失败保留。
- Task39 **failed/3.6秒**，首次`tasks.list`返回HTTP409，精确failure为`native_read/method_not_found/responseReceived`；未create、未换identity。新Host真实诊断已恢复，不代表TaskCreate/完成/Task Center/删除链恢复，也不据此认定缺插件。整轮**1 passed / 1 failed / exit1**、96.37秒，maxFailures worker error保留；输入前后exact、无强清/owned=[]/锁false，OpenClaw39608/hash9810a7dd graceful0。PNG仍失败且根因未定，不将空事实或断言失败当持久化丢失已证；全套未完成。

## 2026-10-27：追加 r4 工件与失败业务分账

- **静态/构建**：`integration-all-1793053336302799300` exit0/56.16秒，7项子检查全0，5文件138unit（新增dialog23）、E2E lint/tsc/enforcement通过；仍无输入后封印，不冒完整门禁通过。`build-all-1793053336532194900` exit0/61.67秒，1716 source与1241 protected项前后exact、346工件，toolchainByteClosureProved=false。
- **投递**：`world-e2e-desktop-20261027-r4-dialog` result/guard均0，source/formal/producer变化[]，346 JS逐字节对build manifest相等；task-manager正常bundle23工件已投递，但未在Profile安装/enable。Host仍fa6ad9同批、无新native构建；CLI/app-server仍source-unproven、nativeWorldPackagesPending=true。资源存在不证明插件生效或真实业务通过。
- **r3公开文本基线** `licensed-current-targets-1793053137343217000`：**0 passed / 1 failed / exit1**，case32.1秒/整轮77.81秒。约30秒内90次完整load均HTTP200、identity exact、items facts0/runtime started，PNG仅staged未发送；pending资源保留，不重发。finally cleanup遮主错的旧结果保留，Serenity记录原业务失败；后继Scenario局部AggregateError修正未重跑。
- **r3真PNG有界复验** `licensed-current-targets-1793053387704778100`：**0 passed / 1 failed / exit1**，case37.6秒/整轮83.32秒。单次发送后85次完整load仍HTTP200、identity exact、facts0/started，未重发；上述两轮load输入均无cursor。解码后的`items.incomplete.facts=[]`不等于wire原件为空或持久化丢失已证，根因未定。
- **r4 Task/Team**：`licensed-current-targets-1793053695278957900`为**0 passed / 1 failed / 1未达 / exit1**、48.68秒；Task39在4.6秒仍HTTP409、`native_read/method_not_found/responseReceived`，未create/未换identity，Team因maxFailures未达。Team单例`licensed-current-targets-1793053764738690500`为**0 passed / 1 failed / exit1**、55.71秒；已发现owned picker，失败为`path-control / Picker path control is unavailable`，不沿用r3的dialog-discovery结论。上述四个App轮均输入前后exact、root1、maxFailures保留、无强清/owned=[]/锁false、native graceful0；正常退出不覆盖业务失败，仍非全套收口。

## 2026-10-27：原identity只读回查不等于原turn通过

- `session-readback-all-1793054539216462900` result/guard为completed/ownerClosed=true、failures=[]、readOnly=true、messageSent=false、create/delete均0，exit0/39.13秒；输入前后exact、无强清/owned=[]/锁false、native graceful0。已独核binding的record与两原trace SHA，精确承接text313734、PNG338770原call；两原identity各在latest `sessions.load`及另一`sessions.window`中均exact、恰1条原user文本、0assistant/0final，窗口均覆盖0–1且无更多项。runtime现为completed、activeRun=false、issue/error空，public-text的markerFinal=false；期间应用已退出，只证明原user现可回读，不证明原turn成功、模型慢或原错误解决，旧失败保留。
- 同轮Task公开catalog为present=true、enabled=false、installed=false、executionSelected=false，说明当前未有效选用且无managed安装标记，不排除其他native来源。没有安装/启用授权，不重试Task、不将409判恢复。
- `quality-all-1793054503579101900` exit0/14.04秒、输入前后exact、无强清/owned=[]；七spec清理异常保留修正已获E2E lint/tsc/135lint/64边/17结构质量0，未真实复跑，不能冒业务或完整门禁通过。目录picker新观察无结果，不预写；全套仍未完成。

## 2026-10-27：picker推进至关闭失败，七例通过仍非整轮通过

- **质量**：`quality-all-1793055559999932700` exit0/14.54秒，E2E ESLint/tsc/135lint/64边/17结构全0，覆盖最终picker及Diagnostics Interaction聚合；172项输入前后exact，与后继实跑启动输入一致，无强清/owned=[]，不代替业务成绩。
- **r4真实选集** `licensed-current-targets-1793055576926320800`：**7 passed / 1 failed / 1未达 / exit1**、106.39秒。Channels两例、chat17/24、diagnostics、external、runtime通过；Team13在`dialog-close / Picker did not close`失败，usage7因maxFailures1未运行，workerErrors仅stop early。输入稳定、无强清/owned=[]/锁false，OpenClaw41556/hasha83626da start→graceful0。原metadata轮`licensed-current-targets-1793055271914242500`已证UIA1148Count0、同owned picker唯一visible/enabled native Edit1152，其余41477控件hidden；目录路径修正后仍未关闭picker，不称修复完成或非法包拒绝链通过。
- **只读回查的模型边界**：`session-readback-all-1793055523344184000` exit0/38.63秒、completed/ownerClosed=true、failures=[]，readOnly、messageSent=false、create/delete均0；两原identity的load/window仍各user1/assistant0/final0。load报告model.selected=true，脚本记录selectedMatchesRequestedReference=false，window selected=false；只记录原布尔，account/model复合ref语义尚在核对，不由false推断模型选错，不写成全无模型字段。producerDiagnostics保留147行、六类signature均0但coverageComplete=false；未命中不能排除原因，显示模型observed=false只表未知，不是未配置。原turn成功、模型慢及故障解决均未证明，全套仍未完成。

## 2026-10-27：usage独立通过与r4未授权全套通过

- `licensed-current-targets-1793056054359969200`：**1 passed / exit0**，usage7 case8.1秒/整轮50.21秒、workerErrors=[]，OpenClaw13944/hashd06ba04b graceful0。仅证明原九例未达usage的独立验收，不把九例失败改绿或拼成licensed全套。
- `unlicensed-all-1793056230527911900`：**完整2 passed / exit0**、24.09秒、workerErrors=[]，Main27756退出0；native settle=no_process是许可阻止启动，不证明licensed native运行或graceful。两轮均用r4，172项输入前后exact、无强清/owned=[]/锁false；不以未授权全套通过覆盖licensed及其余业务阻塞。

## 2026-10-27：单worker集成通过，catalog通过但Team仍失败

- `integration-all-1793057318365819300`：2GiB整树上限，目标ESLint、Renderer/Electron tsc及E2E质量均0，默认并行Vitest退出3221226505，峰值2,181,013,504B，整轮**exit1/50.13秒**；退出码不单独证明根因。同上限后继`integration-all-1793057402253785800`仅以单worker/不并行文件运行Vitest，**7文件205unit及全部7项检查0、exit0/63.17秒**，峰值1,407,279,104B，含E2E lint/tsc/135lint/64边/17结构。两轮无强清/owned=[]；后轮锁true属同期专用App742696，不是integration持锁或全套运行；无integration输入后封印，不替代完整check或新桌面构建投递。
- r4 `licensed-current-targets-1793057426964523900`：**1 passed / 1 failed / exit1**、65.25秒；catalog8完整通过8.0秒，Team13在13.7秒仍`dialog-close / Picker did not close`，保留maxFailures worker error。172项输入前后exact、无强清/owned=[]/锁false，OpenClaw37904/hash44e1b260 graceful0。地址before均unavailable；timeout同owned toolbar1001为target1/parent0，Edit1152不再等于原输入且非空，证明首命令导航进入精确目录，不证明最终选择或非法包UI拒绝链通过。picker新修未真跑，Team及全套不改绿。
- Security原同call仍unknown、未恢复，Proxy reconcile不作为其确认或恢复证据；原trace的baseline可精确恢复只是数据，不是恢复许可，不重放unknown。

## 2026-10-27：仅代理旧spec有据退役，结构门禁未宣告通过

- 主逐条核对后仅删除`tests/e2e/settings-proxy.spec.ts`，未删除旧fixture。承接`e2e/src/scenarios/licensed/settings-proxy.spec.ts:16`完整覆盖正常UI进入、初始保存禁用、启用/禁用均可编辑保存、完成后按钮禁用，并增强同call confirmed、两次reload exact与六字段恢复。r3 `licensed-current-targets-1793052092440576700`的proxy完整**passed/58.324秒/errors=[]**，输入前后exact，当前proxy六叶hash仍一致；Main31172退出0、OpenClaw17848/hasha580c1c7 graceful0。后续Team失败使整轮exit1/maxFailures，保留该事实，不借它否定已完成的proxy覆盖，也不拼成全套通过。
- 删除前完整`static-all-1793057652103698200`为**exit1/2.01秒**，仍精确拒四旧文件；`discovery-all-1793057654453402500`为**exit0/7.02秒**，licensed53/current-pages12/unlicensed2、errors=[]，不作业务执行成绩。现余旧`tests/e2e/app-smoke.spec.ts`、`tests/e2e/chat/chat.spec.ts`、`tests/e2e/fixtures/electron.ts`，删除后完整static尚未有结果；不宣称结构门禁已过或全量迁移完成。

## 2026-10-27：picker九例完整通过，旧chat与fixture仍保留

- r4 `licensed-current-targets-1793058674717045000`：**9 passed / exit0**、66.77秒、workerErrors=[]；172项输入前后exact、无强清/owned=[]/锁false，Main34244退出0，OpenClaw39240/hashc40b6949 graceful0。实际覆盖模板边界、Cron入口/畸形触发、三项Agent边界、三项Team边界，不代替licensed53全套。
- Team13完整**passed/8.526秒/errors=[]**：正常UI原生picker走目录导航→精确核目录→最终选择，继而无效包提示exact、创建禁用、取消、原团队集合不变与临时包清理均通过，不以API验证替代UI链。picker输入封印与当前代码hash一致；成功轮按保留策略无trace，依据源码与实际结构化步骤结果，不声称核过成功trace。r4仍是旧optional-skills validator，不能称新生产修正已投递或覆盖旧失败。
- 主核对Chat完整就绪覆盖及557692原run后精确删除旧app-smoke，连同已删proxy，现存Git受控旧入口仅`tests/e2e/chat/chat.spec.ts`和`tests/e2e/fixtures/electron.ts`；另有ignored24旧spec仍在磁盘，不是旧目录只剩两文件。删除后完整static尚未重跑，历史四文件拒绝不覆盖。主报告临时chat producer仅离线21/21，尚无build/投递/UI发送，不算聊天业务恢复或旧chat退役依据。

## 2026-10-27：r5构建投递与零模型两例通过，PNG及完整门禁仍失败

- **静态/单测**：`integration-all-1793059336337250600`的8文件226单测全过，但producer测试718行`no-regex-spaces`导致整体exit1/65.66秒；后继`integration-all-1793059466285600500`整体exit0/67.17秒，226单测、定向lint、Renderer/Electron两端tsc、E2E lint/tsc与enforcement（135 real-lint/64 edges/17 structure）均0。两轮无强清/owned=[]；保留首轮失败。integration只有启动输入manifest，不宣称前后封印。
- **构建/投递**：`build-all-1793059499471574000`exit0/56.16秒，1716源码及1241受保护项前后/当前exact、346工件当前逐字节hash一致。`world-e2e-desktop-20261027-r5-chat`投递exit0，changedSource/Formal/ProducerInputs=[]、25,206源码T0/final exact；仅选择owned停止与chat诊断补丁，首次均applied、二次均clean。复用同批Host/world-pack/oracle，不是全栈重建；CLI/app-server仍source-unproven，toolchainByteClosureProved=false。投递诊断能力不等于聊天已修。
- **只读历史回查**：r5 `session-readback-all-1793059738239856200`exit0/41.13秒，create0/sendfalse/delete0，configuration observed200/schema全valid、mainUnique/default_primary、selectable映射unique；两原text/PNG identity在load/window均exact、原user1/assistant0/final0。当前唯一选择匹配effective primary，不追溯证明原send实际执行模型或原turn完成。Task仍disabled/uninstalled/executionSelected=false，未改。
- **PNG真实失败**：r5 `licensed-current-targets-1793059801641409900`的chat55 failed/37.802秒，整轮exit1/82.33秒，worker maxFailures保留；172输入前后exact、无强清/owned=[]/锁false，OpenClaw38756/hash165e08b8 graceful0。同sessionHash551452e6379c安全stage observed ACK1ms→dispatch3ms→inbound5ms，仅界定进入native inbound；覆盖有限，未见后继不证明从未执行。原trace SHA-256 `e8706c0d68b98223fd19eb886573484d3170dfd9b606209adc70865460242cf9`独核86次load均200/identity exact/解码facts0/started且activeRunId存在；截图红PNG与原文仅UI pending，不是持久成功，未重发原消息。
- **零模型两例真实通过**：r5 `licensed-current-targets-1793060023831364200`的chat24 workspace/subagents39配置完整passed（26.287/48.981秒）；整轮exit0/117.44秒、workerErrors=[]、172输入前后exact、无强清/owned=[]/锁false，OpenClaw40368/hash640ff665 graceful0。Serenity实际步骤包含独立Agent创建/AGENTS预览与精确cleanup，及配置保存/reload/继承恢复/删除；不代表chat55修复、旧chat可删或licensed53全套通过。
- **完整结构门禁仍失败**：`static-all-1793059865183793100`exit1/2.51秒，仅拒`tests/e2e/chat/chat.spec.ts`和`tests/e2e/fixtures/electron.ts`；172输入前后exact、无强清/owned=[]。锁true来自同期PNG独占App，不是static持锁；历史四文件失败照留，不将当前两路径结果覆盖历史。Task/Security/World既有未闭边界不变。

## 2026-10-27：r5页面选集与未授权全套通过，六选集未通过

- **current-pages**：r5 `licensed-current-pages-1793060211126935700`整12 passed/exit0/80.8秒、workerErrors=[]；172输入前后exact、无强清/owned=[]/锁false，Main39148/launcher34756退出0，OpenClaw30284/hash7f513a94 graceful0。主回执另记4工件exact；completeSuitePassed=false，仅页面选集通过，不代表licensed53全套。
- **完整unlicensed**：r5 `unlicensed-all-1793060333506535000`整2 passed/exit0/23.58秒、completeSuitePassed=true、workerErrors=[]；172输入前后exact、无强清/owned=[]/锁false，Main22764/launcher18856退出0，主回执另记4工件exact。native settle=no_process表示许可阻止启动，不是licensed native graceful退出证明。
- **六选集失败**：r5 `licensed-current-targets-1793060391588944700`的diagnostics9 passed/4.3秒，external-connectors16 failed/11.0秒，在reload→rememberRuntime报`Connector management runtime changed during this case`，原因未定，旧mutation不重发；provider-validation15/43、scheduled-tasks34、settings-proxy16四例did not run。整轮exit1/57.72秒、expected1/unexpected1/skipped4，maxFailures workerError保留；172输入前后exact、无强清/owned=[]/锁false，OpenClaw38348/hash7eb693a4 graceful0。本次核guard/stdout、输入封印及退出回执，未读raw trace；不改写PNG失败或static旧chat/fixture两路径拒绝，不宣称全套完成。

## 2026-10-27：r5安全四例与World/runtime十二例通过，连接器尚待修后验收

- **此前未达四例补验**：r5 `licensed-current-targets-1793060808739338100`整4 passed/exit0/139.56秒、workerErrors=[]；provider-validation15/43为4.6/17.3秒、scheduled-tasks34为16.4秒、settings-proxy16为58.0秒。无强清/owned=[]/锁false，Main12872/launcher37268退出0，OpenClaw39236/hashee382960 graceful0；不覆盖原六选集失败。
- **World/runtime十二例**：r5 `licensed-current-targets-1793061136749453500`整12 passed/exit0/116.94秒、workerErrors=[]，无强清/owned=[]/锁false，Main15388/launcher25056退出0，OpenClaw34504/hash5eb9e2cf graceful0。包含runtime环境三例、World import16/原NoOp50/订单compile26/eval9与29/workspace四例。Serenity证实NoOp走resume/validated同id/reason只读分支，没有Validate或新提案；eval均回读同原configured提交，不把历史首次保存当本轮重做。订单只预览与选择草稿，不含非空编译、Evaluation执行或发布。
- **封印边界**：两轮172输入前后exact，主当时另核current及四工件exact；本次再核当前仅`e2e/src/abilities/use-chat.ability.ts`已不同于封印（10049→10833 bytes），不宣称此刻172项current exact，也不反向否定原轮前后稳定。两轮completeSuitePassed=false，不拼licensed53；PNG失败及旧chat/fixture结构拒绝仍保留。
- **连接器静态归因，未实跑修正**：主核两次公开runtime目录相同，原endpoint仍双ready；UI管理选择matcha-agent经reload回默认openclaw，非JSON顺序问题，原identity guard正确。唯一upsert同call succeeded/stored、created projection written/appliedRev exact；finally唯一remove同call succeeded/removed、tombstone appliedRev/get404，listener已释放、probe未提交。主仅恢复测试reload后的原选择，不改产品持久化、不删guard，尚无修后业务回执，旧mutation不重发；本线程不读raw trace。native临时五组stage诊断仍在写、尚未build/run，不称聊天根因已定或已修复。

## 2026-10-27：r6诊断交付，图片前提不足且30秒标准未通过

- **前提更正**：用户指出当前模型不支持图片，主确认此前漏查。图片成功链路记为前提不足；停止图片send、不换模型、不重发原请求，native completed不证明视觉支持，不能拿晚到stage或诊断交付充业务pass，历史失败照留。
- **连接器修后实跑与quality**：r5 `licensed-current-targets-1793061838797166200`完整1 passed/case12.002秒、exit0/54.2秒、workerErrors=[]，Main41168/launcher39308退出0，OpenClaw11708/hash48b601e2 graceful0。Serenity确认reload恢复原endpoint、唯一probe的unsupported回执、精确删除/tombstone/absence及listener释放；主另核probe无网络，成功轮按策略无trace。`quality-all-1793061789451393500`、`1993181214200`分别exit0/14.54、15.04秒，lint/tsc/enforcement135-64-17均0、172输入前后exact。consumer仍以30秒判成功，130秒仅观察失败诊断；50种stage白名单最多64条，主离线callback4+method4检查不证明聊天恢复。
- **八例与两例补验**：r5 `licensed-current-targets-1793062202062778700`整8 passed/exit0/67.75秒，覆盖Cron两例/Agent三例/Team边界三例，OpenClaw24596/hashe172ad21 graceful0；`2826627719300`整2 passed/exit0/53.2秒，Matcha公开create/delete及Task非法隐私拒绝通过，OpenClaw23348/hashe0634e86 graceful0。三轮业务run均workerErrors=[]、无强清/owned=[]/锁false、172输入前后exact；仍不是licensed53全套。
- **集成失败及后继通过**：`integration-all-1793062321050523100`exit1/67.16秒、228 pass/1 fail，测试stripDiagnostics漏删末尾无逗号callback，不据此称产品坏；精确将单一测试regex改为可选逗号后，`2765968920100`exit0/67.17秒、八文件229 pass、全部check0、172前后/当前exact。后轮锁true来自同期owned App，不是integration持锁或native正常退出证据。`build-all-1793062876805316400`exit0/56.65秒、peak4,525,793,280B，1716源码/1241受保护项前后及当前exact、346工件当前exact，导入/chunk warning保留，不称全栈重建。
- **r6独立投递**：`world-e2e-desktop-20261027-r6-chat`success/root0、无强清/owned=[]；25,206源码/frozen2/producer19前后及当前exact，changedSource/Formal/ProducerInputs=[]，dependency/tools/frozen/live unchanged。六文件补丁首次applied/二次clean、六syntax0，OpenClaw9994文件当前exact、seal `bfc0d116ab9edfd4431811f6f854e3801d0bdb582f3f785df18b2e778fbb5b7c`；四主工件hash同r5，CLI/app-server/PDB仍source-unproven，toolchainByteClosureProved=false。
- **r6 PNG仍失败**：`licensed-current-targets-1793063088523663400`case140.950秒/failed，整轮exit1/190.78秒、unexpected1/maxFailures workerError保留；172前后/当前exact、无强清/owned=[]/锁false，OpenClaw39420/hash6977e124 graceful0。未满足原30秒标准；500行consumer tail只保留prepared_reply_entered125306ms起九stage，不能据此否认早期执行。主从既有日志仅筛同runHash968020d5fcf6/sessionHashcc6488f88d04六字段安全摘要：publication12→13、admission28→33、resolver39→40、workspace44→58、media_understanding62→4988、session_init4989→5006、prepared_reply_enter125306、usercommit126901→126921、modelcall132055、agentterminalcompleted142737、finalize142782ms。session_init返回至prepared进入相隔120300ms，最终根因未定；本线程未读Profile/raw秘密/trace，不将completed冒充图片成功。
- **仍未闭**：旧chat/fixture结构门禁及Task/Security/World前提不变。World99虽仅草稿仍需首scope/首Task Current version基线及externalUses≥1，不能造数据；Team16不请求模型。部分历史轮use-chat封印已落后于当前，不能宣称全部旧轮输入current exact。
- **后到只读回查，不倒改失败**：`session-readback-all-1793063607005196500`exit0/39.64秒、messageSent=false/create0/delete0、172输入前后exact、无强清/owned=[]/锁false，OpenClaw40204/hash443dc780 graceful0。原public-text latest/older均user1/assistant0/final0；r6原PNG latest/older均user1/assistant1/final1/exact原run1，runtime均completed/无active。不证明视觉支持、UI恢复，更不把原30秒失败回写为pass。主用`.scratch/session-readback-20261027-r6-record.json`绑定原文本及r6 PNG完整tracehash/callID，另报trace SHA `f43de91bd2c9f6333ef0bb133c8f9f170322f91d311096e63c47207784c0c084`及375 load（首yoro@527/末@1275），本线程未读trace或重发。120.3秒缺口静态首候选为session diff baseline Git默认120秒，但缺同run command termination证据，仍不能定根因。

## 2026-10-27：World十五包重产与订单Task真实复验，消费者验收仍分账

- **记录边界**：仅追加事实，不改历史；本线程已直接核下列各轮`.scratch/e2e-acceptance-2026-10-24-<轮名>/guard.json`及定点stdout/stderr。UI中间步骤、资料/数学准备与压缩事实引用主已核证据，不冒称本线程执行；不用全应用42/54或发现数代替World成绩。
- **十五包生产，不是十五槽运行**：`world-pack-all-1793069073007093300`exit0/240.01秒、passed=true、无强清/owned=[]/锁false、8GiB Job；原action接新prefix及taskread producer，15 pack＋15独立ZIP验证均0，新包exact-pin `sha256:fa6ad951905b146048c38f1af7879142a8067e861bca676e3c766cce9dabcbc3`。原结果`.scratch/world-implementation-2026-10-21/world-native-e2e-acceptance-2026-10-24-world-pack-all-1793069073007093300.result.json`为success=true/failure=null；runtimeVerified/trustEstablished/installed/activated均false，guard consumerExecutionClaimed=false/trustOrActivationChanged=false。仅未签名scratch工件，无Host/Oracle执行、安装、trust或activation；原67c8包及原证保留，不能记consumer通过。
- **quality与static分账**：`quality-all-1793069742389140200`exit1/15.04秒，C订单Task半成品14项unused导致lint1/tsc2，enforcement仍过，不称产品故障。后继`quality-all-1793070546302059900`、`quality-all-1793070931469812000`分别exit0/15.04、16.04秒，lint/tsc/enforcement均0（135/64/17）。`static-all-1793070546488332200`仍exit1/2.51秒，仅拒旧`tests/e2e/chat/chat.spec.ts`和`tests/e2e/fixtures/electron.ts`，完整结构门禁未通过；四轮均输入前后稳定、无强清/owned=[]/锁false。
- **发现数修正不冒业务通过**：`discovery-all-1793070718840387400`实际licensed56/errors=[]，因期待54而exit1/3.52秒；`discovery-all-1793070931659058700`按56/12/2发现通过、exit0/8.03秒、三组errors=[]。两轮输入前后稳定、无强清/owned=[]/锁false；不是56例执行通过。
- **C首轮登记成功但整轮失败**：`licensed-current-targets-1793070614112402300`主核完整原订单Task经正常UI一次登记、完整契约exact回读、保留原Oracle pin，后作者标签`isVisible`前置wait超时15秒；整轮1 failed/exit1/73.78秒、maxFailures workerError，输入稳定、无强清/owned=[]/锁false，OpenClaw40196/hash86ecba4c graceful0。保留失败，不重登已成功的原Task。
- **C后继整例通过，仍零真编译**：主移除阻滚动前置wait后，`licensed-current-targets-1793071034023025500`整1 passed/exit0/51.19秒、workerErrors=[]、输入稳定、无强清/owned=[]/锁false，OpenClaw33372/hash555139dc graceful0。跨启动承接首次已登记完整原Task，未重登；主核正常作者UI精确原Task可选、无定义草稿/禁用提交。仅登记、完整回读与选择闭环，非Schema/Compiler真执行、Evaluation或发布，completeSuitePassed=false。
- **资料与独立Oracle未宣告运行通过**：A六叶已冻结、Fixture已注册，追加时真实A轮已启动但未到结果；不写通过。数学4 Train＋4 protected Holdout的独立stdlib乘法/分割/Train-only memory已核，runtime refs未绑定；Oracle三文件源夹具submittable=false/bindings=[]，未build/run，不能当Evaluation通过。
- **当前接线纠偏与独立前提**：Identity、AgentBridge、Storage consumer及带branch的EvaluateRule已有当前生产源码链，独立评测配置入口已存在；撤销旧“缺接线/无branch/无独立评测配置”标签，不再沿用。证据位于`runtime-host/modules/world/src/owner/execution/source_identity.rs`、`owner/queries/agent_bridge.rs`、`owner/queries/objects.rs`、`owner/requests.rs`和`runtime-host/modules/world/protocol/src/api.rs`；真实输入、当前授权、真编译Schema＋Execute及Oracle等仍须分别满足，包verify0、配置回读、Host/Oracle同digest均非独立业务通过。
- **资源措施单列**：主仅NTFS压缩自有重复EXE/PDB，前后bytes/SHA不变、无删除；不是业务成绩。本次文档更新未运行命令/App/生产、未改E2E源码/配置/Profile/trust/activation。

## 2026-10-27：World A资料实际授权拒绝，诊断修正未冒实跑通过

- `licensed-current-targets-1793071226789526900`整1 failed/case12.1秒、exit1/55.71秒、maxFailures workerError保留；直接核guard确认输入稳定、无强清/owned=[]/锁false，OpenClaw41896/hash00ac1988 graceful0。主核93B原件exact seal已过，同次trace的`uzok@602 before`中World局部alert为`world.authorization_denied`/`admission`，diagnosticId=`de680ad6-60bb-4c7a-912a-7e2cc6c398f4`。import未accepted、无Operation，不是模型或Generation执行失败；未重发/扩权。本线程直接核guard/stdout，trace归因引用主已核证据。
- 原测试三态OR后只核seal便导航，最终新增Operation为0；末端`found 0`不替代原授权拒绝。writer仅改`Ability.readUpload`保安全诊断、遇拒绝停止推进，不改产品；追加时新quality在途，没有修后真实运行通过证据，不将本轮改绿或宣称Generation/Extraction/对齐通过。本次仅追加两账本后停写，未运行命令或改其他文件。

## 2026-10-27：World十项单run通过与最终静态分账（本轮追加冻结）

- `quality-all-1793072276290944200`全部检查0、exit0/15.04秒；guard输入前后稳定，主另核178输入前后/当前exact。`static-all-1793072418756921500`仍仅两legacy路径（旧chat/fixture）结构拒绝、exit1/2.01秒，完整门禁未通过；两轮无强清/owned=[]/锁false。
- 主核fresh `world-setup` readback `1793072210146574200`：ready/r1/incarnation1/scope1/bindings0/externalUse0，mutation0/model0/source0、ownerClosed、exit0/31.11秒。只证当前真编译缺Schema绑定，不是consumer通过，Schema＋Execute/Oracle等前提仍独立保留。
- 十项首轮`licensed-current-targets-1793072491194078800`因主漏传必填`E2E_WORLD_NOOP_RECORD`，1 pass/1 failed/8未达、exit1/55.21秒，maxFailures错误保留；不改源码绕过回执。带原回执复跑`licensed-current-targets-1793072691628501500`单run 10 passed/exit0/123.47秒、workerErrors=[]、178输入稳定、无强清/owned=[]/锁false，OpenClaw34692/hash2a83a42b graceful0；两轮guard已直接核，178数量及业务步骤引用主已核证据。
- 十项覆盖导入换批、原NoOp validated只读续接、订单Task承接与草稿、评测配置只读、World四页六目录并发及Tasks/Operations/禁写；不是真编译/评测执行/六业务/十五consumer全闭，completeSuitePassed=false，A原授权拒绝不改绿。完整unlicensed已启动但尚无本次已核终态，不先算通过，后续独立记录。本轮仅追加两账本后停写，无命令/App/源码改动。

## 2026-10-27：同r7未授权完整两例通过（追加冻结）

- `unlicensed-all-1793072967688939100`完整2 passed/exit0/24.08秒、workerErrors=[]、completeSuitePassed=true；guard直接核输入前后稳定、无强清/owned=[]/锁false，主确认同r7/同178输入。native settle=`no_process`，pid/hash/exitCode均null，仅证许可阻止native启动，非licensed graceful退出，不作World消费者通过证据。
- 主正独立核资料guard的Execute＋Probabilistic要求，未改权限；A原授权拒绝及真编译/评测/六业务/十五consumer未闭范围保留。本次只追加两文件后冻结，未运行命令或扩工作。
- **资料guard定点结论及限制**：主亲读四处确认materials impact在request.scope同一access项要求[Read,Write,Execute]、resources/fields=[]、valid_time=None，effect至少Probabilistic；scope exact包含，Manage不代替Execute，每项access由同一grant同时覆盖labels/effects，admit先于ledger::accept。原已核公件read/write/manage、effects=[]与请求的差集是Execute＋Probabilistic，但尚非fresh全部有效grants证明，可能还有其他限制；不据此认定完整根因或补权即可通过。A原拒绝及原未闭项不变，未扩权、激活、重跑；本次追加后冻结。
- **最终源码核查完成，不再在途**：主已核`materials/mod.rs:94–106、138–140`要求request.scope同项Read＋Write＋Execute、不限资源/字段/时间、effect至少Probabilistic；`scope.rs:84–129`的Manage不替代Execute；`admission.rs:715–731`每access须同一grant完整覆盖labels/effects；`requests.rs:84–93`先admit后accept。主重新全文核原`world-personal-initial-20261024-729e3bf4.json`为Read/Write/Manage、effects=[]，仅证明原公件差集Execute＋Probabilistic，不是fresh全部有效grants清单，仍不排除其他约束；前文在途状态由本条取代。未扩权、激活、重跑，本次最后追加后冻结。

## 2026-10-27：Oracle离线构建及C非空结构链通过，E与发现/静态仍未闭（追加冻结）

- **记录来源**：本节按主提供的已核回执追加；本线程未执行这些轮次或亲读本节guard/stdout，原始失败保留。
- **Oracle构建先败后过**：首轮`1793075155934960100`Cargo exit0/103.75秒，但owned尾PID36948、guard exit87、force=true，整体仍失败。同runner仅oracle-build模式增加最多10秒自然退出settle后，`1793075563619812700`缓存build exit0/0.51秒、整体exit0、无force/owned=[]，native/input unchanged。无需重编译；这是离线构建，不是Oracle业务执行。
- **精确产物及fail-closed**：EXE SHA-256=`689998b9b6f4a1ecb842f1c22ed884691258579af7ad934a8323641331fb1330`；Cargo.lock SHA-256=`e343c7c892d6b0c82c632cde984a9ff5b136c071567abbb81d52f50fcf60dd03`。`submittable=false`、`bindings=[]`不变；前文“未build”仅为历史状态，当前仍未打包/安装/激活/执行，不能算Evaluation通过。
- **质量**：`quality-all-1793076740204688200`exit0/15.04秒、输入稳定；分项质量不替代完整门禁。
- **C原r1非空Function＋Strategy**：`licensed-current-targets-1793076777329528500`正常UI提案＋同branch验证，整1 passed/exit0/59.72秒、case16.3秒、workerErrors=[]、无force/owned=[]/锁false，OpenClaw28888/hasha28f7886 graceful0。精确change=`13869730ddc53641982bd54c9fef1631b23c2178001707518602769521f7eb78`，branch=`f13b988c3f4629fac76b5015752730eabfe4412a2547432935c40c5d3a828cf3`。只证明该非空结构链，不是Schema真编译、Task5997、Evaluation或发布，不拼成完整suite通过。
- **前提纠正**：纯propose/validate仅`validate_structure`，旧将Schema/Binding Execute前置阻挡此链的判断撤销；`compile_with_passes`仅在Publish准备，真编译仍须Schema及实际执行权限，Compiler可选。不把提案/验证通过冒真编译。
- **E只交付源码**：六叶已接Fixture，未业务通过，authority false/[]不改；digest/short回执仍在定点修复，四臂Evaluation未收口。
- **发现与静态未闭**：`discovery-all-1793076800148270100`实际58/期待56、errors=[]，数量不符exit1；主已同步期待58，待重跑，不是58例执行通过。旧chat/fixture两legacy仍未闭，完整结构门禁仍未通过。
- **冻结范围**：本轮仅追加两账本，无命令/App/编译/测试执行；未改源码、原Task/Oracle pin、Profile、权限、trust、安装或activation，追加后停写。

## 2026-10-27：r7十二项与未授权完整两项通过，新切片只交付源码（合并追加冻结）

- **记录来源**：合并主此前暂缓入账及最新亲核结果；本线程未执行这些轮次或亲读其guard/stdout/exit，仅追加两账本，不改历史失败。
- **前批质量/发现补记**：`quality-all-1793078681767176200`exit0/16.05秒；`discovery-all-1793078727414051700`发现58/12/2、errors=[]、exit0/8.03秒，前文58发现待重跑的当前状态由此取代。锁true为并发App持有，非discovery owner故障；不是58例执行通过。
- **C回放与E前提失败同轮分账**：`licensed-current-targets-1793078705518789300`为C 1 passed/8.5秒、E 1 failed/5.3秒，E报`Independent arithmetic Oracle not legally bound`（false/false/0），在任何上传/业务写入前停止。整exit1/59.74秒、maxFailures workerError保留，无force/owned=[]/锁false，OpenClaw27816/hashc75476f5 graceful0；不把合法绑定前提拒绝记成Evaluation执行或六业务通过，authority false/[]不改。
- **质量链保留首败**：`quality-all-1793080913903535200`首败与修后`quality-all-1793081021524065000`均保留；最终`quality-all-1793081399438940300`全0。质量通过不替代新切片业务或完整结构门禁。
- **作者首轮失败不改写**：`licensed-current-targets-1793081021729485400`为2 passed/1 failed/9未达；主确认确认后点击时顶部file在viewport外，仅以`ImportWorldDefinition`正常`Scroll.to`修复。后继通过不抹首轮失败，也不据此认定产品缺陷。
- **同r7选集12/12通过**：`licensed-current-targets-1793081399637808700`12/12 passed、exit0/139.03秒、workerErrors=[]、inputs stable、native graceful。C、原NoOp及已配置评测本轮只读续接，未重做提案/Validate/配置写入；没有完整licensed claim，不当Schema真编译、Evaluation或发布。
- **未授权完整2/2通过**：主亲核`unlicensed-all-1793081602063024100`guard/stdout/exit，2/2 passed、exit0/24.08秒、workerErrors=[]、inputs unchanged、forcedTermination=false/owned=[]/锁false，Electron39432/launcher40592 exit0/signal=null。OpenClaw no_process仅证许可门禁阻止启动，不作licensed graceful或World消费者通过证明。
- **B1/D1/F3/PQR1未真实业务执行**：四切片均六叶＋Fixture＋质量通过，四Ability已注入，作者草稿断言0及场景描述已修；只交付源码，均仍缺合法输入。全部可执行回归及准确前提诊断不等于六业务通过。
- **B与PQR修正限制**：B已删除错误等待不存在HTTP的`waitForResponse`，改正常UI原同次ReadReceipt＋独立After分账；uiRawRowsVerified=false/uiRawEvidenceVerified=false/afterRawPageVerified=true，不能把原QueryPage全体当UI可见。PQR realpath边界及performAs已修，尚无真实业务执行通过证据。
- **发现64不是执行64**：`discovery-all-1793080914070714400`实际licensed64/current-pages12/unlicensed2、errors=[]，只记发现；`static-all-1793080914241063900`仍拒旧`tests/e2e/chat/chat.spec.ts`与`tests/e2e/fixtures/electron.ts`两legacy，完整结构门禁未通过。
- **F52与未闭项**：主定点源码确认无新增consumer pass、无新产品缺陷；产包/配置/接线不能代替十五槽消费者业务。A授权拒绝、独立Oracle合法绑定、真编译/评测/发布、六业务与P→Q→R仍未闭，不由选集成绩补齐。
- **普通Profile状态未知**：实例/PID/userData及新工件UI验收均未知；peer名字`matcha-claw-36`已明确不是历史S36 launch owner，不据名字指认进程、Profile或验收归属。
- **追加后冻结**：本轮仅改两既有账本，无App/build/命令或秘密读取；无生产代码改动、新包/trust/grant/Source输入，原Task/Oracle pin及authority不变。

## 2026-10-27：r7无模型33项通过，普通实例仅metadata观察（简短追加冻结）

- **33项选集通过，非完整licensed**：主亲读`licensed-current-targets-1793082325431420400`stdout/guard/exit，33/33 passed、exit0/305.21秒、workerErrors=[]、无force/owned=[]/锁false，Electron1628/launcher40408 exit0/signal=null，OpenClaw41568/hashf96ba5ff graceful0。208 test inputs前后及current exact，与刚过World12/unlicensed2同一208输入，四工件hash仍exact。完整licensed=false；明确排除World、所有模型发送、原Security unknown、外部渠道沙箱、Task真创建及可信Team，不是full64，不拼选集补齐全量。
- **普通实例观察边界**：主通过已亲读的现成`w16-normal-identity-20261024-6d3f9127a0be.ps1`仅执行metadata投影；`2026-10-27T06:45:34Z`的historicalPidPresent=false、same-repository main候选=[]，ProfileFilesRead=false/CDP=false/processMutation=false，World未观察，未启动实例。不据此推所有安装版实例不存在或普通Profile/World已验收。
- **原文本仍failed**：r7 `1793065699032854500`不改绿；主独核trace SHA匹配native-stages-safe、纯文本attachments0，baseline120263ms/模型126817ms/terminal132948ms。仅定位模型前同步baseline，尚无child归因，stdin或git timeout均不是已证根因。
- **冻结**：本节事实引用主已核结果，本线程仅追加两账本，无App/build/测试/命令或秘密读取；原未闭项不变，追加后停写。

## 2026-10-27：文本基线候选有界反证，未作产品修复

- 原Git命令在仓库24ms/r7 shadow26ms均exit0；自有打开stdin管道下，同r7 Execa 10.0.1的inherit为exit32ms/settled33ms、ignore为50ms/50ms，均exit0、无timeout/failed、stderr0，Node原生spawn亦快返。未读Profile、调用模型或外Source，只输出安全计数/摘要；这些独立实验不能补出原PID37132的调用归属或终态，反证“打开的继承stdin必然阻塞120秒”，未据候选改stdin/timeout/产品。原文本仍失败，未重发；全量licensed、World业务/十五槽、普通Profile及两legacy门禁仍未闭。

## 2026-10-27：按用户要求删除两份旧入口，完整静态门禁通过

- 用户明确要求删除后，仅删除 `tests/e2e/chat/chat.spec.ts`、`tests/e2e/fixtures/electron.ts`；新框架聊天/附件场景及原失败证据保留，不改检查规则，不删 ignored 旧诊断。
- `static-all-1793084817401117600` 实际执行 `pnpm run check:e2e`，exit0/16.55秒；结构通过（35 scenario files，无仍在盘的受控 legacy），ESLint/tsc 与135真实lint/64层间边/17结构样例均通过。输入前后稳定、无强清/owned=[]/锁false；保留依赖 Node engine warning，不归为门禁失败。
- 本次未构建或启动应用，未重跑真实E2E；仅关闭旧入口阻挡静态门禁这一项，不证明图片/文本恢复、World核心业务或全量licensed通过。前文两legacy失败保留为历史。
