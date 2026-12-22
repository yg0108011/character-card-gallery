/**
 * 酒馆角色卡画廊插件
 * ===================
 * 作用：不额外生成界面，直接改造 SillyTavern「角色管理」面板中的角色卡列表：
 *   1. 保留顶部“酒馆按钮”（当前角色名）+ 搜索框 + 导入角色卡 / 外链导入 两个按钮；
 *   2. 其余按钮（新建 / 群聊 / 收藏 / 标签 / 文件夹等）收进“更多”按钮，点按不跳页；
 *   3. 隐藏排序框、搜索图标、原生搜索栏、分页条；
 *   4. 把角色卡改成两列大图卡片：完整展示角色头像，底部依次为 标签 / 名字 / 备注，
 *      右上角有一个默认隐形、按下时才显示的编辑按钮，可编辑标签、备注；
 *   5. 颜色、字体、字号全部使用酒馆主题变量，跟随酒馆美化。
 *
 * v2.5.0 重构说明：
 *   此前多次尝试“给 ST 原生 .character_select 卡片加 CSS/!important/inline 样式”都失败，
 *   实测有另一张更高优先级的样式表（高度怀疑“安卓宿主/酒馆助手”）在覆盖卡片的
 *   margin/padding/height，导致卡片被压扁、头像互相重叠。
 *   本版彻底不再给原生卡“套样式”，而是把每张原生卡的内容重建成全新的
 *   ccg-* DOM 节点（ccg-card / ccg-media / ccg-img / ccg-overlay），用 inline + !important
 *   只布局这些自有节点。其它扩展只认识 ST 的类名，不会碰 ccg-*，从根源上消除冲突。
 *
 * v2.6.0：文字（标签 → 名字 → 备注）改为直接叠在图片底部（带渐变遮罩），
 *   标签参考小红书样式，每个标签前带一个圆点；图片仍完整展示、不裁切。
 *
 * v2.6.1：修复编辑弹窗在部分安卓 WebView 上跑到页面顶部、没有居中遮罩的问题；
 *   标签圆点颜色改为 CSS 变量 --ccg-tag-dot-color，方便随时换色。
 *
 * v2.6.2：编辑弹窗改成直接在“屏幕视口”居中（top/left 50% + translate），不再依赖
 *   flex 居中；并加了运行时检测，若 fixed 定位仍失效，自动回退为按当前滚动位置
 *   绝对定位到可视区中央，彻底避免弹窗卡在页面顶部。
 *
 * v2.7.0：标签编辑改为“已保存标签胶囊 + 输入框”的形式——标签区在上、输入框在下，
 *   每个标签胶囊后面带 X 可单独删除；去掉“用逗号分隔”的提示文字。
 *
 * v2.8.0：
 *   1. 随机颜色只加在「角色卡列表里标签前面的圆点」上（每个标签一个稳定颜色），
 *      编辑弹窗里的标签胶囊改回中性主题色；
 *   2. 弹窗不再 append 到 body，而是放进角色管理面板内部，并阻止 touchstart/mousedown
 *      冒泡——根因是 ST 的 $('html').on('touchstart mousedown') 会“点击抽屉外部就收起
 *      抽屉”，把角色面板关掉、跳回聊天界面；
 *   3. 卡片右上角小铅笔默认完全隐形（opacity:0），仅在按下（:active）或键盘聚焦
 *      （:focus-visible）时显示。
 *
 * v2.9.0：
 *   1. 顶部去掉“热切换区”（收藏头像/收藏提示文字）和固定按钮，把“角色列表”图标与
 *      “林复”当前角色名、导入/外链导入按钮放成同一行；
 *   2. 导入 / 外链导入只保留图标，去掉按钮底色、边框；
 *   3. 角色卡去掉最外圈边框与底色，只保留图片本体；
 *   4. 两列卡片间距收紧（列/行 8px），更接近小红书卡片密度。
 *
 * v2.9.1：
 *   修复 v2.9.0 把“三条横线”（角色列表图标）误移进“导入按钮栏”，导致在角色编辑器里
 *   这个返回按钮消失、回不到角色卡列表的问题。现改回放进全局顶部 #right-nav-panel-tabs，
 *   与“厉承修”同一行，角色列表 / 角色编辑器都能看到。
 *
 * v2.10.0：
 *   1. 编辑标签/备注保存后，列表重新渲染并自动滚回刚才那张角色卡，不再跳到最上面；
 *   2. 每张卡片左上角增加“收藏”按钮（默认隐形，按下/聚焦时显示）；
 *   3. 排序规则：收藏的角色优先排前面，收藏组与非收藏组内部都按“最近聊天时间，否则
 *      导入时间”从新到旧排列；
 *   4. 导入角色卡、外链导入、收纳（···）三个按钮与“厉承修”放在同一行，搜索框移到下面。
 *
 * v2.11.0：
 *   1. 收藏按钮图标换成「猫猫的猫」里的小猫图标（内联 SVG）；
 *   2. 已收藏的角色卡左上角持续显示小猫图标，再次点击即可取消收藏；未收藏仍默认隐形、
 *      按下/聚焦时显示；
 *   3. 移除「扩展程序」面板里的“角色卡画廊”项与诊断功能，整个插件不再出现在扩展面板。
 *
 * v2.12.0：
 *   1. 收藏小猫图标放大到约 2 倍，颜色改为银白色；
 *   2. 角色卡详情（编辑器）顶部不再显示角色名，改为显示「角色备注」（没有备注则不显示）；
 *      角色卡列表顶部仍显示 角色名 + 图标。
 *
 * v2.13.0：
 *   1. 收藏小猫按钮去掉圆底/底色，只保留小猫图标本身；
 *   2. 角色卡详情（编辑器）顶部：备注与“三条横线”保持同一行（单行省略），
 *      并隐藏 导入角色卡 / 外链导入 / 收纳（···）按钮；列表页仍显示这些按钮。
 *
 * v2.13.1：
 *   1. 角色详情（编辑器）顶部的“三条横线”图标与列表页图标顶部对齐，位置一致；
 *   2. 详情页备注改为完整展示、可换行、不显示省略号。
 *
 * v2.13.2：
 *   1. 角色列表页顶部的“三条横线”图标也改为顶部对齐（与角色详情页一致），
 *      无论列表页还是详情页，三条横线按钮都固定在同一视觉位置。
 *
 * v2.13.3：
 *   1. 三条横线按钮改为与“当前角色名”文字垂直居中对齐，按钮随文字下移到同一行；
 *   2. 角色详情页沿用相同的垂直居中规则，与角色列表页按钮位置保持一致。
 *
 * v2.13.4：
 *   1. 回退为顶部对齐：先把两个面板的三条横线按钮固定在顶部，保证两边位置一致；
 *   2. 角色列表页的“当前角色名”行往上提，与三条横线顶部对齐；
 *   3. 角色详情页的角色备注行同样往上提，与三条横线顶部对齐。
 *
 * v2.13.5：
 *   1. 三条横线按钮保持顶部对齐基准，再下移 0.6em，使其视觉中心与角色名/备注第一行对齐；
 *   2. 角色详情页与角色列表页使用相同偏移，两个面板的三条横线按钮位置一致。
 *
 * v2.13.6：
 *   1. 继续下移三条横线按钮到 0.68em，使按钮最下面一条线尽量接近“楚”字最下面；
 *   2. 角色详情页按钮沿用相同偏移。
 *
 * v2.13.7：
 *   1. 再加大下移到 0.82em，使三条横线按钮最下面一条线与“楚”字最下面平齐；
 *   2. 角色详情页按钮沿用相同偏移。
 *
 * v2.13.8：
 *   1. 角色卡网格间距收紧：列/行间距和外围留白从 8px 调整为 4px；
 *   2. 卡片圆角从 14px 调整为 8px，更接近小红书卡片观感。
 *
 * v2.13.9：
 *   1. 修复 forceInline 用 camelCase 调用 style.setProperty 导致部分样式被忽略的问题，
 *      统一转成 kebab-case 后再写入；
 *   2. 角色详情页备注现在能正确换行并完整显示，不再只显示一半。
 *
 * v2.13.10：
 *   1. 代码重构：移除与 style.css 完全重复的内联样式、未使用的常量与死代码，
 *      保持所有功能与视觉效果不变。
 *
 * v2.13.11：
 *   1. 修复角色详情页顶部备注闪烁：编辑器打开后，ST 仍会周期性触发
 *      CHARACTER_PAGE_LOADED，之前的逻辑会把“角色名 + 导入按钮”重新刷回顶部，
 *      与备注互相覆盖。现在列表页头部逻辑在编辑器打开时直接跳过，不再互相打架。
 *
 * v2.13.12：
 *   1. 详情页备注改为纯展示、不响应点击，避免点备注时触发酒馆原生“当前角色名”
 *      按钮的跳转，和列表页头部来回切换造成闪烁；返回列表仍用左侧三条横线按钮。
 *
 * v2.14.0：
 *   1. 排序规则改为：收藏在最前面 → 其次“新导入”（还没打开聊过天的卡，按导入时间
 *      从新到旧）→ 最后按“最近打开”时间从新到旧；
 *   2. 三条横线、导入角色卡、外链导入、收纳（···）按钮改为与当前角色名垂直居中对齐
 *      （角色列表页与角色详情页同步生效，详情页以备注文字为基准）。
 *
 * v2.14.1：
 *   1. 修复切到角色详情页时三条横线按钮上移：三条横线改为“顶锚定”（与角色名第一行
 *      同一几何位置，不再随行高居中），详情页行顶补上与列表页相同的偏移，两页位置
 *      完全一致、切换时零位移；
 *   2. 导入角色卡 / 外链导入按钮图标底部与角色名文字底部对齐；
 *   3. 收纳（···）按钮保持与角色名垂直居中。
 *
 * v2.14.2：
 *   1. 修复 v2.14.1 的错位：角色名/备注按钮实际会被酒馆 fork 移到它自己的包装容器里，
 *      align-self 对它不再生效，导致三条横线跑到名字上方、详情页备注偏低；
 *   2. 改用 transform 逐像素校正（不受父级布局影响）：
 *      - 三条横线按钮与角色名文字垂直居中（中心重合）；
 *      - 三条横线按钮在列表页与详情页落在完全相同的像素位置（切换零位移）；
 *      - 详情页备注第一行与列表页角色名同一位置；
 *      - 导入/外链图标最下方与角色名文字最下方对齐，收纳（···）上下居中。
 *
 * v2.14.3：
 *   1. 三条横线按钮的图标换成「猫猫的猫」小猫图标（与卡片收藏按钮同款内联 SVG）；
 *   2. 对齐不再用写死的像素偏移，改为运行时量测真实位置自校准：
 *      - 列表页：小猫图标中心与角色名文字中心完全重合（垂直居中）；
 *      - 详情页：小猫图标保持列表页同一位置（切换零位移），备注第一行与角色名同位置。
 *
 * v2.14.4：
 *   1. 修复 fork 把旧“圆点+三条横线”图标重绘回按钮、与小猫并排显示的问题：
 *      小猫只追加不清空按钮，旧图标由 style.css 永久隐藏，不与 fork 抢内容；
 *   2. 小猫大小改为跟随角色名字号（≈0.78×名字字号），不再跟随 --mainFontSize 变大；
 *   3. 对齐不再依赖 h2 节点存在；新增每 1.5 秒定时自校准，fork 覆盖样式后自动修正。
 *
 * v2.14.5：
 *   1. 修复定时自校准导致小猫图标每 1.5 秒上下跳动：量位置前先排除已加的 transform，
 *      偏移与上次一致（≤0.25px）就不重写样式，自校准变成幂等操作；
 *   2. 小猫放大：≈1.0 × 角色名字号（比角色名文字略大、更醒目）。
 *
 * v2.14.6：
 *   1. 小猫再放大：≈1.25 × 角色名字号；
 *   2. 外链导入并入“收纳（···）”菜单：顶行不再显示外链导入按钮，
 *      菜单第一项即“外链导入”（按钮本体隐藏、功能保留，点菜单代触发）。
 *
 * v2.14.7：
 *   1. 小猫改为与角色名文字上下对齐：猫盒顶边 = 名字文字顶边、底边 = 名字文字底边
 *      （用 Range.getClientRects() 量取名字的真实字形框，猫盒为正方形、高度 = 名字高度）；
 *      详情页仍复用列表页基准，两页零位移。
 *
 * v2.14.8：
 *   1. 修正猫的“可见尺寸”：猫图案在 viewBox 里只占上端 58%，导致 v2.14.7 的猫偏小。
 *      现把 viewBox 收紧到图案本身，并按角色名真实字形框等比放大（宽 = 高 × 24/13.9），
 *      图案顶边 = 名字顶边、底边 = 名字底边；
 *   2. 名字字形框改用 canvas 实际字形度量（actualBoundingBox），不再用行盒；
 *   3. 导入按钮图标换成纸飞机（底边对齐名字底边）；
 *   4. 收纳按钮图标换成小鱼（中心对齐名字中心）；
 *   5. 外链导入保持不变（仍在收纳菜单第一项，图标不变）。
 *
 * v2.14.9：
 *   1. 导入按钮图标换成羊驼、收纳按钮图标换成姆姆（均取自「猫猫的猫」底部触发器图标库，
 *      与小猫同源的实心剪影，viewBox 收紧到图案本身）；
 *   2. 三个图标统一“跟猫一样”的对齐规则：图案等比放大到角色名字形高度，
 *      顶边 = 名字顶边、底边 = 名字底边，宽度按各自宽高比（猫 24:13.9、羊驼 675.84:894.29、姆姆 18:20）。
 *
 * v2.14.10：
 *   1. 名字字形框改用 canvas 实际墨迹扫描（ink）：字体度量盒（actualBoundingBox）比肉眼
 *      看到的字更高，导致三个图标偏大——现在按真实墨迹高度对齐，图标顶边/底边与
 *      名字可见的上下边重合；
 *   2. 猫的 viewBox 收紧直接内置进 SVG 常量，且每次校准都会重新断言（插件热重载、
 *      旧 span 残留时也能自愈，无需刷新页面）；
 *   3. 详情页备注改为“字形顶边对齐角色名顶边”（字形对字形），修复备注与角色名
 *      不在同一行的问题（此前对齐的是按钮盒子，padding/行距造成错位）。
 *
 * v2.14.11：
 *   1. 对齐基准改为“名字位置的上下边距”（h2 行盒），不再对齐字形墨迹本身——
 *      图标等比放大到名字占位高度，顶边/底边与名字位置的顶边/底边重合；
 *   2. 修复幂等判断用“上次写入值”导致兜底尺寸（sizeCatIcon）每轮覆盖对齐结果、
 *      猫图标永远停在兜底小尺寸的问题——改为直接比对元素当前实际样式；
 *   3. 收纳图标姆姆换成西柚（取自「猫猫的猫」图标库，viewBox 收紧，宽高比 1.1909）。
 *
 * v2.14.12：
 *   1. 对齐基准改为“角色名字这三个字的墨迹上下边距”（字形真实顶/底）——实测发现
 *      部分主题里 h2 的行盒非常高（文字只占中间一行），按行盒对齐图标会大得离谱；
 *   2. 墨迹测量用“基线探针（0 宽 inline-block 底边 = 行基线）+ SVG <text> getBBox()”，
 *      SVG 与页面共用同一套字体匹配，比 canvas 更贴近真实渲染，且夹在 1em 内防回退；
 *   3. 图标顶边 = 名字墨迹顶边、底边 = 名字墨迹底边，备注同样改为墨迹顶边对齐。
 *
 * v2.14.13：
 *   1. 按用户提供的实测样本定死对齐基准，不再做任何运行时探测（无探针/canvas/SVG 测量）：
 *      名字墨迹顶边 = h2 盒顶 + 17.5px、墨迹高 19.5px（CCG_NAME_INK_TOP / CCG_NAME_INK_H）；
 *   2. 猫耳朵尖对齐名字最上方、猫下方横线对齐名字最下方；羊驼、西柚同规则；
 *   3. 备注墨迹顶边对齐角色名墨迹顶边（同一组常量）。
 *
 * v2.14.14：
 *   1. 录屏实测发现：部分 fork 会把角色名挪出/清空 #rm_button_selected_ch，按钮盒不可靠——
 *      图标基准改为锚定顶栏行盒（#right-nav-panel-tabs）：墨迹顶 = 行盒顶 +17.5px、高 19.5px，
 *      与名字按钮完全无关（猫/羊驼/西柚位置不再被 fork 的按钮结构影响）；
 *   2. 新增 MutationObserver：fork 重绘/替换头部按钮内容时下一帧立即重对齐，
 *      不再等 1.5 秒定时兜底（修复羊驼图标偶发停在默认位置的跳动）。
 *
 * v2.14.15：
 *   1. 回到 v2.14.9 的对齐观感：图标围绕“角色名字”三个字的墨迹中心上下对称放置
 *      （不再严格顶/底贴字，而是跟名字同中心），两页每次对齐都现量顶栏行盒，
 *      行盒在哪一页图标就贴哪一页——列表/详情切换时图标跟角色名一起移动，零跳动；
 *   2. 图标放大：高度 = 名字墨迹高 × 1.3 ≈ 25.4px（CCG_ICON_SCALE，想再大/再小只改这个数），
 *      宽度仍按各自宽高比（猫约 1.73:1、羊驼约 0.76:1、西柚约 1.19:1）；
 *   3. 备注（详情页）保持“字形顶边对字形顶边”：备注墨迹顶 = 行盒顶 +17.5px。
 *
 * v2.15.0（图标与对齐彻底重写，删除全部旧对齐代码）：
 *   1. 三个图标顶边 = 角色名最上方、底边 = 角色名最下方（高 19.5px，宽度按各自宽高比）；
 *   2. 基准 = 顶栏行盒顶 + 17.5px（定死，不量名字文字、不依赖名字按钮）；
 *   3. 猫两页同一位置：列表页记录墨迹顶，详情页复用记录；
 *   4. 详情页备注第一行与列表页角色名同位置；
 *   5. 对齐只写 translateY 且幂等；定时兜底 + fork 重绘即时重对齐，不会跳动。
 *
 * v2.15.1：
 *   1. 按用户新提供的三张样本（冼兆庭/厉承修/柳谕迟）重定墨迹高：19.5px → 18.5px
 *      （实测名字实心墨迹 y=91.0~109.5），图标底边与名字最下方逐像素重合。
 *
 * v2.15.3（按用户要求回退：参考 v2.14.11 的图标逻辑）：
 *   1. 撤销 v2.15.2 的“自绘覆盖层”方案（黑色补丁与页面背景不一致，观感不符），
 *      完整恢复 v2.14.11 的图标实现：猫/羊驼/西柚仍是注入到原按钮里的 span；
 *   2. 对齐基准 = 名字所在位置的上下边距（h2 行盒的顶边/底边，不是字形墨迹）：
 *      三个图标等比放大到该位置的高度（宽 = 高 × 各自宽高比），顶边/底边与位置贴合；
 *   3. 幂等采用“比对元素当前实际样式，不一致才重写”（v2.14.11 修复版），
 *      兜底尺寸覆盖后也能立即写回正确值；
 *   4. 详情页复用列表页基准（两页同位置），备注第一行与列表页角色名同位置；
 *      1.5 秒定时兜底 + rAF 即时自校准。
 *
 * v2.15.4（用户反馈图标太大，改为等比缩小到名字墨迹）：
 *   1. 对齐基准从“名字位置上下边距（行盒）”改回“名字三个字的真实墨迹上下边”——
 *      按用户参考名字（冼兆庭/柳谕迟/厉承修）实测定死：墨迹顶 = 行盒顶 +17.5px、
 *      墨迹高 18.5px（CCG_NAME_INK_TOP / CCG_NAME_INK_H）；
 *   2. 三个图标等比缩小到墨迹高度（宽 = 高 × 各自宽高比）：猫耳尖贴名字最上方、
 *      猫最下面横线贴名字最下方；羊驼、西柚同规则；
 *   3. 结构保持 v2.15.3（图标注入原按钮、幂等比对当前实际样式、详情页复用列表页基准、
 *      备注第一行与列表页角色名同位置、定时兜底 + rAF）。
 *
 * v2.16.0（图标与对齐彻底重写：删除全部运行时测量 / transform 位移 / 定时自校准代码）：
 *   1. JS 只负责把三个图标注入按钮，不再做任何尺寸探测、位置测量、位移与定时校准；
 *   2. 对齐全部改为纯 CSS 声明式：角色名 h2 行高定为 1、按钮内边距清零，
 *      三个图标（猫 / 羊驼 / 西柚）高度 = 角色名字号、宽度按各自 viewBox 宽高比自动等比
 *      → 图标顶边/底边与角色名顶边/底边完全重合；
 *   3. 两页共用同一条顶栏、全部顶边锚定 → 猫图标在角色页与角色详情页位置天然一致；
 *   4. 详情页备注与列表页角色名共用同一按钮、同一行高 → 备注与角色名上下位置相同。
 *
 * v2.16.1（修复部分 fork 下羊驼被撑大、两页切换头部位移）：
 *   1. 删除详情页 8px margin-top 补偿（该 fork 两页顶栏天然同高，补偿反而错位）；
 *   2. 三个图标改为自身定高 calc(var(--mainFontSize) * 1.15)、绝对定位锚在按钮左上角，
 *      fork 把按钮撑高也不会放大图标（全部由 style.css 负责，JS 不参与）；
 *   3. 角色名/备注按钮改 align-items:flex-start 顶边锚定，文字不再被 fork 的按钮高度居中下压；
 *   4. 新增 ensureHeaderStructure() 结构自愈：只在页面切换事件里把按钮放回顶栏、
 *      补齐图标（纯 DOM 结构操作，不做任何测量/位移/定时任务）。
 *
 * v2.16.2（按用户新截图微调）：
 *   1. 小猫缩小为角色名高度的 0.7 倍并在名字高度内垂直居中（style.css 的 --ccg-cat-scale）；
 *   2. 外链导入按钮 CSS 永久隐藏 + ensureHeaderStructure 里每次补 hidden——
 *      部分 fork 会把它重新显示成占位空按钮，顶开羊驼与西柚之间的距离；
 *   3. 顶栏行 margin-top 20px，整行往下挪；
 *   4. 新增顶栏 MutationObserver（事件驱动、防抖 50ms，非定时任务）：fork 异步重绘
 *      头部时自动补结构 + 隐藏外链按钮，保证猫/羊驼/西柚始终紧贴角色名。
 *
 * v2.16.3（修复羊驼与西柚间距仍然过大——fork 用 inline style 重新显示了外链按钮）：
 *   1. 外链导入按钮彻底移出顶栏 flex 行，放进页面底部的隐藏宿主 #ccg-external-host
 *      （元素保留在 DOM 中，收纳菜单的“外链导入”仍能触发它）——它不再参与顶栏布局，
 *      fork 再怎么改它的 display 也顶不开羊驼和西柚；
 *   2. 隐藏顶栏里“羊驼与西柚之间”的任何未知占位元素（fork 注入的隐形按钮/间隔符）；
 *   3. 自愈时把猫/角色名/羊驼/西柚四个按钮上 fork 强加的 margin/padding 归零，
 *      并把三个图标按钮的宽度强制收敛到图标自身宽度（禁止 fork 撑宽 / flex 拉伸）；
 *   4. 顶栏监听器增加 style/class 属性变化监听（fork 只改样式不挪 DOM 也会触发自愈）；
 *   5. “更多”按钮改为挂在羊驼按钮后面（外链按钮已移出顶栏）。
 *
 * v2.16.4（按用户要求：外链导入不再隐藏，直接挪进收纳菜单）：
 *   1. 外链导入按钮本体直接放进“收纳（···）”菜单当第一行——真实按钮、真实可点，
 *      菜单收起时自然不可见，展开时按菜单行样式显示；删除原来的“隐藏按钮 + 菜单
 *      代理点击”方案；
 *   2. ensureHeaderStructure 会把被 fork 挪回顶栏的外链按钮重新放回菜单
 *      （菜单尚未创建时暂存页面底部隐藏宿主，创建后立即移入）；
 *   3. style.css 新增 #card-feed-menu #external_import_button 菜单行样式
 *      （透明底、整行可点、hover 高亮，与其它菜单行一致）。
 *
 * v2.16.5（按用户反馈与建议：顶栏改为左右布局）：
 *   1. 羊驼 + 西柚挪到顶栏最右侧：放进自建的绝对定位容器 #ccg-right-tools
 *      （锚在顶栏右上角、脱离 flex 流）——fork 在顶栏里塞任何占位元素都
 *      不可能再把羊驼和西柚顶开，两者间距恒为 6px；
 *   2. 外链导入恢复为「按钮本体隐藏 + 收纳菜单里一条自定义菜单行代理触发」——
 *      实测该 fork 的外链按钮是带输入框和头像的组件，直接放进菜单会渲染成
 *      一个空框，因此按钮本体放回隐藏宿主；
 *   3. 角色名 h2 的 overflow 改为 visible（style.css）+ 自愈时归零 h2 的
 *      inline 边距——修复「厉」字顶横被裁掉一截、名字离猫过远的问题。
 *
 * v2.16.6（修复酒馆 1.20.1 升级后「最新打开的角色不再排到前面」）：
 *   1. 根因：1.20.1 起角色对象的 create_date 从毫秒数字变成 ISO 字符串
 *      （Number() 解析得 NaN，导入时间全部归零）；且 date_last_chat 只在
 *      「保存聊天」时更新，单纯打开角色不再更新时间；
 *   2. 排序时间取值改为三档：插件记录的「最近打开」时间（lastOpened，
 *      打开角色即写入并持久化）→ date_last_chat → create_date，全部兼容
 *      毫秒/秒级数字、ISO 字符串与 "YYYY-MM-DD HH:mm" 字符串；
 *   3. 所有打开路径都会记录最近打开并立即就地重排：卡片点击、编辑弹窗的
 *      「打开酒馆编辑器」、角色编辑器打开事件、列表页加载时的当前角色。
 *
 * v2.16.7（按用户反馈修复：最新打开仍被压在下面 + 点击卡面卡顿）：
 *   1. 排序调整：打开过/聊过的卡改到「新导入」之前（收藏仍最前）。1.20.1 起
 *      没聊过天的卡 date_last_chat 恒为 0，会永远卡在“新导入”组顶部，把
 *      刚打开的卡压在下面；
 *   2. 防卡顿：fork 每次重绘都会重新插入 .character_select 原生卡，插件
 *      此前每次都整页重建网格 → 与 fork 互相触发、图片反复重载。现在改为
 *      「就地核对」——原生卡交给 style.css 隐藏、不删不动；只有新导入角色
 *      或 force 时才重建，顺序没变时完全不碰 DOM；
 *   3. recordCharacterOpened 对同一角色去重：列表页被反复重绘/事件连发时
 *      不再重复写时间戳、保存设置、触发重排。
 *
 * v2.16.8（修复点按卡片要多下才能进详情页）：
 *   1. 点按期间绝不碰 DOM：v2.16.6/7 在点击时同步“记录最近打开 + 就地重排”，
 *      会把被点卡片在按压过程中挪位/换节点，Android WebView 因此把手势判定为
 *      滑动，吞掉点击；现在打开角色走 v2.16.5 的干净逻辑，最近打开改由
 *      CHARACTER_EDITOR_OPENED（此宿主进详情页必触发）与列表页加载时记录；
 *   2. 新增 touchend 兜底：点击事件被吞时，轻触（位移 ≤12px）也会触发打开，
 *      600ms 内同一张卡 click/touchend 只触发一次，避免双重打开。
 *
 * v2.16.9（诊断版，修复点按后间隔很久才进详情页）：
 *   1. 点按不再自己拼“打开链”（setActiveCharacter + saveSettingsDebounced 在 1.20.1
 *      宿主上会先触发一次全列表重绘，再等它完成后才进详情页——这就是点完要等很久的
 *      来源），改为把 click 原样派发到酒馆对应的原生角色卡上，走酒馆自己最快的路径；
 *      找不到原生卡时兜底只调用 selectCharacterById（与酒馆原生点卡完全一致）；
 *   2. 屏幕左上角加临时“诊断时间轴”：逐行记录 点按来源 → 原生卡派发结果 →
 *      selectCharacterById 开始/结束 → 编辑器打开事件 的毫秒级耗时，以及列表
 *      重建/重排次数、原生卡 click 处理器源码片段——定位耗时瓶颈用，正式版移除。
 *
 * v2.16.10（修复“返回列表卡顿”，诊断版）：
 *   1. 诊断视频证实：每次从详情页返回列表，宿主都会清空列表块 → 插件整页重建 →
 *      7 张卡全部重新解码图片 = 卡顿来源。现在每张卡只创建一次并缓存节点，
 *      重建时把同一批节点原样装回，图片不重载，列表秒恢复；
 *   2. 打开操作串行化：selectCharacterById 在 1.20.1 宿主上要 0.9~4.9 秒才结束，
 *      期间再点别的卡会造成多个打开流程并发打架；现在上一个没结束前只记下
 *      最新意图、结束后补开；
 *   3. 诊断加码：记录“最近打开”的保存/重排耗时、超过 300ms 的 fetch 请求，
 *      下一版据此收尾移除诊断。
 */

