---
title: Astro 中的 Giscus 评论为什么刷新后才显示？
description: 记录 Astro ClientRouter 页面切换后 Giscus 评论不加载的问题，以及动态重新初始化第三方脚本的解决过程。
pubDatetime: 2026-08-08T10:00:00+08:00
tags:
  - Astro
  - Giscus
  - GitHub
  - 建站
draft: false
---

<img class="post-cover" src="/astro-giscus-cover.svg" alt="Astro 与 Giscus 评论加载问题排查" width="1200" height="630" />

最近给博客接入了 Giscus 评论。直接刷新文章页时一切正常，但从首页或其他页面点进文章后，评论区域经常是空的，必须再手动刷新一次才会出现。

这个问题看起来像是 Giscus 加载慢，实际和网络关系不大，根因是 Astro 的客户端路由与第三方脚本初始化方式没有配合好。

## 一开始的接入方式

最初的评论组件直接使用了 Giscus 官方生成的脚本：

```astro
<script
  is:inline
  src="https://giscus.app/client.js"
  data-repo="JasonChenc/blog"
  data-repo-id={repoId}
  data-category="Comments"
  data-category-id={categoryId}
  data-mapping="pathname"
  async
/>
```

整页刷新时，浏览器会重新解析 HTML，并加载 `client.js`。Giscus 随后创建评论 iframe，所以看起来没有问题。

但这个博客在全局布局中启用了 Astro 的 `ClientRouter`。站内点击链接时，Astro 会交换页面内容，而不是让浏览器完成一次传统的整页加载。新文章的 HTML 虽然已经进入页面，嵌在其中的外部脚本却不会像刷新时那样重新完成初始化。

结果就是：评论容器已经有了，但负责创建 iframe 的 Giscus 脚本没有再次运行。

## 为什么刷新后又正常了

手动刷新会绕过客户端路由，浏览器从头请求和解析整个页面。原来的外部脚本因此重新执行，评论自然就显示出来了。

这也解释了为什么问题只在“从站内进入文章”时出现，而直接打开文章链接通常正常。排查这种问题时，可以先比较下面两种访问路径：

1. 在地址栏直接打开文章链接。
2. 从首页通过站内链接进入同一篇文章。

如果前者正常、后者异常，就应该优先检查页面过渡生命周期，而不是只盯着接口、跨域或网络速度。

## 最后的解决方式

我的处理方式是先输出一个空的 Giscus 容器，把环境变量中的仓库 ID 和分类 ID 放到容器的 `data-*` 属性上：

```astro
<div
  class="giscus"
  data-giscus-container
  data-repo-id={repoId}
  data-category-id={categoryId}
></div>
```

然后增加一个带 `data-astro-rerun` 的内联脚本。Astro 完成站内页面切换后，这段脚本会再次执行，并动态创建 Giscus 的外部脚本：

```astro
<script is:inline data-astro-rerun>
  (() => {
    const container = document.querySelector("[data-giscus-container]");
    if (!container || container.querySelector("iframe, script")) return;

    const script = document.createElement("script");
    script.src = "https://giscus.app/client.js";
    script.async = true;
    script.crossOrigin = "anonymous";
    script.dataset.repo = "JasonChenc/blog";
    script.dataset.repoId = container.dataset.repoId ?? "";
    script.dataset.category = "General";
    script.dataset.categoryId = container.dataset.categoryId ?? "";
    script.dataset.mapping = "pathname";
    script.dataset.theme = "preferred_color_scheme";
    script.dataset.lang = "zh-CN";
    script.dataset.loading = "lazy";
    container.appendChild(script);
  })();
</script>
```

这里还加了一层重复检查。如果容器里已经有 iframe 或脚本，就不再挂载，避免页面生命周期重复触发时创建多个评论区域。

## 一个容易忽略的 Astro 细节

修复过程中还有一个容易踩到的问题：`is:inline` 会让 Astro 原样输出脚本内容，因此不能指望脚本正文中的 `{repoId}` 和 `{categoryId}` 像 Astro 模板属性一样完成插值。

下面这种写法得到的可能只是字面量字符串，而不是真实 ID：

```js
script.dataset.repoId = "{repoId}";
```

所以我先让 Astro 在 HTML 属性中输出 ID，再由浏览器通过 `container.dataset` 读取。服务端模板变量和客户端脚本的边界会更清楚，也方便直接在开发者工具里检查最终值。

## 验证修复

修改后我分别测试了几种情况：

1. 直接打开文章详情页。
2. 从首页进入文章页。
3. 在两篇文章之间来回切换。
4. 使用浏览器前进和后退。
5. 刷新文章页后再次站内跳转。

同时运行 `npm run build`，确认 Astro 检查没有报错，并在构建后的 HTML 中检查 Giscus 容器、仓库 ID、分类 ID 和 `data-astro-rerun` 脚本都已经正确输出。

## 小结

这次问题不是 Giscus 本身加载失败，而是第三方脚本只适配了传统页面加载，没有自动适配 Astro 的客户端路由生命周期。

以后在 Astro 中接入评论、统计、代码演示或其他依赖外部脚本的功能时，如果出现“刷新正常、站内跳转异常”，我会先检查三个地方：脚本是否在页面切换后重新执行、初始化是否可以重复调用，以及服务端变量是否真正传到了客户端。
