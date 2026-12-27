# Folio · Paseo 办公工作台

[English](README.md) · [架构说明](docs/architecture.zh-CN.md) · [第三方组件与授权](THIRD_PARTY_NOTICES.md)

在 [Paseo](https://paseo.sh) 里打开一个文件夹，阅读文档、选段提问、接续任务，再对照原文审阅修改。Folio 使用你在 Paseo 中配置的助手，也可以先看文件，稍后再选模型。

![浅色大字号下的 Folio 首页](docs/images/home-zh.png)

## 安装

当前为预览版。已在 Linux 上使用真实 Paseo Web 客户端和 0.22.4 本地主机验证。声明兼容范围为 0.22.4 至 0.22.x。Windows 原生安装仍待实机验证。

1. 在运行 Paseo 主机的电脑上，确认 `paseo plugin ls --json` 可以正常列出插件。
2. 选择下面一种方式安装。插件可以访问本地资源，请核对来源。
3. 重新打开 Paseo，确认插件信任提示，从侧栏进入「办公模式」。

**Windows 双击安装**　安装 Node.js 22.16.0 或更高版本，确保命令行能找到 node 和 paseo。完整解压项目，在 windows 文件夹内双击 Install-Folio.cmd。安装器会将运行文件复制到 `%LOCALAPPDATA%\PaseoFolio\current`。

**命令行安装**　在长期保留的目录执行以下命令。

```sh
git clone https://github.com/mentalfl0w/paseo-folio.git
paseo plugin install ./paseo-folio
```

如果下载的是源码压缩包，解压后把包含 paseo-plugin.json 的文件夹改名为 paseo-folio，在上一级目录执行第二条命令即可。文档引擎已预构建。手动安装后请保留插件目录。

## 第一次使用

1. **选择文件夹。** 建议先用一份文件副本体验。选择「先看文件」即可浏览。要聊天时再选择助手和模型。手动测试连接会发起真实模型请求，可能计费。
2. **查找和引用。** 从「资料库」打开文件，或在「查找文档」中检索内容。在支持选段的阅读器中选中文字，引用到对话，核对后发送。点击引用可尝试返回原文。如果文件已经移动或修改，请重新定位并核对段落。
3. **接续工作。** 在「我的任务」记录步骤和材料，下一次打开任务后选择「继续到新对话」，发送前检查带入的内容。
4. **审阅成果。** 打开「管理成果」，收录文件并查看变化。确认版本前请打开原件核对。确认只记录审阅状态，移出成果也会保留文件。

![文档阅读与段落定位](docs/images/reader-zh.png)

![对比并审阅已收录的文件](docs/images/review-zh.png)

## 使用边界与常见问题

- **能预览哪些文件？** 支持 DOCX、XLSX、PPTX 和 PDF。格式不同，检索、编辑和比较能力也不同。复杂版式、图表、扫描件和修订痕迹请用原应用复核。
- **助手说读了文件，如何确认？** 在「办公设置 → 插件与高级设置」查看对应对话的调用记录。模型可选、工具已登记都不能保证读取成功。如果缺少读取结果，请从资料库选取摘录，核对后引用。
- **哪些内容会发给模型？** 引用、附件及工具返回内容可能进入所选服务。任务上的「允许处理文件」只控制 Folio 工具，助手自己的文件权限由 Paseo 和相应服务管理。
- **刷新后怎么办？** 当前标签页可恢复部分文字草稿。请重新确认附件、助手和权限。发送中断后先查看最近对话，以免重复发送。长期工作请保存任务。
- **字太小怎么办？** 在 Paseo「设置 → 外观」中分别调整界面和正文字号，文档可单独缩放。界面跟随宿主语言和主题。

## 升级与恢复

使用 Git 安装时，先保存工作，在项目目录运行 `git pull --ff-only`，再执行 `paseo plugin reload paseo-folio`。手动安装时先备份原目录，再在同一路径替换文件并重载。需要回退时换回备份并重载。

使用 Windows 安装器时，运行新版 Install-Folio.cmd 升级，Check-Folio.cmd 检查当前和备份版本，Rollback-Folio.cmd 切回上一版。异常中断后先确认安装进程已退出，备份 PaseoFolio 整个目录并检查 current、previous、saved-* 和 staging-*。确认目录已恢复后再移走残留的 update.lock。回滚仅切换插件代码，无法撤销文档或工作区数据的修改。

## 参与开发

使用 Node.js 22.16.0+ 和 npm，执行 `npm ci` 与 `npm run check`，完成类型检查、测试和打包。详见[架构说明](docs/architecture.zh-CN.md)。

Folio 自有代码使用 [MIT 许可证](LICENSE)。第三方代码和库沿用[各自的许可证](THIRD_PARTY_NOTICES.md)。