import {
    eventSource,
    event_types,
    characters,
    saveSettingsDebounced,
    printCharacters,
    select_selected_character,
    setCharacterId,
    selectCharacterById,
    setActiveCharacter,
    setActiveGroup,
} from '../../../../script.js';
import { extension_settings } from '../../../../scripts/extensions.js';
import { tags, tag_map } from '../../../../scripts/tags.js';
import { accountStorage } from '../../../../scripts/util/AccountStorage.js';

console.log('[character-card-gallery] 模块已开始加载');

const extensionName = 'character-card-gallery';
const PER_PAGE_KEY = 'Characters_PerPage';
const LARGE_PAGE_SIZE = '1000';

const defaultSettings = {
    /** 用户自定义的角色备注，key 为角色头像文件名 */
    notes: {},
    /** 本插件的收藏集合，key 为角色头像文件名，value 为 true */
    favorites: {},
    /** v2.16.6：「最近打开」记录，key 为角色头像文件名，value 为打开时间戳（ms）。
        ST 1.20.1 起只有“保存聊天”才更新 date_last_chat，单纯打开角色不再更新，
        所以插件自己记录打开时间，保证“最新打开的排到最前面”。 */
    lastOpened: {},
};

let currentQuery = '';

/* ------------------------------------------------------------------ *
 * v2.16.9 临时诊断工具（定位「点按到进详情页」的耗时去向，正式版移除）：
 * 屏幕左上角的小时间轴，逐行记录 点按来源 → 派发原生卡 → selectCharacterById
 * 开始/结束 → 编辑器打开事件 的每一步耗时，以及列表重建/重排次数。
 * ------------------------------------------------------------------ */
