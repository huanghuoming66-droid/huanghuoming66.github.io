# 来源与恢复说明

用户提供的目标网址为：

https://genome-landing-lessons-eminem.trycloudflare.com/

2026 年 12 月 3 日制作安装包时，该临时域名在当前环境无法解析，网页访问工具也未能取到页面。因此，不能把本包描述为“从仍在线的网站完整导出的最新源码”，也无法逐项核对临时网址此刻的状态。

## 使用的已有材料

1. 用户工作区内 2026 年 11 月 27 日的 `MindGuard-本地使用包`，提供原有页面结构、样式、图片、音乐、两段视频和本地工具脚本。
2. 用户工作区内 2026 年 12 月 2 日为同一临时网址检查而下载的 `site.html` 和相关 JavaScript，覆盖首页、对话与工具等已有文件。该快照包含龙猫供应商标识、中英文界面、朗读和音乐入口。
3. 同一天网站检查记录，帮助核对原有操作顺序和功能边界。记录是历史证据，不是本次对网站在线状态的验证。

恢复文件保留原有 MindGuard 视觉与页面流程。缺失的样式或媒体用已有本地交付中的同名资源补全。两份快照的日期不同，因此不能保证全部资源与临时网址最后一次运行时逐字节一致。

## 这次新增或调整的部分

- 可上传 GitHub 的项目结构、Node 本地服务器、Vercel 后台入口、环境变量模板和忽略规则。
- 通过后台调用 LongCat 的新适配层。它不包含临时网站原后台源代码，也不继承旧后台密钥、数据、账号或部署权限。
- 保留多轮历史的自由对话接线，继续使用现有 Otter 界面和中英文朗读入口。
- PWA 清单、Service Worker、离线保存音视频入口与安装说明。
- 移除旧临时分享中 2026 年 12 月 18 日到期后关闭页面的计时逻辑，使安装包不会因原分享日期而自行失效。此修改只针对当前交付副本，不修改原网站服务。
- 将联网与离线能力分别说明，真实后台未配置时不使用模拟回复冒充龙猫。

## 接口参考

龙猫后台按制作时官方文档配置：

- [当前对话接口](https://longcat.chat/platform/docs/api/chat)
- [模型列表](https://longcat.chat/platform/docs/api/models)
- [快速开始](https://longcat.chat/platform/docs/)

默认模型名为 `LongCat-2.5`，可用 `LONGCAT_MODEL` 修改；服务端请求固定使用 `https://api.longcat.chat/openai/v1/chat/completions`。模型、额度和供应商条款可能变化，使用者应以自己账号及当前官方文档为准。

部署参考：[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)、[Vercel Node 函数](https://vercel.com/docs/functions/runtimes/node-js)、[Vercel 环境变量](https://vercel.com/docs/environment-variables/managing-environment-variables)。

如果以后取得原网站最新完整源码，可以对比替换 `public/`，再核对接口、媒体、缓存清单及测试。本包是可用的恢复与迁移路径，不是对无法取得的原后台源码的宣称。
