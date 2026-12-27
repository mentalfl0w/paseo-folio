# Folio · Paseo 办公工作台

[English](README.md) · [架构说明](docs/architecture.zh-CN.md) · [第三方组件与授权](THIRD_PARTY_NOTICES.md)

在 [Paseo](https://paseo.sh) 里打开一个文件夹，阅读文档、选段提问、接续任务，再对照原文审阅修改。Folio 使用你在 Paseo 中配置的助手，也可以先看文件，稍后再选模型。

![浅色大字号下的 Folio 首页](docs/images/home-zh.png)

## 安装

当前为预览版。已在 Linux 上使用真实 Paseo Web 客户端和 0.22.4 本地主机验证。声明兼容范围为 0.22.4 至 0.22.x。Windows 原生安装仍待实机验证。

### 在 Paseo 中安装

在运行 Paseo 服务的电脑上安装 Node.js 22.16.0 或更高版本，确保 Paseo 能找到 `npm`。每台主机只需选择一种安装方式。

1. 打开「设置 → 插件」，选中目标主机，点击「更多插件操作 → 从来源安装」。
2. 在「插件来源」粘贴 `npm:@mentalfl0w/paseo-folio`，点击「安装」。
3. 核对插件名称 **Paseo Folio** 和主机。插件可以访问本地资源，仅在信任来源时选择「允许」。
4. 返回工作区，点击侧栏的「办公模式」。

也可以在主机上用命令行安装同一个包。

```sh
paseo plugin install npm:@mentalfl0w/paseo-folio
```

### 其他安装方式

**本地目录**　在长期保留的目录执行以下命令。

```sh
git clone https://github.com/mentalfl0w/paseo-folio.git
paseo plugin install ./paseo-folio
```

如果下载的是源码压缩包，解压后把包含 paseo-plugin.json 的文件夹改名为 paseo-folio，在上一级目录执行第二条命令即可。文档引擎已预构建。手动安装后请保留插件目录。

**Windows 双击安装**　安装 Node.js 22.16.0 或更高版本，确保命令行能找到 node 和 paseo。完整解压项目，在 windows 文件夹内双击 Install-Folio.cmd。安装器会将运行文件复制到 `%LOCALAPPDATA%\PaseoFolio\current`。

**命令行安装**　在长期保留的目录执行以下命令。

```sh
git clone https://github.com/mentalfl0w/paseo-folio.git
paseo plugin install ./paseo-folio
```

如果下载的是源码压缩包，解压后把包含 paseo-plugin.json 的文件夹改名为 paseo-folio，在上一级目录执行第二条命令即可。文档引擎已预构建。手动安装后请保留插件目录。

## 第一次使用

在办公模式下选择工作区后，从「文件」查资料和审阅成果，从「对话」找回之前的讨论，从「任务」继续跟进工作。聊天时可通过「办公工具」直达当前工作区的文件、成果和任务。在桌面宽度的网页版中，点击侧栏底部「更多工具」可恢复折叠的 Git 快捷操作。

1. **选择文件夹。** 建议先用一份文件副本体验。选择「先看文件」即可浏览。要聊天时再选择助手和模型。手动测试连接会发起真实模型请求，可能计费。
2. **查找和引用。** 从「文件 → 资料库」打开文件，或在「文件 → 全文查找」中检索内容。点击输入框内的文件名预览，点击 × 移除。同一工作区内切换页面会在内存中保留附件，发送前请核对权限。在支持选段的阅读器中选中文字，引用到对话，核对后发送。点击引用可尝试返回原文。如果文件已经移动或修改，请重新定位并核对段落。
3. **接续工作。** 在「我的任务」记录步骤和材料，下一次打开任务后选择「继续到新对话」，发送前检查带入的内容。
4. **审阅成果。** 打开「文件 → 成果」或已关联文件的任务详情，收录文件并查看变化。确认版本前请打开原件核对。确认只记录审阅状态，移出成果也会保留文件。
5. **在正文中审阅。** 在 Folio 中打开有底稿记录的最新 DOCX 助手稿，选择「审阅 AI 改动」。点击正文标记或用「上一处」「下一处」定位，接受或拒绝后会跳到下一处待决定的修订。先检查「合并预览」，再生成独立副本。Folio 对比两个已登记的版本，不会编辑 Word 自带的修订历史。DOCX 完整对比和合并最多支持 60 处改动。复杂域和跨格式修改可能无法合并。

![文档阅读与段落定位](docs/images/reader-zh.png)

![对比并审阅已收录的文件](docs/images/review-zh.png)

## 使用边界与常见问题

- **能预览哪些文件？** 支持 DOCX、XLSX、PPTX 和 PDF。格式不同，检索、编辑和比较能力也不同。复杂版式、图表、扫描件和修订痕迹请用原应用复核。
- **助手说读了文件，如何确认？** 在「办公设置 → 插件与高级设置」查看对应对话的调用记录。模型可选、工具已登记都不能保证读取成功。如果缺少读取结果，请从资料库选取摘录，核对后引用。
- **哪些内容会发给模型？** 引用、附件及工具返回内容可能进入所选服务。任务上的「允许处理文件」只控制 Folio 工具，助手自己的文件权限由 Paseo 和相应服务管理。
- **刷新后怎么办？** 当前标签页可恢复部分文字草稿。请重新确认附件、助手和权限。发送中断后先查看最近对话，以免重复发送。长期工作请保存任务。
- **字太小怎么办？** 在 Paseo「设置 → 外观」中分别调整界面和正文字号，文档可单独缩放。界面跟随宿主语言和主题。

## 升级与恢复

**通过 npm 安装**　打开「设置 → 插件 → 已安装」。Paseo 会检查 npm 的 `latest` 标签。有新版本时，先保存工作，核对版本号，再点击「更新」。即使用 `@next` 安装，常规检查仍跟踪 `latest`。也可在主机终端检查和更新。

```sh
paseo plugin update paseo-folio --check
paseo plugin update paseo-folio
```

使用 Git 安装时，先保存工作，在项目目录运行 `git pull --ff-only`，再执行 `paseo plugin reload paseo-folio`。手动安装时先备份原目录，再在同一路径替换文件并重载。需要回退时换回备份并重载。

使用 Windows 安装器时，运行新版 Install-Folio.cmd 升级，Check-Folio.cmd 检查当前和备份版本，Rollback-Folio.cmd 切回上一版。异常中断后先确认安装进程已退出，备份 PaseoFolio 整个目录并检查 current、previous、saved-* 和 staging-*。确认目录已恢复后再移走残留的 update.lock。回滚仅切换插件代码，无法撤销文档或工作区数据的修改。

## 参与开发

使用 Node.js 22.16.0+ 和 npm，执行 `npm ci` 与 `npm run check`，完成类型检查、测试和打包。详见[架构说明](docs/architecture.zh-CN.md)。

Folio 自有代码使用 [MIT 许可证](LICENSE)。第三方代码和库沿用[各自的许可证](THIRD_PARTY_NOTICES.md)。