const ccgDbgRows = [];
let ccgBlockMutations = 0;
function ccgDbg(tag) {
    try {
        const t = Math.round(performance.now());
        ccgDbgRows.push(t + 'ms ' + tag);
        if (ccgDbgRows.length > 12) ccgDbgRows.shift();
        let el = document.getElementById('ccg-dbg');
        if (!el) {
            el = document.createElement('div');
            el.id = 'ccg-dbg';
            el.style.cssText = 'position:fixed;left:6px;top:46px;z-index:2147483647;'
                + 'background:rgba(0,0,0,0.74);color:#7CFC00;font:11px/1.45 monospace;'
                + 'padding:5px 7px;max-width:96vw;pointer-events:none;'
                + 'white-space:pre-wrap;border-radius:4px;';
            document.body.appendChild(el);
        }
        el.textContent = 'CCG v2.16.9 诊断\n' + ccgDbgRows.join('\n');
    } catch (e) { /* 诊断失败不影响功能 */ }
}

/* v2.16.10 诊断：包一层 fetch，超过 300ms 的请求打出来——宿主“打开角色后还在忙”
   的那 0.9~4.9 秒如果花在网络请求上，会在这里现形（正式版移除）。 */
try {
    if (typeof window !== 'undefined' && typeof window.fetch === 'function' && !window.__ccgFetchWrapped) {
        window.__ccgFetchWrapped = true;
        const origFetch = window.fetch;
        window.fetch = function (...args) {
            const t0 = performance.now();
            let url = '';
            try { url = String((args[0] && (args[0].url || args[0])) || '').slice(0, 60); } catch (e) { /* ignore */ }
            return origFetch.apply(this, args).then((resp) => {
                const dt = Math.round(performance.now() - t0);
                if (dt > 300) ccgDbg('fetch ' + dt + 'ms ' + url);
                return resp;
            });
        };
    }
} catch (e) { /* 诊断失败不影响功能 */ }

/* ------------------------------------------------------------------ *
 * 设置
 * ------------------------------------------------------------------ */
function loadSettings() {
    extension_settings[extensionName] = extension_settings[extensionName] || {};
    const s = extension_settings[extensionName];
    for (const [k, v] of Object.entries(defaultSettings)) {
        if (!(k in s)) s[k] = v;
    }
}

function getNotesStore() {
    if (!extension_settings[extensionName].notes) {
        extension_settings[extensionName].notes = {};
    }
    return extension_settings[extensionName].notes;
}

function getFavoritesStore() {
    if (!extension_settings[extensionName].favorites) {
        extension_settings[extensionName].favorites = {};
    }
    return extension_settings[extensionName].favorites;
}

function getLastOpenedStore() {
    if (!extension_settings[extensionName].lastOpened) {
        extension_settings[extensionName].lastOpened = {};
    }
    return extension_settings[extensionName].lastOpened;
}

/* 解析角色卡时间字段（毫秒时间戳）：
   ST 1.20.1 起 create_date 是 ISO 字符串（如 2026-12-23T08:00:00.000Z），
   老版本可能是毫秒/秒级数字或 "YYYY-MM-DD HH:mm" 字符串，全部兼容。 */
function parseCardTime(v) {
    if (v === undefined || v === null || v === '') return 0;
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        // 秒级时间戳（10 位左右）换算成毫秒，毫秒级（13 位）原样返回
        return v < 1e12 ? v * 1000 : v;
    }
    if (typeof v === 'string') {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) return n < 1e12 ? n * 1000 : n;
        const t = Date.parse(v.includes('T') ? v : v.replace(' ', 'T'));
        if (Number.isFinite(t)) return t;
    }
    return 0;
}

/* 是否收藏：
   优先用本插件自己的收藏集合（按头像文件名记）；如果从未在本插件里点过收藏按钮，
   则回退到酒馆原生的 fav 状态，让用户之前用酒馆收藏过的角色也能直接生效。 */
function isFav(chid) {
    const character = characters[chid];
    if (!character || !character.avatar) return false;
    const store = getFavoritesStore();
    if (store[character.avatar] !== undefined) return store[character.avatar] === true;
    return character.fav === true || character.fav === 'true';
}

function toggleFav(chid) {
    const character = characters[chid];
    if (!character || !character.avatar) return;
    const store = getFavoritesStore();
    store[character.avatar] = !isFav(chid);
    saveSettingsDebounced();
    renderCards(true);
    scrollToCard(chid);
}

/**
 * 取角色的备注：
 * 优先显示用户在本插件里自定义的备注；如果用户从未写过，则回退到角色卡自带的“作者备注”。
 */
function getNote(character) {
    if (!character) return '';
    const custom = getNotesStore()[character.avatar];
    if (typeof custom === 'string') return custom;
    return (character.data && typeof character.data.creator_notes === 'string')
        ? character.data.creator_notes
        : '';
}

/* ------------------------------------------------------------------ *
 * 工具函数
 * ------------------------------------------------------------------ */
