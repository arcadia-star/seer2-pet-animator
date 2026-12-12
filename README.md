# Seer2 Pet Animator

![Project Banner](src/assets/pet-animator-banner.png)

用于约瑟传说的精灵动画的custom element。
关于该组件的实际演示: [预览网页](https://seer2-pet-render.netlify.app)

## 快速开始

``` html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <script src="https://cdn.jsdelivr.net/npm/seer2-pet-animator/dist/pet-render.umd.js"></script>
  </head>
  <body>
    <pet-render url="http://seer2.61.com/res/pet/fight/100.swf"></pet-render>
  </body>
  <script type="module">
    document.querySelector('pet-render').addEventListener('animationComplete', (event) => {
      console.log('播放完毕:', event.detail);
    });
    document.querySelector('pet-render').addEventListener('hit', (event) => {
      console.log('受击:', event.detail);
    });
  </script>
</html>
```

您也可以把他作为npm包进行引入。

```bash
pnpm add seer2-pet-animator
```

```vue
<script setup>
import 'seer2-pet-animator'
</script>

<template>
    <!-- 基本用法 -->
    <pet-render url="http://seer2.61.com/res/pet/fight/100.swf"></pet-render>

    <!-- 强制使用HTTPS -->
    <pet-render
      url="http://seer2.61.com/res/pet/fight/100.swf"
      :force-https="true">
    </pet-render>
</template>
```

### 使用自己的播放器

`seer2-pet-animator/core` 只导出动作枚举和 SWF 容器地址，可用于已有 Ruffle 实例或独立播放器的项目。导入时不会注册 `<pet-render>`，也不会加载 Ruffle。

```ts
import { ActionState, petContainerUrl } from 'seer2-pet-animator/core'

const response = await fetch(petContainerUrl)
if (!response.ok) throw new Error(`SWF HTTP ${response.status}`)
const container = await response.arrayBuffer()
const initialState = ActionState.IDLE
```

容器和精灵模型是两个独立的 SWF 文件。`petContainerUrl` 指向包内的容器，精灵模型由应用提供。

## API

### 组件标签

`<pet-render>`

#### 属性（Properties）

| 属性名     | 类型      | 默认值     | 描述                                                                 |
|------------|-----------|------------|----------------------------------------------------------------------|
| `url`      | String    | ""         | SWF动画文件的URL地址 (必需)                                          |
| `reverse`  | Boolean   | false      | 是否反转动画播放方向                                                 |
| `forceHttps` | Boolean | false      | 是否强制将HTTP URL转换为HTTPS URL                                    |
| `scale`    | String    | "noscale"  | 缩放模式，可选值同Flash的StageScaleMode（如 "noScale", "showAll" 等）|

### 方法（Methods）

#### `play()`

开始播放当前状态的动画

#### `pause()`

暂停当前动画播放

#### `setState(state: ActionState)`

设置精灵的动画状态

**参数**:

- `state`: 使用预定义的`ActionState`枚举值

#### `getState(): ActionState`

获取当前动画状态

#### `getAvailableStates(): Array<ActionState>`

获取该SWF支持的可用状态列表

### 事件（Events）

#### `animationComplete`

动画播放完成时触发

**事件对象属性**:

```typescript
{
  state: ActionState,  // 当前状态
  duration: number     // 动画持续时间（秒）
}
```

#### `hit`

当动画播放到受击关键帧时触发

事件对象属性:

```typescript
{
  state: ActionState  // 当前状态
}
```

#### 状态枚举（ActionState）

```typescript
enum ActionState {
  IDLE = "待机",
  ATK_PHY = "物理攻击",
  ATK_BUF = "属性攻击",
  ATK_SPE = "特殊攻击",
  UNDER_ATK = "被打",
  UNDER_ULTRA = "被暴击",
  WIN = "胜利",
  DEAD = "失败",
  MISS = "闪避",
  ATK_POW = "必杀",
  ABOUT_TO_DIE = "濒死",
  PRESENT = "个性出场",
  INTERCOURSE = "合体攻击",
  CHANGE_STATUS = "变身效果",
  BLANK = "空"
}
```

### 关于Vue+Vite下使用

``` ts
//vite.config.ts
export default defineConfig({
  optimizeDeps: {
    // vite的依赖预构建功能无法正常引入我们使用的petContainer.swf，因此需要在这里排除
    exclude: ['seer2-pet-animator'],
  },
  plugins: [
    vue({
      template: {
        compilerOptions: {
          // 将pet-render视为自定义元素，以防止其被vue的编译插件所解析
          // see: https://cn.vuejs.org/guide/extras/web-components.html#example-vite-config
          isCustomElement: tag => tag.includes('-'),
        },
      },
    }),
  ],
})

```

### 环境要求

- Node.js 22+
- pnpm 10+

### 安装依赖

```bash
pnpm install
```

### 编译 petContainer.swf

`src/assets/petContainer.swf` 由 `actionscript/Fight.as` 编译生成，不提交到仓库。开发和构建前需要先编译一次，需要 Java 和 [Apache Flex SDK 4.16.1](https://archive.apache.org/dist/flex/4.16.1/binaries/)，并把 [playerglobal 27.0](https://github.com/nexussays/playerglobal/tree/master/27.0) 放到 SDK 的 `frameworks/libs/player/27.0/playerglobal.swc`。

```bash
FLEX_HOME=/path/to/apache-flex-sdk-4.16.1-bin pnpm run build:swf
```

### 开发模式

```bash
pnpm run dev
```

### 生产构建

```bash
pnpm run build
```

### 发布

```bash
npm version patch
git push --follow-tags
```

推送 `v*` 标签后，Action 会编译 SWF、构建，并通过 npm Trusted Publishing 发布。

## 维护者

[@yuuinih](https://github.com/yuuinih)
