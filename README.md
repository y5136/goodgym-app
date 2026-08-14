# GoodGYM Clone · AI 健身计数 App

完全模仿 GoodGYM 核心功能的**手机可用 Web App / PWA**。

## 功能

- 实时 AI 姿态检测（MediaPipe Pose Landmarker）
- 自动计数：深蹲、俯卧撑、二头弯举、推举、侧平举、提膝、卷腹、臀桥
- 实时骨骼可视化 + 角度显示
- 语音播报次数
- 训练历史本地保存
- 每日目标
- 隐私模式（遮挡画面）
- 完全本地运行，不上传任何数据
- 支持「添加到主屏幕」变成真正 App 体验

## 如何在手机上当 App 使用

### 方法一：直接打开（推荐）
1. 把整个 `goodgym-app` 文件夹放到任意静态服务器（GitHub Pages、Vercel、Netlify、自己的服务器都行）
2. 用手机浏览器（Safari / Chrome）打开网址
3. **iOS**：Safari → 分享 → 「添加到主屏幕」
4. **Android**：Chrome → 菜单 → 「添加到主屏幕」或「安装应用」

### 方法二：本地测试
```bash
cd goodgym-app
python -m http.server 8080
```
然后电脑访问 `http://localhost:8080`，手机在同一局域网访问电脑的 IP。

> 注意：摄像头权限需要 **HTTPS** 或 **localhost**，普通 HTTP 在真机上会失败。

## 部署到免费平台（最简单）

### Vercel
1. 把文件夹上传到 GitHub
2. 登录 vercel.com → New Project → 导入仓库
3. 部署完成后获得 HTTPS 网址，手机直接打开即可

### GitHub Pages
1. 创建仓库，把文件 push 上去
2. Settings → Pages → 选择 main 分支
3. 几分钟后得到 `https://你的用户名.github.io/仓库名`

## 使用说明

1. 允许摄像头权限
2. 底部滑动选择动作
3. 点击「开始」
4. 把身体完整放入画面（推荐侧身或正面，光线充足）
5. 做动作即可自动计数
6. 语音会提示次数
7. 「隐私」按钮可快速遮挡画面
8. 右上角查看历史记录

## 文件结构

```
goodgym-app/
├── index.html          # 主页面
├── css/style.css       # 样式（移动优先）
├── js/app.js           # 核心逻辑 + MediaPipe
├── manifest.json       # PWA 配置
├── sw.js               # Service Worker
├── icons/              # 图标（可自行替换）
└── README.md
```

## 图标

目前 `icons/` 目录为空。你可以：
- 自己放 `icon-192.png` 和 `icon-512.png`
- 或使用在线工具生成（https://realfavicongenerator.net）

没有图标也能正常使用，只是添加到主屏幕时图标会比较普通。

## 技术栈

- MediaPipe Tasks Vision（Pose Landmarker Lite）
- 纯前端，无后端
- localStorage 存储历史和设置
- Web Speech API 语音播报
- PWA（可离线打开部分资源）

## 后续可扩展

- 自定义动作（编辑关键点 + 角度阈值）
- 跳绳计数
- 训练视频录制
- 与健康数据联动
- 更多动作模板

---

完全本地、隐私优先，开箱即用。有问题随时告诉我继续优化！