function escapeHtml(str) {
    return String(str ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function uuid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return 'tag-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

function eqCI(a, b) {
    return String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();
}

/* 角色卡列表里“标签前面的圆点”用色板：不同标签不同颜色、同一标签颜色稳定，
   避免每次重绘都重新随机导致颜色闪跳。 */
const TAG_COLORS = [
    '#e05d5d', '#e8843c', '#c9a227', '#4e9f5a', '#2f9e8f',
    '#3a86c8', '#6c5ce7', '#a05eb5', '#d64f9f', '#e0679c',
];
function tagDotColor(name) {
    let h = 0;
    const s = String(name ?? '');
    for (let i = 0; i < s.length; i++) {
        h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    }
    return TAG_COLORS[Math.abs(h) % TAG_COLORS.length];
}

function getTagsForCharacter(chid) {
    const character = characters[chid];
    if (!character) return [];
    const ids = tag_map[character.avatar] || [];
    const list = [];
    for (const id of ids) {
        const tag = tags.find(x => x.id === id);
        if (tag) list.push(tag);
    }
    return list;
}

/* 酒馆的角色卡头像缩略图是“方形裁切”，所以列表里永远看不到完整图。
   这里改用 /characters/<文件名> 直接取原始大图，完整展示、不裁切。 */
function getFullAvatarUrl(character) {
    if (!character || !character.avatar || character.avatar === 'none') return '';
    return '/characters/' + encodeURIComponent(character.avatar);
}

/* 收藏按钮用的小猫图标（取自「猫猫的猫」底部触发器“默认小猫”，内联 SVG）。
   viewBox 已收紧到图案本身（猫耳尖 = 图案顶边、最下方横线 = 图案底边），
   保证等比缩放时顶边/底边正好贴合名字。 */
const CCG_FAV_CAT_SVG = '<svg viewBox="0 5.05 24 13.9" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" stroke="none" d="M3.309 5.116a.87.87 0 0 1 .958.24L7.369 8.89h9.262l3.102-3.536a.867.867 0 0 1 1.52.573v7.807H24v1.735h-4.482V8.232l-1.842 2.099a.87.87 0 0 1-.652.295H6.976a.87.87 0 0 1-.652-.295l-1.842-2.1v7.239H0v-1.735h2.747V5.928c0-.362.224-.685.562-.812m16.209 12.089H24v1.735h-4.482zM0 17.205h4.482v1.735H0zm9.253-2.892a1.157 1.157 0 1 1-2.314 0a1.157 1.157 0 0 1 2.314 0m7.807 0a1.157 1.157 0 1 1-2.313 0a1.157 1.157 0 0 1 2.313 0"/></svg>';

/* 导入按钮图标：羊驼（取自「猫猫的猫」底部触发器图标库，与小猫同源、同为实心剪影），
   原 viewBox 0 0 1024 1024 已收紧到图案（x 174.08-849.92、y 64.85-959.15，宽高比 0.7557）。 */
const CCG_ALPACA_SVG = '<svg viewBox="174.08 64.85 675.84 894.29" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" stroke="none" d="M674.81 447.04a33.38 33.38 0 0 0-20.831 17.547l-2.688 5.525l.037 7.728c0 7.205.15 8.101 2.203 13.179c2.837 7.205 5.674 11.648 10.864 16.725c8.96 8.885 19.04 11.2 32.554 7.653a32.1 32.1 0 0 0 19.302-16.277a28.08 28.08 0 0 0 2.986-18.592c-2.39-16.912-12.32-29.195-27.03-33.488a39.6 39.6 0 0 0-17.396 0m-343.578.187c-11.387 3.584-19.899 11.946-24.267 23.856a44.3 44.3 0 0 0-2.24 19.413c2.128 11.536 11.574 22.027 22.326 24.901c13.514 3.547 23.594 1.232 32.554-7.653c5.227-5.077 8.027-9.52 10.864-16.725c2.054-5.078 2.203-5.974 2.203-13.179l.037-7.728l-2.688-5.525a33.38 33.38 0 0 0-21.093-17.622a38.1 38.1 0 0 0-17.696.262m156.203 74.666c-4.891 2.651-8.326 9.334-7.28 14.299c1.157 5.339 5.861 10.752 13.178 15.195c3.92 2.352 4.182 2.688 4.368 5.077c.15 1.419-.373 5.45-1.082 9.072c-.747 3.51-1.344 7.243-1.344 8.288c.074 2.763 2.613 7.28 5.338 9.445c2.39 1.942 2.838 2.016 9.52 2.203c6.123.187 7.392.037 9.856-1.12c6.31-3.061 7.915-8.736 5.6-19.6c-1.941-9.072-1.568-10.453 3.248-13.253c5.115-2.987 10.491-8.176 12.096-11.723a13.627 13.627 0 0 0-6.533-17.92a14.7 14.7 0 0 0-6.757-1.232c-4.704 0-7.728 1.12-13.254 4.63l-3.173 1.978l-1.979-1.195c-8.176-4.853-9.669-5.413-14.597-5.338a14.8 14.8 0 0 0-7.205 1.194m14.56-81.946c-13.926 1.344-17.734 1.866-24.416 3.21c-10.864 2.24-25.387 7.28-35.504 12.246c-35.094 17.173-59.323 45.77-66.715 78.922c-1.493 6.571-1.68 8.736-1.68 19.787c0 10.976.187 13.328 1.605 19.563c9.856 43.306 49.728 75.3 101.323 81.125c11.2 1.232 59.584 1.232 70.784 0c41.44-4.667 77.056-27.141 93.072-58.65c4.256-8.438 6.31-13.889 8.213-22.475c1.456-6.235 1.643-8.587 1.643-19.526c0-11.088-.187-13.253-1.68-19.824c-10.752-48.16-57.456-86.016-114.688-93.221a257 257 0 0 0-31.92-1.157zm24.08 34.981a122.6 122.6 0 0 1 53.76 19.19c8.325 5.525 20.048 17.098 25.05 24.714c6.198 9.37 9.707 18.965 11.312 30.613c.747 5.339.374 9.371-1.605 17.995c-2.987 12.88-12.395 26.32-25.088 35.728a116.3 116.3 0 0 1-25.723 12.992c-14.261 4.555-23.594 5.376-56.933 5.152c-21.728-.224-25.61-.373-31.845-1.568c-21.28-3.995-38.155-12.47-50.4-25.387c-9.856-10.453-14.374-19.973-16.8-35.317c-1.12-7.168.933-19.003 5.114-28.97c5.078-12.171 18.219-27.254 31.211-35.953c15.045-10.042 34.87-17.173 53.088-19.114c6.981-.747 21.877-.747 28.859-.075M320.629 64.261a61.7 61.7 0 0 0-25.498 11.126c-21.43 16.24-38.006 50.81-45.024 93.856c-2.614 16.277-4.443 38.826-4.443 56.112c0 20.309 2.39 46.293 5.787 64.25c.746 3.995 1.157 7.542.858 7.766a303 303 0 0 1-6.981 5.674a198.8 198.8 0 0 0-35.43 38.08a204.96 204.96 0 0 0-35.093 87.323a247.3 247.3 0 0 0-.858 50.661c3.397 29.12 12.133 53.686 27.141 76.16l4.853 7.28l-1.381 2.39c-10.043 16.874-18.592 41.253-22.587 64.66c-3.136 18.518-3.546 23.484-3.546 48.31c0 25.014.336 29.979 3.285 47.264c3.547 20.72 10.752 42.672 18.779 57.27c2.65 4.778 9.072 14.672 9.856 15.194c.261.112-.523 2.502-1.718 5.264a276.5 276.5 0 0 0-20.458 69.926c-2.315 15.568-2.651 20.608-2.651 36.997c0 20.907 1.157 31.061 5.525 47.75l.635 2.426h55.179l-1.867-3.397c-11.088-20.608-12.133-58.8-2.539-96.955c4.368-17.621 9.334-30.576 18.592-48.384l5.526-10.827v-6.608c0-6.16-.112-6.87-2.128-10.938a34.2 34.2 0 0 0-7.243-9.334a65 65 0 0 1-14.373-20.272c-15.83-34.346-18.891-85.344-7.766-128.837c4.63-18.144 12.283-34.272 20.31-43.083a29.38 29.38 0 0 0 8.325-19.824c0-7.28-2.613-13.253-8.363-19.488a117.1 117.1 0 0 1-30.501-64.549c-5.227-35.84 4.256-74.853 25.76-105.803c21.019-30.389 50.512-49.877 83.515-55.066c7.429-1.232 21.28-1.046 28.97.373c8.438 1.493 13.702 1.045 19.115-1.53c6.683-3.174 10.005-7.094 13.963-16.091c3.472-8.027 6.16-12.432 13.44-21.504c8.736-10.827 17.173-18.256 30.688-27.216c15.418-10.08 33.002-17.435 50.474-20.944c6.347-1.307 9.334-1.494 21.243-1.494c11.91 0 14.859.187 21.243 1.494a151.95 151.95 0 0 1 71.456 37.221c4.368 4.07 14.858 17.061 18.218 22.475c1.27 2.128 3.547 6.608 4.928 9.968c3.92 8.997 7.28 12.917 13.963 16.053c5.227 2.539 10.677 3.061 18.779 1.68c12.805-2.165 22.66-1.979 35.205.597c42.71 8.587 79.893 43.792 96.357 90.982c14.374 41.365 10.304 84.634-11.05 117.712c-3.622 5.6-7.206 10.08-12.432 15.642c-11.238 12.022-11.238 26.955-.038 39.312c18.406 20.123 29.904 69.664 26.432 113.344c-2.314 28.822-9.706 54.619-19.898 69.216a78 78 0 0 1-8.363 9.632a34.2 34.2 0 0 0-7.243 9.334c-2.016 4.069-2.128 4.778-2.128 10.938v6.646l5.526 10.826c9.258 17.77 14.186 30.726 18.592 48.347c9.445 37.632 8.624 75.04-2.203 96.357a32 32 0 0 0-1.643 3.659c0 .224 12.283.336 27.328.336h27.254l.746-2.763l1.344-5.002c.71-2.838 2.128-11.2 3.286-19.264c1.082-8.102 1.082-37.931 0-46.966c-4.107-32.666-11.014-58.613-22.288-83.104c-1.195-2.762-1.98-5.152-1.718-5.264c.299-.186 2.128-2.762 4.032-5.674c14.038-21.243 22.662-47.936 27.03-83.18c1.157-9.706 1.157-51.444 0-60.778c-3.1-24.08-6.795-40.394-12.992-56.933a227 227 0 0 0-12.283-26.133l-1.419-2.39l4.89-7.242c15.009-22.55 23.745-47.115 27.142-76.16a247.3 247.3 0 0 0-.896-50.699a205.8 205.8 0 0 0-35.056-87.323a198.8 198.8 0 0 0-35.466-38.08a302 302 0 0 1-6.944-5.674a25.8 25.8 0 0 1 .858-7.766c7.766-40.581 7.504-91.205-.634-130.778c-7.094-34.496-19.974-61.899-36.587-77.728c-13.216-12.619-26.73-17.995-42.933-16.987c-37.184 2.203-67.2 44.987-78.998 112.373a254 254 0 0 0-3.621 27.104c0 1.344-.261 2.464-.56 2.464a36 36 0 0 1-5.563-2.912A181.33 181.33 0 0 0 512 177.12c-31.061 0-62.981 9.072-91.69 26.059a36 36 0 0 1-5.526 2.912c-.299 0-.56-1.12-.56-2.464a251 251 0 0 0-3.621-27.067c-10.715-60.592-35.355-100.65-68.096-110.768a78.3 78.3 0 0 0-21.84-1.53Zm10.939 52.342c9.259 7.354 19.525 28.336 25.461 51.818c1.12 4.219 2.24 9.11 2.576 10.902c.262 1.754.971 5.674 1.531 8.698c2.501 13.627 3.659 28.374 3.808 46.294l.075 17.733l-4.48 6.533l-4.406 6.646h-10.378c-12.096 0-24.118 1.53-35.616 4.629l-8.886 2.24c-1.232.261-1.418-.112-2.128-5.376a315 315 0 0 1 .598-86.725c4.629-29.419 15.418-56.038 25.984-63.878c2.501-1.866 2.949-1.829 5.861.486m366.8-.448c6.347 4.704 13.365 17.173 18.592 33.152c10.453 31.882 13.44 75.712 7.915 117.413c-.71 5.227-.896 5.637-2.128 5.376l-8.886-2.24a138 138 0 0 0-35.616-4.63h-10.378l-4.443-6.645l-4.443-6.533l.075-17.696c.15-24.976 2.464-44.427 7.99-66.155c5.86-23.258 16.202-44.24 25.386-51.594c2.912-2.315 3.36-2.352 5.936-.448"/></svg>';

/* 收纳按钮图标：西柚（取自「猫猫的猫」图标库，与小猫同源、同为实心剪影），
   原 viewBox 0 0 512 512 已收紧到图案（x 0-511.15、y 41.81-471.04，宽高比 1.1909）。 */
const CCG_GRAPEFRUIT_SVG = '<svg viewBox="0 41.81 511.15 429.23" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" stroke="none" d="M421.6 151.1c-33 28-79.5 38.8-112.4 34.7v-.1c-16.8-2.2-38.1-13-51-30.5c-13.1-17.9-22.6-45-15.5-61.1c12.8-.1 39.8 15.7 53 33.6c11 14.8 14.5 36.6 14.9 50.2c5.2-24.7 22.2-70.2 52.5-95.7c33.1-27.9 91.2-45.7 115.5-39.7c6.1 33.6-24 80.6-57 108.6M256 213.2c141.1 0 256 114.9 256 256v1.5h-47v-1.5c0-115.7-93.3-209-209-209s-209 93.3-209 209v1.5H0v-1.5c0-141.1 114.9-256 256-256m30 81.6v124.6l-17.3 10.1-135.3-87c32.7-32.2 76.7-50.3 122.6-50.3c10 0 20.1.8 30 2.6m120.8 84l-66.7 49.9l-24.5-14V302.8c38.3 13.9 70.6 40.8 91.2 76M114 365.3l141.3 90.9c.4.2.7.5 1.1.7l.1 14H81.1c-.1-1.2-.1-2.4-.1-3.6c.1-36.7 11.6-72.3 33-102m305.8 40.8c7.4 19.5 11.2 40.2 11.2 61.1c0 1.2-.1 2.4-.2 3.6h-77.4l-.1-15z"/></svg>';


/* ------------------------------------------------------------------ *
 * 顶部工具栏改造
 * ------------------------------------------------------------------ */
/* 关闭酒馆原生的“网格视图”（charListGrid），避免它把卡片压成小图、
   限制卡片/文字宽度为 100px，并隐藏标签和备注。 */
function disableNativeGrid() {
    try {
        document.body.classList.remove('charListGrid');
    } catch (e) {
        console.warn('[character-card-gallery] 移除 charListGrid 失败', e);
    }
    try {
        if (typeof power_user !== 'undefined' && power_user) {
            power_user.charListGrid = false;
        }
    } catch (e) {
        /* power_user 未引入时忽略 */
    }
}

/* 结构自愈——只把头部按钮放回顶栏、补齐图标（纯 DOM 结构操作，
   不做任何测量 / transform 位移 / 定时任务）。部分 fork 会在切页或异步重绘时
   把按钮挪回自己的容器、清掉注入的图标；在页面切换事件里重新放回即可，
   图标大小与位置完全由 style.css 决定（按钮被 fork 挪出顶栏时样式也照样生效）。 */
function ensureHeaderStructure() {
    const tabs = document.getElementById('right-nav-panel-tabs');
    if (!tabs) return;
    const listBtn = document.getElementById('rm_button_characters');
    const selectedCh = document.getElementById('rm_button_selected_ch');
    const importBtn = document.getElementById('character_import_button');
    const externalBtn = document.getElementById('external_import_button');
    const menuBtn = document.getElementById('card-feed-menu-btn');

    // v2.16.5 左右布局：左侧 = 猫 + 角色名（正常流）；右侧 = 羊驼 + 西柚，
    // 放进我们自己的绝对定位容器 #ccg-right-tools（锚在顶栏右上角、脱离 flex 流）——
    // fork 在顶栏里塞任何占位元素都不可能再把羊驼和西柚顶开。
    let tools = document.getElementById('ccg-right-tools');
    if (!tools) {
        tools = document.createElement('div');
        tools.id = 'ccg-right-tools';
        tabs.appendChild(tools);
    } else if (tools.parentElement !== tabs) {
        tabs.appendChild(tools);
    }
    if (getComputedStyle(tabs).position === 'static') {
        forceInline(tabs, { position: 'relative' });
    }

    // 顺序放回顶栏左侧：猫 → 角色名
    if (listBtn && listBtn.parentElement !== tabs) tabs.prepend(listBtn);
    if (selectedCh && selectedCh.parentElement !== tabs) {
        if (listBtn && listBtn.parentElement === tabs) listBtn.after(selectedCh);
        else tabs.prepend(selectedCh);
    }
    // 羊驼 + 西柚 放进右侧容器
    if (importBtn && importBtn.parentElement !== tools) tools.append(importBtn);
    if (menuBtn && menuBtn.parentElement !== tools) tools.append(menuBtn);

    // 外链导入按钮本体永久隐藏（放进页面底部的隐藏宿主）——这个 fork 的
    // 外链按钮是一个带输入框和头像的完整组件，直接显示会渲染成一个空框；
    // 收纳菜单里另有一条“外链导入”自定义菜单行代理触发它（见 buildHeader）。
    if (externalBtn) {
        let host = document.getElementById('ccg-external-host');
        if (!host) {
            host = document.createElement('div');
            host.id = 'ccg-external-host';
            host.setAttribute('aria-hidden', 'true');
            host.style.setProperty('display', 'none', 'important');
            host.style.setProperty('position', 'absolute', 'important');
            document.body.appendChild(host);
        }
        if (externalBtn.parentElement !== host) host.appendChild(externalBtn);
        if (getComputedStyle(externalBtn).display !== 'none') {
            forceInline(externalBtn, { display: 'none' });
        }
    }

    // fork 若用 inline style 给我们的按钮加 margin / padding，这里归零；
    // 图标按钮的宽度强制收敛到图标自身宽度（fork 把按钮撑宽时，多出的
    // 空白会顶开西柚），并禁止 flex 拉伸。
    // 只写实际变化的值，避免自己触发监听造成循环；
    // 按钮被隐藏时（详情页）跳过——隐藏元素的宽度无法解析，写了会把
    // “宽度=图标宽”这条正确规则覆盖成 auto。
    for (const el of [listBtn, selectedCh, importBtn, menuBtn]) {
        if (!el) continue;
        const m = getComputedStyle(el);
        if (m.display === 'none') continue;
        if (m.marginTop !== '0px' || m.marginRight !== '0px' ||
            m.marginBottom !== '0px' || m.marginLeft !== '0px') {
            forceInline(el, { margin: '0' });
        }
        if (m.paddingTop !== '0px' || m.paddingRight !== '0px' ||
            m.paddingBottom !== '0px' || m.paddingLeft !== '0px') {
            forceInline(el, { padding: '0' });
        }
        const icon = el.querySelector('.ccg-cat-icon, .ccg-import-icon, .ccg-menu-icon');
        if (icon) {
            const iconW = parseFloat(getComputedStyle(icon).width);
            const btnW = parseFloat(m.width);
            if (Number.isFinite(iconW) && iconW > 0 &&
                (!Number.isFinite(btnW) || Math.abs(btnW - iconW) > 0.5)) {
                forceInline(el, { width: iconW + 'px' });
            }
            if (m.flexGrow !== '0' || m.flexShrink !== '0') {
                forceInline(el, { flex: '0 0 auto' });
            }
        }
    }
    // v2.16.5：角色名 h2 的 inline 边距也归零——部分 fork 会给 h2 塞 inline
    // padding-left，把角色名推得离猫很远；同时 h2 的 overflow 已改为 visible
    // （style.css），角色名任何笔画都不会再被裁掉（如“厉”字顶横）。
    if (selectedCh) {
        const h2 = selectedCh.querySelector('h2');
        if (h2) {
            const hm = getComputedStyle(h2);
            if (hm.marginTop !== '0px' || hm.marginRight !== '0px' ||
                hm.marginBottom !== '0px' || hm.marginLeft !== '0px') {
                forceInline(h2, { margin: '0' });
            }
            if (hm.paddingTop !== '0px' || hm.paddingRight !== '0px' ||
                hm.paddingBottom !== '0px' || hm.paddingLeft !== '0px') {
                forceInline(h2, { padding: '0' });
            }
        }
    }

    if (listBtn) ensureCatIcon(listBtn);
    if (importBtn) ensureImportIcon(importBtn);
}

/* 顶部：新增搜索框；只保留 导入角色卡 + 外链导入，其余按钮收进“更多”。
   布局：当前角色名和 导入/外链 放在同一排，搜索框移到这排下面。 */
function buildHeader() {
    // 1) 结构自愈：猫按钮 + 角色名 + 导入/外链/更多 全部放进全局顶部
    //    #right-nav-panel-tabs（角色列表/编辑器两页都能看到、都能点猫返回列表），
    //    并补齐猫/羊驼图标；位置与大小由 style.css 负责，这里不做任何测量。
    ensureHeaderStructure();
    const tabs = document.getElementById('right-nav-panel-tabs');
    const selectedCh = document.getElementById('rm_button_selected_ch');
    const importBtn = document.getElementById('character_import_button');
    const externalBtn = document.getElementById('external_import_button');
    const listBtn = document.getElementById('rm_button_characters');
    // v2.16.0：清理旧版本可能残留的 transform 位移（新版本不再做任何 transform 对齐）
    for (const el of [selectedCh, importBtn, externalBtn, listBtn]) {
        if (el) el.style.removeProperty('transform');
    }
    // 隐藏热切换区的收藏头像和“固定”按钮，但保留三条横线按钮本身
    const pinDiv = document.getElementById('rm_button_panel_pin_div');
    if (pinDiv) {
        forceInline(pinDiv, { display: 'none' });
    }
    const hotSwap = document.getElementById('HotSwapWrapper');
    if (hotSwap) {
        forceInline(hotSwap, { display: 'none' });
    }
    // 这一整行现在只剩已移走的三条横线，没有可见内容了 → 隐藏整行，让角色名升到最顶部
    const topSwap = document.getElementById('CharListButtonAndHotSwaps');
    if (topSwap) {
        forceInline(topSwap, { display: 'none' });
    }

    // 1.5) v2.16.5：外链导入按钮本体保持隐藏（fork 的该按钮是带输入框/头像的组件，
    //       直接显示会渲染成空框）；收纳菜单里另有一条自定义“外链导入”行代理触发它。

    // 2) 搜索框：放在按钮栏下方，按角色名 / 标签搜索
    if (!$('#card-feed-search').length) {
        const wrap = $('<div>', { id: 'card-feed-search', class: 'card-feed-search' });
        const input = $('<input>', {
            type: 'search',
            placeholder: '搜索角色名或标签…',
        });
        input.attr('autocomplete', 'off');
        const clear = $('<i>', {
            class: 'fa-solid fa-xmark card-feed-search-clear',
            title: '清空搜索',
        });
        wrap.append(input, clear);
        wrap.insertAfter('#rm_button_bar');

        input.on('input', function () {
            const value = String(this.value);
            wrap.toggleClass('has-value', Boolean(value));
            applySearch(value);
        });

        clear.on('click', function () {
            input.val('');
            wrap.removeClass('has-value');
            applySearch('');
            input.trigger('focus');
        });

        // 点“酒馆按钮”进入原生编辑器/切换时，同步清空搜索
        $('#rm_button_selected_ch').on('click', function () {
            input.val('');
            wrap.removeClass('has-value');
            applySearch('');
        });
    }

    // 3) “更多”按钮：只保留 导入角色卡，其余按钮收进菜单；按钮图标为西柚（v2.14.11）
    if (!$('#card-feed-menu-btn').length) {
        const btn = $('<button>', {
            id: 'card-feed-menu-btn',
            type: 'button',
            class: 'card-feed-menu-btn',
            title: '更多',
        });
        const fruitSpan = $('<span>', { class: 'ccg-menu-icon' }).html(CCG_GRAPEFRUIT_SVG);
        btn.append(fruitSpan);
        const menu = $('<div>', { id: 'card-feed-menu', class: 'card-feed-menu' });

        // 菜单稍后插到“···”按钮后面（见下方），这样展开时正好紧贴在顶部按钮行之下

        // 收纳项：点按直接触发对应原生按钮（按钮保持原位，只隐藏，不移动 → 不跳页）
        const menuItems = [
            // 外链导入：自定义菜单行代理触发（这个 fork 的原生外链按钮是个带输入框
            // 和头像的组件，直接放进菜单会渲染成一个空框，所以按钮本体保持隐藏）
            { icon: 'fa-solid fa-link', label: '外链导入', run: () => $('#external_import_button').trigger('click') },
            { icon: 'fa-solid fa-user-plus', label: '新建角色', run: () => $('#rm_button_create').trigger('click') },
            { icon: 'fa-solid fa-users-gear', label: '新建群聊', run: () => $('#rm_button_group_chats').trigger('click') },
            { icon: 'fa-solid fa-star', label: '收藏', run: () => $('#rm_characters_block .rm_tag_filter .filterByFavorites').trigger('click') },
            { icon: 'fa-solid fa-users', label: '群聊筛选', run: () => $('#rm_characters_block .rm_tag_filter .filterByGroups').trigger('click') },
            { icon: 'fa-solid fa-folder-plus', label: '文件夹', run: () => $('#rm_characters_block .rm_tag_filter .filterByFolder').trigger('click') },
            { icon: 'fa-solid fa-gear', label: '管理标签', run: () => $('#rm_characters_block .rm_tag_filter .manageTags').trigger('click') },
            { icon: 'fa-solid fa-tags', label: '显示标签', run: () => $('#rm_characters_block .rm_tag_filter .showTagList').trigger('click') },
            { icon: 'fa-solid fa-filter-circle-xmark', label: '清除筛选', run: () => $('#rm_characters_block .rm_tag_filter .clearAllFilters').trigger('click') },
        ];

        for (const item of menuItems) {
            const row = $('<div>', { class: 'card-feed-menu-row', role: 'button' });
            row.append(
                $('<i>', { class: item.icon + ' card-feed-menu-icon' }),
                $('<span>', { class: 'card-feed-menu-label', text: item.label }),
            );
            row.on('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                menu.removeClass('open');
                try {
                    item.run();
                } catch (err) {
                    console.error('[character-card-gallery] 菜单操作失败', err);
                }
            });
            menu.append(row);
        }

        // v2.16.5 左右布局：“更多”按钮放进右侧工具容器 #ccg-right-tools（与羊驼并列），
        // 下拉菜单仍留在顶栏正常流里（flex 0 0 100%，展开时独占一行、紧贴顶栏下方）。
        const tools = document.getElementById('ccg-right-tools');
        if (tools) {
            tools.append(btn[0]);
            tools.after(menu[0]);
        } else {
            $('#character_import_button').after(btn, menu);
        }

        // 只隐藏要收纳的原生按钮（保持原位，功能仍可用）；导入/外链/···已移到顶部行，
        // 按钮栏里没剩可见内容，整栏隐藏，搜索框接管其位置
        $('#rm_button_create, #rm_button_group_chats').hide();
        $('#character_sort_order, #rm_button_search, #form_character_search_form').hide();
        const buttonBarEl = document.getElementById('rm_button_bar');
        if (buttonBarEl) {
            forceInline(buttonBarEl, { display: 'none' });
        }
        $('#charListFixedTop .rm_tag_controls').addClass('card-feed-filters-hidden');

        // 打开/收起菜单
        btn.on('click', function (e) {
            e.stopPropagation();
            menu.toggleClass('open');
        });
        $(document).on('click', function (e) {
            if (!$(e.target).closest('#card-feed-menu-btn, #card-feed-menu').length) {
                menu.removeClass('open');
            }
        });
    }
}

/* ------------------------------------------------------------------ *
 * 搜索（按名字或标签）
 * ------------------------------------------------------------------ */
function applySearch(query) {
    currentQuery = query || '';
    const q = currentQuery.trim().toLowerCase();

    document.querySelectorAll('#rm_print_characters_block .ccg-card').forEach((card) => {
        const chid = Number(card.getAttribute('data-chid'));
        const character = characters[chid];
        if (!character) return;

        let show = true;
        if (q) {
            const name = String(character.name || '').toLowerCase();
            const tagNames = getTagsForCharacter(chid).map(t => String(t.name || '').toLowerCase());
            show = name.includes(q) || tagNames.some(n => n.includes(q));
        }

        card.style.setProperty('display', show ? 'block' : 'none', 'important');
    });
}

/* ------------------------------------------------------------------ *
 * 卡片重构渲染（v2.5.0 核心）
 * ------------------------------------------------------------------ */
/* 把 JS 风格的 camelCase 属性名转成 CSS 的 kebab-case，
   否则 style.setProperty 会静默忽略 camelCase 属性，导致部分样式不生效。 */
function toKebabCase(name) {
    return String(name).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
}

/* 用 inline + !important 强写样式：优先级最高，任何主题 / 其它扩展都盖不过 */
function forceInline(el, styles) {
    if (!el) return;
    for (const [k, v] of Object.entries(styles)) {
        el.style.setProperty(toKebabCase(k), v, 'important');
    }
}

/* 标签行：参考图 2 的美化，每个标签前带一个“随机颜色”圆点（颜色加在这里，不在编辑弹窗） */
function buildTagsEl(tagList) {
    const wrap = document.createElement('div');
    wrap.className = 'ccg-tags';
    for (const t of tagList) {
        const tag = document.createElement('span');
        tag.className = 'ccg-tag';
        const dot = document.createElement('span');
        dot.className = 'ccg-tag-dot';
        dot.style.setProperty('background', tagDotColor(t.name), 'important');
        const label = document.createElement('span');
        label.className = 'ccg-tag-label';
        label.textContent = t.name;
        tag.append(dot, label);
        wrap.appendChild(tag);
    }
    return wrap;
}

/* ------------------------------------------------------------------ *
 * v2.16.10：卡片节点缓存。
 * 诊断视频证实：每次从详情页返回列表，宿主都会清空角色列表块 → 插件整页重建 →
 * 7 张卡全部重新解码图片，这就是“返回列表就卡一下”的来源。
 * 现在每张卡只创建一次并缓存在这里；重建时把同一批节点原样装回新网格，
 * 图片不重新加载，列表秒恢复。
 * ------------------------------------------------------------------ */
const ccgCardCache = new Map(); // chid -> card 元素

/* 构建/复用一张角色卡（只用 ccg-* 自有类，其它扩展不认识、不会覆盖）。
   名字 / 备注 / 标签直接叠在图片底部（带渐变遮罩），图片本身完整展示、不裁切。
   v2.16.10：优先返回缓存的节点（收藏状态现场同步），不再重复创建+加载图片。 */
function buildCcgCard(chid) {
    const character = characters[chid];
    if (!character) return null;

    const cached = ccgCardCache.get(chid);
    if (cached) {
        // 收藏按钮状态随时可能变：复用节点时现场同步类名/提示
        const fav = isFav(chid);
        const favBtn = cached.querySelector('.ccg-fav');
        if (favBtn) {
            favBtn.classList.toggle('ccg-fav-on', fav);
            favBtn.title = fav ? '取消收藏' : '收藏';
            favBtn.setAttribute('aria-label', fav ? '取消收藏' : '收藏');
        }
        return cached;
    }

    const card = document.createElement('div');
    card.className = 'ccg-card';
    card.setAttribute('data-chid', String(chid));
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');

    const media = document.createElement('div');
    media.className = 'ccg-media';

    const img = document.createElement('img');
    img.className = 'ccg-img';
    img.src = getFullAvatarUrl(character) || '';
    img.alt = String(character.name || '');
    img.decoding = 'async';
    media.appendChild(img);

    const overlay = document.createElement('div');
    overlay.className = 'ccg-overlay';

    const tagList = getTagsForCharacter(chid);
    if (tagList.length) {
        overlay.appendChild(buildTagsEl(tagList));
    }

    const nameEl = document.createElement('div');
    nameEl.className = 'ccg-name';
    nameEl.textContent = String(character.name || '');
    overlay.appendChild(nameEl);

    const note = getNote(character).trim();
    if (note) {
        const noteEl = document.createElement('div');
        noteEl.className = 'ccg-note';
        noteEl.textContent = note;
        overlay.appendChild(noteEl);
    }

    media.appendChild(overlay);

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'ccg-edit fa-solid fa-pen';
    edit.title = '编辑标签 / 备注';
    edit.setAttribute('aria-label', '编辑标签 / 备注');

    // 收藏按钮：左上角；已收藏持续显示小猫图标，未收藏默认隐形、按下/聚焦时显示
    const fav = isFav(chid);
    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = fav ? 'ccg-fav ccg-fav-on' : 'ccg-fav';
    favBtn.title = fav ? '取消收藏' : '收藏';
    favBtn.setAttribute('aria-label', fav ? '取消收藏' : '收藏');
    favBtn.innerHTML = CCG_FAV_CAT_SVG;

    card.append(media, edit, favBtn);
    ccgCardCache.set(chid, card);
    return card;
}

/* 排序键（v2.16.7 调整）：收藏最前 → 其次“打开过/聊过的卡”按最近打开时间从新到旧
   （优先插件记录的 lastOpened，其次 date_last_chat）→ 最后“新导入”（没打开过也没聊过，
   按导入时间从新到旧）。v2.16.6 及之前“新导入”排在“打开过”前面，1.20.1 起没聊过天的卡
   date_last_chat 恒为 0，会一直卡在列表顶部，把刚打开的卡压住——所以打开过的改到前面。 */
function cardSortKey(chid) {
    const c = characters[chid];
    if (!c) return { fav: false, isNew: false, time: 0 };
    const openedAt = Number(getLastOpenedStore()[c.avatar]) || 0;
    const lastChat = parseCardTime(c.date_last_chat);
    const created = parseCardTime(c.create_date);
    // 没打开过、也没聊天记录 = 导入后还没用过的“新导入的卡”
    const isNew = lastChat <= 0 && openedAt <= 0;
    const time = openedAt > 0 ? openedAt : (lastChat > 0 ? lastChat : created);
    return { fav: isFav(chid), isNew, time };
}

/* 两张卡之间的排序比较：收藏最前 → 打开过其次（v2.16.7 起在“新导入”之前）→ 时间从新到旧 */
function compareChids(a, b) {
    const ka = cardSortKey(a);
    const kb = cardSortKey(b);
    if (ka.fav !== kb.fav) return ka.fav ? -1 : 1;
    if (ka.isNew !== kb.isNew) return ka.isNew ? 1 : -1;
    return kb.time - ka.time;
}

/* 记录“刚刚打开了这个角色”，并把列表里已有的卡片立即重排到前面。
   v2.16.6：1.20.1 不再在打开角色时更新 date_last_chat，插件自己记录打开时间。
   v2.16.7：同一角色重复触发（如列表页被 fork 反复重绘、PAGE_LOADED 连发）时跳过，
   不再重复写时间戳/保存设置/碰 DOM——防止连锁重绘造成卡顿。 */
let lastRecordedAvatar = null;
function recordCharacterOpened(chid) {
    if (chid === undefined || chid === null) return;
    const c = characters[chid];
    if (!c || !c.avatar) return;
    const store = getLastOpenedStore();
    if (store[c.avatar] > 0 && lastRecordedAvatar === c.avatar) return;
    const t0 = performance.now();
    store[c.avatar] = Date.now();
    lastRecordedAvatar = c.avatar;
    saveSettingsDebounced();
    const t1 = performance.now();
    reorderCardsInPlace();
    const t2 = performance.now();
    // v2.16.10 诊断：看“记录最近打开”里哪一步在拖慢打开后的瞬间
    ccgDbg('rec 保存+' + Math.round(t1 - t0) + 'ms 重排+' + Math.round(t2 - t1) + 'ms');
}

/* 列表可见时，把已有卡片按新排序就地重排（不整页重建，避免闪烁）；
   顺序已经正确时完全不碰 DOM（v2.16.7，防止触发监听器连锁重绘）。 */
function reorderCardsInPlace() {
    const grid = document.querySelector('#rm_print_characters_block .ccg-grid');
    if (!grid) return;
    const cards = Array.from(grid.querySelectorAll('.ccg-card'));
    if (cards.length < 2) return;
    const sorted = cards
        .slice()
        .sort((a, b) => compareChids(
            Number(a.getAttribute('data-chid')),
            Number(b.getAttribute('data-chid')),
        ));
    if (sorted.every((card, i) => card === cards[i])) return;
    for (const card of sorted) grid.appendChild(card); // appendChild 会移动已有节点
}

/* 把当前角色卡滚动到可视区中央（保存/收藏后保持“还在这张卡这里”） */
function scrollToCard(chid) {
    if (chid === undefined || chid === null) return;
    const el = document.querySelector('#rm_print_characters_block .ccg-card[data-chid="' + chid + '"]');
    if (!el) return;
    try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) {
        el.scrollIntoView();
    }
}

/* 顶部“当前角色名”按钮（#rm_button_selected_ch 里的 h2）：
   列表页显示角色名（单行省略、可点击进编辑器）；角色详情（编辑器）页显示角色备注
   （完整展示、可换行、不可点击），没有备注时整个按钮隐藏。
   v2.16.0：两页的文字与图标位置全部由 style.css 声明式控制——角色名 h2 行高 1、
   按钮内边距清零，图标高度 = 角色名字号、顶边锚定；JS 只负责写文字和切换
   “备注模式”类（.ccg-as-note），不再做任何测量 / transform 位移 / 定时自校准。 */
function setSelectedChLabel(text, wrap) {
    const btn = document.getElementById('rm_button_selected_ch');
    if (!btn) return;
    const h2 = btn.querySelector('h2');
    if (h2) h2.textContent = text || '';
    // 备注模式：同一按钮换内容 → 备注与列表页角色名上下位置完全相同（样式见 style.css）
    btn.classList.toggle('ccg-as-note', Boolean(wrap));
    if (text) {
        btn.style.removeProperty('display');
    } else {
        forceInline(btn, { display: 'none' });
    }
    // 小猫图标只注入一次；位置与大小由 style.css 负责（两页同一条顶栏 → 天然同位置）
    ensureCatIcon(document.getElementById('rm_button_characters'));
}

/* 把三条横线按钮的图标换成「猫猫的猫」小猫图标（与卡片收藏按钮同款，内联 SVG）。
   只追加、不清空按钮：fork 重绘出来的旧图标交给 style.css 隐藏，互不打架。
   幂等：已注入过就跳过。图标大小与位置由 style.css 全权负责。 */
function ensureCatIcon(listBtn) {
    if (!listBtn || listBtn.querySelector('.ccg-cat-icon')) return;
    const cat = document.createElement('span');
    cat.className = 'ccg-cat-icon';
    cat.innerHTML = CCG_FAV_CAT_SVG;
    const svg = cat.querySelector('svg');
    if (svg) svg.setAttribute('stroke-width', '2.2');
    listBtn.appendChild(cat);
}

/* 导入按钮的图标换成羊驼（v2.14.9，与小猫同源实心剪影）。
   只追加、不清空：fork 重绘出来的旧图标交给 style.css 隐藏，互不打架；幂等。 */
function ensureImportIcon(importBtn) {
    if (!importBtn || importBtn.querySelector('.ccg-import-icon')) return;
    const sp = document.createElement('span');
    sp.className = 'ccg-import-icon';
    sp.innerHTML = CCG_ALPACA_SVG;
    importBtn.appendChild(sp);
}

/* v2.16.0：以上所有“图标对齐代码”（尺寸探测、墨迹测量、transform 位移、定时自校准）
   已全部删除。三个图标（猫 / 羊驼 / 西柚）的大小与位置由 style.css 声明式控制：
   高度 = 角色名字号、行高 1、顶边锚定 → 顶边/底边与角色名完全重合；
   两页共用同一条顶栏 → 猫图标两页同位置、详情页备注与列表页角色名上下位置相同。 */


/* 顶部 导入角色卡 / 收纳（···）按钮：列表页显示，详情（编辑器）页隐藏。
   外链导入已并入收纳菜单，按钮本体始终隐藏（功能由菜单代触发）。 */
function setHeaderButtonsVisible(visible) {
    const ids = ['character_import_button', 'card-feed-menu-btn'];
    for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (visible) {
            el.style.removeProperty('display');
        } else {
            forceInline(el, { display: 'none' });
        }
    }
    // 外链导入按钮本体在收纳菜单里（v2.16.4），菜单收起时自然不可见，无需单独隐藏
    const menu = document.getElementById('card-feed-menu');
    if (menu) menu.classList.remove('open');
}

/* 当前是否处于「角色详情 / 编辑器」页。
   编辑器打开时 ST 仍可能触发 CHARACTER_PAGE_LOADED（例如 Token 重算、列表重绘），
   若此时再套用列表页头部，就会把“角色名 + 导入按钮”短暂刷回顶部，造成备注闪烁。 */
function isEditorOpen() {
    try {
        return document.getElementById('right-nav-panel')?.dataset?.menuType === 'character_edit';
    } catch (e) {
        return false;
    }
}

/* 列表页顶部：三条横线 + 当前角色名 + 导入/外链/更多；搜索框在下面 */
function applyListHeader() {
    if (isEditorOpen()) return; // 编辑器页由 applyEditorHeader 负责，避免互相覆盖
    let ch = null;
    try {
        const ctx = (typeof SillyTavern !== 'undefined' && SillyTavern.getContext)
            ? SillyTavern.getContext()
            : null;
        const cid = ctx && ctx.characterId;
        if (cid !== undefined && cid !== null && cid !== '' && ctx.characters) {
            ch = ctx.characters[cid];
        }
    } catch (e) {
        /* 忽略 */
    }
    setSelectedChLabel(ch ? String(ch.name || '') : '', false);
    setHeaderButtonsVisible(true);
}

/* 角色详情（编辑器）顶部：三条横线 + 角色备注（完整展示，没有备注则隐藏），
   隐藏 导入角色卡 / 外链导入 / 收纳（···）按钮 */
function applyEditorHeader(chid) {
    const ch = characters[chid];
    const note = ch ? String(getNote(ch) || '').trim() : '';
    setSelectedChLabel(note, true);
    setHeaderButtonsVisible(false);
}

/* 把 ST 原生渲染出来的 .character_select 卡全部替换成 ccg-* 卡；
   传 force=true 时，即使已是 ccg 卡，也会按收藏/最近时间重新排序并重绘
   （收藏、编辑保存后都需要 force）。 */
function renderCards(force) {
    const t0 = performance.now();
    const block = document.getElementById('rm_print_characters_block');
    if (!block) return;

    // 第一次：从 ST 原生卡拿 chid；重绘时：从已有的 ccg 卡拿 chid
    const stCards = Array.from(block.querySelectorAll('.character_select'));
    const existing = Array.from(block.querySelectorAll('.ccg-card'));
    if (!stCards.length && !existing.length) return;

    const seen = new Set();
    const chids = [];
    const pushId = (id) => {
        if (Number.isFinite(id) && !seen.has(id)) {
            seen.add(id);
            chids.push(id);
        }
    };
    stCards.forEach(st => pushId(Number(st.getAttribute('data-chid') || st.dataset.chid)));
    existing.forEach(c => pushId(Number(c.getAttribute('data-chid'))));

    /* v2.16.7 就地核对：已有 ccg 网格时不再整页重建——
       fork 每次重绘都会重新插入 .character_select 原生卡，如果我们也每次推倒重建，
       两边互相触发，列表会来回跳变、图片反复重载（卡顿）。
       现在：fork 的原生卡交给 style.css 永久隐藏，不删不动；
       只有出现「新导入的角色」或 force 时才真正重建，否则只做就地重排。 */
    const existingIds = new Set(existing.map(c => Number(c.getAttribute('data-chid'))));
    const hasNewChids = stCards.some(st => {
        const id = Number(st.getAttribute('data-chid') || st.dataset.chid);
        return Number.isFinite(id) && !existingIds.has(id);
    });
    if (existing.length && !force && !hasNewChids) {
        reorderCardsInPlace();
        ccgDbg('render:重排 +' + Math.round(performance.now() - t0) + 'ms mut=' + ccgBlockMutations);
        ccgBlockMutations = 0;
        return;
    }

    // 非角色块（空状态/返回块/群聊块等）原样保留，追加到网格后面
    const extras = Array.from(block.children).filter(el =>
        !el.classList.contains('character_select') &&
        !el.classList.contains('ccg-grid') &&
        !el.classList.contains('ccg-card'),
    );

    // 让列表块回到“可滚动块”形态，把网格交给我们自己的 .ccg-grid
    forceInline(block, {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        height: '100%',
        minHeight: '0',
        overflowY: 'auto',
        padding: '0',
        margin: '0',
        boxSizing: 'border-box',
    });

    const grid = document.createElement('div');
    grid.className = 'ccg-grid';
    forceInline(grid, {
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0px, 1fr))',
        gridAutoRows: 'auto',
        columnGap: '4px',
        rowGap: '4px',
        alignItems: 'start',
        alignContent: 'start',
        justifyContent: 'start',
        width: '100%',
        minWidth: '0',
        margin: '0',
        padding: '4px',
        boxSizing: 'border-box',
    });

    // 排序：收藏最前 → 打开过其次（v2.16.7 起在“新导入”之前）→ 时间从新到旧
    chids.sort(compareChids);

    // v2.16.10：缓存里已不存在的角色（被删除/合并）不再保留
    const keepIds = new Set(chids);
    for (const cachedId of Array.from(ccgCardCache.keys())) {
        if (!keepIds.has(cachedId)) ccgCardCache.delete(cachedId);
    }

    for (const chid of chids) {
        const card = buildCcgCard(chid);
        if (card) grid.appendChild(card);
    }

    block.replaceChildren(grid, ...extras);
    applySearch(currentQuery);
    ccgDbg('render:重建' + (force ? '(force)' : '') + ' +' + Math.round(performance.now() - t0) + 'ms 卡数=' + chids.length + ' mut=' + ccgBlockMutations);
    ccgBlockMutations = 0;
}

/* ------------------------------------------------------------------ *
 * 编辑弹窗
 * ------------------------------------------------------------------ */
function openEditDialog(chid) {
    const character = characters[chid];
    if (!character) return;

    const note = getNote(character);
    // 本次编辑的标签工作列表（弹窗胶囊用中性主题色，随机色只用于角色卡列表的圆点）
    const workingTags = getTagsForCharacter(chid).map(t => ({ name: t.name }));

    const overlay = $(`
        <div class="card-feed-dialog-overlay">
            <div class="card-feed-dialog" role="dialog">
                <div class="card-feed-dialog-head">
                    <span class="card-feed-dialog-name">${escapeHtml(character.name)}</span>
                    <button type="button" class="fa-solid fa-xmark card-feed-dialog-close" title="关闭"></button>
                </div>
                <label class="card-feed-dialog-label">标签</label>
                <div class="ccg-dialog-tag-list"></div>
                <div class="ccg-dialog-tag-input-row">
                    <input id="card-feed-dialog-tags" class="text_pole card-feed-dialog-input" type="text" placeholder="输入标签后点添加" autocomplete="off">
                    <button type="button" class="menu_button ccg-dialog-tag-add">添加</button>
                </div>
                <label class="card-feed-dialog-label" for="card-feed-dialog-note">备注（不填则不显示）</label>
                <textarea id="card-feed-dialog-note" class="text_pole card-feed-dialog-input card-feed-dialog-note" rows="4" placeholder="写一句属于这个角色的备注">${escapeHtml(note)}</textarea>
                <div class="card-feed-dialog-foot">
                    <button type="button" class="menu_button card-feed-open-editor">打开酒馆编辑器</button>
                    <div class="flex1"></div>
                    <button type="button" class="menu_button card-feed-dialog-cancel">取消</button>
                    <button type="button" class="menu_button card-feed-dialog-save">保存</button>
                </div>
            </div>
        </div>
    `);

    // 弹窗必须放进“角色管理面板”内部（而不是 append 到 body）。
    // 根因：ST 在 $('html') 上绑了 touchstart/mousedown，会把“点在打开中的抽屉之外”判定为
    // 关闭抽屉；append 到 body 的弹窗正好在抽屉外，一点按钮就把角色面板关掉、跳回聊天。
    const host = document.getElementById('rm_characters_block');
    if (!host) return;
    forceInline(host, { position: 'relative' });
    host.appendChild(overlay[0]);

    // 遮罩层和弹窗本体的静态样式统一由 style.css 提供，不再重复 inline 强写
    const tagListEl = overlay[0].querySelector('.ccg-dialog-tag-list');
    const tagInputEl = overlay[0].querySelector('#card-feed-dialog-tags');

    function renderTagChips() {
        tagListEl.innerHTML = '';
        if (!workingTags.length) {
            const empty = document.createElement('div');
            empty.className = 'ccg-dialog-tag-empty';
            empty.textContent = '还没有标签';
            tagListEl.appendChild(empty);
            return;
        }
        workingTags.forEach((t, i) => {
            const chip = document.createElement('span');
            chip.className = 'ccg-dialog-tag';
            const nameEl = document.createElement('span');
            nameEl.className = 'ccg-dialog-tag-name';
            nameEl.textContent = t.name;
            const x = document.createElement('button');
            x.type = 'button';
            x.className = 'ccg-dialog-tag-x fa-solid fa-xmark';
            x.setAttribute('aria-label', '删除标签 ' + t.name);
            x.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                workingTags.splice(i, 1);
                renderTagChips();
            });
            chip.append(nameEl, x);
            tagListEl.appendChild(chip);
        });
    }

    function addTagsFromInput() {
        const raw = String(tagInputEl.value || '').trim();
        if (!raw) return;
        const parts = raw.split(/[,，]/).map(s => s.trim()).filter(Boolean);
        for (const p of parts) {
            if (!workingTags.some(t => eqCI(t.name, p))) {
                workingTags.push({ name: p });
            }
        }
        tagInputEl.value = '';
        renderTagChips();
    }

    renderTagChips();

    // 阻止 touchstart/mousedown 冒泡到 html，直接斩断 ST“点击抽屉外部就收起抽屉”的判定
    overlay.on('touchstart mousedown pointerdown', (e) => {
        e.stopPropagation();
    });

    overlay.find('.ccg-dialog-tag-add').on('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        addTagsFromInput();
        $(tagInputEl).trigger('focus');
    });
    $(tagInputEl).on('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault();
            addTagsFromInput();
        }
    });

    // 关闭弹窗时先禁用指针事件、再延迟移除，吞掉手机端“点掉弹窗后落到底下卡片”的幽灵点击
    const close = () => {
        overlay.css('pointer-events', 'none');
        setTimeout(() => overlay.remove(), 80);
    };

    overlay.on('click', (e) => {
        if (e.target === overlay[0]) close();
    });
    overlay.find('.card-feed-dialog-close, .card-feed-dialog-cancel').on('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        close();
    });
    overlay.find('.card-feed-open-editor').on('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        close();
        try {
            setCharacterId(chid);
            recordCharacterOpened(chid);
            select_selected_character(chid);
        } catch (err) {
            console.error('[card-gallery] 打开酒馆编辑器失败', err);
        }
    });
    overlay.find('.card-feed-dialog-save').on('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        addTagsFromInput();
        const newTags = workingTags.map(t => t.name);
        const noteValue = String(overlay.find('#card-feed-dialog-note').val() ?? '');
        await saveCharacterMeta(chid, newTags, noteValue);
        close();
    });

    $(tagInputEl).trigger('focus');
}

/* ------------------------------------------------------------------ *
 * 保存备注与标签
 * ------------------------------------------------------------------ */
async function saveCharacterMeta(chid, newTagNames, newNote) {
    const character = characters[chid];
    if (!character) return;

    // 1) 备注：存到扩展设置，立即保存
    getNotesStore()[character.avatar] = newNote;
    saveSettingsDebounced();

    // 2) 标签：写回酒馆标签系统
    setCharacterTags(chid, newTagNames);

    // 3) 该卡标签/备注变了：丢弃缓存节点，下次重建时按新内容重新生成
    ccgCardCache.delete(chid);

    // 4) 重新渲染列表，并定位回这张卡（不再跳到最上面）
    try {
        await printCharacters(true);
    } catch (e) {
        console.warn('[card-gallery] 重新渲染失败', e);
    }
    renderCards(true);
    setTimeout(() => scrollToCard(chid), 80);

    // 若正在编辑该角色，顶部备注同步更新
    if (isEditorOpen()) {
        applyEditorHeader(chid);
    }
}

function setCharacterTags(chid, newTagNames) {
    const character = characters[chid];
    if (!character) return;

    const key = character.avatar;
    const currentIds = (tag_map[key] || []).slice();
    const current = currentIds.map(id => tags.find(t => t.id === id)).filter(Boolean);

    // 需要删除的标签：当前有、新列表没有
    const removeSet = new Set(
        current.filter(t => !newTagNames.some(n => eqCI(n, t.name))).map(t => t.id),
    );

    let ids = currentIds.filter(id => !removeSet.has(id));

    for (const name of newTagNames) {
        const existing = current.find(t => eqCI(t.name, name));
        if (existing && !removeSet.has(existing.id)) continue; // 保持不变

        let tag = tags.find(t => eqCI(t.name, name));
        if (!tag) {
            tag = {
                id: uuid(),
                name,
                folder_type: 'NONE',
                filter_state: 'UNDEFINED',
                sort_order: Math.max(0, ...tags.map(t => t.sort_order)) + 1,
                is_hidden_on_character_card: false,
                color: '',
                color2: '',
                create_date: Date.now(),
            };
            tags.push(tag);
        }
        if (!ids.includes(tag.id)) ids.push(tag.id);
    }

    tag_map[key] = ids;

    // 同步到角色卡 data.tags，下次在酒馆里保存角色卡时会一并写入
    if (character.data) {
        character.data.tags = newTagNames.slice();
    }

    saveSettingsDebounced();
}

/* ------------------------------------------------------------------ *
 * 每页数量：隐藏分页后，尽量让所有角色在一页内渲染
 * ------------------------------------------------------------------ */
function ensureLargePageSize() {
    try {
        if (String(accountStorage.getItem(PER_PAGE_KEY)) !== LARGE_PAGE_SIZE) {
            accountStorage.setItem(PER_PAGE_KEY, LARGE_PAGE_SIZE);
            return true;
        }
    } catch (e) {
        console.warn('[card-gallery] 设置每页数量失败', e);
    }
    return false;
}

/* ------------------------------------------------------------------ *
 * 启动
 * ------------------------------------------------------------------ */
jQuery(() => {
    // 每一步都单独兜底：某一步出错，不影响其它界面改造继续执行
    const errors = [];
    const safe = (label, fn) => {
        try {
            fn();
        } catch (e) {
            const msg = (e && e.message) ? e.message : String(e);
            errors.push(label + '：' + msg);
            console.error('[character-card-gallery] ' + label, e);
        }
    };

    // 1) 读取设置
    safe('设置', loadSettings);

    // 2) 关闭酒馆原生网格视图，避免卡片比例/文字被压缩
    safe('关闭原生网格', disableNativeGrid);

    // 3) 顶部工具栏：只留 导入角色卡 + 外链导入，其余收进“更多”
    safe('工具栏', buildHeader);

    // 4) 卡片点击：选角色 / 打开编辑弹窗 / 收藏（ST 原生 click 只绑定在 .character_select 上）
    //    v2.16.9：点按不再自己拼“打开链”，而是把点击事件原样派发到酒馆对应的原生角色卡上，
    //    让酒馆走它自己最熟悉的打开路径（与用户点原生卡完全一致，fork 的专属逻辑也一并生效）。
    //    v2.16.8 的 setActiveCharacter + saveSettingsDebounced 在 1.20.1 宿主上会先触发一次
    //    全列表重绘（转圈），之后才进详情页——这就是“点完隔很久才进”的来源之一。
    //    touchend 兜底保留：click 被吞时轻触（位移 ≤12px）也能打开，600ms 去重防双重打开。
    safe('卡片点击', () => {
        let lastCardTap = { chid: -1, t: 0 };
        // v2.16.10：打开操作串行化——selectCharacterById 在 1.20.1 宿主上要 0.9~4.9 秒
        // 才结束（诊断视频实测），期间再点别的卡会让宿主同时处理多个打开流程互相打架；
        // 现在上一个没结束前先记下最新意图，结束后再补开，UI 不再抖动。
        let ccgOpenInFlight = null;
        let ccgPendingOpen = null;

        function dispatchNativeClick(id) {
            const block = document.getElementById('rm_print_characters_block');
            const native = block && block.querySelector(
                '.character_select[data-chid="' + id + '"]'
            );
            if (!native) return false;
            try {
                native.dispatchEvent(new MouseEvent('click', {
                    bubbles: true,
                    cancelable: true,
                    view: window,
                }));
                return true;
            } catch (err) {
                ccgDbg('native-dispatch失败 ' + err.message);
                return false;
            }
        }

        async function openCharacterById(id, tapStart) {
            ccgOpenInFlight = id;
            ccgDbg('open chid=' + id + '（原生卡派发' + (dispatchNativeClick(id) ? '✓' : '✗，走兜底') + '）');
            // 找不到原生卡（列表未渲染该角色）时兜底：只做和原生点击相同的一件事
            try {
                await selectCharacterById(id);
                ccgDbg('sel结束 +' + Math.round(performance.now() - tapStart) + 'ms');
            } catch (err) {
                console.error('[character-card-gallery] 选择角色失败', err);
                ccgDbg('sel失败 ' + err.message);
            } finally {
                ccgOpenInFlight = null;
                // 等待期间用户又点了别的卡：补开最后那张（太久的意图作废）
                if (ccgPendingOpen && performance.now() - ccgPendingOpen.t0 < 3000) {
                    const next = ccgPendingOpen;
                    ccgPendingOpen = null;
                    openCharacterById(next.id, next.t0);
                } else {
                    ccgPendingOpen = null;
                }
            }
        }

        // 统一入口：click 与 touchend 都走这里，600ms 内同一张卡只触发一次（防双重打开）
        function tapCard(card, target, src) {
            if (target && target.closest('.ccg-edit, .ccg-fav')) return;
            const id = Number(card && card.getAttribute('data-chid'));
            if (!Number.isFinite(id)) return;
            const now = Date.now();
            if (now - lastCardTap.t < 600 && lastCardTap.chid === id) return;
            lastCardTap = { chid: id, t: now };
            ccgDbg('tap(' + src + ') chid=' + id);
            const tapStart = performance.now();
            if (ccgOpenInFlight !== null) {
                ccgDbg('上个打开未结束，先记下 chid=' + id);
                ccgPendingOpen = { id, t0: tapStart };
                return;
            }
            openCharacterById(id, tapStart);
        }

        // 记录 touchstart 位置：touchend 时位移超过约 12px 视为滚动，不触发打开
        $(document).on('touchstart', '.ccg-card', function (e) {
            const t = e.originalEvent && e.originalEvent.touches && e.originalEvent.touches[0];
            if (t) {
                this.__ccgTx = t.clientX;
                this.__ccgTy = t.clientY;
            }
        });

        $(document).on('touchend', '.ccg-card', function (e) {
            const ct = e.originalEvent && e.originalEvent.changedTouches && e.originalEvent.changedTouches[0];
            if (ct && typeof this.__ccgTx === 'number') {
                const dx = ct.clientX - this.__ccgTx;
                const dy = ct.clientY - this.__ccgTy;
                if (dx * dx + dy * dy > 144) return; // 滚动，不触发
            }
            tapCard(this, e.target, 'touchend');
        });

        $(document).on('click', '.ccg-card', function (e) {
            tapCard(this, e.target, 'click');
        });
        $(document).on('click', '.ccg-edit', function (e) {
            e.stopPropagation();
            e.preventDefault();
            const card = this.closest('.ccg-card');
            const id = Number(card && card.getAttribute('data-chid'));
            if (Number.isFinite(id)) openEditDialog(id);
        });
        $(document).on('click', '.ccg-fav', function (e) {
            e.stopPropagation();
            e.preventDefault();
            const card = this.closest('.ccg-card');
            const id = Number(card && card.getAttribute('data-chid'));
            if (Number.isFinite(id)) toggleFav(id);
        });
    });

    // 5) 立即重构一次（若角色列表已渲染）
    safe('卡片重构', renderCards);

    // 6) 角色列表每次重绘后自动重新重构，并把顶部恢复为“角色名 + 导入/外链/更多”
    safe('重绘监听', () => {
        eventSource.on(event_types.CHARACTER_PAGE_LOADED, () => {
            ccgDbg('page-loaded');
            // v2.16.9 诊断：第一次列表加载时，读酒馆原生角色卡的 click 处理器源码，
            // 确认原生打开路径到底是什么（写进屏幕时间轴，供录屏读取）
            try {
                if (typeof jQuery !== 'undefined' && jQuery._data) {
                    const nativeEl = document.querySelector('#rm_print_characters_block .character_select');
                    const evs = (nativeEl && jQuery._data(nativeEl, 'events')) || {};
                    const clicks = evs.click || [];
                    ccgDbg('原生卡handler数=' + clicks.length);
                    if (clicks.length) ccgDbg('handler:' + String(clicks[0].handler).slice(0, 180));
                }
            } catch (err) { /* 诊断失败不影响功能 */ }
            disableNativeGrid();
            ensureHeaderStructure();
            // v2.16.6：把“当前激活的角色”记为最近打开（列表页加载时激活角色就是刚打开/正在用的角色；
            // 记录是幂等的，不会改变已有排序）
            try {
                const ctx = (typeof SillyTavern !== 'undefined' && SillyTavern.getContext)
                    ? SillyTavern.getContext()
                    : null;
                if (ctx && ctx.characterId !== undefined && ctx.characterId !== null) {
                    recordCharacterOpened(ctx.characterId);
                }
            } catch (err) {
                console.error('[character-card-gallery] 记录最近打开失败', err);
            }
            renderCards();
            applyListHeader();
        });
    });

    // 6.5) 角色详情（编辑器）打开时，顶部显示角色备注、隐藏导入/外链/更多
    safe('编辑器顶部备注', () => {
        eventSource.on(event_types.CHARACTER_EDITOR_OPENED, (chid) => {
            ccgDbg('editor-opened chid=' + chid);
            recordCharacterOpened(chid);
            ensureHeaderStructure();
            // 延后一帧，等 ST 把名字写完再覆盖成备注
            setTimeout(() => {
                ensureHeaderStructure();
                applyEditorHeader(chid);
            }, 0);
            // fork 可能稍后异步重绘头部，再补一次结构自愈（一次性，非定时任务）
            setTimeout(() => ensureHeaderStructure(), 300);
        });
    });

    // 7) 兜底：列表 DOM 变化时重新重构
    safe('DOM监听', () => {
        const block = document.querySelector('#rm_print_characters_block');
        if (block) {
            let timer = null;
            const observer = new MutationObserver(() => {
                ccgBlockMutations++;
                clearTimeout(timer);
                timer = setTimeout(() => renderCards(), 80);
            });
            observer.observe(block, { childList: true });
        }
    });

    // 7.5) 顶栏结构监听（事件驱动、防抖 50ms，非定时任务）：
    //      部分 fork 会异步重绘头部，把按钮挪回自己的容器、重新显示外链导入按钮——
    //      顶栏结构一变就做一次结构自愈（移动/隐藏是幂等操作，不会引起死循环或跳动）。
    //      v2.16.3：同时监听 style/class 属性变化——fork 只改样式不挪 DOM 时也能自愈。
    safe('顶栏结构监听', () => {
        const tabs = document.getElementById('right-nav-panel-tabs');
        if (tabs) {
            let timer = null;
            const observer = new MutationObserver(() => {
                clearTimeout(timer);
                timer = setTimeout(() => ensureHeaderStructure(), 50);
            });
            observer.observe(tabs, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['style', 'class'],
            });
        }
    });

    // 8) 每页数量：延后执行，避免启动时与其它扩展的初始化冲突
    safe('每页数量', () => {
        if (ensureLargePageSize()) {
            setTimeout(() => {
                printCharacters(true).catch(e => console.warn('[character-card-gallery] 重绘失败', e));
            }, 300);
        }
    });

    // 8.5) 根据当前所在页面初始化顶部按钮显示状态（若插件加载时已在编辑器里）
    safe('顶部状态初始化', () => {
        if (isEditorOpen()) {
            const ctx = (typeof SillyTavern !== 'undefined' && SillyTavern.getContext)
                ? SillyTavern.getContext()
                : null;
            applyEditorHeader(ctx && ctx.characterId);
        } else {
            applyListHeader();
        }
    });

    // 9) 启动错误只写入控制台
    if (errors.length) {
        console.error('[character-card-gallery] 启动出错', errors);
    }
});
